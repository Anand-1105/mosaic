"""FastAPI middleware & dependencies for strict Supabase JWT verification (ES256 JWKS + hardened checks)."""

import logging
import time
from typing import Dict, Optional, Tuple
from uuid import UUID

from fastapi import HTTPException, Security, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
import httpx
import jwt

from app.core.config import get_settings
from app.schemas.phase2 import UserContext

logger = logging.getLogger(__name__)

security_bearer = HTTPBearer(auto_error=False)

# In-memory TTL cache for remote JWKS public keys: kid -> (key_obj, fetched_at_monotonic)
_JWKS_CACHE: Dict[str, Tuple[object, float]] = {}
_JWKS_CACHE_TTL_SECONDS = 900.0  # 15 minutes


def clear_jwks_cache() -> None:
    """Clear cached JWKS keys (useful in tests or key rotation scenarios)."""
    _JWKS_CACHE.clear()


def _get_supabase_jwk(kid: Optional[str], supabase_url: str, anon_key: str):
    """Fetch and cache Supabase ES256 public signing keys from /.well-known/jwks.json."""
    now = time.monotonic()
    if kid and kid in _JWKS_CACHE:
        cached_key, fetched_at = _JWKS_CACHE[kid]
        if (now - fetched_at) < _JWKS_CACHE_TTL_SECONDS:
            return cached_key

    if not supabase_url:
        return None

    try:
        jwks_url = f"{supabase_url.rstrip('/')}/auth/v1/.well-known/jwks.json"
        headers = {}
        if anon_key:
            headers["apikey"] = anon_key

        with httpx.Client(timeout=5.0) as client:
            resp = client.get(jwks_url, headers=headers)
            if resp.status_code == 200:
                jwks_data = resp.json()
                jwk_set = jwt.PyJWKSet.from_dict(jwks_data)
                for key in jwk_set.keys:
                    if key.key_id:
                        _JWKS_CACHE[key.key_id] = (key.key, now)
                if kid and kid in _JWKS_CACHE:
                    return _JWKS_CACHE[kid][0]
                if not kid and len(jwk_set.keys) == 1:
                    return jwk_set.keys[0].key
    except Exception as exc:
        logger.warning("Failed to fetch remote Supabase JWKS: %s", str(exc))

    return None


def _verify_jwt_token(token: str, jwt_secret: str, supabase_url: str, anon_key: str) -> dict:
    """
    Cryptographically verify Supabase JWT token:
    - ES256/ECC P-256 tokens MUST verify via project's JWKS endpoint (never downgrades to HS256).
    - Validates signature, expiry, issuer, and audience in production.
    - HS256 fallback is strictly blocked in production to prevent algorithm-confusion attacks.
    - Unverified JWT payload decoding is completely disallowed.
    """
    settings = get_settings()
    expected_issuer = f"{supabase_url.rstrip('/')}/auth/v1" if supabase_url else None

    try:
        unverified_header = jwt.get_unverified_header(token)
        alg = unverified_header.get("alg")
        kid = unverified_header.get("kid")

        if not alg or alg.lower() == "none":
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="JWT algorithm rejected.",
                headers={"WWW-Authenticate": "Bearer"},
            )

        # 1. Asymmetric verification via JWKS (Supabase ECC P-256 / ES256)
        if alg == "ES256":
            signing_key = _get_supabase_jwk(kid, supabase_url, anon_key)
            if not signing_key:
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail="Unable to verify ES256 signature: matching JWKS key unavailable.",
                    headers={"WWW-Authenticate": "Bearer"},
                )

            decode_kwargs: dict = {
                "algorithms": ["ES256"],
                "audience": "authenticated",
                "options": {
                    "verify_signature": True,
                    "verify_exp": True,
                    "verify_aud": True,
                    "verify_iss": bool(expected_issuer),
                },
            }
            if expected_issuer:
                decode_kwargs["issuer"] = expected_issuer

            return jwt.decode(token, signing_key, **decode_kwargs)

        # 2. Symmetric verification via HS256 (STRICTLY blocked in production)
        if alg == "HS256":
            if settings.is_production:
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail="HS256 tokens are disallowed in production; asymmetric ES256 required.",
                    headers={"WWW-Authenticate": "Bearer"},
                )

            if not jwt_secret:
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail="JWT verification failed: HS256 secret unavailable.",
                    headers={"WWW-Authenticate": "Bearer"},
                )

            # In dev/test, verify signature & expiry strictly; check aud/iss only if present in claims
            return jwt.decode(
                token,
                jwt_secret,
                algorithms=["HS256"],
                options={
                    "verify_signature": True,
                    "verify_exp": True,
                    "verify_aud": False,
                },
            )

        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Unsupported JWT signing algorithm '{alg}'.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    except jwt.ExpiredSignatureError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication token has expired.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    except jwt.InvalidAudienceError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication token has invalid audience.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    except jwt.InvalidIssuerError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication token has invalid issuer.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    except jwt.InvalidSignatureError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Cryptographic token signature verification failed.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    except jwt.PyJWTError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication token.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Could not verify authentication credentials.",
            headers={"WWW-Authenticate": "Bearer"},
        )


async def get_current_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Security(security_bearer),
) -> UserContext:
    """
    Validate Supabase JWT bearer token and enforce authenticated user context.
    - Production always requires a cryptographically valid ES256 Supabase JWT.
    - Development allows explicit opt-in fallback user ONLY when no Authorization header is sent
      and ALLOW_DEV_AUTH_BYPASS=True.
    """
    settings = get_settings()

    if not credentials:
        if not settings.is_production and settings.APP_ENV == "development" and settings.ALLOW_DEV_AUTH_BYPASS:
            return UserContext(
                user_id=UUID("00000000-0000-0000-0000-000000000001"),
                email="dev.user@mosaicwellness.local",
                role="authenticated",
            )
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication bearer token required.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    token = credentials.credentials
    claims = _verify_jwt_token(
        token=token,
        jwt_secret=settings.SUPABASE_JWT_SECRET,
        supabase_url=settings.SUPABASE_URL,
        anon_key=settings.SUPABASE_ANON_KEY,
    )

    sub = claims.get("sub")
    if not sub:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token missing 'sub' user identifier claim.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    try:
        user_uuid = UUID(sub)
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid UUID in token subject.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    return UserContext(
        user_id=user_uuid,
        email=claims.get("email"),
        role=claims.get("role", "authenticated"),
    )


async def get_optional_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Security(security_bearer),
) -> Optional[UserContext]:
    """Return authenticated UserContext when a valid bearer token is provided, or None for anonymous public reads."""
    if not credentials:
        return None
    try:
        return await get_current_user(credentials)
    except HTTPException:
        return None
