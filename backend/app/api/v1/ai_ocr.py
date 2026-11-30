"""FastAPI endpoints for Mosi AI Wellness Assistant and Label OCR Scanning."""

import base64
import logging

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status

from app.middleware.auth import get_current_user
from app.repositories.core import CoreDataRepository, get_repository
from app.schemas.phase2 import UserContext
from app.schemas.phase3 import (
    ChatRequest,
    ChatResponse,
    OcrScanRequest,
    OcrScanResponse,
)
from app.services.ai import GroqRAGService
from app.services.ocr import OcrService

logger = logging.getLogger(__name__)

router = APIRouter(tags=["ai_and_ocr"])

ALLOWED_OCR_MIMES = {"image/jpeg", "image/png", "image/webp"}
MAX_OCR_IMAGE_BYTES = 10 * 1024 * 1024  # 10 MB


@router.post("/ai/chat", response_model=ChatResponse, summary="Chat with Mosi AI Wellness Assistant")
async def chat_with_mosi(
    payload: ChatRequest,
    user: UserContext = Depends(get_current_user),
    repo: CoreDataRepository = Depends(get_repository),
) -> ChatResponse:
    ai_service = GroqRAGService(repo)
    user_profile = repo.get_or_create_profile(user)
    brands = payload.brand_focus or user_profile.selected_brands

    try:
        messages_dicts = [m.model_dump() for m in payload.messages]
        result = await ai_service.generate_response(messages_dicts, user_brands=brands)

        # Detect referenced products
        referenced = []
        lower_content = result["content"].lower()
        for p in repo.list_products():
            if p.title.lower() in lower_content or p.slug in lower_content:
                referenced.append(p.title)

        return ChatResponse(
            role="assistant",
            content=result["content"],
            model=result["model"],
            key_index_used=result["key_index_used"],
            referenced_products=referenced,
        )
    except Exception as exc:
        logger.error("Mosi AI chat error: %s", type(exc).__name__)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Mosi assistant is temporarily unavailable. Please try again shortly.",
        )


@router.post("/scans/ocr", response_model=OcrScanResponse, summary="Extract and analyze product label via OCR")
async def process_label_ocr(
    payload: OcrScanRequest,
    user: UserContext = Depends(get_current_user),
    repo: CoreDataRepository = Depends(get_repository),
) -> OcrScanResponse:
    ocr_service = OcrService(repo)

    text = ""
    if payload.image_base64:
        try:
            raw_b64 = payload.image_base64
            if "," in raw_b64:
                raw_b64 = raw_b64.split(",", 1)[1]
            if len(raw_b64) > MAX_OCR_IMAGE_BYTES * 2:
                raise HTTPException(
                    status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                    detail="Encoded label image exceeds maximum size.",
                )
            img_bytes = base64.b64decode(raw_b64)
            text = ocr_service.extract_text(img_bytes)
        except HTTPException:
            raise
        except Exception:
            text = ""
    elif payload.manual_text:
        text = payload.manual_text

    result = ocr_service.parse_label_and_match_catalogue(text)
    return OcrScanResponse(**result)


@router.post("/scans/upload", response_model=OcrScanResponse, summary="Multipart image upload for label OCR")
async def upload_label_image(
    file: UploadFile = File(...),
    user: UserContext = Depends(get_current_user),
    repo: CoreDataRepository = Depends(get_repository),
) -> OcrScanResponse:
    if file.content_type and file.content_type not in ALLOWED_OCR_MIMES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unsupported label image format. Must be JPEG, PNG, or WebP.",
        )
    contents = await file.read()
    if len(contents) > MAX_OCR_IMAGE_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="Label image exceeds 10MB limit.",
        )
    ocr_service = OcrService(repo)
    text = ocr_service.extract_text(contents)
    result = ocr_service.parse_label_and_match_catalogue(text)
    return OcrScanResponse(**result)
