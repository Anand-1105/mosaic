"""Private progress photo storage service (Cloudinary primary, Supabase Storage fallback).

Handles backend-mediated photo uploads, time-limited signed URL generation, and asset deletion.
API secrets are strictly retained on the backend and never passed to the mobile client.
"""

import logging
import time
from typing import Dict, Optional, Tuple
import uuid

from app.core.config import get_settings
from app.integrations.supabase import get_supabase_client

logger = logging.getLogger(__name__)

SUPABASE_PROGRESS_BUCKET = "mosaic-progress-photos"
SUPABASE_PREFIX = "supabase_storage/"


def detect_image_format(file_bytes: bytes) -> Optional[Tuple[str, str]]:
    """Detect (mime_type, extension) from image magic bytes for JPEG, PNG, or WebP."""
    if file_bytes.startswith(b"\x89PNG\r\n\x1a\n"):
        return ("image/png", "png")
    if file_bytes.startswith(b"RIFF") and b"WEBP" in file_bytes[:16]:
        return ("image/webp", "webp")
    if file_bytes.startswith(b"\xff\xd8\xff"):
        return ("image/jpeg", "jpg")
    return None


def is_cloudinary_configured() -> bool:
    """Check if real Cloudinary cloud name and API credentials are populated."""
    settings = get_settings()
    return bool(
        settings.CLOUDINARY_CLOUD_NAME
        and settings.CLOUDINARY_API_KEY
        and settings.CLOUDINARY_API_SECRET
        and settings.CLOUDINARY_API_KEY != settings.SUPABASE_JWT_SECRET
    )


def _ensure_supabase_bucket() -> None:
    """Ensure private Supabase Storage bucket exists for progress photos."""
    client = get_supabase_client()
    if not client:
        return
    try:
        buckets = client.storage.list_buckets() or []
        if any(getattr(b, "id", None) == SUPABASE_PROGRESS_BUCKET or getattr(b, "name", None) == SUPABASE_PROGRESS_BUCKET for b in buckets):
            return
        client.storage.create_bucket(SUPABASE_PROGRESS_BUCKET, options={"public": False})
    except Exception as exc:
        # Ignore already-exists race conditions; upload will surface real errors.
        logger.debug("Supabase storage bucket check/create note: %s", exc)


def generate_signed_progress_url(public_id: str, expires_in_seconds: int = 900) -> Optional[str]:
    """Generate a short-lived signed delivery URL for a private authenticated progress photo."""
    if not public_id:
        return None

    if public_id.startswith(SUPABASE_PREFIX):
        client = get_supabase_client()
        if not client:
            return None
        object_path = public_id[len(SUPABASE_PREFIX):]
        try:
            signed = client.storage.from_(SUPABASE_PROGRESS_BUCKET).create_signed_url(
                object_path, expires_in_seconds
            )
            if isinstance(signed, dict):
                return signed.get("signedURL") or signed.get("signedUrl")
        except Exception as exc:
            logger.warning("Failed to sign Supabase storage URL: %s", exc)
        return None

    if not is_cloudinary_configured():
        return None

    import cloudinary
    import cloudinary.utils

    settings = get_settings()
    cloudinary.config(
        cloud_name=settings.CLOUDINARY_CLOUD_NAME,
        api_key=settings.CLOUDINARY_API_KEY,
        api_secret=settings.CLOUDINARY_API_SECRET,
        secure=True,
    )

    url, _ = cloudinary.utils.cloudinary_url(
        public_id,
        type="authenticated",
        sign_url=True,
        secure=True,
        expires_at=int(time.time()) + expires_in_seconds,
    )
    return url


