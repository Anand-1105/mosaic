"""Unified Product Intelligence Service (Phase 8B).

Provides bidirectional conversion and enrichment for:
- Catalogue products (ProductDetailResponse) -> UnifiedProduct
- Universal Scanner reports (ScannerAnalyseResponse) -> UnifiedProduct
- Scan history records (ScanHistoryItem) -> UnifiedProduct

Enforces:
- Strict preservation of data provenance.
- Clear distinction between verified catalogue data and OCR/AI extracted claims.
- Non-promotion guardrail: scanned products NEVER modify catalogue tables.
"""

from typing import Any, Dict, List, Optional
from uuid import UUID

from app.schemas.phase2 import ProductDetailResponse, ProductIngredientResponse, ProductSourceResponse
from app.schemas.phase8a import (
    ScanHistoryItem,
    ScannedIngredientAnalysis,
    ScannerAnalyseResponse,
)
from app.schemas.unified_product import (
    UnifiedCategory,
    UnifiedEvidenceSource,
    UnifiedIngredient,
    UnifiedProduct,
    UnifiedProductSafety,
)
from app.services.compatibility import VERIFIED_INGREDIENT_KNOWLEDGE


def from_catalogue_product(prod: ProductDetailResponse) -> UnifiedProduct:
    """Convert an official Mosaic catalogue product into a UnifiedProduct with verified provenance."""
    ingredients: List[UnifiedIngredient] = []
    category_lower = (prod.category or "unknown").lower()
    norm_category: UnifiedCategory = "unknown"
    if "skin" in category_lower:
        norm_category = "skincare"
    elif "hair" in category_lower:
        norm_category = "haircare"
    elif "nutrition" in category_lower:
        norm_category = "nutrition"

    is_pediatric = "little joys" in (prod.brand_name or "").lower() or "child" in (prod.title or "").lower()

    for ing in prod.ingredients:
        # Cross-reference with verified ingredient dossier if available
        ing_key = ing.name.strip().lower()
        dossier = VERIFIED_INGREDIENT_KNOWLEDGE.get(ing_key, {})
        # Check if concentration is present in title or dossier
        concentration = getattr(ing, "concentration", None) or dossier.get("concentration")

        ingredients.append(
            UnifiedIngredient(
                name=ing.name,
                concentration=concentration,
                is_key_active=ing.is_key_active,
                purpose=ing.purpose,
                what_is_it=dossier.get("what_is_it", ing.purpose),
                what_does_it_do=dossier.get("what_it_does", ing.purpose),
                why_it_matters_to_user=f"Verified component in {prod.title}",
                precautions=dossier.get("precautions"),
                evidence_level="well_established" if prod.sources else "limited_or_emerging",
                evidence_provenance="Mosaic Verified Product Dossier",
                evidence_url=prod.sources[0].external_url if prod.sources else None,
                is_verified_fact=True,
            )
        )

    evidence_sources: List[UnifiedEvidenceSource] = [
        UnifiedEvidenceSource(
            title=src.title,
            source_type=src.source_type,
            publication_year=getattr(src, "publication_year", None),
            external_url=src.external_url,
            summary=src.summary,
            is_peer_reviewed=src.source_type in ["clinical_study", "pubmed"],
        )
        for src in prod.sources
    ]

    safety = UnifiedProductSafety(
        is_pediatric=is_pediatric,
        intended_age_range="2-12 years" if is_pediatric else "Adults (18+)",
        guardian_required=is_pediatric,
        allergens=[],
        precautions_and_warnings=["Store in a cool dry place.", "Keep out of reach of children."]
        if not is_pediatric
        else ["Use under adult supervision."],
        pregnancy_nursing_caution=False,
        requires_professional_guidance=False,
    )

    return UnifiedProduct(
        id=prod.id,
        product_name=prod.title,
        brand_name=prod.brand_name,
        origin="catalogue",
        verification_level="verified_catalogue",
        category=norm_category,
        subcategory=getattr(prod, "subcategory", None),
        subtitle=prod.subtitle,
        description=prod.description,
        image_url=getattr(prod, "hero_image_url", None),
        ingredients=ingredients,
        unparsed_ingredients=[],
        dosage_guide=prod.dosage_guide,
        usage_instructions=prod.usage_instructions,
        safety=safety,
        evidence_sources=evidence_sources,
        manufacturer_claims=[prod.subtitle] if prod.subtitle else [],
        source_record_id=prod.id,
        confidence_score=1.0,
        raw_extracted_text=None,
    )


