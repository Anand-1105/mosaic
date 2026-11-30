"""Universal AI Product Scanner Service (Phase 8A).

Combines:
- Tesseract OCR extracted & user-corrected text
- Structured GroqCloud JSON interpretation (separated strictly from label facts)
- Verified ingredient evidence provenance (no fabricated PubMed citations or URLs)
- Deterministic category-aware compatibility engine (Skincare, Haircare, Nutrition)
- Strict Pediatric / Little Joys / Pregnancy / Allergen safeguards
"""

import json
import logging
import re
from typing import Any, Dict, List, Optional, Tuple

from app.core.config import get_settings
from app.repositories.core import get_repository as get_core_repo
from app.repositories.phase5 import get_phase5_repository
from app.schemas.phase2 import ProductDetailResponse, ProfileResponse, UserContext
from app.schemas.phase5 import ProductPreferencesResponse, WellnessProfileResponse
from app.schemas.phase8a import (
    ExtractedLabelFields,
    IntendedSuitabilitySummary,
    PotentialConcernsSummary,
    ProductIdentificationSummary,
    ScannedIngredientAnalysis,
    ScannerAnalyseRequest,
    ScannerAnalyseResponse,
    ScannerCategory,
    ScannerCompatibilitySummary,
)
from app.services.ai import GroqRAGService
from app.services.compatibility import VERIFIED_INGREDIENT_KNOWLEDGE, compute_deterministic_compatibility
from app.services.ocr import OcrService

logger = logging.getLogger(__name__)

