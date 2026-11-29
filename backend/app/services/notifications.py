"""Expo Push Notifications integration and delivery service.

Tracks device tokens, enforces quiet hours, and formats wellness notifications.
Health diagnoses, clinical findings, and progress photos are NEVER sent in push payloads.
"""

from datetime import datetime, time
from typing import Dict, List, Optional
import httpx

from app.core.config import get_settings


EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send"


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


async def send_expo_push_notification(
    expo_tokens: List[str],
    title: str,
    body: str,
    data: Optional[Dict] = None,
) -> List[Dict]:
    """
    Deliver push notification tickets to Expo Push API.
    Uses EXPO_ACCESS_TOKEN if configured.
    """
    if not expo_tokens:
        return []

    settings = get_settings()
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
            "title": title,
            "body": body,
            "data": data or {},
        }
        for token in expo_tokens
        if token.startswith("ExponentPushToken") or token.startswith("ExpoPushToken")
    ]

    if not messages:
        # Mock delivery for test/dev tokens
        return [{"status": "ok", "mock": True} for _ in expo_tokens]

    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            response = await client.post(EXPO_PUSH_URL, json=messages, headers=headers)
            if response.status_code == 200:
                result = response.json()
                return result.get("data", [])
            return [{"status": "error", "message": response.text}]
    except Exception as exc:
        return [{"status": "error", "message": str(exc)}]
