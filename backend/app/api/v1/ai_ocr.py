"""FastAPI endpoints for Mosi AI Wellness Assistant and Label OCR Scanning."""

import base64
from typing import Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status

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

router = APIRouter(tags=["ai_and_ocr"])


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
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Mosi assistant error: {str(exc)}",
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
            # Strip data URI prefix if present
            raw_b64 = payload.image_base64
            if "," in raw_b64:
                raw_b64 = raw_b64.split(",")[1]
            img_bytes = base64.b64decode(raw_b64)
            text = ocr_service.extract_text(img_bytes)
        except Exception as exc:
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
    ocr_service = OcrService(repo)
    contents = await file.read()
    text = ocr_service.extract_text(contents)
    result = ocr_service.parse_label_and_match_catalogue(text)
    return OcrScanResponse(**result)