# Approved ingredient reference base for products outside the Mosaic catalogue.
# Strictly avoids manufacturing PubMed URLs; distinguishes well-established vs limited/emerging evidence.
VERIFIED_EXTERNAL_INGREDIENTS: Dict[str, Dict[str, Any]] = {
    "niacinamide": {
        **VERIFIED_INGREDIENT_KNOWLEDGE["niacinamide"],
        "evidence_level": "well_established",
        "provenance": "Cosmetic dermatology & barrier-restoration literature",
        "precautions": "High concentrations may cause mild tingling in sensitive skin; avoid layering simultaneously with low-pH L-Ascorbic Acid.",
    },
    "zinc pca": {
        **VERIFIED_INGREDIENT_KNOWLEDGE["zinc pca"],
        "evidence_level": "well_established",
        "provenance": "Cosmetic formulation monograph & sebum-regulation studies",
        "precautions": "Topical zinc salts are generally well tolerated; avoid contact with eyes.",
    },
    "zinc": {
        "what_is_it": "An essential trace mineral used topically (Zinc PCA/Oxide) or orally (Zinc Bisglycinate/Citrate).",
        "what_it_does": "Topically helps balance surface oil; orally supports normal immune enzyme function and cellular metabolism.",
        "concern_targets": ["acne", "oil", "immunity", "nutrition", "skin", "hair"],
        "evidence_level": "well_established",
        "provenance": "NIH Office of Dietary Supplements / Dermatological reference",
        "precautions": "High oral zinc intakes can cause gastrointestinal upset; adhere strictly to labeled serving guidance.",
    },
    "salicylic acid": {
        "what_is_it": "An oil-soluble beta-hydroxy acid (BHA) derived from salicylates.",
        "what_it_does": "Exfoliates inside lipid-rich pores to clear congestion and reduce surface comedones.",
        "concern_targets": ["acne", "breakouts", "oil", "oily", "pores", "dandruff", "scalp"],
        "skin_types": ["oily", "combination"],
        "evidence_level": "well_established",
        "provenance": "Dermatological OTC acne monograph & BHA clinical literature",
        "precautions": "Can cause dryness or peeling; apply broad-spectrum sunscreen daily and avoid combining with strong retinoids if irritation occurs.",
    },
    "hyaluronic acid": {
        **VERIFIED_INGREDIENT_KNOWLEDGE["hyaluronic acid"],
        "evidence_level": "well_established",
        "provenance": "Cutaneous hydration & humectant clinical literature",
        "precautions": "Generally gentle across skin types; apply onto slightly damp skin under moisturizer.",
    },
    "ceramide": {
        "what_is_it": "Skin-identical sphingolipid molecules naturally found in the stratum corneum.",
        "what_it_does": "Replenishes intercellular lipids to reinforce skin barrier integrity and reduce moisture loss.",
        "concern_targets": ["dry", "barrier", "sensitivity", "redness", "skin"],
        "skin_types": ["dry", "sensitive", "combination", "normal"],
        "evidence_level": "well_established",
        "provenance": "Dermatological epidermal barrier lipid research",
        "precautions": "Suitable for sensitive barriers; patch-test full formula for preservative/fragrance sensitivity.",
    },
    "retinol": {
        "what_is_it": "A topical Vitamin A derivative (retinoid) converted to retinoic acid in the skin.",
        "what_it_does": "Accelerates epidermal cellular turnover and supports collagen synthesis for texture and fine lines.",
        "concern_targets": ["acne", "pigmentation", "uneven", "aging", "skin"],
        "skin_types": ["oily", "combination", "normal"],
        "evidence_level": "well_established",
        "provenance": "Clinical dermatology retinoid literature",
        "precautions": "Not recommended during pregnancy. Introduces sun sensitivity and potential initial dryness/peeling.",
    },
    "redensyl": {
        **VERIFIED_INGREDIENT_KNOWLEDGE["redensyl"],
        "evidence_level": "limited_or_emerging",
        "provenance": "Manufacturer in-vitro & small-cohort scalp cosmetic trials",
        "precautions": "For external scalp use only; avoid broken skin.",
    },
    "procapil": {
        **VERIFIED_INGREDIENT_KNOWLEDGE["procapil"],
        "evidence_level": "limited_or_emerging",
        "provenance": "Cosmetic peptide complex formulation studies",
        "precautions": "External scalp application only.",
    },
    "saw palmetto": {
        **VERIFIED_INGREDIENT_KNOWLEDGE["saw palmetto"],
        "evidence_level": "limited_or_emerging",
        "provenance": "Botanical extract literature (mixed clinical evidence)",
        "precautions": "Consult a physician before oral use if taking hormonal or blood-thinning medications.",
    },
    "biotin": {
        **VERIFIED_INGREDIENT_KNOWLEDGE["biotin"],
        "evidence_level": "limited_or_emerging",
        "provenance": "NIH Office of Dietary Supplements (strongest evidence in overt deficiency)",
        "precautions": "High-dose supplemental biotin (>2.5mg/day) can interfere with diagnostic thyroid and cardiac troponin blood tests.",
    },
    "ashwagandha": {
        **VERIFIED_INGREDIENT_KNOWLEDGE["ashwagandha"],
        "evidence_level": "limited_or_emerging",
        "provenance": "Standardized adaptogen clinical trials (Withania somnifera)",
        "precautions": "Consult a physician before use if pregnant, nursing, or managing thyroid/autoimmune conditions.",
    },
    "vitamin d3": {
        "what_is_it": "Cholecalciferol, the fat-soluble form of Vitamin D.",
        "what_it_does": "Facilitates intestinal calcium absorption and supports normal bone mineralization and immune cell function.",
        "concern_targets": ["bone", "immunity", "nutrition", "growth", "kids", "vitality"],
        "evidence_level": "well_established",
        "provenance": "NIH Office of Dietary Supplements Vitamin D Monograph",
        "precautions": "Adhere strictly to age-appropriate labeled serving guidance; excessive Vitamin D intake can cause hypercalcemia.",
    },
    "vitamin c": {
        "what_is_it": "Ascorbic acid or stabilized ascorbate derivative, an essential water-soluble antioxidant.",
        "what_it_does": "In nutrition supports collagen formation and iron absorption; topically brightens dull skin tone and counters oxidative stress.",
        "concern_targets": ["pigmentation", "tone", "dullness", "immunity", "nutrition"],
        "evidence_level": "well_established",
        "provenance": "NIH Office of Dietary Supplements & dermatological antioxidant literature",
        "precautions": "Pure low-pH L-Ascorbic Acid serums may sting sensitive skin.",
    },
    "algal dha": {
        **VERIFIED_INGREDIENT_KNOWLEDGE["algal dha"],
        "evidence_level": "well_established",
        "provenance": "Pediatric nutrition & Omega-3 fatty acid reference literature",
        "precautions": "Verify child age suitability and allergen disclosures on product packaging.",
    },
    "sprouted ragi": {
        **VERIFIED_INGREDIENT_KNOWLEDGE["sprouted ragi"],
        "evidence_level": "well_established",
        "provenance": "Food chemistry & pediatric grain bioavailability literature",
        "precautions": "Check packaging for tree nut or cross-contact allergen warnings.",
    },
    "ketoconazole": {
        "what_is_it": "An imidazole antifungal agent used in medicated scalp cleansers.",
        "what_it_does": "Targets Malassezia yeast on the scalp associated with flaking and dandruff.",
        "concern_targets": ["dandruff", "scalp", "flaking", "itch"],
        "evidence_level": "well_established",
        "provenance": "Clinical dermatology seborrheic/dandruff guidelines",
        "precautions": "Follow contact-time and frequency instructions on label; discontinue if persistent scalp irritation develops.",
    },
    "sodium lauryl sulfate": {
        "what_is_it": "An anionic surfactant cleansing agent (SLS).",
        "what_it_does": "Creates lather and removes heavy oils and buildup from skin or hair.",
        "concern_targets": ["cleanser", "shampoo"],
        "evidence_level": "well_established",
        "provenance": "Cosmetic Ingredient Review (CIR) Safety Assessment",
        "precautions": "Can be stripping or irritating for dry, sensitive, or eczema-prone skin and scalp.",
    },
    "fragrance": {
        "what_is_it": "Aromatic compounds added to scent cosmetic formulations (listed as Parfum/Fragrance).",
        "what_it_does": "Provides sensory scent only; delivers no biological skin or hair care benefit.",
        "concern_targets": [],
        "evidence_level": "well_established",
        "provenance": "Contact dermatitis & cosmetic safety literature",
        "precautions": "Common trigger for contact sensitivity in reactive or sensitive skin types.",
    },
}

_SENSITIVITY_SYNONYMS: Dict[str, List[str]] = {
    "sulfate": ["sodium lauryl sulfate", "sodium laureth sulfate", "sls", "sles"],
    "paraben": ["methylparaben", "propylparaben", "butylparaben", "ethylparaben"],
    "fragrance": ["parfum", "fragrance", "essential oil", "linalool", "limonene"],
    "alcohol": ["alcohol denat", "denatured alcohol", "isopropyl alcohol"],
    "zinc": ["zinc pca", "zinc bisglycinate", "zinc chloride", "zinc oxide", "zinc"],
    "nuts": ["almond", "walnut", "peanut", "cashew", "prunus dulcis", "juglans regia", "tree nut"],
    "dairy": ["milk", "whey", "casein", "lactose"],
    "gluten": ["wheat", "barley", "rye", "gluten"],
    "soy": ["soy", "soybean", "lecithin"],
}

