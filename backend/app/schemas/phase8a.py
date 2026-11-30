"""Pydantic schemas for Phase 8A: Universal AI Product Scanner."""

from datetime import datetime
from typing import Any, Dict, List, Literal, Optional
from uuid import UUID

from pydantic import BaseModel, Field

from app.schemas.phase2 import ProductDetailResponse

ScannerCategory = Literal["skincare", "haircare", "nutrition", "unknown"]
PanelType = Literal["front", "ingredients", "nutrition", "other"]
CompatibilityStatus = Literal[
    "good_match",
    "potential_match",
    "limited_information",
    "not_recommended",
    "unable_to_assess",
]
EvidenceLevel = Literal["well_established", "limited_or_emerging", "unavailable"]


# -----------------------------------------------------------------------------
# Step 1 & 2: Multi-Image OCR Extraction & Label Field Normalization
# -----------------------------------------------------------------------------
class ScannerImageInput(BaseModel):
    panel_type: PanelType = "front"
    image_base64: Optional[str] = None
    manual_panel_text: Optional[str] = None


class ScannerExtractRequest(BaseModel):
    images: List[ScannerImageInput] = Field(default_factory=list, max_length=6)
    manual_text: Optional[str] = Field(None, max_length=12000)


class ExtractedLabelFields(BaseModel):
    product_name: Optional[str] = None
    brand: Optional[str] = None
    product_category_hint: Optional[str] = None
    ingredient_list: List[str] = Field(default_factory=list)
    declared_concentrations: Dict[str, str] = Field(default_factory=dict)
    nutrition_facts: Dict[str, str] = Field(default_factory=dict)
    serving_size: Optional[str] = None
    allergen_declarations: List[str] = Field(default_factory=list)
    intended_age_range: Optional[str] = None
    usage_directions: Optional[str] = None
    warnings_and_precautions: List[str] = Field(default_factory=list)
    manufacturer_claims: List[str] = Field(default_factory=list)
    missing_fields: List[str] = Field(default_factory=list)


class PanelExtractionDetail(BaseModel):
    panel_type: PanelType
    extracted_text: str
    character_count: int


class ScannerExtractResponse(BaseModel):
    merged_ocr_text: str
    per_panel_texts: List[PanelExtractionDetail] = Field(default_factory=list)
    extraction_confidence: float = Field(..., ge=0.0, le=100.0)
    multi_product_mismatch_detected: bool = False
    mismatch_reason: Optional[str] = None
    extracted_fields: ExtractedLabelFields
    matched_catalogue_product: Optional[ProductDetailResponse] = None
    is_catalogue_verified: bool = False
    suggested_category: ScannerCategory = "unknown"
    suggested_subcategory: Optional[str] = None
    category_confidence: float = Field(..., ge=0.0, le=1.0)
    needs_category_confirmation: bool = True


# -----------------------------------------------------------------------------
# Step 3, 4 & 5: Analysis, Ingredient Knowledge & Evidence
# -----------------------------------------------------------------------------
class ScannerAnalyseRequest(BaseModel):
    ocr_text: str = Field(..., max_length=15000)
    corrected_text: Optional[str] = Field(None, max_length=15000)
    selected_category: ScannerCategory = "unknown"
    selected_subcategory: Optional[str] = Field(None, max_length=80)
    product_name_override: Optional[str] = Field(None, max_length=160)
    brand_override: Optional[str] = Field(None, max_length=120)
    image_count: int = Field(0, ge=0, le=10)
    guardian_confirmed: Optional[bool] = None


class ScannedIngredientAnalysis(BaseModel):
    name: str
    declared_concentration: Optional[str] = None
    what_is_it: str
    what_does_it_do: str
    why_it_matters_to_user: str
    precautions: Optional[str] = None
    evidence_level: EvidenceLevel = "unavailable"
    evidence_provenance: str
    evidence_url: Optional[str] = None


class ProductIdentificationSummary(BaseModel):
    product_name: str
    brand: str
    category: ScannerCategory
    subcategory: Optional[str] = None
    identification_confidence: float = Field(..., ge=0.0, le=1.0)
    is_mosaic_catalogue: bool = False
    catalogue_product_id: Optional[UUID] = None


class IntendedSuitabilitySummary(BaseModel):
    target_audience_or_type: str
    declared_age_suitability: Optional[str] = None
    manufacturer_claims: List[str] = Field(default_factory=list)
    independent_evidence_notes: List[str] = Field(default_factory=list)


class PotentialConcernsSummary(BaseModel):
    ingredient_avoidances: List[str] = Field(default_factory=list)
    allergens: List[str] = Field(default_factory=list)
    missing_information: List[str] = Field(default_factory=list)
    precautions: List[str] = Field(default_factory=list)


class ScannerCompatibilitySummary(BaseModel):
    status: CompatibilityStatus
    compatibility_score: Optional[int] = Field(None, ge=0, le=100)
    match_reasons: List[str] = Field(default_factory=list)
    preference_conflicts: List[str] = Field(default_factory=list)
    safety_warnings: List[str] = Field(default_factory=list)
    allergen_warnings: List[str] = Field(default_factory=list)
    missing_information: List[str] = Field(default_factory=list)
    evidence_confidence: Literal["high", "moderate", "low"] = "low"
    requires_professional_guidance: bool = False
    guardian_authorisation_required: bool = False
    age_suitability_status: Literal[
        "appropriate",
        "restricted_age",
        "unknown_age_suitability",
        "not_applicable",
    ] = "not_applicable"
    explanation: str


class ScannerAnalyseResponse(BaseModel):
    identification: ProductIdentificationSummary
    compatibility: ScannerCompatibilitySummary
    ingredient_breakdown: List[ScannedIngredientAnalysis] = Field(default_factory=list)
    intended_suitability: IntendedSuitabilitySummary
    potential_concerns: PotentialConcernsSummary
    mosi_final_explanation: str
    ocr_extracted_facts: ExtractedLabelFields
    ai_inferred_classifications: Dict[str, Any] = Field(default_factory=dict)
    unknown_information: List[str] = Field(default_factory=list)
    ai_model: str = "deterministic_label_parser"
    analysis_warnings: List[str] = Field(default_factory=list)


# -----------------------------------------------------------------------------
# Step 6: Scan History (Saved Reports)
# -----------------------------------------------------------------------------
class SaveScanRequest(BaseModel):
    extracted_ocr_text: str = Field(..., max_length=15000)
    corrected_user_text: Optional[str] = Field(None, max_length=15000)
    image_count: int = Field(0, ge=0, le=10)
    report: ScannerAnalyseResponse


class ScanHistoryItem(BaseModel):
    id: UUID
    user_id: UUID
    product_name: Optional[str] = None
    brand_name: Optional[str] = None
    category: ScannerCategory = "unknown"
    subcategory: Optional[str] = None
    extracted_ocr_text: str
    corrected_user_text: Optional[str] = None
    classification: Dict[str, Any] = Field(default_factory=dict)
    analysis_result: Dict[str, Any] = Field(default_factory=dict)
    evidence_references: List[Dict[str, Any]] = Field(default_factory=list)
    compatibility_result: Dict[str, Any] = Field(default_factory=dict)
    image_count: int = 0
    scan_timestamp: datetime


class ScanHistoryListResponse(BaseModel):
    items: List[ScanHistoryItem] = Field(default_factory=list)
    total: int
