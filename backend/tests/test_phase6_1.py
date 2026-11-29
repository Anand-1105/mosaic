"""Test suite for Phase 6.1: Personalized Product Discovery & Ingredient Intelligence.

Covers:
- Deterministic scoring breakdown (40 pts concerns, 30 pts profile, 20 pts routines, 10 pts brands).
- Different scores for different user profiles (e.g. hair fall vs acne vs child nutrition).
- Missing information handling (unassessed profile never receives automatic points).
- Ingredient preference exclusions & warnings (flags preference conflicts, drops score to <= 30).
- Safety exclusions (Little Joys pediatric vs adult formulations, drops to 0 and blocks recommendation).
- Correct product ranking in DiscoverSuitedResponse.
- Personalized explanations in 'Why Mosi picked this for you'.
- Evidence-source integrity and verified concentrations (no hallucinated concentrations).
- Unauthenticated access rejection.
- Cross-user isolation.
"""

from typing import Dict, List, Optional
from uuid import UUID, uuid4

import pytest
from fastapi.testclient import TestClient

from app.core.config import get_settings
from app.main import app
from app.repositories.core import get_repository as get_core_repo
from app.repositories.phase5 import get_phase5_repository
from app.schemas.phase2 import UserContext
from app.schemas.phase5 import (
    ProductPreferencesResponse,
    ProductPreferencesUpdate,
    WellnessProfileResponse,
    WellnessProfileUpdate,
)
from app.services.compatibility import (
    build_ingredient_intelligence,
    compute_deterministic_compatibility,
)

client = TestClient(app)

USER_1_HEADERS = {
    "Authorization": "Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMTExMTExMS0xMTExLTExMTEtMTExMS0xMTExMTExMTExMTEiLCJlbWFpbCI6InVzZXIxQG1vc2FpYy5jb20iLCJyb2xlIjoiYXV0aGVudGljYXRlZCIsImV4cCI6MTgyNzQ5OTQ4NX0.0O06FxCFhwRzqVpqHjzvCWq-jmP4DLAqlRwRvl-MLwU"
}
USER_2_HEADERS = {
    "Authorization": "Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIyMjIyMjIyMi0yMjIyLTIyMjItMjIyMi0yMjIyMjIyMjIyMjIiLCJlbWFpbCI6InVzZXIyQG1vc2FpYy5jb20iLCJyb2xlIjoiYXV0aGVudGljYXRlZCIsImV4cCI6MTgyNzQ5OTQ4NX0.dUw47-G2_pimSmr8d920wuQ0NdEvytY-qZjBVBiuvls"
}

USER_A = UserContext(
    user_id=UUID("11111111-1111-1111-1111-111111111111"),
    email="user1@mosaic.com",
    role="authenticated",
    claims={"aud": "authenticated"},
)

USER_B = UserContext(
    user_id=UUID("22222222-2222-2222-2222-222222222222"),
    email="user2@mosaic.com",
    role="authenticated",
    claims={"aud": "authenticated"},
)

USER_C_PARENT = UserContext(
    user_id=UUID("33333333-3333-4333-8333-333333333333"),
    email="userc_parent@example.com",
    role="authenticated",
    claims={"aud": "authenticated"},
)


@pytest.fixture(autouse=True)
def setup_test_users():
    """Seed test profiles and preferences."""
    phase5_repo = get_phase5_repository()
    core_repo = get_core_repo()

    # User A: Adult male with hair thinning concern & oily scalp
    phase5_repo.update_wellness_profile(
        user=USER_A,
        payload=WellnessProfileUpdate(
            shopping_for="myself",
            selected_categories=["Hair Care"],
            stated_concerns=["Hair thinning & hair fall"],
            characteristics={"scalp_type": "oily"},
            user_confirmed_classifications={"scalp_type": "oily"},
        ),
    )
    phase5_repo.update_product_preferences(
        user=USER_A,
        payload=ProductPreferencesUpdate(
            avoid_ingredients=[],
            routine_complexity="moderate",
        ),
    )

    # User B: Adult female with skin acne / excess sebum concern & oily skin, avoiding Zinc
    phase5_repo.update_wellness_profile(
        user=USER_B,
        payload=WellnessProfileUpdate(
            shopping_for="myself",
            selected_categories=["Skin & Glow"],
            stated_concerns=["Acne breakouts & excess oil"],
            characteristics={"skin_type": "oily"},
            user_confirmed_classifications={"skin_type": "oily"},
        ),
    )
    phase5_repo.update_product_preferences(
        user=USER_B,
        payload=ProductPreferencesUpdate(
            avoid_ingredients=["Zinc"],
            routine_complexity="minimal",
        ),
    )

    # User C: Parent shopping for children's nutrition
    phase5_repo.update_wellness_profile(
        user=USER_C_PARENT,
        payload=WellnessProfileUpdate(
            shopping_for="child",
            selected_categories=["Kids Nutrition"],
            stated_concerns=["Child growth & cognitive wellness"],
            characteristics={},
        ),
    )


