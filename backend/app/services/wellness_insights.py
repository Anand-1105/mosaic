"""Wellness Insights Service (Phase 8B).

Computes weekly rhythm consistency, domain coverage, and actionable non-judgmental guidance.
Adheres strictly to the non-causal principle: does NOT infer that routine completion caused
a physiological or medical outcome.
"""

from datetime import date, datetime, timedelta
from typing import List, Optional
from uuid import UUID

from app.repositories.core import get_repository as get_core_repo
from app.repositories.phase4 import get_phase4_repository
from app.repositories.phase5 import get_phase5_repository
from app.schemas.phase2 import UserContext
from app.schemas.wellness_insights import (
    DomainCoverageSummary,
    RoutineConsistencyDay,
    WeeklyWellnessSummaryResponse,
    WellnessInsightCard,
)
from app.services.wellness_context import get_wellness_context_service


class WellnessInsightsService:
    """Generates holistic weekly consistency summaries and encouraging wellness insights."""

    def __init__(self) -> None:
        self.context_service = get_wellness_context_service()
        self.phase4_repo = get_phase4_repository()
        self.core_repo = get_core_repo()
        self.phase5_repo = get_phase5_repository()

    def get_weekly_summary(self, user: UserContext) -> WeeklyWellnessSummaryResponse:
        """Compute the 7-day consistency rate, domain coverage, and insight cards."""
        context = self.context_service.get_unified_context(user)
        streak_sum = self.phase4_repo.get_streak_summary(user)

        # 7-day window
        today = date.today()
        start_date = today - timedelta(days=6)

        daily_history: List[RoutineConsistencyDay] = []
        completed_count = 0

        # Gather logs from core repo if available, or correlate with streak days
        for i in range(7):
            d = start_date + timedelta(days=i)
            day_str = d.strftime("%Y-%m-%d")
            day_abbr = d.strftime("%a")

            # Check if this day falls within current streak
            days_ago = (today - d).days
            was_completed = days_ago < streak_sum.current_streak if streak_sum.current_streak > 0 else False
            if was_completed:
                completed_count += 1

            daily_history.append(
                RoutineConsistencyDay(
                    date=day_str,
                    day_name=day_abbr,
                    completed=was_completed,
                    routines_logged=1 if was_completed else 0,
                )
            )

        consistency_rate = round((completed_count / 7.0) * 100.0, 1)

        # Domain coverage
        domains = ["skincare", "haircare", "nutrition"]
        domain_coverage: List[DomainCoverageSummary] = []

        all_products = self.core_repo.list_products(user=user)
        saved_products = [p for p in all_products if p.is_saved]

        for dom in domains:
            matching_products = [p for p in saved_products if dom in p.category.lower()]
            active_routine_matches = [
                r for r in context.active_routines
                if dom in r.category.lower() or any(dom in p.lower() for p in r.product_titles)
            ]
            is_active = len(matching_products) > 0 or len(active_routine_matches) > 0

            matching_concerns = [c for c in context.stated_concerns if dom in c.lower() or "acne" in c.lower() or "hair" in c.lower()]

            domain_coverage.append(
                DomainCoverageSummary(
                    domain=dom,
                    is_active=is_active,
                    active_product_count=len(matching_products),
                    addressed_concerns=matching_concerns,
                )
            )

        # Insights & Actionable Cards
        insights: List[WellnessInsightCard] = []

        if streak_sum.current_streak >= 7:
            insights.append(
                WellnessInsightCard(
                    id="streak-milestone",
                    category="celebration",
                    title="7-Day Consistency Rhythm",
                    message="You've maintained your wellness rhythm every day this past week. Dedication to simple habits supports steady balance.",
                    action_label="View Journey",
                    action_route="/(tabs)/journey",
                )
            )
        elif streak_sum.current_streak >= 3:
            insights.append(
                WellnessInsightCard(
                    id="streak-building",
                    category="consistency",
                    title="Steady Momentum",
                    message=f"You're on a {streak_sum.current_streak}-day streak! Taking consistent small steps is the foundation of mindful wellness.",
                    action_label="Log Today's Routine",
                    action_route="/(tabs)/",
                )
            )
        else:
            insights.append(
                WellnessInsightCard(
                    id="routine-kickstart",
                    category="gentle_reminder",
                    title="Start Small Today",
                    message="A simple 2-step morning rhythm is all it takes to build a sustainable daily habit.",
                    action_label="Explore Routines",
                    action_route="/(tabs)/discover",
                )
            )

        if context.recent_scans:
            latest_scan = context.recent_scans[0]
            insights.append(
                WellnessInsightCard(
                    id="recent-scan-note",
                    category="formulation_note",
                    title=f"Insights on {latest_scan.product_name}",
                    message="Ask Mosi how this scanned product pairs with your existing morning or evening routines.",
                    action_label="Chat with Mosi",
                    action_route="/(tabs)/profile",
                )
            )

        return WeeklyWellnessSummaryResponse(
            user_id=user.user_id,
            period_start=start_date.strftime("%Y-%m-%d"),
            period_end=today.strftime("%Y-%m-%d"),
            consistency_rate_pct=consistency_rate,
            current_streak_days=streak_sum.current_streak,
            longest_streak_days=streak_sum.longest_streak,
            daily_history=daily_history,
            domain_coverage=domain_coverage,
            insights=insights,
        )


_wellness_insights_service: Optional[WellnessInsightsService] = None


def get_wellness_insights_service() -> WellnessInsightsService:
    """Return singleton instance of WellnessInsightsService."""
    global _wellness_insights_service
    if _wellness_insights_service is None:
        _wellness_insights_service = WellnessInsightsService()
    return _wellness_insights_service
