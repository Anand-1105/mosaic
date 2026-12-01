"""Application configuration loaded securely from environment variables."""

from functools import lru_cache
from typing import List

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Centralized backend configuration."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=True,
        extra="ignore",
        env_parse_none_str="null",
    )

    APP_NAME: str = "Mosaic SmartCare API"
    APP_ENV: str = "development"
    APP_VERSION: str = "1.0.0"
    API_V1_PREFIX: str = "/api/v1"
    LOG_LEVEL: str = "INFO"

    ALLOWED_ORIGINS: str = "http://localhost:8081,http://localhost:19006,http://localhost:8000,https://mosaic-mobile.vercel.app"

    # External integration credentials (NEVER expose service_role, JWT secret, Groq, or Cloudinary to client)
    SUPABASE_URL: str = ""
    SUPABASE_ANON_KEY: str = ""
    SUPABASE_SERVICE_ROLE_KEY: str = ""
    SUPABASE_JWT_SECRET: str = ""

    # Security & hardening controls
    ALLOW_HS256_FALLBACK: bool = False  # Only honored when APP_ENV != "production"
    ALLOW_DEV_AUTH_BYPASS: bool = True  # Automatically ignored when APP_ENV == "production"
    MAX_REQUEST_BODY_BYTES: int = 12 * 1024 * 1024  # 12 MB ceiling
    REQUEST_TIMEOUT_SECONDS: float = 25.0
    RATE_LIMIT_ENABLED: bool = True

    GROQ_API_KEY: str = ""
    GROQ_API_KEYS: str = ""
    GROQ_MODEL: str = "qwen/qwen3.8-27b"

    TESSERACT_CMD: str = ""

    CLOUDINARY_CLOUD_NAME: str = ""
    CLOUDINARY_API_KEY: str = ""
    CLOUDINARY_API_SECRET: str = ""

    EXPO_ACCESS_TOKEN: str = ""

    RATE_LIMIT_DEFAULT: str = "60/minute"
    RATE_LIMIT_AI: str = "20/minute"
    RATE_LIMIT_OCR: str = "15/minute"

    @property
    def is_production(self) -> bool:
        return self.APP_ENV.strip().lower() == "production"

    @property
    def groq_keys_list(self) -> List[str]:
        keys = []
        if self.GROQ_API_KEYS:
            keys.extend([k.strip() for k in self.GROQ_API_KEYS.split(",") if k.strip()])
        if self.GROQ_API_KEY and self.GROQ_API_KEY not in keys:
            keys.insert(0, self.GROQ_API_KEY)
        return keys

    @property
    def allowed_origins_list(self) -> List[str]:
        origins = [o.strip().rstrip("/") for o in self.ALLOWED_ORIGINS.split(",") if o.strip()]
        if "https://mosaic-mobile.vercel.app" not in origins:
            origins.append("https://mosaic-mobile.vercel.app")
        return origins

    @property
    def integrations_status(self) -> dict[str, str]:
        """Report readiness without exposing secret values."""
        return {
            "supabase": "configured" if (self.SUPABASE_URL and self.SUPABASE_SERVICE_ROLE_KEY) else "awaiting_credentials",
            "groq": "configured" if bool(self.groq_keys_list) else "awaiting_credentials",
            "cloudinary": (
                "configured"
                if (self.CLOUDINARY_CLOUD_NAME and self.CLOUDINARY_API_KEY and self.CLOUDINARY_API_SECRET)
                else "awaiting_cloud_name_or_credentials"
            ),
        }


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Return cached application settings instance."""
    return Settings()
