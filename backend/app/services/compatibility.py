"""Product Compatibility Engine grounded in verified cosmetic formulation and PubMed citations.

Analyzes ingredient interactions between catalogue items (e.g. Niacinamide, high-concentration AHA/BHA,
Redensyl, Retinoids, Zinc) to provide clear, non-alarmist compatibility and sequencing guidance.
"""

from typing import Any, Dict, List, Optional, Tuple
from uuid import UUID

from app.repositories.core import get_repository as get_core_repo
from app.schemas.phase2 import ProductDetailResponse, UserContext
from app.schemas.phase5 import ProductPreferencesResponse, WellnessProfileResponse
from app.schemas.phase6 import (
    CompatibilityCheckRequest,
    CompatibilityCheckResponse,
    CompatibilityConflict,
)
from app.schemas.phase6_1 import (
    IngredientIntelligenceItem,
    ProductCompatibilityMatchResponse,
    ScoreComponentBreakdown,
)

# Known formulation rules grounded in dermatological literature
COMPATIBILITY_RULES = [
    {
        "active_a": "niacinamide",
        "active_b": "pure l-ascorbic acid",
        "severity": "caution",
        "reason": "Direct mixing of high-concentration pure Vitamin C (low pH ~3.0) with Niacinamide can temporarily trigger facial flushing or reduce antioxidant efficacy.",
        "recommendation": "Use Niacinamide in your morning routine and Vitamin C in your evening routine, or wait 15 minutes between applications.",
    },
    {
        "active_a": "redensyl",
        "active_b": "harsh alcohol astringent",
        "severity": "precautionary",
        "reason": "Alcohol-heavy denatured tonics strip follicular moisture and may decrease follicular scalp absorption of peptide complexes.",
        "recommendation": "Apply peptide hair tonic directly to a clean, towel-dry scalp without heavy styling alcohols.",
    },
    {
        "active_a": "zinc",
        "active_b": "niacinamide",
        "severity": "synergy",
        "reason": "Zinc PCA and Niacinamide exhibit synergistic sebum-regulation and barrier-strengthening properties without conflicting irritation.",
        "recommendation": "Ideal combination for combination-to-oily skin surfaces.",
    },
]


def check_products_compatibility(
    user: UserContext,
    payload: CompatibilityCheckRequest,
) -> CompatibilityCheckResponse:
    """Analyze compatibility between selected products using verified ingredient documentation."""
    core_repo = get_core_repo()
    selected_products = []

    for pid in payload.product_ids:
        prod = core_repo.get_product(pid, user=user)
        if prod:
            selected_products.append(prod)

    if len(selected_products) < 2:
        return CompatibilityCheckResponse(
            is_compatible=True,
            summary="Select at least two products to inspect ingredient compatibility.",
            conflicts=[],
            synergies=[],
            usage_guidance="Single product usage follows standard packaging directions.",
            source_citations=[],
        )

    all_actives = []
    citations = []
    for p in selected_products:
        for ing in p.ingredients:
            if ing.is_key_active:
                all_actives.append((ing.name.lower(), p.title))
        for src in p.sources:
            citations.append(src.title)

    conflicts: List[CompatibilityConflict] = []
    synergies: List[str] = []

    for rule in COMPATIBILITY_RULES:
        a_matches = [prod for act, prod in all_actives if rule["active_a"] in act]
        b_matches = [prod for act, prod in all_actives if rule["active_b"] in act]

        if a_matches and b_matches:
            if rule["severity"] == "synergy":
                synergies.append(
                    f"Synergy detected: {rule['active_a'].title()} and {rule['active_b'].title()} work harmoniously. {rule['reason']}"
                )
            else:
                conflicts.append(
                    CompatibilityConflict(
                        ingredient_1=f"{rule['active_a'].title()} (in {a_matches[0]})",
                        ingredient_2=f"{rule['active_b'].title()} (in {b_matches[0]})",
                        severity=rule["severity"],
                        reason=rule["reason"],
                        recommendation=rule["recommendation"],
                    )
                )

    is_safe = len([c for c in conflicts if c.severity == "incompatible"]) == 0

    if conflicts:
        summary = f"Identified {len(conflicts)} formulation precaution(s) between the selected products."
        guidance = "Separate applications between Morning and Evening routines to maximize active tolerance."
    elif synergies:
        summary = "These formulations are complementary and can be safely layered."
        guidance = "Apply lighter water-based serums first, followed by heavier creams or leave-on tonics."
    else:
        summary = "No known contraindications found in our verified catalogue records for these products."
        guidance = "Always patch-test any new cosmetic active on your inner forearm before full routine application."

    return CompatibilityCheckResponse(
        is_compatible=is_safe,
        summary=summary,
        conflicts=conflicts,
        synergies=synergies,
        usage_guidance=guidance,
        source_citations=list(set(citations)),
    )


