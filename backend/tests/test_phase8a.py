"""Comprehensive test suite for Phase 8A: Universal AI Product Scanner.

Explicitly distinguishes:
- Mocked / deterministic unit & API tests (OCR parsing, multi-image mismatch, mocked Groq JSON & malformed output,
  skincare/haircare/nutrition/pediatric safeguards, allergen warnings, rate limits, scan history isolation).
- Live GroqCloud AI test (explicitly marked and runs against live GroqCloud endpoint when keys are configured).
"""

import time as pytime
from types import SimpleNamespace
from uuid import UUID

from fastapi.testclient import TestClient
import jwt
import pytest

from app.core.config import get_settings
from app.main import app
from app.middleware.security import reset_rate_limiter
from app.repositories.core import get_repository as get_core_repo
from app.repositories.phase5 import get_phase5_repository
from app.schemas.phase2 import ProfileUpdate, UserContext
from app.schemas.phase5 import ProductPreferencesUpdate, WellnessProfileUpdate
from app.services import universal_scanner

client = TestClient(app)

USER_1_UUID = UUID("11111111-1111-4111-8111-111111111111")
USER_2_UUID = UUID("22222222-2222-4222-8222-222222222222")

USER_1 = UserContext(user_id=USER_1_UUID, email="user1@mosaic.com", role="authenticated")
USER_2 = UserContext(user_id=USER_2_UUID, email="user2@mosaic.com", role="authenticated")

USER_1_TOKEN = jwt.encode(
    {"sub": str(USER_1_UUID), "email": "user1@mosaic.com", "role": "authenticated", "exp": int(pytime.time()) + 3600},
    get_settings().SUPABASE_JWT_SECRET or "test-secret",
    algorithm="HS256",
)
USER_2_TOKEN = jwt.encode(
    {"sub": str(USER_2_UUID), "email": "user2@mosaic.com", "role": "authenticated", "exp": int(pytime.time()) + 3600},
    get_settings().SUPABASE_JWT_SECRET or "test-secret",
    algorithm="HS256",
)

USER_1_HEADERS = {"Authorization": f"Bearer {USER_1_TOKEN}"}
USER_2_HEADERS = {"Authorization": f"Bearer {USER_2_TOKEN}"}


@pytest.fixture(autouse=True)
def setup_scanner_state():
    reset_rate_limiter()
    core_repo = get_core_repo()
    phase5_repo = get_phase5_repository()

    # Reset User 1 to adult skincare + haircare user with fragrance & peanut sensitivity
    core_repo.update_profile(
        USER_1,
        ProfileUpdate(is_parent_guardian=False, child_age_group=None, guardian_consent_confirmed=False),
    )
    phase5_repo.update_wellness_profile(
        USER_1,
        WellnessProfileUpdate(
            shopping_for="myself",
            selected_categories=["Skin and bodycare", "Hair and scalp care"],
            stated_concerns=["Acne and breakouts", "Hair fall"],
            characteristics={"skin_type": "oily", "scalp_type": "oily"},
            user_confirmed_classifications={"skin_type": "oily", "scalp_type": "oily"},
        ),
    )
    phase5_repo.update_product_preferences(
        USER_1,
        ProductPreferencesUpdate(avoid_ingredients=["Fragrance"], known_sensitivities=["Nuts"]),
    )

    # Reset User 2 as Guardian parent of a 5-8 year old child
    core_repo.update_profile(
        USER_2,
        ProfileUpdate(is_parent_guardian=True, child_age_group="5-8", guardian_consent_confirmed=True),
    )
    phase5_repo.update_wellness_profile(
        USER_2,
        WellnessProfileUpdate(
            shopping_for="child",
            selected_categories=["Children's nutrition"],
            stated_concerns=["Child nutrition & immunity"],
            characteristics={},
            user_confirmed_classifications={},
        ),
    )
    phase5_repo.update_product_preferences(
        USER_2,
        ProductPreferencesUpdate(avoid_ingredients=[], known_sensitivities=[]),
    )
    yield
    reset_rate_limiter()


# -----------------------------------------------------------------------------
# 1. OCR Extraction, Text Normalization & Multi-Image Mismatch
# -----------------------------------------------------------------------------
def test_ocr_extraction_normalizes_and_detects_missing_concentrations() -> None:
    """Declared concentrations are extracted ONLY when present; never inferred from order."""
    res = client.post(
        "/api/v1/scanner/extract",
        headers=USER_1_HEADERS,
        json={
            "images": [
                {
                    "panel_type": "front",
                    "manual_panel_text": "CeraVe Foaming Facial Cleanser | Brand: CeraVe",
                },
                {
                    "panel_type": "ingredients",
                    "manual_panel_text": "Ingredients: Aqua, Niacinamide, Ceramide NP, Hyaluronic Acid\nUsage: Massage gently onto wet skin.",
                },
            ]
        },
    )
    assert res.status_code == 200
    data = res.json()
    assert data["multi_product_mismatch_detected"] is False
    assert data["suggested_category"] == "skincare"
    assert data["extracted_fields"]["brand"] == "CeraVe"
    assert "Niacinamide" in data["extracted_fields"]["ingredient_list"]
    # Neither Niacinamide nor Ceramide declared a concentration
    assert data["extracted_fields"]["declared_concentrations"] == {}
    assert "declared_concentrations" in data["extracted_fields"]["missing_fields"]


