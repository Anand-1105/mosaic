"""Streaks and milestone endpoints for routine consistency and Mosi celebration."""

from fastapi import APIRouter, Depends

from app.middleware.auth import get_current_user
from app.repositories.phase4 import get_phase4_repository
from app.schemas.phase2 import UserContext
from app.schemas.phase4 import MilestoneCheckResponse, StreakSummaryResponse

router = APIRouter(prefix="/streaks", tags=["Routine Streaks & Milestones"])


@router.get("/summary", response_model=StreakSummaryResponse)
async def get_streak_summary(
    user: UserContext = Depends(get_current_user),
):
    """Retrieve user consistency streaks, completion history, and milestone badges."""
    repo = get_phase4_repository()
    return repo.get_streak_summary(user=user)


@router.post("/check-milestone", response_model=MilestoneCheckResponse)
async def check_milestone(
    user: UserContext = Depends(get_current_user),
):
    """
    Idempotently check if user achieved new streak milestones (3, 7, 10, 30, 100 days).
    Returns flag to trigger Mosi celebration if 10-day milestone is reached for the first time.
    """
    repo = get_phase4_repository()
    return repo.check_and_unlock_milestones(user=user)
