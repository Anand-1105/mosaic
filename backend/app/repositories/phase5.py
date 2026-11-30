"""Repository for Phase 5: Wellness Profiles, Assessments, and Product Preferences."""

from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
from uuid import UUID, uuid4

from app.core.config import get_settings
from app.integrations.supabase import get_supabase_client
from app.schemas.phase2 import UserContext
from app.schemas.phase5 import (
    ProductPreferencesResponse,
    ProductPreferencesUpdate,
    WellnessProfileResponse,
    WellnessProfileUpdate,
)


class Phase5Repository:
    """Stores and retrieves Phase 5 personalisation data with Supabase routing & memory fallback."""

    def __init__(self) -> None:
        self.settings = get_settings()
        self.wellness_profiles: Dict[UUID, dict] = {}
        self.assessment_answers: Dict[UUID, List[dict]] = {}
        self.product_preferences: Dict[UUID, dict] = {}
        self.recommendation_history: Dict[UUID, List[dict]] = {}

    def get_or_create_wellness_profile(self, user: UserContext) -> WellnessProfileResponse:
        client = get_supabase_client()
        if client:
            try:
                res = client.table("wellness_assessments").select("*").eq("user_id", str(user.user_id)).execute()
                if res.data:
                    return WellnessProfileResponse(**res.data[0])
            except Exception:
                if self.settings.is_production:
                    raise

        prof = self.wellness_profiles.get(user.user_id)
        if not prof:
            now = datetime.now(timezone.utc)
            prof = {
                "id": uuid4(),
                "user_id": user.user_id,
                "shopping_for": "myself",
                "selected_categories": [],
                "stated_concerns": [],
                "characteristics": {},
                "provisional_classifications": {},
                "user_confirmed_classifications": {},
                "is_completed": False,
                "completion_step": "categories",
                "created_at": now,
                "updated_at": now,
            }
            self.wellness_profiles[user.user_id] = prof

        return WellnessProfileResponse(**prof)

    def update_wellness_profile(
        self, user: UserContext, payload: WellnessProfileUpdate
    ) -> WellnessProfileResponse:
        current = self.get_or_create_wellness_profile(user).model_dump()
        now = datetime.now(timezone.utc)

        for k, v in payload.model_dump(exclude_unset=True).items():
            if v is not None:
                current[k] = v
        current["updated_at"] = now

        client = get_supabase_client()
        if client:
            try:
                from app.repositories.core import get_repository as get_core_repo
                get_core_repo().get_or_create_profile(user)
                existing = client.table("wellness_assessments").select("id").eq("user_id", str(user.user_id)).execute()
                db_data = dict(current)
                db_data["user_id"] = str(user.user_id)
                db_data["updated_at"] = now.isoformat()
                if existing.data:
                    db_data.pop("id", None)
                    db_data.pop("created_at", None)
                    res = client.table("wellness_assessments").update(db_data).eq("user_id", str(user.user_id)).execute()
                else:
                    db_data["id"] = str(current["id"])
                    db_data["created_at"] = db_data["created_at"].isoformat() if isinstance(db_data["created_at"], datetime) else db_data["created_at"]
                    res = client.table("wellness_assessments").insert(db_data).execute()
                if res.data:
                    return WellnessProfileResponse(**res.data[0])
            except Exception:
                if self.settings.is_production:
                    raise

        self.wellness_profiles[user.user_id] = current
        return WellnessProfileResponse(**current)

    def record_assessment_answer(
        self,
        user: UserContext,
        assessment_id: UUID,
        domain: str,
        question_key: str,
        question_text: str,
        answer_key: str,
        answer_text: str,
        is_unsure: bool = False,
    ) -> None:
        rec = {
            "id": uuid4(),
            "assessment_id": assessment_id,
            "user_id": user.user_id,
            "domain": domain,
            "question_key": question_key,
            "question_text": question_text,
            "answer_key": answer_key,
            "answer_text": answer_text,
            "is_unsure_response": is_unsure,
            "created_at": datetime.now(timezone.utc),
        }
        if user.user_id not in self.assessment_answers:
            self.assessment_answers[user.user_id] = []
        self.assessment_answers[user.user_id].append(rec)

    def get_assessment_answers(self, user: UserContext, domain: Optional[str] = None) -> List[dict]:
        answers = self.assessment_answers.get(user.user_id, [])
        if domain:
            return [a for a in answers if a.get("domain") == domain]
        return list(answers)

    def get_product_preferences(self, user: UserContext) -> ProductPreferencesResponse:
        client = get_supabase_client()
        if client:
            try:
                res = client.table("user_product_preferences").select("*").eq("user_id", str(user.user_id)).execute()
                if res.data:
                    return ProductPreferencesResponse(**res.data[0])
            except Exception:
                pass

        pref = self.product_preferences.get(user.user_id)
        if not pref:
            now = datetime.now(timezone.utc)
            pref = {
                "user_id": user.user_id,
                "current_products_used": [],
                "preferred_ingredients": [],
                "avoid_ingredients": [],
                "known_sensitivities": [],
                "routine_complexity": "moderate",
                "budget_preference": "balanced",
                "preferred_formats": [],
                "updated_at": now,
            }
            self.product_preferences[user.user_id] = pref

        return ProductPreferencesResponse(**pref)

    def update_product_preferences(
        self, user: UserContext, payload: ProductPreferencesUpdate
    ) -> ProductPreferencesResponse:
        current = self.get_product_preferences(user).model_dump()
        now = datetime.now(timezone.utc)

        for k, v in payload.model_dump(exclude_unset=True).items():
            if v is not None:
                current[k] = v
        current["updated_at"] = now

        client = get_supabase_client()
        if client:
            try:
                db_data = dict(current)
                db_data["user_id"] = str(user.user_id)
                db_data["updated_at"] = now.isoformat()
                res = client.table("user_product_preferences").upsert(
                    db_data, on_conflict="user_id"
                ).execute()
                if res.data:
                    return ProductPreferencesResponse(**res.data[0])
            except Exception:
                pass

        self.product_preferences[user.user_id] = current
        return ProductPreferencesResponse(**current)

    def record_feedback(self, user: UserContext, product_id: UUID, feedback: str) -> None:
        now = datetime.now(timezone.utc)
        rec = {
            "id": uuid4(),
            "user_id": user.user_id,
            "product_id": product_id,
            "feedback": feedback,
            "updated_at": now,
        }
        client = get_supabase_client()
        if client:
            try:
                from app.repositories.core import get_repository as get_core_repo
                get_core_repo().get_or_create_profile(user)
                client.table("recommendation_history").insert({
                    "id": str(rec["id"]),
                    "user_id": str(user.user_id),
                    "product_id": str(product_id),
                    "matched_concerns": [],
                    "why_recommended": "User direct feedback on product detail screen",
                    "suitability_score": 1.0,
                    "user_feedback": feedback,
                }).execute()
            except Exception:
                if self.settings.is_production:
                    raise
        if user.user_id not in self.recommendation_history:
            self.recommendation_history[user.user_id] = []
        self.recommendation_history[user.user_id].append(rec)


_phase5_repo = Phase5Repository()


def get_phase5_repository() -> Phase5Repository:
    return _phase5_repo
