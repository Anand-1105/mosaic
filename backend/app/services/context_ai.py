"""Context-Aware AI Assistant Service & Conversational Discovery.

Upgrades the base GroqCloud RAG service to inject:
- User wellness profile & confirmed characteristics (skin/scalp types).
- User's active routines and recent consistency streak.
- Stated ingredient preferences and avoidances.
- Conversational natural-language product discovery queries.
"""

from typing import Any, Dict, List, Optional, Tuple
from uuid import UUID

from app.core.config import get_settings
from app.repositories.core import get_repository as get_core_repo
from app.repositories.phase4 import get_phase4_repository
from app.repositories.phase5 import get_phase5_repository
from app.schemas.phase2 import UserContext
from app.schemas.phase6 import (
    ContextualChatMessage,
    ContextualChatRequest,
    ContextualChatResponse,
    DiscoveredProductItem,
    ProductDiscoveryResponse,
)
from app.services.ai import GroqRAGService


class ContextAwareMosiService:
    """Orchestrates persistent user context with GroqCloud RAG."""

    def __init__(self) -> None:
        self.settings = get_settings()

    def assemble_user_context_signals(
        self,
        user: UserContext,
        req: ContextualChatRequest,
    ) -> Tuple[str, Dict[str, Any]]:
        """Extract user traits, routines, and streaks to build an individualized system prompt segment."""
        core_repo = get_core_repo()
        phase4_repo = get_phase4_repository()
        phase5_repo = get_phase5_repository()

        signals: Dict[str, Any] = {}
        context_parts: List[str] = ["--- AUTHENTICATED USER WELLNESS CONTEXT ---"]

        # 1. Profile & Biological Traits
        if req.include_profile_context:
            prof = phase5_repo.get_or_create_wellness_profile(user)
            pref = phase5_repo.get_product_preferences(user)

            skin_type = prof.user_confirmed_classifications.get("skin_type") or prof.characteristics.get("skin_type")
            scalp_type = prof.user_confirmed_classifications.get("scalp_type") or prof.characteristics.get("scalp_type")

            signals["skin_type"] = skin_type
            signals["scalp_type"] = scalp_type
            signals["stated_concerns"] = prof.stated_concerns
            signals["avoid_ingredients"] = pref.avoid_ingredients

            if prof.stated_concerns:
                context_parts.append(f"Stated User Concerns: {', '.join(prof.stated_concerns)}")
            if skin_type:
                context_parts.append(f"User Skin Type: {skin_type}")
            if scalp_type:
                context_parts.append(f"User Scalp Type: {scalp_type}")
            if pref.avoid_ingredients:
                context_parts.append(f"Ingredients User Avoids: {', '.join(pref.avoid_ingredients)}")

        # 2. Routines & Streaks
        if req.include_routines_context or req.include_progress_context:
            streak_sum = phase4_repo.get_streak_summary(user)
            signals["current_streak"] = streak_sum.current_streak
            signals["active_routines_count"] = streak_sum.active_routines_count

            context_parts.append(f"Routine Consistency Streak: {streak_sum.current_streak} consecutive days.")
            context_parts.append(f"Active Routines Count: {streak_sum.active_routines_count}")

            user_routines = core_repo.list_routines(user)
            if user_routines:
                titles = [f"{r.title} ({r.category})" for r in user_routines if r.is_active]
                context_parts.append(f"Active User Routines: {', '.join(titles)}")

        context_parts.append("--- END USER CONTEXT ---")
        return "\n".join(context_parts), signals

    async def generate_contextual_response(
        self,
        user: UserContext,
        req: ContextualChatRequest,
    ) -> ContextualChatResponse:
        """Call GroqCloud with user context injected into RAG pipeline."""
        core_repo = get_core_repo()
        rag_service = GroqRAGService(core_repo)

        context_text, signals = self.assemble_user_context_signals(user, req)

        # Prepare messages
        messages = [m.model_dump() for m in req.messages]

        # Inject context text into latest user prompt or system prompt
        if messages:
            last_content = messages[-1]["content"]
            augmented_content = f"{context_text}\n\nUser Question: {last_content}"
            messages[-1]["content"] = augmented_content

        user_brands = req.brand_focus or ["man_matters", "be_bodywise", "little_joys"]
        result = await rag_service.generate_response(messages, user_brands=user_brands)

        # Detect referenced products
        referenced = []
        lower_ans = result["content"].lower()
        for p in core_repo.list_products(user=user):
            if p.title.lower() in lower_ans or p.slug in lower_ans:
                referenced.append(p.title)

        suggested_actions = []
        if "routine" in lower_ans:
            suggested_actions.append("Build my routine")
        if "compatible" in lower_ans:
            suggested_actions.append("Check compatibility")
        suggested_actions.append("View recommendations")

        return ContextualChatResponse(
            role="assistant",
            content=result["content"],
            model=result["model"],
            key_index_used=result["key_index_used"],
            referenced_products=referenced,
            context_signals=signals,
            suggested_actions=suggested_actions,
        )

    def discover_products(
        self,
        user: UserContext,
        query: str,
        max_results: int = 4,
    ) -> ProductDiscoveryResponse:
        """Search verified catalogue based on natural language query, concerns, and skin type."""
        core_repo = get_core_repo()
        phase5_repo = get_phase5_repository()
        pref = phase5_repo.get_product_preferences(user)

        all_products = core_repo.list_products(user=user)
        q_lower = query.lower()
        avoid_list = [a.lower() for a in pref.avoid_ingredients]

        matched_items: List[DiscoveredProductItem] = []

        for p_summary in all_products:
            p_detail = core_repo.get_product(p_summary.id, user=user)
            if not p_detail:
                continue

            # Check avoid ingredients
            all_ing_names = [i.name.lower() for i in p_detail.ingredients]
            if any(avoid in ing for avoid in avoid_list for ing in all_ing_names):
                continue

            score = 0
            rationales = []

            # Match query against title, brand, category, and actives
            if p_detail.brand_name.lower() in q_lower or p_detail.brand_id in q_lower:
                score += 3
                rationales.append(f"Official formulation by {p_detail.brand_name}.")
            if p_detail.category.lower() in q_lower:
                score += 3
                rationales.append(f"Matches category {p_detail.category}.")
            if any(term in q_lower for term in p_detail.title.lower().split()):
                score += 2

            actives = [i.name for i in p_detail.ingredients if i.is_key_active]
            for act in actives:
                if act.lower() in q_lower:
                    score += 4
                    rationales.append(f"Contains targeted active {act}.")

            if any(term in q_lower for term in ["hair", "skin", "oil", "acne", "dandruff", "zinc", "vitamins"]):
                score += 1

            if score > 0 or len(matched_items) < 2:
                matched_items.append(
                    DiscoveredProductItem(
                        product_id=p_detail.id,
                        title=p_detail.title,
                        brand_id=p_detail.brand_id,
                        brand_name=p_detail.brand_name,
                        category=p_detail.category,
                        key_actives=actives,
                        match_rationale=" ".join(rationales) if rationales else "Relevant catalogue item matching your wellness inquiry.",
                        is_saved=p_detail.is_saved,
                        dosage=p_detail.dosage_guide,
                        reorder_url=p_detail.reorder_url,
                    )
                )
            if len(matched_items) >= max_results:
                break

        msg = (
            f"Found {len(matched_items)} verified catalogue items for '{query}'."
            if matched_items
            else f"No verified catalogue items matched '{query}'. Showing nearest gentle formulations."
        )

        return ProductDiscoveryResponse(
            query=query,
            total_matches=len(matched_items),
            items=matched_items,
            mosi_explanation=msg,
        )


_context_mosi_service = ContextAwareMosiService()


def get_context_mosi_service() -> ContextAwareMosiService:
    return _context_mosi_service
