"""Tests for Workstream 3: Routine Intelligence (Phase 8B)."""

from uuid import uuid4

from app.schemas.phase2 import UserContext
from app.schemas.phase5 import ProductPreferencesUpdate
from app.schemas.unified_product import UnifiedIngredient, UnifiedProduct, UnifiedProductSafety
from app.services.routine_intelligence import get_routine_intelligence_service


def test_routine_intelligence_detects_duplicate_actives_and_clashes():
    service = get_routine_intelligence_service()
    user = UserContext(user_id=uuid4(), email="routine_test@example.com")

    # Update avoidance preference
    service.context_service.phase5_repo.update_product_preferences(
        user,
        ProductPreferencesUpdate(avoid_ingredients=["sulfates", "alcohol"]),
    )

    # Product 1: High Niacinamide serum
    prod1 = UnifiedProduct(
        product_name="Niacinamide 10% Serum",
        brand_name="Be Bodywise",
        origin="catalogue",
        verification_level="verified_catalogue",
        category="skincare",
        ingredients=[
            UnifiedIngredient(
                name="Niacinamide",
                concentration="10%",
                is_key_active=True,
                is_verified_fact=True,
            )
        ],
        safety=UnifiedProductSafety(),
    )

    # Product 2: Scanned External Vitamin C Toner (Pure L-Ascorbic Acid) with alcohol
    prod2 = UnifiedProduct(
        product_name="External C Glow Tonic",
        brand_name="External Brand",
        origin="scanned_external",
        verification_level="ocr_ai_extracted",
        category="skincare",
        ingredients=[
            UnifiedIngredient(
                name="Pure L-Ascorbic Acid",
                concentration="15%",
                is_key_active=True,
                is_verified_fact=False,
            ),
            UnifiedIngredient(
                name="Alcohol Denat",
                is_key_active=False,
                is_verified_fact=False,
            ),
        ],
        safety=UnifiedProductSafety(),
    )

    # Product 3: Duplicate Niacinamide cream
    prod3 = UnifiedProduct(
        product_name="Daily Niacinamide Cream",
        brand_name="External Brand 2",
        origin="scanned_external",
        verification_level="ocr_ai_extracted",
        category="skincare",
        ingredients=[
            UnifiedIngredient(
                name="Niacinamide",
                concentration="2%",
                is_key_active=True,
                is_verified_fact=False,
            )
        ],
        safety=UnifiedProductSafety(),
    )

    evaluation = service.evaluate_routine_plan(
        user=user,
        products=[prod1, prod2, prod3],
        title="Morning Glow",
        category="morning",
    )

    report = evaluation.conflict_report

    # 1. Duplicate active detected
    assert report.has_duplicate_actives is True
    assert any("Niacinamide" in w for w in report.duplicate_active_warnings)

    # 2. Clashing actives detected (Niacinamide + Pure L-Ascorbic Acid)
    assert report.has_clashes is True
    assert any("Pure L-Ascorbic Acid" in w or "Niacinamide" in w for w in report.clash_warnings)

    # 3. User avoidance detected (Alcohol Denat matches 'alcohol')
    assert any("alcohol" in w.lower() for w in report.avoidance_warnings)

    # 4. Overall status requires adjustment
    assert evaluation.overall_safety_status == "requires_adjustment"
    assert len(evaluation.items) == 3