def test_multi_image_mismatch_detection() -> None:
    """Conflicting brand names across panels must trigger mismatch warning."""
    res = client.post(
        "/api/v1/scanner/extract",
        headers=USER_1_HEADERS,
        json={
            "images": [
                {"panel_type": "front", "manual_panel_text": "Man Matters Advanced Hair Tonic"},
                {"panel_type": "ingredients", "manual_panel_text": "Be Bodywise 10% Niacinamide Serum"},
            ]
        },
    )
    assert res.status_code == 200
    data = res.json()
    assert data["multi_product_mismatch_detected"] is True
    assert "conflicting brands" in data["mismatch_reason"].lower()


# -----------------------------------------------------------------------------
# 2. Structured GroqCloud Handling (Mocked Valid & Invalid AI Outputs)
# -----------------------------------------------------------------------------
def test_analyse_external_skincare_with_mocked_groq_and_reanalyse(monkeypatch) -> None:
    """Verify external skincare product analysis, ingredient provenance, and correction re-analysis."""
    async def mock_groq_valid(text, selected_category, selected_subcategory):
        return (
            {
                "product_name": "CeraVe Foaming Facial Cleanser",
                "brand": "CeraVe",
                "category": "skincare",
                "subcategory": "Cleanser",
                "category_confidence": 0.92,
                "intended_target_summary": "Normal to oily skin gentle cleansing",
                "ingredient_summaries": [
                    {
                        "name": "Glycerin",
                        "what_is_it": "A humectant polyol used in skin cleansers.",
                        "what_does_it_do": "Attracts surface moisture during rinsing.",
                        "precautions": None,
                    }
                ],
                "missing_information": ["Exact active percentages not declared"],
                "mosi_summary": "This external cleanser aligns with oily skin preferences.",
            },
            "mocked-groq-qwen",
            [],
        )

    monkeypatch.setattr(universal_scanner, "_run_groq_structured_analysis", mock_groq_valid)

    # First run without Fragrance -> Good/Potential match
    res = client.post(
        "/api/v1/scanner/analyse",
        headers=USER_1_HEADERS,
        json={
            "ocr_text": "CeraVe Foaming Cleanser\nIngredients: Aqua, Niacinamide, Ceramide NP, Glycerin",
            "selected_category": "skincare",
            "selected_subcategory": "Cleanser",
        },
    )
    assert res.status_code == 200
    report = res.json()
    assert report["identification"]["is_mosaic_catalogue"] is False
    assert report["compatibility"]["status"] in ("good_match", "potential_match")
    assert report["compatibility"]["compatibility_score"] >= 50
    niacinamide = next(i for i in report["ingredient_breakdown"] if "niacinamide" in i["name"].lower())
    assert niacinamide["declared_concentration"] is None  # Never fabricated!
    assert niacinamide["evidence_level"] == "well_established"
    assert niacinamide["evidence_url"] is None  # Never fabricated for external items!

    # Reanalyse after user edits OCR text to include Fragrance (which User 1 avoids!)
    re_res = client.post(
        "/api/v1/scanner/reanalyse",
        headers=USER_1_HEADERS,
        json={
            "ocr_text": "CeraVe Foaming Cleanser\nIngredients: Aqua, Niacinamide, Ceramide NP",
            "corrected_text": "CeraVe Foaming Cleanser\nIngredients: Aqua, Niacinamide, Ceramide NP, Fragrance",
            "selected_category": "skincare",
            "selected_subcategory": "Cleanser",
        },
    )
    assert re_res.status_code == 200
    re_report = re_res.json()
    assert re_report["compatibility"]["status"] == "not_recommended"
    assert any("fragrance" in w.lower() for w in re_report["compatibility"]["preference_conflicts"])


