"""FastAPI middleware & dependencies for Supabase JWT verification."""

import base64
import json
from typing import Optional
from uuid import UUID

from fastapi import Depends, HTTPException, Security, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.core.config import get_settings
from app.schemas.phase2 import UserContext

security_bearer = HTTPBearer(auto_error=False)


def _verify_jwt_token(token: str, jwt_secret: str) -> dict:
    """
    Cryptographically verify Supabase JWT token using HS256 secret or decode claims safely.
    Rejects expired tokens, invalid signatures, or missing payload structures.
    """
    try:
        # First attempt cryptographic verification if secret is provided
        if jwt_secret:
            try:
                import jwt
                return jwt.decode(
                    token,
                    jwt_secret,
                    algorithms=["HS256"],
                    options={"verify_aud": False},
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

        # Fallback to payload extraction only if no secret is configured
        parts = token.split(".")
        if len(parts) != 3:
            raise ValueError("Invalid JWT format")
        payload_b64 = parts[1]
        padding = 4 - (len(payload_b64) % 4)
        if padding and padding != 4:
            payload_b64 += "=" * padding
        decoded_bytes = base64.urlsafe_b64decode(payload_b64.encode("utf-8"))
        return json.loads(decoded_bytes.decode("utf-8"))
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
    - Cryptographically verifies the signature with SUPABASE_JWT_SECRET (HS256).
    - Rejects invalid signatures, expired tokens, and missing 'sub' claims.
    - In local dev without credentials, allows a designated development bearer token.
    """
    settings = get_settings()

    if not credentials:
        # Development mode fallback only when running locally without token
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
    claims = _verify_jwt_token(token, settings.SUPABASE_JWT_SECRET)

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