GROQ_SCANNER_SYSTEM_PROMPT = """You are Mosi's structured product-label interpreter for Mosaic SmartCare.
You analyze OCR text from ANY skincare, haircare, or nutrition product (Mosaic brands or external brands).

STRICT GROUNDING RULES:
1. Return VALID JSON ONLY matching the exact requested keys.
2. NEVER invent concentrations (%), serving sizes, age limits, or manufacturer claims not written in the OCR text.
3. NEVER invent PubMed IDs, study titles, or URLs. Leave unknown fields null or empty.
4. Separate OCR facts from AI classification. Never present an inference as a label fact.
5. Never diagnose diseases, prescribe supplement dosages, or promise growth/immunity/cure results.

Return JSON with keys:
{
  "product_name": string or null,
  "brand": string or null,
  "category": "skincare" | "haircare" | "nutrition" | "unknown",
  "subcategory": string or null,
  "category_confidence": number between 0.0 and 1.0,
  "intended_target_summary": string,
  "ingredient_summaries": [
    {
      "name": string,
      "what_is_it": string,
      "what_does_it_do": string,
      "precautions": string or null
    }
  ],
  "missing_information": [string],
  "mosi_summary": string (warm, plain-English 2-3 sentence non-diagnostic summary)
}
"""


async def _run_groq_structured_analysis(
    text: str,
    selected_category: ScannerCategory,
    selected_subcategory: Optional[str],
) -> Tuple[Optional[dict], str, List[str]]:
    """
    Call GroqCloud with strict JSON output and automatic key rotation.
    Handles invalid/malformed JSON or offline API gracefully without crashing.
    """
    settings = get_settings()
    keys = settings.groq_keys_list
    if not keys:
        return None, "deterministic_label_parser", ["GroqCloud AI key unavailable; using deterministic label analysis."]

    core_repo = get_core_repo()
    rag = GroqRAGService(core_repo)
    warnings: List[str] = []

    user_prompt = (
        f"Confirmed/Selected Category Hint: {selected_category} (Subcategory: {selected_subcategory or 'unspecified'})\n"
        f"Normalized Product Label Text:\n\"\"\"\n{text[:5000]}\n\"\"\"\n\n"
        "Analyze strictly according to the JSON schema."
    )

    attempts = 0
    max_attempts = len(keys)
    while attempts < max_attempts:
        try:
            client = rag._get_active_client()
            resp = await client.chat.completions.create(
                model=settings.GROQ_MODEL,
                messages=[
                    {"role": "system", "content": GROQ_SCANNER_SYSTEM_PROMPT},
                    {"role": "user", "content": user_prompt},
                ],
                temperature=0.15,
                max_tokens=900,
                response_format={"type": "json_object"},
                timeout=18.0,
            )
            raw_content = (resp.choices[0].message.content or "").strip()
            # Strip markdown code fences if model wraps JSON
            if raw_content.startswith("```"):
                raw_content = re.sub(r"^```(?:json)?\s*|\s*```$", "", raw_content, flags=re.DOTALL).strip()

            parsed = json.loads(raw_content)
            if not isinstance(parsed, dict):
                raise ValueError("Groq response JSON is not an object")

            # Validate critical enum boundaries
            cat = str(parsed.get("category", "unknown")).lower()
            if cat not in ("skincare", "haircare", "nutrition", "unknown"):
                parsed["category"] = "unknown"
            return parsed, settings.GROQ_MODEL, warnings
        except json.JSONDecodeError:
            logger.warning("GroqCloud returned malformed JSON on scanner analysis; falling back cleanly.")
            return None, "deterministic_label_parser", ["AI output format could not be verified; showing deterministic label facts."]
        except Exception as exc:
            logger.warning("GroqCloud scanner call failed (%s); rotating key.", type(exc).__name__)
            if len(keys) > 1:
                rag._rotate_to_next_key()
            attempts += 1

    return None, "deterministic_label_parser", ["GroqCloud temporarily unreachable; showing deterministic label interpretation."]


def _parse_age_bounds(age_text: Optional[str]) -> Tuple[Optional[int], Optional[int], bool]:
    """
    Parse declared age bounds from label text: returns (min_age, max_age, adult_only).
    """
    if not age_text:
        return None, None, False
    low = age_text.lower()
    if "not for children" in low or "adult" in low or "18+" in low:
        return 18, None, True

    range_m = re.search(r"(\d+)\s*(?:\-|to)\s*(\d+)", low)
    if range_m:
        return int(range_m.group(1)), int(range_m.group(2)), False

    plus_m = re.search(r"(\d+)\s*\+", low)
    if plus_m:
        return int(plus_m.group(1)), None, int(plus_m.group(1)) >= 18

    return None, None, False


def _child_age_group_bounds(age_group: Optional[str]) -> Optional[Tuple[int, int]]:
    mapping = {
        "2-4": (2, 4),
        "5-8": (5, 8),
        "9-12": (9, 12),
        "13+": (13, 17),
    }
    return mapping.get((age_group or "").strip())


