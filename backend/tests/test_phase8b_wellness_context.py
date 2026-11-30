"""Tests for Workstream 2: Shared Personalisation Context Service (Phase 8B)."""

from uuid import uuid4

from app.schemas.phase2 import UserContext
from app.schemas.phase5 import ProductPreferencesUpdate, WellnessProfileUpdate
from app.services.wellness_context import get_wellness_context_service


def test_unified_wellness_context_assembly_and_isolation():
    service = get_wellness_context_service()
    user_a = UserContext(user_id=uuid4(), email="user_a_context@example.com")
    user_b = UserContext(user_id=uuid4(), email="user_b_context@example.com")

    # Update user A profile and preferences
    service.phase5_repo.update_wellness_profile(
        user_a,
        WellnessProfileUpdate(
            stated_concerns=["acne", "hair fall"],
            user_confirmed_classifications={"skin_type": "oily", "scalp_type": "dandruff_prone"},
        ),
    )
    service.phase5_repo.update_product_preferences(
        user_a,
        ProductPreferencesUpdate(
            avoid_ingredients=["fragrance", "sulfates"],
            routine_complexity="minimal",
        ),
    )

    context_a = service.get_unified_context(user_a, include_recent_scans=False)
    context_b = service.get_unified_context(user_b, include_recent_scans=False)

    # User A assertions
    assert context_a.user_id == user_a.user_id
    assert context_a.skin_type == "oily"
    assert context_a.scalp_type == "dandruff_prone"
    assert "acne" in context_a.stated_concerns
    assert "fragrance" in context_a.avoid_ingredients
    assert context_a.routine_complexity == "minimal"
    assert context_a.is_ingredient_avoided("fragrance") is True
    assert context_a.is_ingredient_avoided("niacinamide") is False

    # User B assertions (Strict Isolation)
    assert context_b.user_id == user_b.user_id
    assert context_b.skin_type is None
    assert context_b.stated_concerns == []
    assert context_b.avoid_ingredients == []
    assert context_b.is_ingredient_avoided("fragrance") is False
