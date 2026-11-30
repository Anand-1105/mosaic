"""Supabase PostgreSQL integration client.

Connects to live Supabase project when service-role credentials are provided on the backend.
Never falls back to anon key for privileged backend database operations.
"""

from typing import Optional
from supabase import Client, create_client

from app.core.config import get_settings


_supabase_client: Optional[Client] = None


def get_supabase_client() -> Optional[Client]:
    """Return initialized server-side Supabase client if configured with service-role key, else None."""
    global _supabase_client
    settings = get_settings()

    if not settings.SUPABASE_URL or not settings.SUPABASE_SERVICE_ROLE_KEY:
        return None

    if _supabase_client is None:
        _supabase_client = create_client(settings.SUPABASE_URL, settings.SUPABASE_SERVICE_ROLE_KEY)

    return _supabase_client


def reset_supabase_client_cache() -> None:
    """Reset cached client (used in test reconfiguration)."""
    global _supabase_client
    _supabase_client = None


def is_live_supabase_connected() -> bool:
    """Return whether backend is connected to live Supabase service-role credentials."""
    client = get_supabase_client()
    return client is not None
