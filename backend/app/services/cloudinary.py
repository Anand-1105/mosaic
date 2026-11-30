"""Cloudinary private storage integration service.

Handles backend-mediated photo uploads, time-limited signed URL generation, and asset deletion.
API secrets are strictly retained on the backend and never passed to the mobile client.
"""

import hashlib
import time
from typing import Dict, Optional
import uuid

from app.core.config import get_settings


def is_cloudinary_configured() -> bool:
    """Check if real Cloudinary cloud name and API credentials are populated."""
    settings = get_settings()
    return bool(
        settings.CLOUDINARY_CLOUD_NAME
        and settings.CLOUDINARY_API_KEY
        and settings.CLOUDINARY_API_SECRET
        and settings.CLOUDINARY_API_KEY != settings.SUPABASE_JWT_SECRET
    )


def generate_signed_progress_url(public_id: str, expires_in_seconds: int = 900) -> Optional[str]:
    """Generate a short-lived signed delivery URL for a private authenticated progress photo."""
    if not is_cloudinary_configured() or not public_id:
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
) -> Dict[str, str]:
    """
    Upload progress image to Cloudinary under private authenticated folder.
    Falls back to a deterministic pseudo-storage reference ONLY in non-production
    when real Cloudinary cloud credentials are not yet assigned.
    """
    settings = get_settings()
    unique_id = str(uuid.uuid4())
    public_id = f"mosaic_progress/{user_id}/{category}_{unique_id}"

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

    if settings.is_production:
        raise RuntimeError("Cloudinary private storage is not configured for production.")

    # Local development storage fallback: persist file locally and serve through FastAPI
    import os
    from pathlib import Path

    local_dir = Path("uploads/progress_photos") / user_id
    local_dir.mkdir(parents=True, exist_ok=True)
    file_path = local_dir / f"{category}_{unique_id}.jpg"
    with open(file_path, "wb") as f:
        f.write(file_bytes)

    # Route through the local backend media endpoint
    local_url = f"{settings.API_V1_PREFIX}/gallery/media/{user_id}/{category}_{unique_id}.jpg"
    return {
        "public_id": public_id,
        "secure_url": local_url,
    }


def delete_progress_photo(public_id: str) -> bool:
    """Delete an image asset from Cloudinary or local disk in development."""
    if not is_cloudinary_configured():
        # In development fallback, delete local file if it exists
        try:
            from pathlib import Path
            # public_id format: mosaic_progress/{user_id}/{filename}
            parts = public_id.split("/")
            if len(parts) >= 3:
                user_id = parts[1]
                filename = f"{parts[2]}.jpg"
                local_path = Path("uploads/progress_photos") / user_id / filename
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