def upload_progress_photo(
    file_bytes: bytes,
    user_id: str,
    category: str = "skin",
    content_type: Optional[str] = None,
) -> Dict[str, str]:
    """
    Upload progress image to private cloud storage (Cloudinary when configured,
    or Supabase private Storage in production when Cloudinary isn't configured),
    falling back to local disk in development/testing.
    """
    settings = get_settings()
    unique_id = str(uuid.uuid4())
    public_id = f"mosaic_progress/{user_id}/{category}_{unique_id}"
    detected = detect_image_format(file_bytes)
    mime_type, ext = detected if detected else (content_type or "image/jpeg", "jpg")
    if ext == "jpeg":
        ext = "jpg"

    if is_cloudinary_configured():
        import cloudinary
        import cloudinary.uploader

        cloudinary.config(
            cloud_name=settings.CLOUDINARY_CLOUD_NAME,
            api_key=settings.CLOUDINARY_API_KEY,
            api_secret=settings.CLOUDINARY_API_SECRET,
            secure=True,
        )

        upload_result = cloudinary.uploader.upload(
            file_bytes,
            public_id=public_id,
            type="authenticated",  # Private authenticated delivery
            overwrite=True,
            resource_type="image",
        )
        resolved_public_id = upload_result.get("public_id", public_id)
        signed_url = generate_signed_progress_url(resolved_public_id) or upload_result.get("secure_url")
        return {
            "public_id": resolved_public_id,
            "secure_url": signed_url or "",
        }

    # In production without Cloudinary credentials, persist in Supabase Private Storage
    supabase_client = get_supabase_client()
    if settings.is_production and supabase_client:
        object_path = f"{user_id}/{category}_{unique_id}.{ext}"
        try:
            _ensure_supabase_bucket()
            supabase_client.storage.from_(SUPABASE_PROGRESS_BUCKET).upload(
                path=object_path,
                file=file_bytes,
                file_options={"content-type": mime_type, "upsert": "true"},
            )
            ref_id = f"{SUPABASE_PREFIX}{object_path}"
            signed_url = generate_signed_progress_url(ref_id) or ""
            if signed_url:
                return {
                    "public_id": ref_id,
                    "secure_url": signed_url,
                }
        except Exception as exc:
            logger.error("Supabase private storage upload failed: %s", exc)

    # Local disk fallback (development/test or last-resort if cloud storage unavailable)
    from pathlib import Path

    local_dir = Path("uploads/progress_photos") / user_id
    local_dir.mkdir(parents=True, exist_ok=True)
    file_path = local_dir / f"{category}_{unique_id}.{ext}"
    with open(file_path, "wb") as f:
        f.write(file_bytes)

    local_url = f"{settings.API_V1_PREFIX}/gallery/media/{user_id}/{category}_{unique_id}.{ext}"
    return {
        "public_id": public_id,
        "secure_url": local_url,
    }


def delete_progress_photo(public_id: str) -> bool:
    """Delete an image asset from Cloudinary, Supabase Storage, or local disk."""
    if public_id.startswith(SUPABASE_PREFIX):
        client = get_supabase_client()
        if not client:
            return False
        object_path = public_id[len(SUPABASE_PREFIX):]
        try:
            client.storage.from_(SUPABASE_PROGRESS_BUCKET).remove([object_path])
            return True
        except Exception as exc:
            logger.warning("Failed to delete Supabase storage photo: %s", exc)
            return False

    if not is_cloudinary_configured():
        try:
            from pathlib import Path

            parts = public_id.split("/")
            if len(parts) >= 3:
                user_id = parts[1]
                stem = parts[2]
                for candidate_name in (stem, f"{stem}.jpg", f"{stem}.png", f"{stem}.webp"):
                    local_path = Path("uploads/progress_photos") / user_id / candidate_name
                    if local_path.is_file():
                        local_path.unlink()
        except Exception:
            pass
        return True

    try:
        import cloudinary
        import cloudinary.uploader

        settings = get_settings()
        cloudinary.config(
            cloud_name=settings.CLOUDINARY_CLOUD_NAME,
            api_key=settings.CLOUDINARY_API_KEY,
            api_secret=settings.CLOUDINARY_API_SECRET,
            secure=True,
        )

        res = cloudinary.uploader.destroy(public_id, type="authenticated", resource_type="image")
        return res.get("result") in ("ok", "not found")
    except Exception:
        return False
