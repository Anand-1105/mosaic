"""Phase 6 FastAPI endpoints for Advanced AI, Routine Intelligence & Adaptive Personalisation."""

from fastapi import APIRouter, Depends, HTTPException, status

from app.middleware.auth import get_current_user
from app.repositories.core import get_repository as get_core_repo
from app.schemas.phase2 import RoutineCreate, RoutineItemCreate, RoutineResponse, UserContext
from app.schemas.phase6 import (
    BuiltRoutinePlan,
    CompatibilityCheckRequest,
    CompatibilityCheckResponse,
    ContextualChatRequest,
    ContextualChatResponse,
    ProductDiscoveryRequest,
    ProductDiscoveryResponse,
    RoutineBuildRequest,
)
from app.schemas.wellness_insights import WeeklyWellnessSummaryResponse
from app.services.compatibility import check_products_compatibility
from app.services.context_ai import get_context_mosi_service
from app.services.routine_builder import build_intelligent_routine
from app.services.wellness_insights import get_wellness_insights_service

router = APIRouter(prefix="/intelligence", tags=["Phase 6 Routine Intelligence & Context AI"])


@router.post("/chat", response_model=ContextualChatResponse, summary="Context-aware chat with Mosi assistant")
async def context_aware_chat(
    payload: ContextualChatRequest,
    user: UserContext = Depends(get_current_user),
) -> ContextualChatResponse:
    """Chat with Mosi leveraging user profile, active routines, consistency streaks, and preferences."""
    service = get_context_mosi_service()
    try:
        return await service.generate_contextual_response(user=user, req=payload)
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Mosi context assistant is temporarily unavailable. Please try again shortly.",
        )


@router.post("/routine/build", response_model=BuiltRoutinePlan, summary="Generate structured intelligent routine")
async def build_routine_plan(
    payload: RoutineBuildRequest,
    user: UserContext = Depends(get_current_user),
) -> BuiltRoutinePlan:
    """Intelligently assemble a morning, evening, or custom routine matching user profile and complexity."""
    return build_intelligent_routine(user=user, payload=payload)


@router.post("/routine/save", response_model=RoutineResponse, status_code=status.HTTP_201_CREATED, summary="Save built routine directly to user account")
async def save_built_routine(
    plan: BuiltRoutinePlan,
    user: UserContext = Depends(get_current_user),
) -> RoutineResponse:
    """Persist an AI-generated routine plan directly into the user's active routine dashboard."""
    core_repo = get_core_repo()

    items_create = [
        RoutineItemCreate(
            product_id=s.product_id,
            custom_item_name=s.title if not s.product_id else None,
            custom_instructions=s.step_instruction,
            dosage=s.dosage,
            order_index=s.order_index,
        )
        for s in plan.steps
    ]

    create_payload = RoutineCreate(
        title=plan.title,
        category=plan.category if plan.category in ("morning", "evening", "custom") else "morning",
        description=plan.rationale,
        scheduled_time=plan.scheduled_time,
        scheduled_days=plan.scheduled_days,
        is_active=True,
        items=items_create,
    )

    return core_repo.create_routine(user=user, payload=create_payload)


@router.post("/compatibility/check", response_model=CompatibilityCheckResponse, summary="Inspect product formulation compatibility")
async def check_compatibility(
    payload: CompatibilityCheckRequest,
    user: UserContext = Depends(get_current_user),
) -> CompatibilityCheckResponse:
    """Analyze ingredient interactions, caution alerts, and synergies between multiple catalogue products."""
    return check_products_compatibility(user=user, payload=payload)


@router.post("/discover/conversational", response_model=ProductDiscoveryResponse, summary="Conversational natural-language product discovery")
async def conversational_discovery(
    payload: ProductDiscoveryRequest,
    user: UserContext = Depends(get_current_user),
) -> ProductDiscoveryResponse:
    """Search catalogue using natural queries and stated sensitivities."""
    service = get_context_mosi_service()
    return service.discover_products(user=user, query=payload.query, max_results=payload.max_results)


@router.get("/summary/weekly", response_model=WeeklyWellnessSummaryResponse, summary="Retrieve weekly routine consistency and wellness insights")
async def get_weekly_wellness_summary(
    user: UserContext = Depends(get_current_user),
) -> WeeklyWellnessSummaryResponse:
    """Return 7-day consistency adherence rate, domain coverage, and non-causal wellness insights."""
    service = get_wellness_insights_service()
    return service.get_weekly_summary(user=user)