def from_scanned_report(
    report: ScannerAnalyseResponse,
    scan_id: Optional[UUID] = None,
    raw_ocr_text: Optional[str] = None,
) -> UnifiedProduct:
    """Convert an external or scanned product analysis report into a UnifiedProduct.

    Preserves strict non-promotion: marked as 'ocr_ai_extracted' or 'scanned_external'.
    """
    ident = report.identification
    suit = report.intended_suitability
    concerns = report.potential_concerns
    compat = report.compatibility

    norm_category: UnifiedCategory = "unknown"
    if ident.category in ["skincare", "haircare", "nutrition"]:
        norm_category = ident.category

    ingredients: List[UnifiedIngredient] = []
    for ing in report.ingredient_breakdown:
        ingredients.append(
            UnifiedIngredient(
                name=ing.name,
                concentration=ing.declared_concentration,
                is_key_active=bool(ing.declared_concentration),
                purpose=ing.what_does_it_do,
                what_is_it=ing.what_is_it,
                what_does_it_do=ing.what_does_it_do,
                why_it_matters_to_user=ing.why_it_matters_to_user,
                precautions=ing.precautions,
                evidence_level=ing.evidence_level,
                evidence_provenance=ing.evidence_provenance or "Scanned Product Extraction",
                evidence_url=ing.evidence_url,
                is_verified_fact=ident.is_mosaic_catalogue,
            )
        )

    # Ingredients extracted but not fully broken down
    unparsed = [
        item for item in report.ocr_extracted_facts.ingredient_list
        if not any(item.lower() == ing.name.lower() for ing in ingredients)
    ]

    is_pediatric = compat.age_suitability_status == "restricted_age" or "child" in suit.target_audience_or_type.lower()

    safety = UnifiedProductSafety(
        is_pediatric=is_pediatric,
        intended_age_range=suit.declared_age_suitability,
        guardian_required=compat.guardian_authorisation_required,
        allergens=concerns.allergens,
        precautions_and_warnings=concerns.precautions + compat.safety_warnings,
        pregnancy_nursing_caution="pregnancy" in " ".join(concerns.precautions).lower(),
        requires_professional_guidance=compat.requires_professional_guidance,
    )

    evidence_sources: List[UnifiedEvidenceSource] = [
        UnifiedEvidenceSource(
            title=claim,
            source_type="label_claim",
            is_peer_reviewed=False,
            summary="Claim extracted from physical packaging label",
        )
        for claim in suit.manufacturer_claims
    ]

    return UnifiedProduct(
        id=ident.catalogue_product_id if ident.is_mosaic_catalogue else scan_id,
        product_name=ident.product_name,
        brand_name=ident.brand,
        origin="catalogue" if ident.is_mosaic_catalogue else "scanned_external",
        verification_level="verified_catalogue" if ident.is_mosaic_catalogue else "ocr_ai_extracted",
        category=norm_category,
        subcategory=ident.subcategory,
        subtitle=suit.target_audience_or_type,
        description=f"Scanned product analysis. Target audience: {suit.target_audience_or_type}",
        image_url=None,
        ingredients=ingredients,
        unparsed_ingredients=unparsed,
        dosage_guide=report.ocr_extracted_facts.usage_directions,
        usage_instructions=report.ocr_extracted_facts.usage_directions,
        safety=safety,
        evidence_sources=evidence_sources,
        manufacturer_claims=suit.manufacturer_claims,
        source_record_id=scan_id,
        confidence_score=float(ident.identification_confidence),
        raw_extracted_text=raw_ocr_text,
    )


def from_scan_history_item(item: ScanHistoryItem) -> UnifiedProduct:
    """Reconstruct a UnifiedProduct from a stored scan_history record."""
    norm_category: UnifiedCategory = item.category if item.category in ["skincare", "haircare", "nutrition"] else "unknown"

    analysis = item.analysis_result or {}
    ingredients_raw = analysis.get("ingredient_breakdown", [])
    ingredients: List[UnifiedIngredient] = []

    for ing in ingredients_raw:
        ingredients.append(
            UnifiedIngredient(
                name=ing.get("name", "Unknown active"),
                concentration=ing.get("declared_concentration"),
                is_key_active=bool(ing.get("declared_concentration")),
                purpose=ing.get("what_does_it_do"),
                what_is_it=ing.get("what_is_it"),
                what_does_it_do=ing.get("what_does_it_do"),
                why_it_matters_to_user=ing.get("why_it_matters_to_user"),
                precautions=ing.get("precautions"),
                evidence_level=ing.get("evidence_level", "unavailable"),
                evidence_provenance=ing.get("evidence_provenance", "Saved Scan Report"),
                evidence_url=ing.get("evidence_url"),
                is_verified_fact=False,
            )
        )

    suit = analysis.get("intended_suitability", {})
    concerns = analysis.get("potential_concerns", {})
    compat = item.compatibility_result or {}

    safety = UnifiedProductSafety(
        is_pediatric=compat.get("guardian_authorisation_required", False),
        intended_age_range=suit.get("declared_age_suitability"),
        guardian_required=compat.get("guardian_authorisation_required", False),
        allergens=concerns.get("allergens", []),
        precautions_and_warnings=concerns.get("precautions", []) + compat.get("safety_warnings", []),
        pregnancy_nursing_caution=False,
        requires_professional_guidance=compat.get("requires_professional_guidance", False),
    )

    return UnifiedProduct(
        id=item.id,
        product_name=item.product_name or "Scanned Product",
        brand_name=item.brand_name or "External Brand",
        origin="scanned_external",
        verification_level="ocr_ai_extracted",
        category=norm_category,
        subcategory=item.subcategory,
        subtitle=suit.get("target_audience_or_type"),
        description="Retrieved from private scan history",
        image_url=None,
        ingredients=ingredients,
        unparsed_ingredients=[],
        dosage_guide=None,
        usage_instructions=None,
        safety=safety,
        evidence_sources=[],
        manufacturer_claims=suit.get("manufacturer_claims", []),
        source_record_id=item.id,
        confidence_score=0.9,
        created_at=item.scan_timestamp,
        raw_extracted_text=item.extracted_ocr_text,
    )