def _match_avoidances_and_allergens(
    avoid_list: List[str],
    sensitivities: List[str],
    ingredient_list: List[str],
    allergen_declarations: List[str],
    full_text_low: str,
) -> Tuple[List[str], List[str]]:
    """Detect user preference conflicts and allergen declarations safely."""
    pref_conflicts: List[str] = []
    allergen_warnings: List[str] = []

    ing_joined = " | ".join(ingredient_list).lower()
    allergen_joined = " | ".join(allergen_declarations).lower()

    for term in avoid_list:
        t = term.lower().strip()
        if not t:
            continue
        synonyms = _SENSITIVITY_SYNONYMS.get(t, [t])
        if any(syn in ing_joined or syn in full_text_low for syn in synonyms):
            pref_conflicts.append(f"Contains '{term}', which is in your avoid list.")

    for sens in sensitivities:
        s = sens.lower().strip()
        if not s:
            continue
        synonyms = _SENSITIVITY_SYNONYMS.get(s, [s])
        if any(syn in allergen_joined or syn in ing_joined or syn in full_text_low for syn in synonyms):
            allergen_warnings.append(f"Potential allergen/sensitivity match detected: {sens}.")

    for decl in allergen_declarations:
        allergen_warnings.append(f"Label allergen declaration: {decl}")

    return sorted(list(set(pref_conflicts))), sorted(list(set(allergen_warnings)))


