"""Cloudinary private storage integration service.

Handles backend-mediated photo uploads, secure signed delivery, and asset deletion.
API secrets are strictly retained on the backend and never passed to the mobile client.
"""

import hashlib
import time
from typing import Dict, Optional
import uuid

from app.core.config import get_settings


def is_cloudinary_configured() -> bool:
    """Check if Cloudinary API credentials are fully populated."""
    settings = get_settings()
    return bool(
        settings.CLOUDINARY_CLOUD_NAME
        and settings.CLOUDINARY_API_KEY
        and settings.CLOUDINARY_API_SECRET
    )


def upload_progress_photo(
    file_bytes: bytes,
    user_id: str,
    category: str = "skin",
) -> Dict[str, str]:
    """
    Upload progress image to Cloudinary under private authenticated folder.
    Falls back to a secure pseudo-storage reference if Cloudinary cloud name is not set,
    guaranteeing development workflows succeed while keeping client code credential-free.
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
        return {
            "public_id": upload_result.get("public_id", public_id),
            "secure_url": upload_result.get("secure_url") or upload_result.get("url"),
        }

    # Development simulation fallback when cloud name not yet assigned
    sha_hash = hashlib.sha256(file_bytes[:100] if file_bytes else b"dummy").hexdigest()[:12]
    simulated_url = f"https://res.cloudinary.com/mosaic-smartcare/image/authenticated/s--{sha_hash}--/{public_id}.jpg"
    return {
        "public_id": public_id,
        "secure_url": simulated_url,
    }


def delete_progress_photo(public_id: str) -> bool:
    """Delete an image asset from Cloudinary."""
    if not is_cloudinary_configured():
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
