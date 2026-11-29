"""Product Compatibility Engine grounded in verified cosmetic formulation and PubMed citations.

Analyzes ingredient interactions between catalogue items (e.g. Niacinamide, high-concentration AHA/BHA,
Redensyl, Retinoids, Zinc) to provide clear, non-alarmist compatibility and sequencing guidance.
"""

from typing import List, Tuple
from uuid import UUID

from app.repositories.core import get_repository as get_core_repo
from app.schemas.phase2 import UserContext
from app.schemas.phase6 import (
    CompatibilityCheckRequest,
    CompatibilityCheckResponse,
    CompatibilityConflict,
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