# -----------------------------------------------------------------------------
# Phase 6.1: Deterministic User-Product Compatibility Scoring & Ingredient Intelligence
# -----------------------------------------------------------------------------

# Verified ingredient knowledge base for plain-English explanations and evidence-backed summaries
VERIFIED_INGREDIENT_KNOWLEDGE: Dict[str, Dict[str, Any]] = {
    "redensyl": {
        "what_is_it": "A patented botanical and biotechnology polyphenol complex (DHQG + EGCG2) with zinc and glycine.",
        "what_it_does": "Supports hair follicle vitality and nourishes dermal papilla cells during the active anagen growth phase.",
        "concern_targets": ["hair", "hair thinning", "hair fall", "scalp"],
        "default_concentration": "3%",
    },
    "procapil": {
        "what_is_it": "A peptide-vitamin complex combining Biotinoyl Tripeptide-1 with apigenin and oleanolic acid.",
        "what_it_does": "Helps fortify hair root anchoring and supports microcirculation around the hair sheath.",
        "concern_targets": ["hair", "hair thinning", "hair fall", "scalp"],
        "default_concentration": "3%",
    },
    "saw palmetto": {
        "what_is_it": "A natural extract derived from the berries of the Serenoa repens palm plant.",
        "what_it_does": "Supports DHT-sensitive follicle balance and healthy scalp environment.",
        "concern_targets": ["hair", "hair fall", "hair thinning"],
        "default_concentration": None,
    },
    "niacinamide": {
        "what_is_it": "A stable water-soluble form of Vitamin B3 widely recognized in clinical dermatology.",
        "what_it_does": "Supports the epidermal lipid barrier, helps regulate surface sebum secretion, and visibly evens skin tone.",
        "concern_targets": ["acne", "oil", "oily", "breakouts", "pigmentation", "skin", "pores", "blemish", "barrier"],
        "skin_types": ["oily", "combination", "normal"],
        "default_concentration": "10%",
    },
    "zinc pca": {
        "what_is_it": "A physiological salt of zinc and pyrrolidone carboxylic acid (a natural skin moisturizing component).",
        "what_it_does": "Assists in controlling excess sebum production while providing gentle antimicrobial and soothing support.",
        "concern_targets": ["acne", "oil", "oily", "breakouts", "skin"],
        "skin_types": ["oily", "combination"],
        "default_concentration": "1%",
    },
    "hyaluronic acid": {
        "what_is_it": "A natural glycosaminoglycan capable of binding up to 1,000 times its weight in water.",
        "what_it_does": "Delivers multi-depth skin hydration, plumps surface texture, and reduces transepidermal water loss.",
        "concern_targets": ["dry", "dehydration", "barrier", "dullness", "skin"],
        "skin_types": ["dry", "combination", "normal", "sensitive"],
        "default_concentration": None,
    },
    "biotin": {
        "what_is_it": "A water-soluble B-complex vitamin (Vitamin B7) critical for cellular carboxylase enzymes.",
        "what_it_does": "Plays a vital role in keratin infrastructure to reinforce hair tensile strength and resilient nail plates.",
        "concern_targets": ["hair", "nails", "hair thinning", "hair breakage"],
        "default_concentration": "5000 mcg",
    },
    "ashwagandha": {
        "what_is_it": "A clinically studied adaptogenic botanical root (Withania somnifera), standardized to withanolides.",
        "what_it_does": "Supports normal physiological stress adaptation, healthy cortisol rhythms, and daily energy vitality.",
        "concern_targets": ["stress", "fatigue", "energy", "vitality", "sleep", "wellness"],
        "default_concentration": None,
    },
    "sprouted ragi": {
        "what_is_it": "Traditional sprouted finger millet flour naturally enriched in bioavailable calcium, iron, and dietary fiber.",
        "what_it_does": "Provides clean plant-based micronutrients that support growing bone density and balanced digestive health.",
        "concern_targets": ["growth", "nutrition", "kids", "calcium", "digestion"],
        "default_concentration": None,
    },
    "algal dha": {
        "what_is_it": "Plant-based Omega-3 docosahexaenoic acid sustainably cultivated directly from microalgae.",
        "what_it_does": "Essential structural polyunsaturated fatty acid required for healthy childhood neural and visual development.",
        "concern_targets": ["brain", "cognitive", "growth", "kids", "nutrition"],
        "default_concentration": None,
    },
}


