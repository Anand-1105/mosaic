"""Pydantic schemas for Phase 3 AI and OCR endpoints."""

from typing import Any, Dict, List, Optional
from uuid import UUID

from pydantic import BaseModel, Field

from app.schemas.phase2 import ProductDetailResponse


class ChatMessage(BaseModel):
    role: str = Field(pattern="^(system|user|assistant)$")
    content: str = Field(min_length=1, max_length=4000)


class ChatRequest(BaseModel):
    messages: List[ChatMessage] = Field(min_length=1)
    brand_focus: Optional[List[str]] = None


class ChatResponse(BaseModel):
    role: str = "assistant"
    content: str
    model: str
    key_index_used: int
    referenced_products: List[str] = Field(default_factory=list)


class OcrScanRequest(BaseModel):
    image_base64: Optional[str] = None
    manual_text: Optional[str] = None


class OcrScanResponse(BaseModel):
    raw_text: str
    matched_product: Optional[ProductDetailResponse] = None
    confidence_score: float
    is_catalogue_verified: bool
    uncertainty_warning: Optional[str] = None
