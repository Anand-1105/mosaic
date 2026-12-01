"""FastAPI application entrypoint for Mosaic SmartCare."""

import logging

from fastapi import FastAPI, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.v1.ai_ocr import router as ai_ocr_router
from app.api.v1.catalogue import router as catalogue_router
from app.api.v1.gallery import router as gallery_router
from app.api.v1.health import router as health_router
from app.api.v1.intelligence import router as intelligence_router
from app.api.v1.notifications import router as notifications_router
from app.api.v1.personalisation import router as personalisation_router
from app.api.v1.profiles import router as profiles_router
from app.api.v1.routines import router as routines_router
from app.api.v1.scanner import router as scanner_router
from app.api.v1.streaks import router as streaks_router
from app.core.config import get_settings
from app.core.logging import configure_logging
from app.integrations.supabase import is_live_supabase_connected
from app.middleware.security import (
    PayloadSizeLimitMiddleware,
    RateLimitMiddleware,
    SecurityHeadersMiddleware,
)

logger = logging.getLogger(__name__)


def create_app() -> FastAPI:
    """Create and configure the FastAPI application instance."""
    settings = get_settings()
    configure_logging(settings.LOG_LEVEL)

    app = FastAPI(
        title=settings.APP_NAME,
        version=settings.APP_VERSION,
        description="Unified digital wellness companion backend for Man Matters, Be Bodywise, and Little Joys.",
        docs_url=None if settings.is_production else "/docs",
        redoc_url=None if settings.is_production else "/redoc",
        openapi_url=None if settings.is_production else "/openapi.json",
    )

    app.add_middleware(SecurityHeadersMiddleware)
    app.add_middleware(RateLimitMiddleware)
    app.add_middleware(PayloadSizeLimitMiddleware)
    # Register CORSMiddleware last so it is outermost and wraps preflight & error responses alike.
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.allowed_origins_list,
        allow_origin_regex=r"^https://mosaic-mobile(-[a-z0-9-]+)?\.vercel\.app$",
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type", "Accept", "X-Request-Id"],
    )

    @app.middleware("http")
    async def add_persistence_header(request: Request, call_next):
        response: Response = await call_next(request)
        is_live = is_live_supabase_connected()
        response.headers["X-Mosaic-Storage-Mode"] = "supabase_postgres" if is_live else "local_fallback"
        response.headers["X-Mosaic-Live-DB"] = "true" if is_live else "false"
        return response

    @app.exception_handler(Exception)
    async def sanitized_global_exception_handler(request: Request, exc: Exception):
        logger.error("Unhandled error on %s %s: %s", request.method, request.url.path, type(exc).__name__)
        return JSONResponse(
            status_code=500,
            content={"detail": "An unexpected server error occurred. Please try again."},
        )

    app.include_router(health_router, prefix=settings.API_V1_PREFIX)
    app.include_router(health_router)
    app.include_router(profiles_router, prefix=settings.API_V1_PREFIX)
    app.include_router(catalogue_router, prefix=settings.API_V1_PREFIX)
    app.include_router(routines_router, prefix=settings.API_V1_PREFIX)
    app.include_router(ai_ocr_router, prefix=settings.API_V1_PREFIX)
    app.include_router(gallery_router, prefix=settings.API_V1_PREFIX)
    app.include_router(streaks_router, prefix=settings.API_V1_PREFIX)
    app.include_router(notifications_router, prefix=settings.API_V1_PREFIX)
    app.include_router(personalisation_router, prefix=settings.API_V1_PREFIX)
    app.include_router(intelligence_router, prefix=settings.API_V1_PREFIX)
    app.include_router(scanner_router, prefix=settings.API_V1_PREFIX)
    return app


app = create_app()
