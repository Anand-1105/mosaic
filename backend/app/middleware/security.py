"""Security middleware: rate limiting, request payload caps, and defensive HTTP headers."""

from collections import defaultdict, deque
import threading
import time
from typing import Deque, Dict, Tuple

from fastapi import Request, Response
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware

from app.core.config import get_settings


def _parse_rate_limit(spec: str) -> Tuple[int, float]:
    """Parse '20/minute' style rate limit strings into (max_requests, window_seconds)."""
    try:
        count_str, unit = spec.strip().lower().split("/")
        count = max(1, int(count_str))
        if "sec" in unit:
            return count, 1.0
        if "hour" in unit:
            return count, 3600.0
        return count, 60.0
    except Exception:
        return 60, 60.0


class SlidingWindowRateLimiter:
    """Thread-safe sliding window rate limiter keyed by (bucket_name, client_key)."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._buckets: Dict[Tuple[str, str], Deque[float]] = defaultdict(deque)

    def reset(self) -> None:
        with self._lock:
            self._buckets.clear()

    def check(self, bucket: str, client_key: str, max_requests: int, window_seconds: float) -> Tuple[bool, int, int]:
        """Return (allowed, remaining, retry_after_seconds)."""
        now = time.monotonic()
        cutoff = now - window_seconds
        key = (bucket, client_key)

        with self._lock:
            q = self._buckets[key]
            while q and q[0] <= cutoff:
                q.popleft()

            if len(q) >= max_requests:
                retry_after = max(1, int(window_seconds - (now - q[0])) + 1)
                return False, 0, retry_after

            q.append(now)
            remaining = max(0, max_requests - len(q))
            return True, remaining, 0


_rate_limiter = SlidingWindowRateLimiter()


def reset_rate_limiter() -> None:
    """Reset in-memory rate-limit counters (intended for test isolation)."""
    _rate_limiter.reset()


def _extract_client_key(request: Request) -> str:
    """Identify caller by bearer token fingerprint or remote IP for rate limiting."""
    auth_header = request.headers.get("authorization", "")
    if auth_header.startswith("Bearer ") and len(auth_header) > 16:
        # Hashless slice suffix avoids storing whole JWT in memory keys
        token_part = auth_header[7:]
        return f"tok:{token_part[-16:]}"
    client_host = request.client.host if request.client else "unknown"
    return f"ip:{client_host}"


class RateLimitMiddleware(BaseHTTPMiddleware):
    """Apply configurable per-bucket sliding-window rate limits to sensitive API endpoints."""

    async def dispatch(self, request: Request, call_next) -> Response:
        settings = get_settings()
        path = request.url.path

        if not settings.RATE_LIMIT_ENABLED or path.endswith("/health") or path == "/":
            return await call_next(request)

        # Select appropriate limit bucket
        if "/ai/" in path or "/intelligence/chat" in path or "/scanner/analyse" in path or "/scanner/reanalyse" in path:
            bucket = "ai"
            max_req, window_s = _parse_rate_limit(settings.RATE_LIMIT_AI)
        elif "/scans/" in path or "/scanner/extract" in path or "/gallery/upload" in path:
            bucket = "ocr_upload"
            max_req, window_s = _parse_rate_limit(settings.RATE_LIMIT_OCR)
        else:
            bucket = "default"
            max_req, window_s = _parse_rate_limit(settings.RATE_LIMIT_DEFAULT)

        client_key = _extract_client_key(request)
        allowed, remaining, retry_after = _rate_limiter.check(bucket, client_key, max_req, window_s)

        if not allowed:
            return JSONResponse(
                status_code=429,
                content={
                    "detail": "Too many requests. Please slow down and try again shortly.",
                    "retry_after_seconds": retry_after,
                },
                headers={
                    "Retry-After": str(retry_after),
                    "X-RateLimit-Limit": str(max_req),
                    "X-RateLimit-Remaining": "0",
                },
            )

        response: Response = await call_next(request)
        response.headers["X-RateLimit-Limit"] = str(max_req)
        response.headers["X-RateLimit-Remaining"] = str(remaining)
        return response


class PayloadSizeLimitMiddleware(BaseHTTPMiddleware):
    """Reject oversized HTTP request bodies before loading into memory."""

    async def dispatch(self, request: Request, call_next) -> Response:
        settings = get_settings()
        max_bytes = settings.MAX_REQUEST_BODY_BYTES

        content_length = request.headers.get("content-length")
        if content_length:
            try:
                if int(content_length) > max_bytes:
                    return JSONResponse(
                        status_code=413,
                        content={"detail": f"Request payload exceeds maximum limit of {max_bytes // (1024 * 1024)}MB."},
                    )
            except ValueError:
                pass

        return await call_next(request)


class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    """Attach standard defensive HTTP security headers on every response."""

    async def dispatch(self, request: Request, call_next) -> Response:
        response: Response = await call_next(request)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "no-referrer"
        if request.url.path.startswith("/api/"):
            response.headers["Cache-Control"] = "no-store"
        return response
