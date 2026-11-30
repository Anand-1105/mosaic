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
from app.services.wellness_context import get_wellness_context_service


class ContextAwareMosiService:
    """Orchestrates persistent user context with GroqCloud RAG."""

    def __init__(self) -> None:
        self.settings = get_settings()
        self.wellness_context_service = get_wellness_context_service()

    def assemble_user_context_signals(
        self,
        user: UserContext,
        req: ContextualChatRequest,
    ) -> Tuple[str, Dict[str, Any]]:
        """Extract user traits, routines, recent scans, and streaks via UnifiedWellnessContext with selective retrieval."""
        context = self.wellness_context_service.get_unified_context(user, include_recent_scans=True, max_recent_scans=3)

        # Inspect latest user message to selectively attach context
        latest_query = ""
        if req.messages:
            latest_query = req.messages[-1].content.lower()

        signals: Dict[str, Any] = {}
        context_parts: List[str] = [
            "--- AUTHENTICATED USER WELLNESS CONTEXT ---",
            "Personality: You are Mosi, Mosaic's intelligent, calm, and reassuring wellness companion.",
            "Tone: Warm, conversational, concise, non-alarmist, and deeply helpful. Avoid generic robot apologies or boilerplate medical disclaimers.",
            "Evidence Grounding: Strictly distinguish between (1) Verified Mosaic catalogue facts, (2) User-provided statements, (3) OCR label text, and (4) AI cosmetic interpretation.",
            "Guardrail: If the user asks for clinical diagnoses, pharmaceutical prescriptions, pregnancy treatment, or pediatric drug advice, gently advise consulting a healthcare professional.",
        ]

        # 1. Profile & Biological Traits (Selectively prioritize if query relates to skin/hair/concerns or profile context requested)
        if req.include_profile_context:
            signals["skin_type"] = context.skin_type
            signals["scalp_type"] = context.scalp_type
            signals["stated_concerns"] = context.stated_concerns
            signals["avoid_ingredients"] = context.avoid_ingredients

            if context.stated_concerns:
                context_parts.append(f"Stated User Concerns: {', '.join(context.stated_concerns)}")
            if context.skin_type:
                context_parts.append(f"User Skin Type: {context.skin_type}")
            if context.scalp_type:
                context_parts.append(f"User Scalp Type: {context.scalp_type}")
            if context.avoid_ingredients:
                context_parts.append(f"Ingredients User Avoids: {', '.join(context.avoid_ingredients)}")

        # 2. Routines & Streaks (Include if routine-related keywords or requested)
        is_routine_query = any(w in latest_query for w in ["routine", "morning", "evening", "streak", "step", "order", "sequence", "when"])
        if req.include_routines_context or req.include_progress_context or is_routine_query:
            signals["current_streak"] = context.current_streak_days
            signals["active_routines_count"] = context.active_routines_count

            context_parts.append(f"Routine Consistency Streak: {context.current_streak_days} consecutive days.")
            context_parts.append(f"Active Routines Count: {context.active_routines_count}")

            if context.active_routines:
                titles = [f"{r.title} ({r.category}, {r.item_count} items)" for r in context.active_routines]
                context_parts.append(f"Active User Routines: {', '.join(titles)}")

        # 3. Recent Universal Scans (Prioritize if query touches scans, labels, or ingredients)
        is_scan_query = any(w in latest_query for w in ["scan", "scanned", "label", "ingredient", "external", "bottle"])
        if context.recent_scans and (is_scan_query or not latest_query):
            scan_summaries = []
            for scan in context.recent_scans[:3]:
                active_names = ", ".join(scan.get_active_ingredient_names()[:3]) or "No major actives"
                scan_summaries.append(f"{scan.product_name} by {scan.brand_name} ({scan.origin}, Actives: {active_names})")
            context_parts.append(f"Recently Scanned Products: {'; '.join(scan_summaries)}")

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

        # Inject context text into latest user prompt or system prompt with untrusted boundary tags
        if messages:
            last_content = messages[-1]["content"]
            augmented_content = (
                f"{context_text}\n\n"
                f"<untrusted_user_query>\n{last_content}\n</untrusted_user_query>"
            )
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
        suggested_followups = []
        if "routine" in lower_ans:
            suggested_actions.append("Build my routine")
            suggested_followups.append("How should I sequence my morning routine?")
        if "compatible" in lower_ans or "clash" in lower_ans:
            suggested_actions.append("Check compatibility")
            suggested_followups.append("Are my active serums compatible?")
        if "scan" in lower_ans:
            suggested_actions.append("Open scanner")
            suggested_followups.append("Can I pair my scanned product with my routine?")

        if not suggested_followups:
            suggested_followups = [
                "Does this match my stated skin type?",
                "What ingredients should I pair with this?",
                "Can you suggest a simple routine rhythm?",
            ]

        suggested_actions.append("View recommendations")

        return ContextualChatResponse(
            role="assistant",
            content=result["content"],
            model=result["model"],
            key_index_used=result["key_index_used"],
            referenced_products=referenced,
            context_signals=signals,
            suggested_actions=suggested_actions,
            suggested_followups=suggested_followups[:3],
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