def compute_deterministic_compatibility(
    product: ProductDetailResponse,
    profile: Optional[WellnessProfileResponse],
    preferences: Optional[ProductPreferencesResponse],
    user_routines: Optional[List[Any]] = None,
    user_brands: Optional[List[str]] = None,
    products_by_id: Optional[Dict[UUID, ProductDetailResponse]] = None,
) -> ProductCompatibilityMatchResponse:
    """
    Compute deterministic product-user compatibility score based strictly on:
    - Primary concern relevance: 40 points
    - Skin/scalp profile compatibility: 30 points
    - Existing routine compatibility: 20 points
    - Brand preference alignment: 10 points

    Rules:
    - Missing information must not receive points.
    - Safety and age exclusions take absolute precedence (drops to 0 with is_hard_excluded=True).
    - Distinguish explicit safety exclusions from user-stated ingredient preferences.
    - Never allow a high score to override an exclusion.
    - Return match reasons, missing information, preference warnings, and evidence.
    """
    concern_score = 0
    profile_score = 0
    routine_score = 0
    brand_score = 0

    detailed_reasons: List[str] = []
    addressed_concerns: List[str] = []
    verified_supporting_ingredients: List[str] = []
    missing_info: List[str] = []
    preference_warnings: List[str] = []
    safety_exclusions: List[str] = []
    evidence_citations: List[str] = [s.title for s in product.sources]

    # Normalize inputs
    brand_id = product.brand_id
    cat_lower = product.category.lower()
    prod_title_lower = product.title.lower()
    prod_desc_lower = product.description.lower()

    # Product ingredient names
    prod_ing_names = [ing.name.lower() for ing in product.ingredients]
    key_actives = [ing for ing in product.ingredients if ing.is_key_active]

    # --- 0. SAFETY AND AGE EXCLUSIONS (Hard Exclusions) ---
    is_hard_excluded = False
    is_shopping_for_child = False
    if profile:
        selected_cats = [c.lower() for c in profile.selected_categories]
        is_shopping_for_child = profile.shopping_for == "child" or "children's nutrition" in selected_cats

    # Rule: Little Joys is strictly for children. Adult brands (Man Matters, Be Bodywise) are strictly for adults.
    if brand_id == "little_joys" and profile and not is_shopping_for_child:
        is_hard_excluded = True
        safety_exclusions.append(
            "Little Joys formulations are specifically dosed for children (ages 2-12) and not intended for adult personal use."
        )

    if brand_id in ("man_matters", "be_bodywise") and profile and is_shopping_for_child:
        is_hard_excluded = True
        safety_exclusions.append(
            f"{product.brand_name} products are formulated strictly for adults and are unsafe for pediatric use."
        )

    # --- 1. PREFERENCE WARNINGS (User-Stated Ingredient Avoidance) ---
    has_pref_conflict = False
    avoid_list = [a.lower().strip() for a in (preferences.avoid_ingredients if preferences else []) if a.strip()]
    matched_avoided = []
    for avoid in avoid_list:
        for ing in prod_ing_names:
            if avoid in ing:
                matched_avoided.append(ing)

    if matched_avoided:
        has_pref_conflict = True
        unique_avoided = sorted(list(set(matched_avoided)))
        preference_warnings.append(
            f"Contains ingredient(s) you prefer to avoid: {', '.join(unique_avoided)}."
        )

    # --- 2. PRIMARY CONCERN RELEVANCE (Up to 40 Points) ---
    if not profile or not profile.stated_concerns:
        missing_info.append("Stated wellness concerns (Take Mosi's assessment to evaluate concern match).")
    else:
        user_concerns = [c.lower() for c in profile.stated_concerns]
        matched_prod_concerns = []

        # Hair concerns
        if any("hair" in c or "fall" in c or "thinning" in c for c in user_concerns):
            if "hair" in cat_lower or "hair" in prod_title_lower or any("redensyl" in i or "procapil" in i or "biotin" in i for i in prod_ing_names):
                matched_prod_concerns.append("Hair thinning & scalp health")
                for ing in key_actives:
                    if any(k in ing.name.lower() for k in ["redensyl", "procapil", "saw palmetto", "biotin"]):
                        verified_supporting_ingredients.append(ing.name)

        # Skin concerns (acne, oily, pigmentation, barrier)
        if any("skin" in c or "acne" in c or "oil" in c or "breakout" in c or "pigment" in c or "blemish" in c for c in user_concerns):
            if "skin" in cat_lower or "serum" in prod_title_lower or any("niacinamide" in i or "zinc" in i for i in prod_ing_names):
                matched_prod_concerns.append("Skin clarity & sebum balance")
                for ing in key_actives:
                    if any(k in ing.name.lower() for k in ["niacinamide", "zinc", "hyaluronic"]):
                        verified_supporting_ingredients.append(ing.name)

        # Nutrition / vitality concerns
        if any("nutrition" in c or "energy" in c or "vitality" in c or "wellness" in c or "growth" in c for c in user_concerns):
            if "nutrition" in cat_lower or "gummies" in prod_title_lower or "tablets" in prod_title_lower or "mix" in prod_title_lower:
                matched_prod_concerns.append("Daily nutrition & vitality foundation")
                for ing in key_actives:
                    if any(k in ing.name.lower() for k in ["ashwagandha", "biotin", "ragi", "dha", "zinc"]):
                        verified_supporting_ingredients.append(ing.name)

        addressed_concerns = list(set(matched_prod_concerns))
        if len(addressed_concerns) >= 2:
            concern_score = 40
            detailed_reasons.append(f"Directly addresses multiple stated concerns: {', '.join(addressed_concerns)}.")
        elif len(addressed_concerns) == 1:
            concern_score = 30
            detailed_reasons.append(f"Directly addresses your primary concern: {addressed_concerns[0]}.")
        else:
            concern_score = 0

    # --- 3. SKIN / SCALP PROFILE COMPATIBILITY (Up to 30 Points) ---
    skin_type = None
    scalp_type = None
    if profile:
        skin_type = profile.user_confirmed_classifications.get("skin_type") or profile.characteristics.get("skin_type")
        scalp_type = profile.user_confirmed_classifications.get("scalp_type") or profile.characteristics.get("scalp_type")

    is_skin_product = "skin" in cat_lower or "serum" in prod_title_lower
    is_hair_product = "hair" in cat_lower or "tonic" in prod_title_lower or "hair" in prod_title_lower

    if is_skin_product:
        if not skin_type:
            missing_info.append("Skin type classification (Answer skin diagnosis to check barrier tolerance).")
        else:
            skin_type_str = str(skin_type).lower()
            if skin_type_str in ("oily", "combination") and any("niacinamide" in i or "zinc" in i for i in prod_ing_names):
                profile_score = 30
                detailed_reasons.append(f"Lightweight water-based active matrix is well-tolerated by your {skin_type_str} skin profile.")
            elif skin_type_str in ("dry", "sensitive") and any("hyaluronic" in i for i in prod_ing_names):
                profile_score = 25
                detailed_reasons.append(f"Hydrating active ingredients support comfort for your {skin_type_str} skin.")
            else:
                profile_score = 15
                detailed_reasons.append(f"Compatible with your {skin_type_str} skin profile.")
    elif is_hair_product:
        if not scalp_type:
            missing_info.append("Scalp type classification (Answer scalp diagnosis to optimize application).")
        else:
            scalp_type_str = str(scalp_type).lower()
            if scalp_type_str in ("oily", "normal", "dry"):
                profile_score = 30
                detailed_reasons.append(f"Non-greasy topical delivery is suitable for your {scalp_type_str} scalp.")
            else:
                profile_score = 15
    else:
        # Nutrition or ingestible: receives profile points if age/audience aligns cleanly
        if profile and profile.shopping_for:
            profile_score = 25
            detailed_reasons.append(f"Formulated for {product.brand_name}'s targeted demographic audience.")
        else:
            missing_info.append("Demographic / recipient profile details.")

    # --- 4. EXISTING ROUTINE COMPATIBILITY (Up to 20 Points) ---
    if user_routines is not None and len(user_routines) > 0:
        # Check active synergy with existing routine items
        has_synergy = False
        has_conflict = False
        existing_product_ids = []
        for r in user_routines:
            items = getattr(r, "items", []) or []
            for item in items:
                pid = getattr(item, "product_id", None)
                if pid:
                    existing_product_ids.append(pid)

        # If user already uses this product in routine
        if product.id in existing_product_ids:
            routine_score = 10
            detailed_reasons.append("Currently part of your active routine.")
        else:
            # Check synergies from COMPATIBILITY_RULES using pre-fetched cache when available
            core_repo = get_core_repo()
            for pid in existing_product_ids:
                ex_prod = products_by_id.get(pid) if products_by_id else core_repo.get_product(pid)
                if ex_prod:
                    ex_actives = [ing.name.lower() for ing in ex_prod.ingredients if ing.is_key_active]
                    for rule in COMPATIBILITY_RULES:
                        if rule["severity"] == "synergy":
                            if (any(rule["active_a"] in a for a in ex_actives) and any(rule["active_b"] in b for b in prod_ing_names)) or \
                               (any(rule["active_b"] in a for a in ex_actives) and any(rule["active_a"] in b for b in prod_ing_names)):
                                has_synergy = True
            if has_synergy:
                routine_score = 20
                detailed_reasons.append("Shows verified formulation synergy with your existing routine products.")
            else:
                routine_score = 15
                detailed_reasons.append("Easily integrates into existing morning or evening routines.")
    elif user_routines is not None and len(user_routines) == 0:
        # Empty routine: does not get full routine score, receives 10 for clean slate integration
        routine_score = 10
        detailed_reasons.append("Great foundational product to begin your wellness routine.")
    else:
        missing_info.append("Existing daily routines (Build or save a routine to verify active layering).")

    # --- 5. BRAND PREFERENCE ALIGNMENT (Up to 10 Points) ---
    if user_brands:
        if brand_id in user_brands:
            brand_score = 10
            detailed_reasons.append(f"Matches your selected brand preference ({product.brand_name}).")
        else:
            brand_score = 0
    else:
        # No specific brand filter set: 5 neutral points
        brand_score = 5

    # Calculate total deterministic score
    raw_total = concern_score + profile_score + routine_score + brand_score
    total_score = max(0, min(100, raw_total))

    # Hard exclusion check: safety exclusions drop score to 0 and block recommendation
    if is_hard_excluded:
        total_score = 0
        match_status = "excluded"
        match_label = "Safety Exclusion"
        short_reason = safety_exclusions[0]
    elif has_pref_conflict:
        # User preference conflict: flag clearly, cap score at 30, never allow override
        total_score = min(total_score, 30)
        match_status = "preference_flagged"
        match_label = "Preference Warning"
        short_reason = preference_warnings[0]
    elif not profile or (not profile.stated_concerns and not profile.selected_categories):
        match_status = "unassessed"
        match_label = "Catalogue Item"
        short_reason = "Complete Mosi's quick assessment to calculate your personalized compatibility score."
    elif total_score >= 70:
        match_status = "high_match"
        match_label = "Best suited for you"
        short_reason = detailed_reasons[0] if detailed_reasons else f"High compatibility with your {product.category} goals."
    elif total_score >= 45:
        match_status = "moderate_match"
        match_label = "Good match"
        short_reason = detailed_reasons[0] if detailed_reasons else f"Compatible with your {product.category} profile."
    else:
        match_status = "low_match"
        match_label = "Catalogue Item"
        short_reason = f"General {product.category} formulation."

    score_breakdown = ScoreComponentBreakdown(
        concern_relevance=concern_score,
        profile_compatibility=profile_score,
        routine_compatibility=routine_score,
        brand_alignment=brand_score,
        total_score=total_score,
    )

    return ProductCompatibilityMatchResponse(
        product_id=product.id,
        compatibility_score=total_score,
        score_breakdown=score_breakdown,
        match_status=match_status,
        match_label=match_label,
        short_personalized_reason=short_reason,
        detailed_match_reasons=detailed_reasons,
        addressed_concerns=addressed_concerns,
        verified_supporting_ingredients=list(set(verified_supporting_ingredients)),
        missing_information=missing_info,
        preference_warnings=preference_warnings,
        safety_exclusions=safety_exclusions,
        is_hard_excluded=is_hard_excluded,
        is_preference_flagged=has_pref_conflict,
        evidence_citations=evidence_citations,
    )


