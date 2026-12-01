"""Phase 7 Production Hardening & Security Verification Suite.

Clearly distinguishes:
- Live Supabase remote database checks (brands, products, JWKS endpoint).
- Local unit/mocked API tests (rate limiting, expired/forged JWT rejection, HS256 production block,
  routine log idempotency, notification quiet hours/deduplication/sanitization).
"""

from datetime import date, datetime, time, timezone
import time as pytime
from uuid import uuid4

from fastapi.testclient import TestClient
import httpx
import jwt
import pytest

from app.core.config import get_settings
from app.integrations.supabase import get_supabase_client
from app.main import app
from app.middleware.security import reset_rate_limiter
from app.services.notifications import (
    can_dispatch_daily_reminder,
    is_within_quiet_hours,
    reset_notification_dispatch_log,
    resolve_user_timezone,
    sanitize_push_payload,
)

client = TestClient(app)

USER_1_TOKEN = jwt.encode(
    {
        "sub": "11111111-1111-4111-8111-111111111111",
        "email": "user1@mosaic.com",
        "role": "authenticated",
        "exp": int(pytime.time()) + 3600,
    },
    get_settings().SUPABASE_JWT_SECRET or "test-secret",
    algorithm="HS256",
)
USER_1_HEADERS = {"Authorization": f"Bearer {USER_1_TOKEN}"}

USER_2_TOKEN = jwt.encode(
    {
        "sub": "22222222-2222-4222-8222-222222222222",
        "email": "user2@mosaic.com",
        "role": "authenticated",
        "exp": int(pytime.time()) + 3600,
    },
    get_settings().SUPABASE_JWT_SECRET or "test-secret",
    algorithm="HS256",
)
USER_2_HEADERS = {"Authorization": f"Bearer {USER_2_TOKEN}"}


@pytest.fixture(autouse=True)
def clean_security_state():
    reset_rate_limiter()
    reset_notification_dispatch_log()
    yield
    reset_rate_limiter()
    reset_notification_dispatch_log()


# -----------------------------------------------------------------------------
# 1. Authentication Rejection, Expired/Forged JWTs & Production HS256 Block
# -----------------------------------------------------------------------------
def test_expired_jwt_rejected() -> None:
    """Expired tokens must always be rejected with HTTP 401."""
    expired_token = jwt.encode(
        {
            "sub": "11111111-1111-4111-8111-111111111111",
            "email": "user1@mosaic.com",
            "role": "authenticated",
            "exp": int(pytime.time()) - 120,
        },
        get_settings().SUPABASE_JWT_SECRET or "test-secret",
        algorithm="HS256",
    )
    res = client.get("/api/v1/profiles/me", headers={"Authorization": f"Bearer {expired_token}"})
    assert res.status_code == 401
    assert "expired" in res.json()["detail"].lower()


def test_alg_none_and_forged_jwt_rejected() -> None:
    """Tokens with alg=none or invalid signatures must be rejected with HTTP 401."""
    # Forged signature
    forged_token = jwt.encode(
        {
            "sub": "11111111-1111-4111-8111-111111111111",
            "exp": int(pytime.time()) + 3600,
        },
        "wrong-signing-secret-attacker",
        algorithm="HS256",
    )
    res1 = client.get("/api/v1/routines", headers={"Authorization": f"Bearer {forged_token}"})
    assert res1.status_code == 401

    # Unsigned alg=none attack
    none_token = "eyJhbGciOiJub25lIiwidHlwIjoiSldUIn0.eyJzdWIiOiIxMTExMTExMS0xMTExLTExMTEtMTExMS0xMTExMTExMTExMTEifQ."
    res2 = client.get("/api/v1/routines", headers={"Authorization": f"Bearer {none_token}"})
    assert res2.status_code == 401


def test_production_rejects_unauthenticated_and_hs256_downgrade(monkeypatch) -> None:
    """In production mode, missing auth and HS256 downgrade tokens must be strictly rejected."""
    settings = get_settings()
    monkeypatch.setattr(settings, "APP_ENV", "production")

    # Missing Authorization header -> 401 (dev bypass must NOT activate)
    res_unauth = client.get("/api/v1/routines")
    assert res_unauth.status_code == 401

    # HS256 token sent to production -> 401 (asymmetric ES256 required)
    res_hs256 = client.get("/api/v1/routines", headers=USER_1_HEADERS)
    assert res_hs256.status_code == 401
    assert "es256" in res_hs256.json()["detail"].lower()


