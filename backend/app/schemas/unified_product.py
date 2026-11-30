"""Unified Product Intelligence Schemas for Mosaic SmartCare (Phase 8B).

Provides a single standardized representation for products whether originating from:
1. Verified Mosaic Catalogue (Supabase database: Man Matters, Be Bodywise, Little Joys)
2. Scanned External Products (Tesseract OCR + GroqCloud structured extraction)

Preserves strict data provenance:
- Verified catalogue facts are strictly distinguished from OCR/AI-extracted claims.
- Unverified OCR/AI outputs are NEVER promoted into verified catalogue records.
"""

from datetime import datetime
from typing import Any, Dict, List, Literal, Optional
from uuid import UUID

from pydantic import BaseModel, Field

ProductOrigin = Literal["catalogue", "scanned_external", "custom_user_entry"]
VerificationLevel = Literal[
    "verified_catalogue",        # Grounded in official Mosaic database + manufacturer specs
    "ocr_ai_extracted",          # Extracted from label OCR + structured AI, unverified
    "user_provided",             # Manually entered by user
]
UnifiedCategory = Literal["skincare", "haircare", "nutrition", "unknown"]
EvidenceLevel = Literal["well_established", "limited_or_emerging", "unavailable"]


class UnifiedIngredient(BaseModel):
    """Standardized representation of an active or functional ingredient."""

    name: str
    concentration: Optional[str] = None
    is_key_active: bool = False
    purpose: Optional[str] = None
    what_is_it: Optional[str] = None
    what_does_it_do: Optional[str] = None
    why_it_matters_to_user: Optional[str] = None
    precautions: Optional[str] = None
    evidence_level: EvidenceLevel = "unavailable"
    evidence_provenance: str = "Unspecified"
    evidence_url: Optional[str] = None
    is_verified_fact: bool = False


class UnifiedEvidenceSource(BaseModel):
    """Citation or evidence reference."""

    title: str
    source_type: str  # clinical_study, internal_monograph, pubmed, label_claim
    publication_year: Optional[int] = None
    external_url: Optional[str] = None
    summary: Optional[str] = None
    is_peer_reviewed: bool = False


class UnifiedProductSafety(BaseModel):
    """Safety, age suitability, and contraindication metadata."""

    is_pediatric: bool = False
    intended_age_range: Optional[str] = None
    guardian_required: bool = False
    allergens: List[str] = Field(default_factory=list)
    precautions_and_warnings: List[str] = Field(default_factory=list)
    pregnancy_nursing_caution: bool = False
    requires_professional_guidance: bool = False


class UnifiedProduct(BaseModel):
    """Universal internal representation connecting catalogue, scanned products, routines, and Mosi."""

    id: Optional[UUID] = None
    product_name: str
    brand_name: str
    origin: ProductOrigin
    verification_level: VerificationLevel
    category: UnifiedCategory
    subcategory: Optional[str] = None
    subtitle: Optional[str] = None
    description: Optional[str] = None
    image_url: Optional[str] = None

    # Formulation & Ingredients
    ingredients: List[UnifiedIngredient] = Field(default_factory=list)
    unparsed_ingredients: List[str] = Field(default_factory=list)

    # Usage & Administration
    dosage_guide: Optional[str] = None
    usage_instructions: Optional[str] = None

    # Safety & Audience
    safety: UnifiedProductSafety = Field(default_factory=UnifiedProductSafety)

    # Evidence & Claims
    evidence_sources: List[UnifiedEvidenceSource] = Field(default_factory=list)
    manufacturer_claims: List[str] = Field(default_factory=list)

    # Provenance tracking (NEVER promote OCR to verified catalogue)
    source_record_id: Optional[UUID] = None
    confidence_score: float = Field(1.0, ge=0.0, le=1.0)
    created_at: Optional[datetime] = None
    raw_extracted_text: Optional[str] = None

    def get_active_ingredient_names(self) -> List[str]:
        """Return lowercased names of all active or key ingredients."""
        return [ing.name.strip().lower() for ing in self.ingredients if ing.is_key_active or ing.concentration]

    def has_ingredient(self, ingredient_name: str) -> bool:
        """Check if product contains an ingredient (case-insensitive substring match)."""
        target = ingredient_name.strip().lower()
        for ing in self.ingredients:
            if target in ing.name.lower():
                return True
        for unparsed in self.unparsed_ingredients:
            if target in unparsed.lower():
                return True
        return False