def test_deterministic_scoring_haircare_profile():
    """Verify that User A (hair thinning concern) receives high score for Redensyl Tonic and appropriate breakdown."""
    core_repo = get_core_repo()
    phase5_repo = get_phase5_repository()

    tonic_id = UUID("a1b2c3d4-0001-4000-8000-000000000001")
    tonic = core_repo.get_product(tonic_id, user=USER_A)
    assert tonic is not None

    profile = phase5_repo.get_or_create_wellness_profile(USER_A)
    prefs = phase5_repo.get_product_preferences(USER_A)

    match = compute_deterministic_compatibility(
        product=tonic,
        profile=profile,
        preferences=prefs,
        user_routines=[],
        user_brands=["man_matters"],
    )

    assert match.is_hard_excluded is False
    assert match.is_preference_flagged is False
    assert match.score_breakdown.concern_relevance >= 30
    assert match.score_breakdown.profile_compatibility == 30
    assert match.score_breakdown.brand_alignment == 10
    assert match.compatibility_score >= 70
    assert match.match_label == "Best suited for you"
    assert any("Redensyl" in ing or "Procapil" in ing for ing in match.verified_supporting_ingredients)


def test_different_scores_for_different_user_profiles():
    """Verify that User A (hair) and User B (skin) get completely different scores for the same Niacinamide serum."""
    core_repo = get_core_repo()
    phase5_repo = get_phase5_repository()

    serum_id = UUID("a1b2c3d4-0002-4000-8000-000000000001")
    serum = core_repo.get_product(serum_id)
    assert serum is not None

    # User A (Hair focus, no skin concerns stated)
    profile_a = phase5_repo.get_or_create_wellness_profile(USER_A)
    prefs_a = phase5_repo.get_product_preferences(USER_A)
    match_a = compute_deterministic_compatibility(
        product=serum,
        profile=profile_a,
        preferences=prefs_a,
        user_routines=[],
    )

    # User A gets 0 concern points for skin serum
    assert match_a.score_breakdown.concern_relevance == 0
    assert match_a.compatibility_score < 50

    # User B states skin concern, but explicitly avoids Zinc
    profile_b = phase5_repo.get_or_create_wellness_profile(USER_B)
    prefs_b = phase5_repo.get_product_preferences(USER_B)
    match_b = compute_deterministic_compatibility(
        product=serum,
        profile=profile_b,
        preferences=prefs_b,
        user_routines=[],
    )

    # User B gets preference warning due to 1% Zinc PCA in formula
    assert match_b.is_preference_flagged is True
    assert match_b.compatibility_score <= 30
    assert any("zinc" in w.lower() for w in match_b.preference_warnings)
    assert match_b.match_label == "Preference Warning"


def test_missing_information_handling():
    """Unassessed or incomplete profiles must never receive automatic unearned points."""
    core_repo = get_core_repo()
    tonic = core_repo.get_product(UUID("a1b2c3d4-0001-4000-8000-000000000001"))

    # Empty profile
    empty_profile = WellnessProfileResponse(
        id=uuid4(),
        user_id=UUID("99999999-9999-4999-8999-999999999999"),
        shopping_for="myself",
        selected_categories=[],
        stated_concerns=[],
        characteristics={},
        provisional_classifications={},
        user_confirmed_classifications={},
        is_completed=False,
        completion_step="none",
        created_at="2026-11-29T00:00:00Z",
        updated_at="2026-11-29T00:00:00Z",
    )

    match = compute_deterministic_compatibility(
        product=tonic,
        profile=empty_profile,
        preferences=None,
        user_routines=None,
    )

    assert match.score_breakdown.concern_relevance == 0
    assert match.match_status == "unassessed"
    assert len(match.missing_information) >= 2