# -----------------------------------------------------------------------------
# 2. Cross-User Isolation Verification
# -----------------------------------------------------------------------------
def test_cross_user_routine_and_preference_isolation() -> None:
    """User 2 cannot read, modify, log, or delete User 1's routines."""
    create_res = client.post(
        "/api/v1/routines",
        headers=USER_1_HEADERS,
        json={
            "title": "User 1 Private Hair Routine",
            "category": "morning",
            "scheduled_time": "08:00:00",
            "scheduled_days": [1, 2, 3, 4, 5, 6, 7],
            "items": [],
        },
    )
    assert create_res.status_code == 201
    routine_id = create_res.json()["id"]

    # User 2 cannot fetch, update, log, or delete User 1's routine
    assert client.get(f"/api/v1/routines/{routine_id}", headers=USER_2_HEADERS).status_code == 404
    assert (
        client.put(
            f"/api/v1/routines/{routine_id}",
            headers=USER_2_HEADERS,
            json={"title": "Hijacked Title"},
        ).status_code
        == 404
    )
    assert (
        client.post(
            "/api/v1/routines/logs",
            headers=USER_2_HEADERS,
            json={"routine_id": routine_id, "status": "completed"},
        ).status_code
        == 400
    )
    assert client.delete(f"/api/v1/routines/{routine_id}", headers=USER_2_HEADERS).status_code == 404

    # Cleanup by User 1
    assert client.delete(f"/api/v1/routines/{routine_id}", headers=USER_1_HEADERS).status_code == 204


# -----------------------------------------------------------------------------
# 3. Rate Limiting, Payload Limit & Security Headers
# -----------------------------------------------------------------------------
def test_security_headers_and_oversized_payload_rejected(monkeypatch) -> None:
    """Verify defensive headers and 413 rejection for oversized Content-Length."""
    res = client.get("/health")
    assert res.status_code == 200
    assert res.headers["x-content-type-options"] == "nosniff"
    assert res.headers["x-frame-options"] == "DENY"
    assert res.headers["referrer-policy"] == "no-referrer"

    settings = get_settings()
    monkeypatch.setattr(settings, "MAX_REQUEST_BODY_BYTES", 1024)
    res_big = client.post(
        "/api/v1/scans/ocr",
        headers={**USER_1_HEADERS, "Content-Length": "5000000"},
        json={"manual_text": "hello"},
    )
    assert res_big.status_code == 413


def test_rate_limiting_enforced_with_retry_after(monkeypatch) -> None:
    """Exceeding RATE_LIMIT_OCR must trigger 429 Too Many Requests with Retry-After header."""
    settings = get_settings()
    monkeypatch.setattr(settings, "RATE_LIMIT_OCR", "2/minute")
    monkeypatch.setattr(settings, "RATE_LIMIT_ENABLED", True)

    for _ in range(2):
        ok_res = client.post(
            "/api/v1/scans/ocr",
            headers=USER_1_HEADERS,
            json={"manual_text": "Man Matters Hair Tonic"},
        )
        assert ok_res.status_code == 200

    blocked_res = client.post(
        "/api/v1/scans/ocr",
        headers=USER_1_HEADERS,
        json={"manual_text": "Man Matters Hair Tonic"},
    )
    assert blocked_res.status_code == 429
    assert "retry-after" in blocked_res.headers


# -----------------------------------------------------------------------------
# 4. Routine Log Idempotency (Duplicate Submission Prevention)
# -----------------------------------------------------------------------------
def test_routine_log_idempotency_same_day() -> None:
    """Submitting completion twice for the same routine & date must remain idempotent."""
    create_res = client.post(
        "/api/v1/routines",
        headers=USER_1_HEADERS,
        json={
            "title": "Idempotency Check Routine",
            "category": "evening",
            "scheduled_time": "21:00:00",
            "scheduled_days": [1, 2, 3, 4, 5, 6, 7],
            "items": [],
        },
    )
    assert create_res.status_code == 201
    routine_id = create_res.json()["id"]
    today_iso = date.today().isoformat()

    # Log twice for the same date
    for _ in range(2):
        log_res = client.post(
            "/api/v1/routines/logs",
            headers=USER_1_HEADERS,
            json={"routine_id": routine_id, "status": "completed", "logged_date": today_iso},
        )
        assert log_res.status_code == 200

    streak_res = client.get("/api/v1/streaks/summary", headers=USER_1_HEADERS)
    assert streak_res.status_code == 200
    assert streak_res.json()["current_streak"] == 1
    assert streak_res.json()["total_completions"] == 1

    client.delete(f"/api/v1/routines/{routine_id}", headers=USER_1_HEADERS)


