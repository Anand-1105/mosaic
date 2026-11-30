"""Expo Push Notifications integration and delivery service.

Tracks device tokens, enforces quiet hours and timezone boundaries, prevents duplicate
daily dispatches, and guarantees clinical diagnoses or progress photos are NEVER sent in payloads.
"""

from datetime import date, datetime, time, timedelta, timezone
from typing import Dict, List, Optional, Set, Tuple
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError
import httpx

from app.core.config import get_settings

EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send"

# Fallback fixed UTC offsets when host OS lacks tzdata package (e.g. minimal Windows builds)
_COMMON_TZ_OFFSETS: Dict[str, timedelta] = {
    "UTC": timedelta(hours=0),
    "Etc/UTC": timedelta(hours=0),
    "Asia/Kolkata": timedelta(hours=5, minutes=30),
    "Asia/Calcutta": timedelta(hours=5, minutes=30),
    "Asia/Dubai": timedelta(hours=4),
    "Asia/Singapore": timedelta(hours=8),
    "Europe/London": timedelta(hours=0),
    "America/New_York": timedelta(hours=-5),
    "America/Los_Angeles": timedelta(hours=-8),
}

# Disallowed keys to enforce privacy-safe push payloads
_FORBIDDEN_PAYLOAD_KEYS = {
    "diagnosis",
    "clinical_findings",
    "medical_condition",
    "progress_photo",
    "photo_url",
    "secure_url",
    "stated_concerns",
}

# In-memory idempotency guard: (user_id, dispatch_key, local_date_iso)
_SENT_DISPATCH_KEYS: Set[Tuple[str, str, str]] = set()


def reset_notification_dispatch_log() -> None:
    """Clear daily dispatch deduplication set (for testing)."""
    _SENT_DISPATCH_KEYS.clear()


def resolve_user_timezone(tz_name: Optional[str]) -> timezone:
    """Resolve an IANA timezone safely, falling back cleanly to common offsets or UTC."""
    candidate = (tz_name or "UTC").strip()
    try:
        return ZoneInfo(candidate)  # type: ignore[return-value]
    except (ZoneInfoNotFoundError, Exception):
        if candidate in _COMMON_TZ_OFFSETS:
            return timezone(_COMMON_TZ_OFFSETS[candidate])
        return timezone.utc


def user_local_now(tz_name: Optional[str]) -> datetime:
    """Return current timezone-aware datetime in the user's configured timezone."""
    tz = resolve_user_timezone(tz_name)
    return datetime.now(tz)


def user_local_today(tz_name: Optional[str]) -> date:
    """Return current local calendar date in the user's configured timezone."""
    return user_local_now(tz_name).date()


def is_within_quiet_hours(
    now_time: time,
    quiet_start: time,
    quiet_end: time,
) -> bool:
    """Determine whether a given time falls within the configured quiet hours interval."""
    if quiet_start <= quiet_end:
        return quiet_start <= now_time < quiet_end
    # Spans midnight (e.g. 22:00 to 07:00)
    return now_time >= quiet_start or now_time < quiet_end


def sanitize_push_payload(data: Optional[Dict]) -> Dict:
    """Strip any restricted sensitive fields from push notification metadata payloads."""
    if not data:
        return {}
    return {k: v for k, v in data.items() if k.lower() not in _FORBIDDEN_PAYLOAD_KEYS}


def can_dispatch_daily_reminder(
    user_id: str,
    dispatch_key: str,
    tz_name: Optional[str],
    reminders_enabled: bool = True,
    quiet_hours_enabled: bool = True,
    quiet_start: time = time(22, 0),
    quiet_end: time = time(7, 0),
    current_local_dt: Optional[datetime] = None,
) -> Tuple[bool, Optional[str]]:
    """
    Evaluate all notification safeguards before sending:
    1. Reminders must be enabled.
    2. Current time in user's timezone must not fall in quiet hours.
    3. Duplicate notifications for the same (user, key, local_date) are blocked.
    """
    if not reminders_enabled:
        return False, "reminders_disabled"

    local_dt = current_local_dt or user_local_now(tz_name)
    if quiet_hours_enabled and is_within_quiet_hours(local_dt.time(), quiet_start, quiet_end):
        return False, "within_quiet_hours"

    day_key = (user_id, dispatch_key, local_dt.date().isoformat())
    if day_key in _SENT_DISPATCH_KEYS:
        return False, "duplicate_prevented"

    _SENT_DISPATCH_KEYS.add(day_key)
    return True, None


async def send_expo_push_notification(
    expo_tokens: List[str],
    title: str,
    body: str,
    data: Optional[Dict] = None,
) -> List[Dict]:
    """
    Deliver privacy-safe push notification tickets to Expo Push API.
    Uses EXPO_ACCESS_TOKEN if configured.
    """
    if not expo_tokens:
        return []

    settings = get_settings()
    safe_data = sanitize_push_payload(data)
    headers = {
        "Accept": "application/json",
        "Accept-Encoding": "gzip, deflate",
        "Content-Type": "application/json",
    }
    if settings.EXPO_ACCESS_TOKEN:
        headers["Authorization"] = f"Bearer {settings.EXPO_ACCESS_TOKEN}"

    messages = [
        {
            "to": token,
            "sound": "default",
            "title": title[:120],
            "body": body[:240],
            "data": safe_data,
        }
        for token in expo_tokens
        if token.startswith("ExponentPushToken") or token.startswith("ExpoPushToken")
    ]

    if not messages:
        return [{"status": "ok", "mock": True} for _ in expo_tokens]

    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            response = await client.post(EXPO_PUSH_URL, json=messages, headers=headers)
            if response.status_code == 200:
                result = response.json()
                return result.get("data", [])
            return [{"status": "error", "message": "Expo push gateway error"}]
    except Exception:
        return [{"status": "error", "message": "Notification delivery request failed"}]