def compute_universal_compatibility(
    category: ScannerCategory,
    subcategory: Optional[str],
    fields: ExtractedLabelFields,
    full_text: str,
    matched_catalogue: Optional[ProductDetailResponse],
    wellness_profile: Optional[WellnessProfileResponse],
    core_profile: Optional[ProfileResponse],
    preferences: Optional[ProductPreferencesResponse],
    guardian_confirmed_override: Optional[bool] = None,
    user_routines: Optional[List[Any]] = None,
) -> ScannerCompatibilitySummary:
    """
    Deterministic category-aware compatibility evaluation (GroqCloud NEVER decides scores).
    Handles Skincare, Haircare, Nutrition, Child/Little Joys Safeguards, and Indeterminate states.
    """
    low_text = full_text.lower()
    avoid_list = list(preferences.avoid_ingredients) if preferences else []
    sensitivities = list(preferences.known_sensitivities) if preferences else []

    pref_conflicts, allergen_warnings = _match_avoidances_and_allergens(
        avoid_list=avoid_list,
        sensitivities=sensitivities,
        ingredient_list=fields.ingredient_list,
        allergen_declarations=fields.allergen_declarations,
        full_text_low=low_text,
    )

    match_reasons: List[str] = []
    safety_warnings: List[str] = []
    missing_info: List[str] = []
    requires_prof_guidance = False
    guardian_required = False
    age_status = "not_applicable"

    # High-risk medical / pregnancy / interaction detection
    high_risk_terms = ["pregnant", "pregnancy", "nursing", "hypertension", "thyroid", "diabetes", "medication", "prescription"]
    if any(k in low_text for k in high_risk_terms):
        requires_prof_guidance = True
        safety_warnings.append(
            "Label notes health, pregnancy, or diagnostic-test precautions. Consult a licensed healthcare practitioner before use."
        )

    # Child / Pediatric Safeguards (HIGH PRIORITY)
    is_child_product = (
        "little joys" in low_text
        or "children" in low_text
        or "kids" in low_text
        or (subcategory or "").lower() == "children's nutrition"
        or (matched_catalogue is not None and matched_catalogue.brand_id == "little_joys")
    )
    is_child_recipient = bool(
        (wellness_profile and (wellness_profile.shopping_for == "child" or "children's nutrition" in [c.lower() for c in wellness_profile.selected_categories]))
        or (core_profile and core_profile.is_parent_guardian and core_profile.child_age_group)
    )

    if is_child_product or is_child_recipient:
        age_status = "unknown_age_suitability"
        guardian_auth = bool(
            guardian_confirmed_override is True
            or (core_profile and core_profile.is_parent_guardian and core_profile.guardian_consent_confirmed)
        )
        if not guardian_auth:
            guardian_required = True
            requires_prof_guidance = True
            safety_warnings.append(
                "Parent/guardian authorization is required before assessing products for children."
            )
            return ScannerCompatibilitySummary(
                status="unable_to_assess",
                compatibility_score=None,
                match_reasons=[],
                preference_conflicts=pref_conflicts,
                safety_warnings=safety_warnings,
                allergen_warnings=allergen_warnings,
                missing_information=["Verified parent/guardian consent"],
                evidence_confidence="low",
                requires_professional_guidance=True,
                guardian_authorisation_required=True,
                age_suitability_status="unknown_age_suitability",
                explanation="This scan involves pediatric care. Confirm guardian authorization in your profile or assessment before proceeding, and consult a pediatrician for supplement decisions.",
            )

        min_age, max_age, adult_only = _parse_age_bounds(fields.intended_age_range)
        recorded_age_group = core_profile.child_age_group if core_profile else None
        recorded_bounds = _child_age_group_bounds(recorded_age_group)

        # Case 1: Adult supplement/product evaluated for a child
        if adult_only or (matched_catalogue and matched_catalogue.brand_id in ("man_matters", "be_bodywise")):
            return ScannerCompatibilitySummary(
                status="not_recommended",
                compatibility_score=None,
                match_reasons=[],
                preference_conflicts=pref_conflicts,
                safety_warnings=[
                    *safety_warnings,
                    "Formulated for adults and not suitable for children.",
                ],
                allergen_warnings=allergen_warnings,
                missing_information=missing_info,
                evidence_confidence="high",
                requires_professional_guidance=True,
                guardian_authorisation_required=False,
                age_suitability_status="restricted_age",
                explanation="This product is intended for adults and is not recommended for pediatric use.",
            )

        # Case 2: Child age recorded, check label age bounds
        if not fields.intended_age_range:
            requires_prof_guidance = True
            missing_info.append("Declared age suitability not found on scanned label.")
            return ScannerCompatibilitySummary(
                status="unable_to_assess",
                compatibility_score=None,
                match_reasons=[],
                preference_conflicts=pref_conflicts,
                safety_warnings=[
                    *safety_warnings,
                    "Product age suitability could not be established from the scanned text. Consult a pediatrician before giving any supplement to a child.",
                ],
                allergen_warnings=allergen_warnings,
                missing_information=missing_info,
                evidence_confidence="low",
                requires_professional_guidance=True,
                guardian_authorisation_required=False,
                age_suitability_status="unknown_age_suitability",
                explanation="Declared age suitability could not be established from the label. Verify packaging directly and consult a healthcare professional.",
            )

        if recorded_bounds and min_age is not None:
            child_low, child_high = recorded_bounds
            if child_high < min_age or (max_age is not None and child_low > max_age):
                return ScannerCompatibilitySummary(
                    status="not_recommended",
                    compatibility_score=None,
                    match_reasons=[],
                    preference_conflicts=pref_conflicts,
                    safety_warnings=[
                        *safety_warnings,
                        f"Label indicates suitability for '{fields.intended_age_range}', which does not match the recorded child age group ({recorded_age_group}).",
                    ],
                    allergen_warnings=allergen_warnings,
                    missing_information=missing_info,
                    evidence_confidence="high",
                    requires_professional_guidance=True,
                    guardian_authorisation_required=False,
                    age_suitability_status="restricted_age",
                    explanation=f"Not recommended for age group {recorded_age_group} based on declared label age suitability ({fields.intended_age_range}).",
                )
            age_status = "appropriate"
            match_reasons.append(f"Declared age suitability ({fields.intended_age_range}) aligns with recorded child age group ({recorded_age_group}).")
        elif not recorded_bounds:
            requires_prof_guidance = True
            missing_info.append("Child's recorded age group is missing from profile.")

    # Reuse Phase 6.1 engine directly if matched to verified Mosaic catalogue product!
    if matched_catalogue is not None:
        user_brands = core_profile.selected_brands if (core_profile and core_profile.selected_brands) else None
        p61 = compute_deterministic_compatibility(
            product=matched_catalogue,
            profile=wellness_profile,
            preferences=preferences,
            user_routines=user_routines,
            user_brands=user_brands,
        )
        if p61.is_hard_excluded:
            return ScannerCompatibilitySummary(
                status="not_recommended",
                compatibility_score=None,
                match_reasons=[],
                preference_conflicts=pref_conflicts,
                safety_warnings=p61.safety_exclusions + safety_warnings,
                allergen_warnings=allergen_warnings,
                missing_information=p61.missing_information,
                evidence_confidence="high",
                requires_professional_guidance=requires_prof_guidance,
                guardian_authorisation_required=guardian_required,
                age_suitability_status=age_status,
                explanation=p61.short_personalized_reason,
            )
        if pref_conflicts or allergen_warnings:
            return ScannerCompatibilitySummary(
                status="not_recommended",
                compatibility_score=min(p61.compatibility_score, 30),
                match_reasons=p61.detailed_match_reasons,
                preference_conflicts=pref_conflicts,
                safety_warnings=safety_warnings,
                allergen_warnings=allergen_warnings,
                missing_information=p61.missing_information,
                evidence_confidence="high",
                requires_professional_guidance=requires_prof_guidance,
                guardian_authorisation_required=guardian_required,
                age_suitability_status=age_status,
                explanation="Contains ingredient(s) matching your avoidances or sensitivity declarations.",
            )
        if p61.match_status == "unassessed":
            return ScannerCompatibilitySummary(
                status="limited_information",
                compatibility_score=None,
                match_reasons=[],
                preference_conflicts=[],
                safety_warnings=safety_warnings,
                allergen_warnings=allergen_warnings,
                missing_information=p61.missing_information,
                evidence_confidence="moderate",
                requires_professional_guidance=requires_prof_guidance,
                guardian_authorisation_required=guardian_required,
                age_suitability_status=age_status,
                explanation="Complete Mosi's assessment to calculate a personalized match score for this verified Mosaic product.",
            )

        mapped_status = "good_match" if p61.compatibility_score >= 70 else "potential_match"
        return ScannerCompatibilitySummary(
            status=mapped_status,
            compatibility_score=p61.compatibility_score,
            match_reasons=p61.detailed_match_reasons,
            preference_conflicts=[],
            safety_warnings=safety_warnings,
            allergen_warnings=allergen_warnings,
            missing_information=p61.missing_information,
            evidence_confidence="high",
            requires_professional_guidance=requires_prof_guidance,
            guardian_authorisation_required=guardian_required,
            age_suitability_status=age_status,
            explanation=p61.short_personalized_reason,
        )

    # External product deterministic compatibility calculation
    if category == "unknown" or (len(fields.ingredient_list) == 0 and not fields.nutrition_facts):
        missing_info.append("Insufficient verified ingredient or category information from the label.")
        return ScannerCompatibilitySummary(
            status="unable_to_assess",
            compatibility_score=None,
            match_reasons=[],
            preference_conflicts=pref_conflicts,
            safety_warnings=safety_warnings,
            allergen_warnings=allergen_warnings,
            missing_information=missing_info,
            evidence_confidence="low",
            requires_professional_guidance=requires_prof_guidance,
            guardian_authorisation_required=guardian_required,
            age_suitability_status=age_status,
            explanation="Unable to assess compatibility reliably because key ingredients or product category could not be verified from the label.",
        )

    if pref_conflicts or allergen_warnings:
        return ScannerCompatibilitySummary(
            status="not_recommended",
            compatibility_score=20,
            match_reasons=[],
            preference_conflicts=pref_conflicts,
            safety_warnings=safety_warnings,
            allergen_warnings=allergen_warnings,
            missing_information=missing_info,
            evidence_confidence="moderate",
            requires_professional_guidance=requires_prof_guidance or bool(allergen_warnings),
            guardian_authorisation_required=guardian_required,
            age_suitability_status=age_status,
            explanation="This product contains ingredients or allergens flagged against your saved preferences or sensitivities.",
        )

    has_assessment = bool(wellness_profile and (wellness_profile.stated_concerns or wellness_profile.selected_categories))
    if not has_assessment:
        missing_info.append("User wellness assessment is incomplete.")
        return ScannerCompatibilitySummary(
            status="limited_information",
            compatibility_score=None,
            match_reasons=[],
            preference_conflicts=[],
            safety_warnings=safety_warnings,
            allergen_warnings=allergen_warnings,
            missing_information=missing_info,
            evidence_confidence="low",
            requires_professional_guidance=requires_prof_guidance,
            guardian_authorisation_required=guardian_required,
            age_suitability_status=age_status,
            explanation="Ingredients were read from the label, but your wellness assessment is incomplete. Take Mosi's assessment for personalized scoring.",
        )

    # Deterministic scoring for external products (40 concerns + 30 skin/scalp/diet + 30 baseline compatibility when clean)
    score = 30
    user_concerns = [c.lower() for c in (wellness_profile.stated_concerns if wellness_profile else [])]
    ing_blob = " ".join(fields.ingredient_list).lower()

    matched_active_hits = 0
    for key, kb in VERIFIED_EXTERNAL_INGREDIENTS.items():
        if key in ing_blob:
            targets = kb.get("concern_targets", [])
            if any(t in c for t in targets for c in user_concerns):
                matched_active_hits += 1
                match_reasons.append(f"Contains {key.title()}, which aligns with your stated wellness concerns.")

    if matched_active_hits >= 2:
        score += 40
    elif matched_active_hits == 1:
        score += 30

    skin_type = (
        wellness_profile.user_confirmed_classifications.get("skin_type")
        or wellness_profile.characteristics.get("skin_type")
    ) if wellness_profile else None
    scalp_type = (
        wellness_profile.user_confirmed_classifications.get("scalp_type")
        or wellness_profile.characteristics.get("scalp_type")
    ) if wellness_profile else None

    if category == "skincare":
        if not skin_type:
            missing_info.append("Skin type not recorded in your profile.")
        else:
            st = str(skin_type).lower()
            if st in ("dry", "sensitive") and "sodium lauryl sulfate" in ing_blob:
                score = max(10, score - 20)
                safety_warnings.append("Contains harsh cleansing surfactants (SLS) that may feel stripping for dry/sensitive skin.")
            else:
                score += 25
                match_reasons.append(f"No known surfactant/active conflicts detected for your {st} skin profile.")
    elif category == "haircare":
        if not scalp_type:
            missing_info.append("Scalp type not recorded in your profile.")
        else:
            score += 25
            match_reasons.append(f"Formulation aligns with your {scalp_type} scalp care goals.")
    elif category == "nutrition":
        if is_child_product and not is_child_recipient:
            safety_warnings.append("This appears to be a children's nutrition formula; verify adult dosing suitability.")
        else:
            score += 25

    score = max(0, min(100, score))
    if not match_reasons and score < 55:
        return ScannerCompatibilitySummary(
            status="limited_information",
            compatibility_score=score,
            match_reasons=[],
            preference_conflicts=[],
            safety_warnings=safety_warnings,
            allergen_warnings=allergen_warnings,
            missing_information=missing_info,
            evidence_confidence="moderate",
            requires_professional_guidance=requires_prof_guidance,
            guardian_authorisation_required=guardian_required,
            age_suitability_status=age_status,
            explanation="No ingredient conflicts detected, though strong concern-targeted actives for your profile were limited.",
        )

    final_status = "good_match" if score >= 70 else "potential_match"
    return ScannerCompatibilitySummary(
        status=final_status,
        compatibility_score=score,
        match_reasons=match_reasons or ["No avoidances or conflicting actives detected against your profile."],
        preference_conflicts=[],
        safety_warnings=safety_warnings,
        allergen_warnings=allergen_warnings,
        missing_information=missing_info,
        evidence_confidence="moderate",
        requires_professional_guidance=requires_prof_guidance,
        guardian_authorisation_required=guardian_required,
        age_suitability_status=age_status,
        explanation=(
            match_reasons[0]
            if match_reasons
            else "Aligned with your profile preferences with no flagged ingredient conflicts."
        ),
    )