# -----------------------------------------------------------------------------
# 5. Notification Safeguards (Timezone, Quiet Hours, Deduplication, Payload)
# -----------------------------------------------------------------------------
def test_notification_safeguards_quiet_hours_dedup_and_privacy() -> None:
    """Verify quiet hours across midnight, timezone safety, duplicate blocking, and payload sanitization."""
    # Quiet hours 22:00 -> 07:00
    assert is_within_quiet_hours(time(23, 30), time(22, 0), time(7, 0)) is True
    assert is_within_quiet_hours(time(6, 15), time(22, 0), time(7, 0)) is True
    assert is_within_quiet_hours(time(9, 0), time(22, 0), time(7, 0)) is False

    # Timezone resolution safe even without host tzdata
    ist = resolve_user_timezone("Asia/Kolkata")
    assert ist.utcoffset(datetime.now(timezone.utc)).total_seconds() == 5.5 * 3600

    # Quiet hours block
    allowed_night, reason_night = can_dispatch_daily_reminder(
        user_id="user-1",
        dispatch_key="morning_routine",
        tz_name="Asia/Kolkata",
        current_local_dt=datetime(2026, 11, 30, 23, 15),
    )
    assert allowed_night is False
    assert reason_night == "within_quiet_hours"

    # Valid daytime dispatch succeeds once, duplicate same-day dispatch is blocked
    allowed_1, reason_1 = can_dispatch_daily_reminder(
        user_id="user-1",
        dispatch_key="morning_routine",
        tz_name="Asia/Kolkata",
        current_local_dt=datetime(2026, 11, 30, 8, 30),
    )
    assert allowed_1 is True and reason_1 is None

    allowed_2, reason_2 = can_dispatch_daily_reminder(
        user_id="user-1",
        dispatch_key="morning_routine",
        tz_name="Asia/Kolkata",
        current_local_dt=datetime(2026, 11, 30, 8, 31),
    )
    assert allowed_2 is False and reason_2 == "duplicate_prevented"

    # Privacy-safe push payload strips restricted health/photo keys
    sanitized = sanitize_push_payload(
        {
            "routine_id": "abc",
            "diagnosis": "seborrheic dermatitis",
            "secure_url": "https://res.cloudinary.com/private/img.jpg",
            "stated_concerns": ["Hair fall"],
        }
    )
    assert sanitized == {"routine_id": "abc"}


# -----------------------------------------------------------------------------
# 6. Live Supabase Verification (Explicitly Distinguished from Mocked Tests)
# -----------------------------------------------------------------------------
def test_live_supabase_jwks_and_catalogue_connectivity() -> None:
    """
    LIVE INFRASTRUCTURE TEST (not mocked):
    Verifies active Supabase JWKS ES256 endpoint and remote PostgreSQL catalogue tables.
    """
    settings = get_settings()
    if not settings.SUPABASE_URL or not settings.SUPABASE_SERVICE_ROLE_KEY:
        pytest.skip("Live Supabase credentials not configured in environment.")

    # 1. Verify active Supabase JWKS returns ES256 signing key
    jwks_resp = httpx.get(
        f"{settings.SUPABASE_URL.rstrip('/')}/auth/v1/.well-known/jwks.json",
        timeout=5.0,
    )
    assert jwks_resp.status_code == 200
    keys = jwks_resp.json().get("keys", [])
    assert any(k.get("alg") == "ES256" for k in keys)

    # 2. Verify live PostgreSQL brands & products tables via service_role client
    sb = get_supabase_client()
    assert sb is not None
    brands = sb.table("brands").select("id,name").execute()
    products = sb.table("products").select("id,title").execute()
    assert len(brands.data) >= 3
    assert len(products.data) >= 6


def test_cors_allows_vercel_frontend_and_rejects_untrusted_origin() -> None:
    """CORS preflight must allow Mosaic Vercel production/preview origins and reject untrusted ones."""
    for allowed_origin in (
        "https://mosaic-mobile.vercel.app",
        "https://mosaic-mobile-git-master-anand.vercel.app",
    ):
        res = client.options(
            "/api/v1/routines",
            headers={
                "Origin": allowed_origin,
                "Access-Control-Request-Method": "POST",
                "Access-Control-Request-Headers": "Authorization, Content-Type",
            },
        )
        assert res.status_code == 200
        assert res.headers.get("access-control-allow-origin") == allowed_origin

    blocked = client.options(
        "/api/v1/routines",
        headers={
            "Origin": "https://evil-phishing-site.example.com",
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "Authorization, Content-Type",
        },
    )
    assert blocked.status_code == 400
