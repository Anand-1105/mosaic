"""Health and readiness endpoints."""

from fastapi import APIRouter

from app.core.config import get_settings

router = APIRouter(tags=["health"])


@router.get("/health", summary="Service health and integration status")
async def health_check() -> dict[str, object]:
    """Return API liveness and external service configuration readiness."""
    settings = get_settings()
    return {
        "status": "ok",
        "service": settings.APP_NAME,
        "version": settings.APP_VERSION,
        "environment": settings.APP_ENV,
        "integrations": settings.integrations_status,
    }