def _build_ingredient_analyses(
    fields: ExtractedLabelFields,
    groq_data: Optional[dict],
    matched_catalogue: Optional[ProductDetailResponse],
    wellness_profile: Optional[WellnessProfileResponse],
) -> List[ScannedIngredientAnalysis]:
    """Assemble grounded 4-question ingredient explanations with honest evidence provenance."""
    user_concerns = [c.lower() for c in (wellness_profile.stated_concerns if wellness_profile else [])]
    groq_ing_map: Dict[str, dict] = {}
    if groq_data and isinstance(groq_data.get("ingredient_summaries"), list):
        for item in groq_data["ingredient_summaries"]:
            if isinstance(item, dict) and item.get("name"):
                groq_ing_map[str(item["name"]).lower()] = item

    # Catalogue citation provenance if matched
    catalogue_source_title = matched_catalogue.sources[0].title if (matched_catalogue and matched_catalogue.sources) else None
    catalogue_source_url = matched_catalogue.sources[0].external_url if (matched_catalogue and matched_catalogue.sources) else None

    # Candidate ingredient names: prefer OCR extracted list, supplement with catalogue only if matched
    names_to_analyze = list(fields.ingredient_list)
    if not names_to_analyze and matched_catalogue:
        names_to_analyze = [ing.name for ing in matched_catalogue.ingredients]

    results: List[ScannedIngredientAnalysis] = []
    seen = set()

    for raw_name in names_to_analyze[:12]:
        clean_name = re.sub(r"\([^)]*\)", "", raw_name).strip()
        key_lower = clean_name.lower()
        if not clean_name or key_lower in seen:
            continue
        seen.add(key_lower)

        # Declared concentration strictly from OCR declared map or explicit parenthetical %/mg/mcg
        declared_conc: Optional[str] = None
        for k, v in fields.declared_concentrations.items():
            if k.lower() in key_lower or key_lower in k.lower():
                declared_conc = v
                break
        if not declared_conc:
            paren_m = re.search(r"\((\d+(?:\.\d+)?\s*(?:%|mg|mcg|ug|g|IU))\)", raw_name, re.IGNORECASE)
            if paren_m:
                declared_conc = paren_m.group(1)

        # Match verified reference
        ref_entry = None
        for ref_key, ref_val in VERIFIED_EXTERNAL_INGREDIENTS.items():
            if ref_key in key_lower or key_lower in ref_key:
                ref_entry = ref_val
                break

        groq_item = None
        for g_key, g_val in groq_ing_map.items():
            if g_key in key_lower or key_lower in g_key:
                groq_item = g_val
                break

        if ref_entry:
            what_is_it = ref_entry["what_is_it"]
            what_it_does = ref_entry["what_it_does"]
            precautions = ref_entry.get("precautions")
            ev_level = ref_entry.get("evidence_level", "limited_or_emerging")
            ev_prov = catalogue_source_title or ref_entry.get("provenance", "Verified formulation reference")
            ev_url = catalogue_source_url
            matched_targets = [t for t in ref_entry.get("concern_targets", []) if any(t in c for c in user_concerns)]
            if matched_targets:
                why_matters = f"Relevant to your stated focus on {', '.join(matched_targets)}."
            else:
                why_matters = "Included as an active or supporting component in this formulation."
        elif groq_item:
            what_is_it = str(groq_item.get("what_is_it") or f"A labeled formulation ingredient ({clean_name}).")
            what_it_does = str(groq_item.get("what_does_it_do") or "Supports product texture, stability, or general formulation role.")
            precautions = groq_item.get("precautions")
            ev_level = "unavailable"
            ev_prov = "AI summary of general formulation chemistry; no independent clinical source linked."
            ev_url = None
            why_matters = "Listed on the product label; verify individual tolerance via patch test if sensitive."
        else:
            what_is_it = f"A cosmetic or nutritional ingredient declared on the label ({clean_name})."
            what_it_does = "No verified monograph entry matched locally; see packaging for manufacturer-stated purpose."
            precautions = None
            ev_level = "unavailable"
            ev_prov = "Verified clinical monograph unavailable in local reference."
            ev_url = None
            why_matters = "Included in the scanned formula; no direct concern mapping found."

        results.append(
            ScannedIngredientAnalysis(
                name=clean_name,
                declared_concentration=declared_conc,
                what_is_it=what_is_it,
                what_does_it_do=what_it_does,
                why_it_matters_to_user=why_matters,
                precautions=precautions,
                evidence_level=ev_level,
                evidence_provenance=ev_prov,
                evidence_url=ev_url,
            )
        )

    return results


