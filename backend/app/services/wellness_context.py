"""Shared Personalisation Context Service (Phase 8B).

Aggregates authenticated user data across Supabase tables into a single
UnifiedWellnessContext object:
- Wellness Profile & confirmed characteristics (Phase 5)
- User Preferences & Avoidances (Phase 5)
- Routines & Routine Items (Phase 2 & Phase 6)
- Streak Summary (Phase 4)
- Scan History (Phase 8A)
- Saved Products (Phase 2)
"""

from typing import List, Optional
from uuid import UUID

from app.repositories.core import get_repository as get_core_repo
from app.repositories.phase4 import get_phase4_repository
from app.repositories.phase5 import get_phase5_repository
from app.repositories.phase8a import get_scan_history_repository
from app.schemas.phase2 import UserContext
from app.schemas.unified_product import UnifiedProduct
from app.schemas.wellness_context import RoutineSnapshot, UnifiedWellnessContext, UserSafeguards
from app.services.unified_product import from_scan_history_item


class WellnessContextService:
    """Consolidates and serves authoritative, user-scoped wellness context."""

    def __init__(self) -> None:
        self.core_repo = get_core_repo()
        self.phase4_repo = get_phase4_repository()
        self.phase5_repo = get_phase5_repository()
        self.phase8a_repo = get_scan_history_repository()

    def get_unified_context(
        self,
        user: UserContext,
        include_recent_scans: bool = True,
        max_recent_scans: int = 5,
    ) -> UnifiedWellnessContext:
        """Fetch and assemble all authenticated signals for the user."""
        # 1. Profile & Biological Traits
        prof = self.phase5_repo.get_or_create_wellness_profile(user)
        pref = self.phase5_repo.get_product_preferences(user)

        skin_type = prof.user_confirmed_classifications.get("skin_type") or prof.characteristics.get("skin_type")
        scalp_type = prof.user_confirmed_classifications.get("scalp_type") or prof.characteristics.get("scalp_type")

        # 2. Brands and Saved Products
        core_profile = self.core_repo.get_or_create_profile(user)
        selected_brands = core_profile.selected_brands or []

        all_products = self.core_repo.list_products(user=user)
        saved_products = [p for p in all_products if p.is_saved]
        saved_ids = [p.id for p in saved_products]
        saved_titles = [p.title for p in saved_products]

        # 3. Routines & Streaks
        streak_sum = self.phase4_repo.get_streak_summary(user)
        routines_list = self.core_repo.list_routines(user)

        active_snapshots: List[RoutineSnapshot] = []
        for r in routines_list:
            if not r.is_active:
                continue
            detail = self.core_repo.get_routine(r.id, user=user)
            items = detail.items if detail else []
            titles = [i.product_title or i.custom_item_name or "Custom Step" for i in items]

            # Gather active ingredients from routine items
            actives: List[str] = []
            for item in items:
                if item.product_id:
                    prod = self.core_repo.get_product(item.product_id, user=user)
                    if prod:
                        for ing in prod.ingredients:
                            if ing.is_key_active:
                                actives.append(ing.name.lower())

            active_snapshots.append(
                RoutineSnapshot(
                    id=r.id,
                    title=r.title,
                    category=r.category,
                    scheduled_time=r.scheduled_time,
                    item_count=len(items),
                    product_titles=titles,
                    active_ingredients=list(set(actives)),
                )
            )

        # 4. Recent Universal Scans
        recent_scans: List[UnifiedProduct] = []
        if include_recent_scans:
            history = self.phase8a_repo.list_scans(user, limit=max_recent_scans)
            for item in history.items:
                recent_scans.append(from_scan_history_item(item))

        # 5. Safeguards
        is_guardian = "little joys" in [b.lower() for b in selected_brands]
        safeguards = UserSafeguards(
            is_guardian_mode=is_guardian,
            has_pediatric_dependents=is_guardian,
            known_allergens=[ing for ing in pref.avoid_ingredients if "allergy" in ing.lower() or "allergic" in ing.lower()],
            pregnancy_or_nursing=False,
            requires_clinical_supervision=False,
        )

        return UnifiedWellnessContext(
            user_id=user.user_id,
            is_authenticated=True,
            skin_type=skin_type,
            scalp_type=scalp_type,
            stated_concerns=prof.stated_concerns or [],
            confirmed_classifications=prof.user_confirmed_classifications or {},
            assessment_completed=bool(prof.stated_concerns or prof.user_confirmed_classifications),
            selected_brand_names=selected_brands,
            avoid_ingredients=pref.avoid_ingredients or [],
            routine_complexity=pref.routine_complexity or "moderate",
            current_streak_days=streak_sum.current_streak,
            longest_streak_days=streak_sum.longest_streak,
            active_routines_count=len(active_snapshots),
            active_routines=active_snapshots,
            recent_scans=recent_scans,
            safeguards=safeguards,
            saved_product_ids=saved_ids,
            saved_product_titles=saved_titles,
        )


_wellness_context_service: Optional[WellnessContextService] = None


def get_wellness_context_service() -> WellnessContextService:
    """Return singleton instance of WellnessContextService."""
    global _wellness_context_service
    if _wellness_context_service is None:
        _wellness_context_service = WellnessContextService()
    return _wellness_context_service