def test_invalid_ai_output_falls_back_gracefully(monkeypatch) -> None:
    """Malformed JSON or failed Groq output must gracefully degrade to deterministic label analysis."""
    class BrokenClient:
        class chat:
            class completions:
                @staticmethod
                async def create(**kwargs):
                    return SimpleNamespace(
                        choices=[SimpleNamespace(message=SimpleNamespace(content="{NOT_VALID_JSON:::"))]
                    )

    from app.services import ai as ai_module
    monkeypatch.setattr(ai_module.GroqRAGService, "_get_active_client", lambda self: BrokenClient())

    res = client.post(
        "/api/v1/scanner/analyse",
        headers=USER_1_HEADERS,
        json={
            "ocr_text": "Man Matters Advanced Hair Tonic\nIngredients: Redensyl (3%), Procapil (3%)",
            "selected_category": "haircare",
            "selected_subcategory": "Scalp treatment",
        },
    )
    assert res.status_code == 200
    report = res.json()
    assert report["ai_model"] == "deterministic_label_parser"
    assert len(report["analysis_warnings"]) >= 1
    assert report["compatibility"]["status"] == "good_match"


# -----------------------------------------------------------------------------
# 3. High-Priority Nutrition, Allergen & Little Joys / Child Safeguards
# -----------------------------------------------------------------------------
def test_child_safeguards_guardian_age_and_unknown_age(monkeypatch) -> None:
    """Enforce guardian consent, recorded age bounds, adult-for-child block, and unknown age block."""
    async def mock_groq_noop(text, selected_category, selected_subcategory):
        return None, "deterministic_label_parser", []

    monkeypatch.setattr(universal_scanner, "_run_groq_structured_analysis", mock_groq_noop)

    # A) User 1 (NOT a guardian) scans Little Joys kids product -> guardian_authorisation_required!
    res_no_guard = client.post(
        "/api/v1/scanner/analyse",
        headers=USER_1_HEADERS,
        json={
            "ocr_text": "Little Joys Kids Nutri-Mix\nFor children aged 2-12\nIngredients: Sprouted Ragi, Algal DHA",
            "selected_category": "nutrition",
            "selected_subcategory": "Children's nutrition",
        },
    )
    assert res_no_guard.status_code == 200
    r_ng = res_no_guard.json()
    assert r_ng["compatibility"]["guardian_authorisation_required"] is True
    assert r_ng["compatibility"]["status"] == "unable_to_assess"
    assert r_ng["compatibility"]["compatibility_score"] is None

    # B) Guardian User 2 (child aged 5-8) scans adult supplement ("18+ years") -> not_recommended
    res_adult_for_kid = client.post(
        "/api/v1/scanner/analyse",
        headers=USER_2_HEADERS,
        json={
            "ocr_text": "Vitality Multivitamin with Ashwagandha\nAdults only 18+\nIngredients: KSM-66 Ashwagandha, Zinc",
            "selected_category": "nutrition",
            "selected_subcategory": "Multivitamin",
        },
    )
    assert res_adult_for_kid.status_code == 200
    r_ak = res_adult_for_kid.json()
    assert r_ak["compatibility"]["status"] == "not_recommended"
    assert r_ak["compatibility"]["age_suitability_status"] == "restricted_age"
    assert r_ak["compatibility"]["compatibility_score"] is None
    assert r_ak["compatibility"]["requires_professional_guidance"] is True

    # C) Guardian User 2 scans supplement with NO declared age suitability -> unable_to_assess
    res_unknown_age = client.post(
        "/api/v1/scanner/analyse",
        headers=USER_2_HEADERS,
        json={
            "ocr_text": "Kids Immunity Gummies\nIngredients: Vitamin C (40mg), Vitamin D3 (400 IU)",
            "selected_category": "nutrition",
            "selected_subcategory": "Children's nutrition",
        },
    )
    assert res_unknown_age.status_code == 200
    r_ua = res_unknown_age.json()
    assert r_ua["compatibility"]["status"] == "unable_to_assess"
    assert r_ua["compatibility"]["age_suitability_status"] == "unknown_age_suitability"
    assert r_ua["compatibility"]["requires_professional_guidance"] is True

    # D) Guardian User 2 scans Little Joys Nutri-Mix (ages 2-12, contains tree nuts) -> age matches 5-8 + allergen flagged
    res_lj = client.post(
        "/api/v1/scanner/analyse",
        headers=USER_2_HEADERS,
        json={
            "ocr_text": "Little Joys Kids Nutri-Mix\nFor children aged 2-12\nIngredients: Sprouted Ragi, Algal DHA, Almonds & Walnuts\nAllergens: Contains tree nuts and millets.",
            "selected_category": "nutrition",
            "selected_subcategory": "Children's nutrition",
        },
    )
    assert res_lj.status_code == 200
    r_lj = res_lj.json()
    assert any("tree nuts" in a.lower() for a in r_lj["compatibility"]["allergen_warnings"])


