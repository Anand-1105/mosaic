"""Personalisation and adaptive onboarding API endpoints."""

from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status

from app.middleware.auth import get_current_user
from app.repositories.phase5 import get_phase5_repository
from app.schemas.phase2 import UserContext
from app.schemas.phase5 import (
    AssessmentAnswerSubmission,
    AssessmentQuestion,
    ConversationalAssessmentResponse,
    ProductPreferencesResponse,
    ProductPreferencesUpdate,
    RecommendationFeedback,
    RecommendationsResponse,
    WellnessProfileResponse,
    WellnessProfileUpdate,
)
from app.services.assessment import get_assessment_engine
from app.services.recommendations import generate_grounded_recommendations

router = APIRouter(prefix="/personalisation", tags=["AI Onboarding & Personalisation"])


@router.get("/profile", response_model=WellnessProfileResponse)
async def get_wellness_profile(
    user: UserContext = Depends(get_current_user),
):
    """Retrieve user's structured wellness profile, categories, concerns, and confirmed traits."""
    repo = get_phase5_repository()
    return repo.get_or_create_wellness_profile(user=user)


@router.put("/profile", response_model=WellnessProfileResponse)
async def update_wellness_profile(
    payload: WellnessProfileUpdate,
    user: UserContext = Depends(get_current_user),
):
    """Update wellness profile (shopping_for, categories, concerns, characteristics)."""
    repo = get_phase5_repository()
    return repo.update_wellness_profile(user=user, payload=payload)


@router.get("/assessment/initial", response_model=AssessmentQuestion)
async def get_initial_question(
    domain: str = "skincare",
    user: UserContext = Depends(get_current_user),
):
    """Retrieve root question for conversational 'I don't know, help me' assessment."""
    engine = get_assessment_engine()
    return engine.get_initial_question(domain=domain)


@router.post("/assessment/answer", response_model=ConversationalAssessmentResponse)
async def submit_assessment_answer(
    payload: AssessmentAnswerSubmission,
    user: UserContext = Depends(get_current_user),
):
    """
    Submit answer to current diagnostic question and receive the next question or provisional classification.
    """
    repo = get_phase5_repository()
    engine = get_assessment_engine()
    profile = repo.get_or_create_wellness_profile(user)

    # Record answer in repository
    selected_key = payload.selected_option_keys[0] if payload.selected_option_keys else "unsure"
    repo.record_assessment_answer(
        user=user,
        assessment_id=profile.id,
        domain=payload.domain,
        question_key=payload.question_key,
        question_text=payload.question_key,
        answer_key=selected_key,
        answer_text=selected_key,
        is_unsure="unsure" in selected_key,
    )

    prev_answers = repo.get_assessment_answers(user, domain=payload.domain)
    response = engine.process_answer(
        domain=payload.domain,
        question_key=payload.question_key,
        selected_option_keys=payload.selected_option_keys,
        previous_answers=prev_answers,
    )

    # If completed, update profile's provisional classifications
    if response.is_completed and response.provisional_classification:
        domain_key = "skin_type" if payload.domain == "skincare" else "scalp_type"
        trait = response.provisional_classification.get("type_key")
        curr_provisional = dict(profile.provisional_classifications)
        curr_provisional[domain_key] = trait

        repo.update_wellness_profile(
            user=user,
            payload=WellnessProfileUpdate(
                provisional_classifications=curr_provisional,
                completion_step=f"{payload.domain}_assessed",
            ),
        )

    return response


@router.get("/preferences", response_model=ProductPreferencesResponse)
async def get_product_preferences(
    user: UserContext = Depends(get_current_user),
):
    """Retrieve user's ingredient sensitivities, routine complexity, and budget preferences."""
    repo = get_phase5_repository()
    return repo.get_product_preferences(user=user)


@router.put("/preferences", response_model=ProductPreferencesResponse)
async def update_product_preferences(
    payload: ProductPreferencesUpdate,
    user: UserContext = Depends(get_current_user),
):
    """Update user's ingredient sensitivities, routine complexity, and budget preferences."""
    repo = get_phase5_repository()
    return repo.update_product_preferences(user=user, payload=payload)


@router.get("/recommendations", response_model=RecommendationsResponse)
async def get_recommendations(
    user: UserContext = Depends(get_current_user),
):
    """
    Generate grounded, explainable product recommendations from verified catalogue.
    Includes factual 'Why Mosi recommended this' and clinical source citations.
    """
    repo = get_phase5_repository()
    profile = repo.get_or_create_wellness_profile(user)
    preferences = repo.get_product_preferences(user)
    return generate_grounded_recommendations(user=user, profile=profile, preferences=preferences)


@router.post("/recommendations/{product_id}/feedback", status_code=status.HTTP_200_OK)
async def submit_recommendation_feedback(
    product_id: UUID,
    payload: RecommendationFeedback,
    user: UserContext = Depends(get_current_user),
):
    """Submit user feedback (saved, added_to_routine, dismissed, unsuitable)."""
    repo = get_phase5_repository()
    repo.record_feedback(user=user, product_id=product_id, feedback=payload.feedback)
    return {"status": "recorded", "product_id": str(product_id), "feedback": payload.feedback}
