"""Health and readiness endpoints."""

from fastapi import APIRouter

from app.core.config import get_settings
from app.integrations.supabase import is_live_supabase_connected

router = APIRouter(tags=["health"])


@router.get("/health", summary="Service health and integration status")
async def health_check() -> dict[str, object]:
    """Return API liveness and external service configuration readiness."""
    settings = get_settings()
    is_live = is_live_supabase_connected()
    return {
        "status": "ok",
        "service": settings.APP_NAME,
        "version": settings.APP_VERSION,
        "environment": settings.APP_ENV,
        "integrations": settings.integrations_status,
        "storage": {
            "mode": "supabase_postgres" if is_live else "local_fallback",
            "is_live_database": is_live,
            "persistence_warning": None if is_live else "Operating in local memory fallback mode. Database records will not persist across service restarts until live Supabase credentials are provided.",
        },
    }
