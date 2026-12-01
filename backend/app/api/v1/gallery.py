"""Gallery API endpoints for private progress photo upload, retrieval, and deletion."""

from pathlib import Path
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from fastapi.responses import FileResponse

from app.middleware.auth import get_current_user
from app.repositories.phase4 import get_phase4_repository
from app.schemas.phase2 import UserContext
from app.schemas.phase4 import ProgressPhotoListResponse, ProgressPhotoResponse
from app.services.cloudinary import delete_progress_photo, detect_image_format, upload_progress_photo

router = APIRouter(prefix="/gallery", tags=["Progress Gallery"])

ALLOWED_EXTENSIONS = {"image/jpeg", "image/png", "image/webp"}
MAX_IMAGE_SIZE = 10 * 1024 * 1024  # 10 MB


@router.get("", response_model=ProgressPhotoListResponse)
async def list_progress_photos(
    category: Optional[str] = None,
    user: UserContext = Depends(get_current_user),
):
    """Retrieve chronological list of authenticated user's private progress photos."""
    repo = get_phase4_repository()
    return repo.list_photos(user=user, category=category)


@router.post("/upload", response_model=ProgressPhotoResponse, status_code=status.HTTP_201_CREATED)
async def upload_photo(
    file: UploadFile = File(...),
    category: str = Form("skin"),
    caption: Optional[str] = Form(None),
    notes: Optional[str] = Form(None),
    user: UserContext = Depends(get_current_user),
):
    """
    Secure backend-mediated upload of user progress photo.
    Validates MIME type, limits file size, retains API credentials on backend,
    and returns authenticated private photo metadata.
    """
    file_bytes = await file.read()
    if len(file_bytes) > MAX_IMAGE_SIZE:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="File exceeds maximum allowed size of 10MB.",
        )

    effective_content_type = file.content_type
    if effective_content_type not in ALLOWED_EXTENSIONS:
        detected = detect_image_format(file_bytes)
        if detected:
            effective_content_type = detected[0]
        else:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Unsupported image type '{file.content_type}'. Must be JPEG, PNG, or WebP.",
            )

    # Secure upload through Cloudinary / Supabase private storage service
    upload_result = upload_progress_photo(
        file_bytes=file_bytes,
        user_id=str(user.user_id),
        category=category,
        content_type=effective_content_type,
    )

    repo = get_phase4_repository()
    return repo.create_photo(
        user=user,
        public_id=upload_result["public_id"],
        secure_url=upload_result["secure_url"],
        caption=caption,
        category=category,
        notes=notes,
    )


@router.delete("/{photo_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_photo(
    photo_id: UUID,
    user: UserContext = Depends(get_current_user),
):
    """
    Delete progress photo from both Cloudinary storage and Supabase database.
    Strictly verifies ownership before deletion.
    """
    repo = get_phase4_repository()
    photo = repo.get_photo(photo_id, user)
    if not photo:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Progress photo not found or does not belong to you.",
        )

    # Delete asset from Cloudinary
    delete_progress_photo(photo.cloudinary_public_id)

    # Delete record from database
    deleted = repo.delete_photo(photo_id, user)
    if not deleted:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to remove photo record from database.",
        )
    return None


@router.get("/media/{user_id}/{filename}")
async def serve_local_progress_photo(
    user_id: str,
    filename: str,
):
    """
    Serve locally persisted progress photos in development mode.
    Secures against path traversal attacks.
    """
    safe_user = Path(user_id).name
    safe_file = Path(filename).name
    target_path = Path("uploads/progress_photos") / safe_user / safe_file

    if not target_path.is_file():
        raise HTTPException(status_code=404, detail="Photo not found")

    mime = "image/jpeg"
    try:
        with open(target_path, "rb") as f:
            header = f.read(16)
        if header.startswith(b"\x89PNG\r\n\x1a\n"):
            mime = "image/png"
        elif header.startswith(b"RIFF") and b"WEBP" in header:
            mime = "image/webp"
        elif header.startswith(b"\xff\xd8\xff"):
            mime = "image/jpeg"
        elif safe_file.endswith(".png"):
            mime = "image/png"
        elif safe_file.endswith(".webp"):
            mime = "image/webp"
    except Exception:
        pass

    return FileResponse(target_path, media_type=mime)
