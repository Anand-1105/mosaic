"""Wellness Insights Schemas (Phase 8B).

Provides structured, non-judgmental wellness summaries:
- Weekly routine consistency and rhythm adherence rates.
- Streaks, milestones, and habit consistency achievements.
- Stated concern coverage and progress check-ins.
- Actionable suggestions strictly grounded in observed activity vs inferred outcomes.
- Strict non-causal language guardrail: does not claim product usage caused a health or clinical outcome.
"""

from datetime import datetime
from typing import Any, Dict, List, Optional
from uuid import UUID

from pydantic import BaseModel, Field


class RoutineConsistencyDay(BaseModel):
    """Daily routine completion status."""

    date: str  # YYYY-MM-DD
    day_name: str  # Mon, Tue, etc.
    completed: bool
    routines_logged: int = 0


class DomainCoverageSummary(BaseModel):
    """Active coverage across skincare, haircare, and nutrition domains."""

    domain: str  # skincare, haircare, nutrition
    is_active: bool
    active_product_count: int
    addressed_concerns: List[str] = Field(default_factory=list)


class WellnessInsightCard(BaseModel):
    """Actionable, encouraging insight card for home / journey screen."""

    id: str
    category: str  # consistency, celebration, formulation_note, gentle_reminder
    title: str
    message: str
    action_label: Optional[str] = None
    action_route: Optional[str] = None


class WeeklyWellnessSummaryResponse(BaseModel):
    """Holistic weekly wellness insights response."""

    user_id: UUID
    period_start: str
    period_end: str
    consistency_rate_pct: float = Field(..., ge=0.0, le=100.0)
    current_streak_days: int
    longest_streak_days: int
    daily_history: List[RoutineConsistencyDay] = Field(default_factory=list)
    domain_coverage: List[DomainCoverageSummary] = Field(default_factory=list)
    insights: List[WellnessInsightCard] = Field(default_factory=list)
    non_causal_disclaimer: str = (
        "Consistency tracking reflects your personal logging rhythm and is designed to support healthy habits. "
        "It does not represent clinical evaluation or health diagnosis."
    )
