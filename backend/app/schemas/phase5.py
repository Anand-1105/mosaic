"""Pydantic schemas for Phase 5: AI-Guided Onboarding & Personalisation Engine."""

from datetime import datetime
from typing import Any, Dict, List, Optional
from uuid import UUID

from pydantic import BaseModel, Field


# -----------------------------------------------------------------------------
# Assessment Step State & Option Schemas
# -----------------------------------------------------------------------------
class AnswerOption(BaseModel):
    key: str
    label: str
    is_unsure: bool = False
    follow_up_hint: Optional[str] = None


class AssessmentQuestion(BaseModel):
    question_key: str
    domain: str  # 'skincare' | 'haircare' | 'hair_growth' | 'personal_care' | 'little_joys'
    prompt: str
    mosi_dialogue: str
    mosi_state: str = "thinking"  # greeting, thinking, listening, responding, encouraging, celebrating
    options: List[AnswerOption]
    allows_multiple: bool = False
    can_skip: bool = True


class AssessmentAnswerSubmission(BaseModel):
    question_key: str
    domain: str
    selected_option_keys: List[str]
    notes: Optional[str] = None


class ConversationalAssessmentResponse(BaseModel):
    next_question: Optional[AssessmentQuestion] = None
    is_completed: bool = False
    provisional_classification: Optional[Dict[str, Any]] = None
    mosi_explanation: Optional[str] = None
    current_step: str
    total_answered: int


# -----------------------------------------------------------------------------
# Full Wellness Profile & Preferences
# -----------------------------------------------------------------------------
class WellnessProfileUpdate(BaseModel):
    shopping_for: Optional[str] = None
    selected_categories: Optional[List[str]] = None
    stated_concerns: Optional[List[str]] = None
    characteristics: Optional[Dict[str, Any]] = None
    user_confirmed_classifications: Optional[Dict[str, Any]] = None
    is_completed: Optional[bool] = None
    completion_step: Optional[str] = None


class WellnessProfileResponse(BaseModel):
    id: UUID
    user_id: UUID
    shopping_for: str
    selected_categories: List[str]
    stated_concerns: List[str]
    characteristics: Dict[str, Any]
    provisional_classifications: Dict[str, Any]
    user_confirmed_classifications: Dict[str, Any]
    is_completed: bool
    completion_step: str
    created_at: datetime
    updated_at: datetime


class ProductPreferencesUpdate(BaseModel):
    current_products_used: Optional[List[str]] = None
    preferred_ingredients: Optional[List[str]] = None
    avoid_ingredients: Optional[List[str]] = None
    known_sensitivities: Optional[List[str]] = None
    routine_complexity: Optional[str] = None  # minimal, moderate, detailed
    budget_preference: Optional[str] = None   # budget, balanced, premium
    preferred_formats: Optional[List[str]] = None


class ProductPreferencesResponse(BaseModel):
    user_id: UUID
    current_products_used: List[str]
    preferred_ingredients: List[str]
    avoid_ingredients: List[str]
    known_sensitivities: List[str]
    routine_complexity: str
    budget_preference: str
    preferred_formats: List[str]
    updated_at: datetime


# -----------------------------------------------------------------------------
# Grounded Product Recommendations
# -----------------------------------------------------------------------------
class RecommendedProductItem(BaseModel):
    product_id: UUID
    title: str
    brand_id: str
    brand_name: str
    category: str
    subtitle: Optional[str] = None
    key_ingredients: List[str]
    why_recommended: str
    usage_guidance: str
    precautions: str
    source_citations: List[str]
    suitability_score: float = 1.0
    is_saved: bool = False


class RecommendationsResponse(BaseModel):
    items: List[RecommendedProductItem]
    summary_message: str
    matched_concerns: List[str]
    classified_skin_type: Optional[str] = None
    classified_scalp_type: Optional[str] = None


class RecommendationFeedback(BaseModel):
    feedback: str  # saved, added_to_routine, dismissed, unsuitable