async def run_universal_analysis(
    user: UserContext,
    req: ScannerAnalyseRequest,
) -> ScannerAnalyseResponse:
    """Execute complete Phase 8A structured product analysis & compatibility report."""
    core_repo = get_core_repo()
    phase5_repo = get_phase5_repository()
    ocr_service = OcrService(core_repo)

    effective_text = ocr_service.normalize_label_text(req.corrected_text or req.ocr_text)
    fields = ocr_service.extract_structured_label_fields(effective_text)
    if req.product_name_override:
        fields.product_name = req.product_name_override.strip()
    if req.brand_override:
        fields.brand = req.brand_override.strip()

    # Check verified Mosaic catalogue match
    cat_match = ocr_service.parse_label_and_match_catalogue(effective_text)
    matched_catalogue: Optional[ProductDetailResponse] = (
        cat_match["matched_product"] if cat_match.get("is_catalogue_verified") else None
    )

    # Category selection (user-confirmed overrides heuristic)
    suggested_cat, suggested_subcat, heur_conf = ocr_service.suggest_category_from_text(effective_text, fields)
    effective_category: ScannerCategory = (
        req.selected_category if req.selected_category != "unknown" else suggested_cat
    )
    effective_subcat = req.selected_subcategory or suggested_subcat

    # Structured GroqCloud interpretation
    groq_data, model_used, warnings = await _run_groq_structured_analysis(
        text=effective_text,
        selected_category=effective_category,
        selected_subcategory=effective_subcat,
    )

    if groq_data and req.selected_category == "unknown":
        g_cat = str(groq_data.get("category", "unknown")).lower()
        if g_cat in ("skincare", "haircare", "nutrition"):
            effective_category = g_cat  # type: ignore
            effective_subcat = effective_subcat or groq_data.get("subcategory")

    wellness_profile = phase5_repo.get_or_create_wellness_profile(user)
    core_profile = core_repo.get_or_create_profile(user)
    preferences = phase5_repo.get_product_preferences(user)
    user_routines = core_repo.list_routines(user)

    compatibility = compute_universal_compatibility(
        category=effective_category,
        subcategory=effective_subcat,
        fields=fields,
        full_text=effective_text,
        matched_catalogue=matched_catalogue,
        wellness_profile=wellness_profile,
        core_profile=core_profile,
        preferences=preferences,
        guardian_confirmed_override=req.guardian_confirmed,
        user_routines=user_routines,
    )

    ingredients = _build_ingredient_analyses(
        fields=fields,
        groq_data=groq_data,
        matched_catalogue=matched_catalogue,
        wellness_profile=wellness_profile,
    )

    # Identification summary
    resolved_name = (
        (matched_catalogue.title if matched_catalogue else None)
        or fields.product_name
        or (groq_data.get("product_name") if groq_data else None)
        or "Scanned Product"
    )
    resolved_brand = (
        (matched_catalogue.brand_name if matched_catalogue else None)
        or fields.brand
        or (groq_data.get("brand") if groq_data else None)
        or "External / Unspecified Brand"
    )
    id_conf = (
        round(min(0.99, float(cat_match["confidence_score"]) / 100.0), 2)
        if matched_catalogue
        else round(float(groq_data.get("category_confidence", heur_conf)) if groq_data else heur_conf, 2)
    )

    identification = ProductIdentificationSummary(
        product_name=str(resolved_name),
        brand=str(resolved_brand),
        category=effective_category,
        subcategory=effective_subcat,
        identification_confidence=id_conf,
        is_mosaic_catalogue=matched_catalogue is not None,
        catalogue_product_id=matched_catalogue.id if matched_catalogue else None,
    )

    intended_target = (
        (groq_data.get("intended_target_summary") if groq_data else None)
        or (f"{effective_category.title()} formulation" if effective_category != "unknown" else "Category unspecified")
    )
    independent_notes = [
        f"{ing.name}: {ing.evidence_provenance}"
        for ing in ingredients
        if ing.evidence_level != "unavailable"
    ]
    intended_suitability = IntendedSuitabilitySummary(
        target_audience_or_type=str(intended_target),
        declared_age_suitability=fields.intended_age_range or ("Adult / general label" if not compatibility.age_suitability_status.startswith("unknown") else None),
        manufacturer_claims=fields.manufacturer_claims,
        independent_evidence_notes=independent_notes[:5],
    )

    potential_concerns = PotentialConcernsSummary(
        ingredient_avoidances=compatibility.preference_conflicts,
        allergens=compatibility.allergen_warnings,
        missing_information=compatibility.missing_information + [f"Label missing: {m}" for m in fields.missing_fields[:4]],
        precautions=list(set(compatibility.safety_warnings + fields.warnings_and_precautions)),
    )

    unknown_info = list(fields.missing_fields)
    if groq_data and isinstance(groq_data.get("missing_information"), list):
        for m in groq_data["missing_information"]:
            if isinstance(m, str) and m not in unknown_info:
                unknown_info.append(m)

    if compatibility.requires_professional_guidance:
        mosi_final = (
            f"{compatibility.explanation} Because this involves child suitability, allergens, or medical precautions, "
            "I recommend reviewing the full label with a qualified healthcare professional."
        )
    elif groq_data and groq_data.get("mosi_summary"):
        mosi_final = f"{groq_data['mosi_summary']} ({compatibility.explanation})"
    else:
        mosi_final = f"I reviewed {resolved_name} for your profile. {compatibility.explanation}"

    return ScannerAnalyseResponse(
        identification=identification,
        compatibility=compatibility,
        ingredient_breakdown=ingredients,
        intended_suitability=intended_suitability,
        potential_concerns=potential_concerns,
        mosi_final_explanation=mosi_final,
        ocr_extracted_facts=fields,
        ai_inferred_classifications={
            "category": effective_category,
            "subcategory": effective_subcat,
            "confidence": id_conf,
        },
        unknown_information=unknown_info,
        ai_model=model_used,
        analysis_warnings=warnings,
    )
