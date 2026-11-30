"""Routine Intelligence Service (Phase 8B).

Upgrades routine construction and validation:
- Evaluates routines combining both Mosaic catalogue items and Scanned external products.
- Checks ingredient duplications (e.g. stacking multiple Niacinamide or BHA products).
- Checks formulation clashes using verified dermatological literature (COMPATIBILITY_RULES).
- Verifies alignment with user avoidances, allergies, and skin/scalp profiles.
- Generates intelligent sequencing (cleanser -> active serum -> moisturizer -> SPF).
- Adheres to non-causal language: never implies routine completion equals product absorption or guarantees health outcomes.
"""

from typing import Any, Dict, List, Optional
from uuid import UUID

from pydantic import BaseModel, Field

from app.schemas.phase2 import RoutineCreate, RoutineItemCreate, UserContext
from app.schemas.unified_product import UnifiedProduct
from app.schemas.wellness_context import UnifiedWellnessContext
from app.services.compatibility import COMPATIBILITY_RULES
from app.services.wellness_context import get_wellness_context_service


class RoutineConflictReport(BaseModel):
    """Detailed explanation of potential formulation clashes or ingredient redundancies."""

    has_clashes: bool = False
    has_duplicate_actives: bool = False
    clash_warnings: List[str] = Field(default_factory=list)
    duplicate_active_warnings: List[str] = Field(default_factory=list)
    avoidance_warnings: List[str] = Field(default_factory=list)
    synergies: List[str] = Field(default_factory=list)
    sequencing_recommendations: List[str] = Field(default_factory=list)


class EvaluatedRoutineItem(BaseModel):
    """A routine step evaluated with unified intelligence."""

    order_index: int
    product_name: str
    brand_name: str
    origin: str
    category: str
    active_actives: List[str] = Field(default_factory=list)
    dosage: Optional[str] = None
    step_instruction: Optional[str] = None
    why_included: str


class RoutineEvaluateRequest(BaseModel):
    """Payload for evaluating an active or customized routine product sequence."""

    routine_id: Optional[UUID] = None
    product_ids: List[UUID] = Field(default_factory=list)
    title: Optional[str] = "Routine Evaluation"
    category: Optional[str] = "morning"
    complexity: Optional[str] = "moderate"


class IntelligentRoutineEvaluation(BaseModel):
    """Complete evaluation of a proposed or active routine plan."""

    title: str
    category: str  # morning, evening, weekly
    complexity: str
    items: List[EvaluatedRoutineItem] = Field(default_factory=list)
    conflict_report: RoutineConflictReport
    overall_safety_status: str  # optimal, caution, requires_adjustment
    explanation: str


