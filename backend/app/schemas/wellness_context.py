"""Shared Personalisation Context Schemas (Phase 8B).

Provides a single authoritative view of an authenticated user's wellness state:
- Assessment and biological profile (skin, scalp, concerns, confirmed classifications).
- Stated preferences and allergen avoidances.
- Active routines and 7-day adherence history.
- Consistency streak metrics.
- Recent scanner reports and unified products.
- Guardian and child-safety flags (Little Joys protection).
"""

from datetime import datetime
from typing import Any, Dict, List, Optional
from uuid import UUID

from pydantic import BaseModel, Field

from app.schemas.unified_product import UnifiedProduct


class UserSafeguards(BaseModel):
    """Protections for pediatric, pregnancy, and medical interactions."""

    is_guardian_mode: bool = False
    has_pediatric_dependents: bool = False
    known_allergens: List[str] = Field(default_factory=list)
    pregnancy_or_nursing: bool = False
    requires_clinical_supervision: bool = False


class RoutineSnapshot(BaseModel):
    """Compact representation of an active routine and its scheduled products."""

    id: UUID
    title: str
    category: str  # morning, evening, weekly
    scheduled_time: Optional[str] = None
    item_count: int
    product_titles: List[str] = Field(default_factory=list)
    active_ingredients: List[str] = Field(default_factory=list)


class UnifiedWellnessContext(BaseModel):
    """Authoritative shared wellness context for Mosi, Compatibility, and Routines."""

    user_id: UUID
    is_authenticated: bool = True

    # 1. Biological & Assessment Traits
    skin_type: Optional[str] = None
    scalp_type: Optional[str] = None
    stated_concerns: List[str] = Field(default_factory=list)
    confirmed_classifications: Dict[str, Any] = Field(default_factory=dict)
    assessment_completed: bool = False

    # 2. Preferences & Avoidances
    selected_brand_names: List[str] = Field(default_factory=list)
    avoid_ingredients: List[str] = Field(default_factory=list)
    routine_complexity: str = "moderate"

    # 3. Routines & Streaks
    current_streak_days: int = 0
    longest_streak_days: int = 0
    active_routines_count: int = 0
    active_routines: List[RoutineSnapshot] = Field(default_factory=list)

    # 4. Recent Universal Scans (from scan_history)
    recent_scans: List[UnifiedProduct] = Field(default_factory=list)

    # 5. Safeguards
    safeguards: UserSafeguards = Field(default_factory=UserSafeguards)

    # 6. Saved Catalogue Products
    saved_product_ids: List[UUID] = Field(default_factory=list)
    saved_product_titles: List[str] = Field(default_factory=list)

    context_timestamp: datetime = Field(default_factory=datetime.utcnow)

    def is_ingredient_avoided(self, ingredient_name: str) -> bool:
        """Check if an ingredient matches user-stated avoidances or allergens."""
        target = ingredient_name.strip().lower()
        all_avoidances = [a.lower() for a in self.avoid_ingredients + self.safeguards.known_allergens]
        return any(target in a or a in target for a in all_avoidances)