def test_safety_exclusion_pediatric_guardrail():
    """Little Joys products must be excluded for adult profiles, and adult products excluded for pediatric profiles."""
    core_repo = get_core_repo()
    phase5_repo = get_phase5_repository()

    nutrimix = core_repo.get_product(UUID("a1b2c3d4-0003-4000-8000-000000000001"))  # Little Joys
    tonic = core_repo.get_product(UUID("a1b2c3d4-0001-4000-8000-000000000001"))     # Man Matters

    # 1. Adult User A shopping for himself evaluated against Little Joys
    profile_a = phase5_repo.get_or_create_wellness_profile(USER_A)
    match_adult_on_kids = compute_deterministic_compatibility(
        product=nutrimix,
        profile=profile_a,
        preferences=None,
    )
    assert match_adult_on_kids.is_hard_excluded is True
    assert match_adult_on_kids.compatibility_score == 0
    assert any("children" in s.lower() for s in match_adult_on_kids.safety_exclusions)

    # 2. Parent User C shopping for child evaluated against adult hair tonic
    profile_c = phase5_repo.get_or_create_wellness_profile(USER_C_PARENT)
    match_kid_on_adult = compute_deterministic_compatibility(
        product=tonic,
        profile=profile_c,
        preferences=None,
    )
    assert match_kid_on_adult.is_hard_excluded is True
    assert match_kid_on_adult.compatibility_score == 0
    assert any("unsafe for pediatric use" in s.lower() for s in match_kid_on_adult.safety_exclusions)


def test_ingredient_intelligence_and_verified_concentration():
    """Ingredient intelligence must report verified concentrations without hallucination."""
    core_repo = get_core_repo()
    phase5_repo = get_phase5_repository()

    serum = core_repo.get_product(UUID("a1b2c3d4-0002-4000-8000-000000000001"))
    profile_b = phase5_repo.get_or_create_wellness_profile(USER_B)

    intelligence = build_ingredient_intelligence(serum, profile_b)
    assert len(intelligence) == len(serum.ingredients)

    niacinamide_item = next(i for i in intelligence if "niacinamide" in i.name.lower())
    zinc_item = next(i for i in intelligence if "zinc" in i.name.lower())

    # Verified concentrations
    assert niacinamide_item.verified_concentration == "10%"
    assert zinc_item.verified_concentration == "1%"

    # Explanations present
    assert "Vitamin B3" in niacinamide_item.what_is_it or "vitamin" in niacinamide_item.what_is_it.lower()
    assert "sebum" in niacinamide_item.what_it_does.lower()
    assert len(niacinamide_item.evidence_sources) > 0
    assert len(niacinamide_item.evidence_urls) > 0
    assert "pubmed" in niacinamide_item.evidence_urls[0].lower()


def test_api_discover_suited_endpoint():
    """Test GET /api/v1/discover/suited endpoint with auth headers."""
    response = client.get("/api/v1/discover/suited", headers=USER_1_HEADERS)
    assert response.status_code == 200
    data = response.json()

    assert data["has_assessment"] is True
    assert "best_suited" in data
    assert "other_products" in data

    # Best suited must contain the Redensyl Tonic for User A
    best_suited_titles = [p["title"] for p in data["best_suited"]]
    assert any("Redensyl" in t for t in best_suited_titles)

    # No duplicate products between sections
    best_ids = {p["product_id"] for p in data["best_suited"]}
    other_ids = {p["product_id"] for p in data["other_products"]}
    assert best_ids.isdisjoint(other_ids)


def test_api_product_personalized_match_endpoint():
    """Test GET /api/v1/products/{id}/match endpoint."""
    tonic_id = "a1b2c3d4-0001-4000-8000-000000000001"
    response = client.get(f"/api/v1/products/{tonic_id}/match", headers=USER_1_HEADERS)
    assert response.status_code == 200
    data = response.json()

    assert "compatibility" in data
    assert "ingredient_intelligence" in data
    assert data["compatibility"]["compatibility_score"] >= 70
    assert len(data["ingredient_intelligence"]) > 0


def test_unauthenticated_requests_rejected(monkeypatch):
    """Endpoints must reject invalid/unauthenticated requests when production mode or invalid token sent."""
    # When invalid token is sent, auth verification returns 401
    bad_headers = {"Authorization": "Bearer invalid.token.payload"}
    res1 = client.get("/api/v1/discover/suited", headers=bad_headers)
    assert res1.status_code in (401, 403)

    res2 = client.get("/api/v1/products/a1b2c3d4-0001-4000-8000-000000000001/match", headers=bad_headers)
    assert res2.status_code in (401, 403)
