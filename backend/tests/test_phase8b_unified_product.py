"""Tests for Workstream 1: Unified Product Intelligence (Phase 8B)."""

from uuid import uuid4

from app.schemas.phase2 import ProductDetailResponse, ProductIngredientResponse, ProductSourceResponse
from app.schemas.phase8a import (
    ExtractedLabelFields,
    IntendedSuitabilitySummary,
    PotentialConcernsSummary,
    ProductIdentificationSummary,
    ScanHistoryItem,
    ScannedIngredientAnalysis,
    ScannerAnalyseResponse,
    ScannerCompatibilitySummary,
)
from app.services.unified_product import (
    from_catalogue_product,
    from_scan_history_item,
    from_scanned_report,
)


def test_catalogue_to_unified_product_preserves_verified_provenance():
    prod_id = uuid4()
    cat_product = ProductDetailResponse(
        id=prod_id,
        brand_id=str(uuid4()),
        brand_name="Be Bodywise",
        title="10% Niacinamide Serum",
        slug="10-niacinamide-serum",
        subtitle="Skin Clarifying Serum",
        description="Formulated with pure Niacinamide and Zinc PCA",
        category="skincare",
        subcategory="serum",
        dosage_guide="2-3 drops morning and evening",
        usage_instructions="Apply onto cleansed skin before moisturizer.",
        frequency_recommendation="Twice daily",
        precautions="Avoid direct contact with eyes. Patch test before first use.",
        ingredients=[
            ProductIngredientResponse(
                id=uuid4(),
                product_id=prod_id,
                name="Niacinamide",
                is_key_active=True,
                purpose="Barrier support and sebum control",
                display_order=1,
            ),
            ProductIngredientResponse(
                id=uuid4(),
                product_id=prod_id,
                name="Zinc PCA",
                is_key_active=True,
                purpose="Oil control and soothing",
                display_order=2,
            ),
        ],
        sources=[
            ProductSourceResponse(
                id=uuid4(),
                title="Topical Niacinamide in Dermatology",
                citation_reference="J Dermatol Sci 2021; 45(2): 101-109",
                source_type="clinical_study",
                external_url="https://pubmed.ncbi.nlm.nih.gov/test",
                summary="Demonstrated efficacy in barrier restoration.",
            )
        ],
    )

    unified = from_catalogue_product(cat_product)

    assert unified.id == prod_id
    assert unified.origin == "catalogue"
    assert unified.verification_level == "verified_catalogue"
    assert unified.category == "skincare"
    assert len(unified.ingredients) == 2
    assert unified.ingredients[0].name == "Niacinamide"
    assert unified.ingredients[0].is_verified_fact is True
    assert unified.has_ingredient("niacinamide") is True
    assert unified.has_ingredient("zinc") is True
    assert unified.has_ingredient("salicylic") is False
    assert unified.confidence_score == 1.0
    assert len(unified.evidence_sources) == 1
    assert unified.evidence_sources[0].is_peer_reviewed is True


def test_scanned_external_product_marked_unverified_ocr_ai():
    scan_id = uuid4()
    report = ScannerAnalyseResponse(
        identification=ProductIdentificationSummary(
            product_name="External Cera Daily Lotion",
            brand="External Brand",
            category="skincare",
            subcategory="moisturizer",
            identification_confidence=0.88,
            is_mosaic_catalogue=False,
            catalogue_product_id=None,
        ),
        compatibility=ScannerCompatibilitySummary(
            status="good_match",
            compatibility_score=85,
            match_reasons=["Matches dry skin profile with ceramides"],
            explanation="Gentle barrier formulation.",
        ),
        ingredient_breakdown=[
            ScannedIngredientAnalysis(
                name="Ceramides",
                declared_concentration=None,
                what_is_it="Epidermal lipid molecules",
                what_does_it_do="Restores barrier moisture",
                why_it_matters_to_user="Supports compromised skin",
                evidence_level="well_established",
                evidence_provenance="Dermatological lipid research",
            )
        ],
        intended_suitability=IntendedSuitabilitySummary(
            target_audience_or_type="Dry to normal skin",
            declared_age_suitability="All ages",
            manufacturer_claims=["24hr hydration"],
        ),
        potential_concerns=PotentialConcernsSummary(
            precautions=["Patch test before first use."],
        ),
        mosi_final_explanation="Overall good formulation.",
        ocr_extracted_facts=ExtractedLabelFields(
            product_name="External Cera Daily Lotion",
            ingredient_list=["Water", "Ceramides", "Glycerin"],
            usage_directions="Apply liberally as needed.",
        ),
    )

    unified = from_scanned_report(report, scan_id=scan_id, raw_ocr_text="Ceramides Daily Lotion")

    assert unified.id == scan_id
    assert unified.origin == "scanned_external"
    assert unified.verification_level == "ocr_ai_extracted"
    assert unified.ingredients[0].is_verified_fact is False  # Never promoted into verified fact
    assert "Glycerin" in unified.unparsed_ingredients
    assert unified.has_ingredient("glycerin") is True
    assert unified.has_ingredient("ceramides") is True
    assert unified.confidence_score == 0.88