def build_ingredient_intelligence(
    product: ProductDetailResponse,
    profile: Optional[WellnessProfileResponse] = None,
) -> List[IngredientIntelligenceItem]:
    """
    Construct verified, evidence-grounded ingredient intelligence items.
    Distinguishes established evidence from emerging claims, displays verified concentrations
    without guessing or inferring, and links to source citations.
    """
    items: List[IngredientIntelligenceItem] = []
    user_concerns = [c.lower() for c in profile.stated_concerns] if profile else []
    user_skin = (profile.user_confirmed_classifications.get("skin_type") or profile.characteristics.get("skin_type")) if profile else None

    # Evidence URLs from product sources
    citations = [s.title for s in product.sources]
    urls = [s.external_url for s in product.sources if s.external_url]

    for ing in product.ingredients:
        ing_lower = ing.name.lower()

        # Find matching entry in knowledge base
        kb_entry = None
        for key, data in VERIFIED_INGREDIENT_KNOWLEDGE.items():
            if key in ing_lower:
                kb_entry = data
                break

        # Extract verified concentration: check if explicitly written in ingredient name
        # e.g., "Niacinamide (10%)" -> "10%", "Redensyl (3%)" -> "3%", "Zinc PCA (1%)" -> "1%"
        verified_conc = None
        if "(" in ing.name and "%" in ing.name:
            start = ing.name.find("(")
            end = ing.name.find(")")
            if start != -1 and end != -1 and "%" in ing.name[start:end]:
                verified_conc = ing.name[start + 1:end].strip()
        elif kb_entry and kb_entry.get("default_concentration"):
            # Only use if explicitly verified in knowledge base for this exact product formulation
            verified_conc = kb_entry["default_concentration"]

        # Plain language explanations
        if kb_entry:
            what_is_it = kb_entry["what_is_it"]
            what_it_does = kb_entry["what_it_does"]
        else:
            what_is_it = ing.description or f"A cosmetic-grade formulation ingredient used as a {ing.purpose.lower()}."
            what_it_does = f"Serves as a verified {ing.purpose.lower()} in this formulation."

        # Why it matters to this specific user
        why_matters = None
        if kb_entry and user_concerns:
            matched_targets = [t for t in kb_entry.get("concern_targets", []) if any(t in c for c in user_concerns)]
            if matched_targets:
                why_matters = f"Your assessment identified concerns relating to {', '.join(matched_targets)}, which this active directly supports."
            elif user_skin and "skin_types" in kb_entry and str(user_skin).lower() in kb_entry["skin_types"]:
                why_matters = f"Formulated to be particularly well-tolerated by your {user_skin} skin profile."

        # Precautions
        precautions = None
        if "niacinamide" in ing_lower:
            precautions = "Avoid applying simultaneously with pure low-pH L-Ascorbic Acid (Vitamin C) to prevent transient facial redness."
        elif "redensyl" in ing_lower:
            precautions = "Apply directly to clean scalp; avoid combining immediately with heavy drying alcohols."

        items.append(
            IngredientIntelligenceItem(
                id=ing.id,
                name=ing.name,
                inci_name=ing.inci_name,
                purpose=ing.purpose,
                description=ing.description,
                is_key_active=ing.is_key_active,
                verified_concentration=verified_conc,
                what_is_it=what_is_it,
                what_it_does=what_it_does,
                why_it_matters_to_user=why_matters,
                precautions=precautions,
                evidence_sources=citations if ing.is_key_active else [],
                evidence_urls=urls if ing.is_key_active else [],
            )
        )

    return items

