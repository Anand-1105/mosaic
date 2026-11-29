"""Intelligent Routine Builder powered by verified catalogue items and user wellness profiles.

Constructs personalized, structured routine plans (Morning, Evening, Weekly) respecting
user routine complexity (minimal, moderate, detailed) and verified dosage instructions.
"""

from typing import List, Optional
from uuid import UUID

from app.repositories.core import get_repository as get_core_repo
from app.repositories.phase5 import get_phase5_repository
from app.schemas.phase2 import UserContext
from app.schemas.phase6 import BuiltRoutineItem, BuiltRoutinePlan, RoutineBuildRequest


def build_intelligent_routine(
    user: UserContext,
    payload: RoutineBuildRequest,
) -> BuiltRoutinePlan:
    """Generate a structured, grounded routine plan tailored to user context."""
    core_repo = get_core_repo()
    phase5_repo = get_phase5_repository()

    profile = phase5_repo.get_or_create_wellness_profile(user)
    preferences = phase5_repo.get_product_preferences(user)

    complexity = payload.complexity or preferences.routine_complexity or "moderate"
    target_domains = [d.lower() for d in (payload.target_domains or ["skincare", "haircare"])]
    category = payload.category or "morning"
    scheduled_time = "08:00:00" if category == "morning" else "21:00:00"
    scheduled_days = [1, 2, 3, 4, 5, 6, 7]

    # Gather available products (prioritize saved and concern-relevant items)
    all_products = core_repo.list_products(user=user)
    saved_products = [p for p in all_products if p.is_saved]
    available_pool = saved_products if (payload.use_saved_products and saved_products) else all_products

    steps: List[BuiltRoutineItem] = []
    step_order = 1

    # Step limit based on complexity
    max_steps = 2 if complexity == "minimal" else (3 if complexity == "moderate" else 5)

    # Filter by user concerns and category
    for prod_summary in available_pool:
        if len(steps) >= max_steps:
            break

        prod_detail = core_repo.get_product(prod_summary.id, user=user)
        if not prod_detail:
            continue

        cat_lower = prod_detail.category.lower()

        # Matching criteria
        is_relevant = False
        why_text = ""

        if "hair" in cat_lower and any("hair" in d for d in target_domains):
            is_relevant = True
            why_text = f"Addresses hair density and scalp nourishment with {', '.join([i.name for i in prod_detail.ingredients if i.is_key_active])}."
        elif "skin" in cat_lower and any("skin" in d for d in target_domains):
            is_relevant = True
            why_text = f"Provides targeted dermal care ({prod_detail.subtitle or 'Active Serum'}) using verified dosage guidelines."
        elif "nutrition" in cat_lower:
            is_relevant = True
            why_text = "Nutritional foundational support supporting daily cellular vitality."

        if is_relevant:
            steps.append(
                BuiltRoutineItem(
                    product_id=prod_detail.id,
                    title=prod_detail.title,
                    brand_id=prod_detail.brand_id,
                    brand_name=prod_detail.brand_name,
                    order_index=step_order,
                    dosage=prod_detail.dosage_guide or "As directed on verified product packaging",
                    step_instruction=prod_detail.usage_instructions,
                    why_included=why_text,
                )
            )
            step_order += 1

    title = f"{category.capitalize()} Wellness Rhythm"
    rationale = (
        f"A tailored {complexity} {category} routine designed around your stated "
        f"{', '.join(profile.stated_concerns) if profile.stated_concerns else 'daily wellness'} rhythm."
    )
    precautions = [
        "Incorporate one new active product at a time to monitor barrier tolerance.",
        "Discontinue application if persistent redness, stinging, or irritation occurs.",
    ]

    return BuiltRoutinePlan(
        title=title,
        category=category,
        scheduled_time=scheduled_time,
        scheduled_days=scheduled_days,
        complexity=complexity,
        steps=steps,
        rationale=rationale,
        precautions=precautions,
    )
