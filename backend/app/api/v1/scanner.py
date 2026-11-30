"""Phase 8A FastAPI endpoints for Universal AI Product Scanner & Scan History."""

import base64
import logging
from typing import List, Tuple
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.middleware.auth import get_current_user
from app.repositories.core import CoreDataRepository, get_repository
from app.repositories.phase8a import ScanHistoryRepository, get_scan_history_repository
from app.schemas.phase2 import UserContext
from app.schemas.phase8a import (
    PanelExtractionDetail,
    SaveScanRequest,
    ScanHistoryItem,
    ScanHistoryListResponse,
    ScannerAnalyseRequest,
    ScannerAnalyseResponse,
    ScannerExtractRequest,
    ScannerExtractResponse,
)
from app.services.ocr import OcrService
from app.services.universal_scanner import run_universal_analysis

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/scanner", tags=["Phase 8A Universal AI Product Scanner"])

MAX_PANEL_B64_CHARS = 14 * 1024 * 1024  # ~10MB binary decoded


@router.post("/extract", response_model=ScannerExtractResponse, summary="Multi-image OCR extraction & field review")
async def extract_product_labels(
    payload: ScannerExtractRequest,
    user: UserContext = Depends(get_current_user),
    core_repo: CoreDataRepository = Depends(get_repository),
) -> ScannerExtractResponse:
    """
    Extract and normalize label text across one or more product photographs (front, ingredients,
    nutrition facts) or user-supplied label text. Detects multi-product mismatches and extracts
    fields strictly without inventing missing values.
    """
    ocr_service = OcrService(core_repo)
    per_panel_details: List[PanelExtractionDetail] = []
    panel_tuples: List[Tuple[str, str]] = []
    merged_segments: List[str] = []

    for img_input in payload.images:
        extracted = ""
        if img_input.manual_panel_text:
            extracted = ocr_service.normalize_label_text(img_input.manual_panel_text)
        elif img_input.image_base64:
            raw_b64 = img_input.image_base64
            if "," in raw_b64:
                raw_b64 = raw_b64.split(",", 1)[1]
            if len(raw_b64) > MAX_PANEL_B64_CHARS:
                raise HTTPException(
                    status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                    detail="Encoded label panel image exceeds maximum allowed size.",
                )
            try:
                img_bytes = base64.b64decode(raw_b64)
                extracted = ocr_service.extract_text(img_bytes)
            except Exception:
                extracted = ""

        if extracted:
            per_panel_details.append(
                PanelExtractionDetail(
                    panel_type=img_input.panel_type,
                    extracted_text=extracted,
                    character_count=len(extracted),
                )
            )
            panel_tuples.append((img_input.panel_type, extracted))
            merged_segments.append(f"[{img_input.panel_type.upper()} PANEL]\n{extracted}")

    if payload.manual_text:
        clean_manual = ocr_service.normalize_label_text(payload.manual_text)
        if clean_manual:
            merged_segments.append(clean_manual)
            if not panel_tuples:
                panel_tuples.append(("front", clean_manual))

    merged_text = "\n\n".join(merged_segments).strip()
    mismatch_detected, mismatch_reason = ocr_service.detect_multi_panel_mismatch(panel_tuples)
    fields = ocr_service.extract_structured_label_fields(merged_text)
    cat_match = ocr_service.parse_label_and_match_catalogue(merged_text) if merged_text else {
        "matched_product": None,
        "confidence_score": 0.0,
        "is_catalogue_verified": False,
    }
    suggested_cat, suggested_subcat, cat_conf = ocr_service.suggest_category_from_text(merged_text, fields)

    # Extraction confidence based on density of readable fields rather than catalogue match alone
    field_completeness = 0.0
    if merged_text:
        field_completeness += 25.0
    if fields.product_name:
        field_completeness += 20.0
    if fields.brand:
        field_completeness += 15.0
    if fields.ingredient_list:
        field_completeness += 25.0
    if fields.usage_directions or fields.nutrition_facts:
        field_completeness += 15.0
    extraction_confidence = min(98.0, max(field_completeness, float(cat_match["confidence_score"])))

    return ScannerExtractResponse(
        merged_ocr_text=merged_text,
        per_panel_texts=per_panel_details,
        extraction_confidence=extraction_confidence,
        multi_product_mismatch_detected=mismatch_detected,
        mismatch_reason=mismatch_reason,
        extracted_fields=fields,
        matched_catalogue_product=cat_match["matched_product"],
        is_catalogue_verified=bool(cat_match["is_catalogue_verified"]),
        suggested_category=suggested_cat,
        suggested_subcategory=suggested_subcat,
        category_confidence=round(cat_conf, 2),
        needs_category_confirmation=(cat_conf < 0.7 or suggested_cat == "unknown"),
    )


@router.post("/analyse", response_model=ScannerAnalyseResponse, summary="Analyze product label with Mosi & GroqCloud")
async def analyse_scanned_product(
    payload: ScannerAnalyseRequest,
    user: UserContext = Depends(get_current_user),
) -> ScannerAnalyseResponse:
    """
    Interpret OCR/edited text via GroqCloud structured output, retrieve verified ingredient
    evidence, apply child/nutrition safeguards, and compute deterministic user compatibility.
    """
    try:
        return await run_universal_analysis(user=user, req=payload)
    except Exception as exc:
        logger.error("Scanner analysis failed: %s", type(exc).__name__)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Product analysis could not be completed right now. Your text is preserved; please retry.",
        )


@router.post("/reanalyse", response_model=ScannerAnalyseResponse, summary="Re-analyze corrected label text or category")
async def reanalyse_scanned_product(
    payload: ScannerAnalyseRequest,
    user: UserContext = Depends(get_current_user),
) -> ScannerAnalyseResponse:
    """Re-run structured analysis after the user edits extracted OCR text or confirms product category."""
    try:
        return await run_universal_analysis(user=user, req=payload)
    except Exception as exc:
        logger.error("Scanner re-analysis failed: %s", type(exc).__name__)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Product re-analysis failed. Please retry shortly.",
        )


@router.post("/history", response_model=ScanHistoryItem, status_code=status.HTTP_201_CREATED, summary="Save analysed product scan")
async def save_scan_report(
    payload: SaveScanRequest,
    user: UserContext = Depends(get_current_user),
    repo: ScanHistoryRepository = Depends(get_scan_history_repository),
) -> ScanHistoryItem:
    """Persist an analysed product scan report strictly under the authenticated user's ownership."""
    return repo.save_scan(user=user, payload=payload)


@router.get("/history", response_model=ScanHistoryListResponse, summary="List saved scan history for current user")
async def list_scan_history(
    limit: int = Query(30, ge=1, le=100),
    user: UserContext = Depends(get_current_user),
    repo: ScanHistoryRepository = Depends(get_scan_history_repository),
) -> ScanHistoryListResponse:
    return repo.list_scans(user=user, limit=limit)


@router.delete("/history/{scan_id}", status_code=status.HTTP_204_NO_CONTENT, summary="Delete saved scan record")
async def delete_scan_history_item(
    scan_id: UUID,
    user: UserContext = Depends(get_current_user),
    repo: ScanHistoryRepository = Depends(get_scan_history_repository),
) -> None:
    deleted = repo.delete_scan(scan_id=scan_id, user=user)
    if not deleted:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Scan record not found or not owned by the authenticated user.",
        )
