"""Supabase PostgreSQL integration client.

Connects to live Supabase project when credentials are provided in environment.
"""

from typing import Optional
from supabase import Client, create_client
from app.core.config import get_settings


_supabase_client: Optional[Client] = None


def get_supabase_client() -> Optional[Client]:
    """Return initialized Supabase client if configured, otherwise None."""
    global _supabase_client
    settings = get_settings()

    if not settings.SUPABASE_URL or not (settings.SUPABASE_SERVICE_ROLE_KEY or settings.SUPABASE_ANON_KEY):
        return None

    if _supabase_client is None:
        key = settings.SUPABASE_SERVICE_ROLE_KEY or settings.SUPABASE_ANON_KEY
        _supabase_client = create_client(settings.SUPABASE_URL, key)

    return _supabase_client


def is_live_supabase_connected() -> bool:
    """Return whether backend is connected to live Supabase credentials."""
    client = get_supabase_client()
    return client is not None
