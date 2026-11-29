"""FastAPI middleware & dependencies for Supabase JWT verification with asymmetric JWKS (ES256) support."""

import base64
import json
import logging
from typing import Dict, Optional
from uuid import UUID

from fastapi import Depends, HTTPException, Security, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
import httpx
import jwt

from app.core.config import get_settings
from app.schemas.phase2 import UserContext

logger = logging.getLogger(__name__)

security_bearer = HTTPBearer(auto_error=False)

# In-memory cache for remote JWKS public keys
_JWKS_CACHE: Dict[str, dict] = {}


def _get_supabase_jwk(kid: str, supabase_url: str, anon_key: str):
    """Fetch and cache Supabase ES256/RS256 public signing keys from /.well-known/jwks.json."""
    global _JWKS_CACHE
    if kid in _JWKS_CACHE:
        return _JWKS_CACHE[kid]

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
                    _JWKS_CACHE[key.key_id] = key.key
                return _JWKS_CACHE.get(kid)
    except Exception as exc:
        logger.warning("Failed to fetch remote Supabase JWKS: %s", exc)

    return None


def _verify_jwt_token(token: str, jwt_secret: str, supabase_url: str, anon_key: str) -> dict:
    """
    Cryptographically verify Supabase JWT token:
    1. If token header specifies 'alg': 'ES256' or contains 'kid', resolves the asymmetric EC P-256 public key via JWKS.
    2. If symmetric HS256 secret is configured, verifies with HS256.
    3. Rejects invalid signatures, expired tokens, or unverified claims.
    """
    try:
        unverified_header = jwt.get_unverified_header(token)
        alg = unverified_header.get("alg", "HS256")
        kid = unverified_header.get("kid")

        # 1. Asymmetric verification via JWKS (Supabase ECC P-256 / ES256)
        if alg == "ES256" or (kid and supabase_url):
            signing_key = _get_supabase_jwk(kid, supabase_url, anon_key)
            if signing_key:
                return jwt.decode(
                    token,
                    signing_key,
                    algorithms=["ES256"],
                    options={"verify_aud": False},
                )

        # 2. Symmetric verification via HS256 secret
        if jwt_secret:
            return jwt.decode(
                token,
                jwt_secret,
                algorithms=["HS256"],
                options={"verify_aud": False},
            )

        # 3. If in development mode and neither is configured, fallback to safe payload extraction
        settings = get_settings()
        if settings.APP_ENV == "development":
            parts = token.split(".")
            if len(parts) != 3:
                raise ValueError("Invalid JWT format")
            payload_b64 = parts[1]
            padding = 4 - (len(payload_b64) % 4)
            if padding and padding != 4:
                payload_b64 += "=" * padding
            decoded_bytes = base64.urlsafe_b64decode(payload_b64.encode("utf-8"))
            return json.loads(decoded_bytes.decode("utf-8"))

        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="JWT verification failed: No matching verification key found.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    except jwt.ExpiredSignatureError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication token has expired.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    except jwt.InvalidSignatureError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Cryptographic token signature verification failed.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    except jwt.PyJWTError as jwt_err:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Invalid authentication token: {str(jwt_err)}",
            headers={"WWW-Authenticate": "Bearer"},
        )
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Could not parse authentication token: {str(exc)}",
            headers={"WWW-Authenticate": "Bearer"},
        )


async def get_current_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Security(security_bearer),
) -> UserContext:
    """
    Validate Supabase JWT bearer token and enforce authenticated user context.
    - Cryptographically verifies the signature with JWKS (ES256) or SUPABASE_JWT_SECRET (HS256).
    - Rejects invalid signatures, expired tokens, and missing 'sub' claims.
    - In local dev without credentials, allows a deterministic development user.
    """
    settings = get_settings()

    if not credentials:
        if settings.APP_ENV == "development":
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