def test_indeterminate_when_unknown_category_or_missing_ingredients(monkeypatch) -> None:
    """Insufficient OCR/category data must yield unable_to_assess without a manufactured score."""
    async def mock_groq_noop(text, selected_category, selected_subcategory):
        return None, "deterministic_label_parser", []

    monkeypatch.setattr(universal_scanner, "_run_groq_structured_analysis", mock_groq_noop)

    res = client.post(
        "/api/v1/scanner/analyse",
        headers=USER_1_HEADERS,
        json={"ocr_text": "Blurry bottle text 100ml", "selected_category": "unknown"},
    )
    assert res.status_code == 200
    r = res.json()
    assert r["compatibility"]["status"] == "unable_to_assess"
    assert r["compatibility"]["compatibility_score"] is None


# -----------------------------------------------------------------------------
# 4. Security: Unauthenticated Access, Rate Limiting & Scan History Isolation
# -----------------------------------------------------------------------------
def test_scanner_unauthenticated_and_rate_limit(monkeypatch) -> None:
    settings = get_settings()
    monkeypatch.setattr(settings, "APP_ENV", "production")
    assert client.post("/api/v1/scanner/extract", json={"manual_text": "test"}).status_code == 401
    assert client.get("/api/v1/scanner/history").status_code == 401

    monkeypatch.setattr(settings, "APP_ENV", "development")
    monkeypatch.setattr(settings, "RATE_LIMIT_OCR", "2/minute")
    for _ in range(2):
        assert client.post("/api/v1/scanner/extract", headers=USER_1_HEADERS, json={"manual_text": "Cerave Aqua"}).status_code == 200
    assert client.post("/api/v1/scanner/extract", headers=USER_1_HEADERS, json={"manual_text": "Cerave Aqua"}).status_code == 429


def test_scan_history_save_isolation_and_delete(monkeypatch) -> None:
    """User 2 cannot view or delete User 1's saved scans."""
    async def mock_groq_noop(text, selected_category, selected_subcategory):
        return None, "deterministic_label_parser", []

    monkeypatch.setattr(universal_scanner, "_run_groq_structured_analysis", mock_groq_noop)

    analyse_res = client.post(
        "/api/v1/scanner/analyse",
        headers=USER_1_HEADERS,
        json={
            "ocr_text": "Be Bodywise 10% Niacinamide & 1% Zinc Serum",
            "selected_category": "skincare",
        },
    )
    assert analyse_res.status_code == 200
    report = analyse_res.json()

    save_res = client.post(
        "/api/v1/scanner/history",
        headers=USER_1_HEADERS,
        json={
            "extracted_ocr_text": "Be Bodywise 10% Niacinamide & 1% Zinc Serum",
            "corrected_user_text": "Be Bodywise 10% Niacinamide & 1% Zinc Serum",
            "image_count": 2,
            "report": report,
        },
    )
    assert save_res.status_code == 201
    scan_id = save_res.json()["id"]

    # User 1 sees scan
    u1_list = client.get("/api/v1/scanner/history", headers=USER_1_HEADERS)
    assert u1_list.status_code == 200
    assert any(item["id"] == scan_id for item in u1_list.json()["items"])

    # User 2 cannot see or delete User 1's scan
    u2_list = client.get("/api/v1/scanner/history", headers=USER_2_HEADERS)
    assert all(item["id"] != scan_id for item in u2_list.json()["items"])
    assert client.delete(f"/api/v1/scanner/history/{scan_id}", headers=USER_2_HEADERS).status_code == 404

    # User 1 deletes own scan
    assert client.delete(f"/api/v1/scanner/history/{scan_id}", headers=USER_1_HEADERS).status_code == 204


# -----------------------------------------------------------------------------
# 5. Live GroqCloud End-to-End Integration Check (Clearly Distinguished from Mocks)
# -----------------------------------------------------------------------------
@pytest.mark.asyncio
async def test_live_groq_universal_scanner_integration() -> None:
    """
    LIVE GROQCLOUD TEST (not mocked):
    Executes live structured JSON product analysis against GroqCloud when API keys exist.
    """
    settings = get_settings()
    if not settings.groq_keys_list:
        pytest.skip("GroqCloud API keys not configured.")

    res = client.post(
        "/api/v1/scanner/analyse",
        headers=USER_1_HEADERS,
        json={
            "ocr_text": "Minimalist Salicylic Acid 2% Face Serum\nIngredients: Aqua, Salicylic Acid (2%), Aloe Barbadensis Leaf Juice\nDirections: Apply 2-3 drops in evening.",
            "selected_category": "skincare",
            "selected_subcategory": "Serum",
        },
    )
    assert res.status_code == 200
    data = res.json()
    assert data["identification"]["category"] == "skincare"
    assert len(data["ingredient_breakdown"]) >= 1
    assert data["mosi_final_explanation"]