class RoutineIntelligenceService:
    """Evaluates and sequences products in routines using Unified Wellness Intelligence."""

    def __init__(self) -> None:
        self.context_service = get_wellness_context_service()

    def evaluate_product_combination(
        self,
        products: List[UnifiedProduct],
        context: UnifiedWellnessContext,
        category: str = "morning",
    ) -> RoutineConflictReport:
        """Inspect a combination of unified products for duplicates, clashes, and avoidances."""
        clash_warnings: List[str] = []
        dup_warnings: List[str] = []
        avoid_warnings: List[str] = []
        synergies: List[str] = []
        sequencing: List[str] = []

        # 1. Collect all actives and map to products
        active_map: Dict[str, List[str]] = {}
        for p in products:
            # Check user avoidances
            for ing in p.ingredients:
                if context.is_ingredient_avoided(ing.name):
                    avoid_warnings.append(
                        f"{p.product_name} contains '{ing.name}', which matches your avoidance preference: {', '.join(context.avoid_ingredients)}."
                    )
            for unparsed in p.unparsed_ingredients:
                if context.is_ingredient_avoided(unparsed):
                    avoid_warnings.append(
                        f"{p.product_name} contains '{unparsed}', matching your avoidance preference."
                    )

            # Map actives
            for act in p.get_active_ingredient_names():
                active_map.setdefault(act, []).append(p.product_name)

        # 2. Duplicate active detection (e.g. 2 products with high Niacinamide or Salicylic Acid)
        for act, prod_names in active_map.items():
            if len(prod_names) > 1:
                dup_warnings.append(
                    f"Duplicate active detected: '{act.title()}' is present in multiple steps ({', '.join(prod_names)}). Stacking identical actives can heighten barrier irritation without doubling efficacy."
                )

        # 3. Verified formulation clashes & synergies
        all_actives_flattened = []
        for p in products:
            for act in p.get_active_ingredient_names():
                all_actives_flattened.append((act, p.product_name))

        for rule in COMPATIBILITY_RULES:
            a_matches = [pname for act, pname in all_actives_flattened if rule["active_a"] in act]
            b_matches = [pname for act, pname in all_actives_flattened if rule["active_b"] in act]

            if a_matches and b_matches:
                if rule["severity"] == "synergy":
                    synergies.append(
                        f"Synergy: {rule['active_a'].title()} ({a_matches[0]}) and {rule['active_b'].title()} ({b_matches[0]}) complement each other well."
                    )
                else:
                    clash_warnings.append(
                        f"Potential interaction: {rule['active_a'].title()} (in {a_matches[0]}) + {rule['active_b'].title()} (in {b_matches[0]}). {rule['reason']} Suggested adjustment: {rule['recommendation']}"
                    )

        # 4. Step Sequencing logic
        if category.lower() == "morning":
            sequencing.append("Step 1: Gentle barrier cleanse.")
            sequencing.append("Step 2: Apply active water-based serum onto towel-dry skin.")
            sequencing.append("Step 3: Lightweight moisturizer.")
            sequencing.append("Step 4: Broad-spectrum daily SPF to protect photosensitive actives.")
        else:
            sequencing.append("Step 1: Thorough evening cleanse to remove daily impurities.")
            sequencing.append("Step 2: Active renewal serum or overnight targeted treatment.")
            sequencing.append("Step 3: Nourishing barrier moisturizer to lock in hydration during sleep.")

        return RoutineConflictReport(
            has_clashes=len(clash_warnings) > 0,
            has_duplicate_actives=len(dup_warnings) > 0,
            clash_warnings=clash_warnings,
            duplicate_active_warnings=dup_warnings,
            avoidance_warnings=list(set(avoid_warnings)),
            synergies=synergies,
            sequencing_recommendations=sequencing,
        )

    def evaluate_routine_plan(
        self,
        user: UserContext,
        products: List[UnifiedProduct],
        title: str = "Custom Wellness Plan",
        category: str = "morning",
        complexity: str = "moderate",
    ) -> IntelligentRoutineEvaluation:
        """Evaluate a full routine plan and format non-judgmental, non-causal guidance."""
        context = self.context_service.get_unified_context(user)
        report = self.evaluate_product_combination(products, context, category=category)

        items: List[EvaluatedRoutineItem] = []
        for idx, p in enumerate(products, start=1):
            items.append(
                EvaluatedRoutineItem(
                    order_index=idx,
                    product_name=p.product_name,
                    brand_name=p.brand_name,
                    origin=p.origin,
                    category=p.category,
                    active_actives=p.get_active_ingredient_names(),
                    dosage=p.dosage_guide or "As indicated on packaging",
                    step_instruction=p.usage_instructions or "Apply evenly to designated area",
                    why_included=f"Selected for your {p.category} daily rhythm",
                )
            )

        safety_status = "optimal"
        if report.has_clashes or report.avoidance_warnings:
            safety_status = "requires_adjustment"
        elif report.has_duplicate_actives:
            safety_status = "caution"

        explanation = (
            f"A structured {category} routine containing {len(products)} products evaluated against your "
            f"{context.skin_type or 'wellness'} profile. "
        )
        if report.clash_warnings:
            explanation += f"Notice: {len(report.clash_warnings)} formulation adjustments recommended."
        else:
            explanation += "All active ingredients exhibit clean formulation sequencing."

        return IntelligentRoutineEvaluation(
            title=title,
            category=category,
            complexity=complexity,
            items=items,
            conflict_report=report,
            overall_safety_status=safety_status,
            explanation=explanation,
        )


_routine_intelligence_service: Optional[RoutineIntelligenceService] = None


def get_routine_intelligence_service() -> RoutineIntelligenceService:
    """Return singleton instance of RoutineIntelligenceService."""
    global _routine_intelligence_service
    if _routine_intelligence_service is None:
        _routine_intelligence_service = RoutineIntelligenceService()
    return _routine_intelligence_service
