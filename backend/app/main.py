"""FastAPI application entrypoint for Mosaic SmartCare."""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1.catalogue import router as catalogue_router
from app.api.v1.health import router as health_router
from app.api.v1.profiles import router as profiles_router
from app.api.v1.routines import router as routines_router
from app.core.config import get_settings
from app.core.logging import configure_logging


def create_app() -> FastAPI:
    """Create and configure the FastAPI application instance."""
    settings = get_settings()
    configure_logging(settings.LOG_LEVEL)

    app = FastAPI(
        title=settings.APP_NAME,
        version=settings.APP_VERSION,
        description="Unified digital wellness companion backend for Man Matters, Be Bodywise, and Little Joys.",
        docs_url="/docs",
        redoc_url="/redoc",
        openapi_url="/openapi.json",
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.ALLOWED_ORIGINS,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    app.include_router(health_router, prefix=settings.API_V1_PREFIX)
    app.include_router(health_router)
    app.include_router(profiles_router, prefix=settings.API_V1_PREFIX)
    app.include_router(catalogue_router, prefix=settings.API_V1_PREFIX)
    app.include_router(routines_router, prefix=settings.API_V1_PREFIX)
    return app


app = create_app()
