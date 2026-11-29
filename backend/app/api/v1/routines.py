"""FastAPI endpoints for Routine Management & Execution Logs."""

from typing import List
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status

from app.middleware.auth import get_current_user
from app.repositories.core import CoreDataRepository, get_repository
from app.schemas.phase2 import (
    RoutineCreate,
    RoutineLogCreate,
    RoutineLogResponse,
    RoutineResponse,
    RoutineSummaryStats,
    RoutineUpdate,
    UserContext,
)

router = APIRouter(prefix="/routines", tags=["routines"])


@router.get("", response_model=List[RoutineResponse], summary="List all routines for current user")
async def list_user_routines(
    user: UserContext = Depends(get_current_user),
    repo: CoreDataRepository = Depends(get_repository),
) -> List[RoutineResponse]:
    return repo.list_routines(user)


@router.post("", response_model=RoutineResponse, status_code=status.HTTP_201_CREATED, summary="Create a new routine")
async def create_user_routine(
    payload: RoutineCreate,
    user: UserContext = Depends(get_current_user),
    repo: CoreDataRepository = Depends(get_repository),
) -> RoutineResponse:
    return repo.create_routine(user, payload)


@router.get("/summary", response_model=RoutineSummaryStats, summary="Get daily routine progress & consistency streak")
async def get_routine_summary(
    user: UserContext = Depends(get_current_user),
    repo: CoreDataRepository = Depends(get_repository),
) -> RoutineSummaryStats:
    return repo.get_summary_stats(user)


@router.get("/{routine_id}", response_model=RoutineResponse, summary="Get routine by ID")
async def get_user_routine(
    routine_id: UUID,
    user: UserContext = Depends(get_current_user),
    repo: CoreDataRepository = Depends(get_repository),
) -> RoutineResponse:
    r = repo.get_routine(routine_id, user)
    if not r:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Routine not found or not owned by the current user.",
        )
    return r


@router.put("/{routine_id}", response_model=RoutineResponse, summary="Update routine")
async def update_user_routine(
    routine_id: UUID,
    payload: RoutineUpdate,
    user: UserContext = Depends(get_current_user),
    repo: CoreDataRepository = Depends(get_repository),
) -> RoutineResponse:
    updated = repo.update_routine(routine_id, user, payload)
    if not updated:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Routine not found or not owned by the current user.",
        )
    return updated


@router.delete("/{routine_id}", status_code=status.HTTP_204_NO_CONTENT, summary="Delete routine")
async def delete_user_routine(
    routine_id: UUID,
    user: UserContext = Depends(get_current_user),
    repo: CoreDataRepository = Depends(get_repository),
) -> None:
    deleted = repo.delete_routine(routine_id, user)
    if not deleted:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Routine not found or not owned by the current user.",
        )


@router.post("/logs", response_model=RoutineLogResponse, summary="Mark routine complete or skipped")
async def log_routine_execution(
    payload: RoutineLogCreate,
    user: UserContext = Depends(get_current_user),
    repo: CoreDataRepository = Depends(get_repository),
) -> RoutineLogResponse:
    try:
        return repo.log_routine(user, payload)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        )
