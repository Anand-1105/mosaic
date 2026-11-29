"""FastAPI endpoints for User Profiles & Brand Preferences."""

from typing import List

from fastapi import APIRouter, Depends, HTTPException, status

from app.middleware.auth import get_current_user
from app.repositories.core import CoreDataRepository, get_repository
from app.schemas.phase2 import (
    BrandSelectionRequest,
    ProfileCreate,
    ProfileResponse,
    ProfileUpdate,
    UserContext,
)

router = APIRouter(prefix="/profiles", tags=["profiles"])


@router.get("/me", response_model=ProfileResponse, summary="Get current user profile")
async def get_my_profile(
    user: UserContext = Depends(get_current_user),
    repo: CoreDataRepository = Depends(get_repository),
) -> ProfileResponse:
    return repo.get_or_create_profile(user)


@router.put("/me", response_model=ProfileResponse, summary="Update user profile, concerns, and theme")
async def update_my_profile(
    payload: ProfileUpdate,
    user: UserContext = Depends(get_current_user),
    repo: CoreDataRepository = Depends(get_repository),
) -> ProfileResponse:
    return repo.update_profile(user, payload)


@router.put("/me/brands", response_model=List[str], summary="Update user selected Mosaic brands")
async def update_my_brands(
    payload: BrandSelectionRequest,
    user: UserContext = Depends(get_current_user),
    repo: CoreDataRepository = Depends(get_repository),
) -> List[str]:
    return repo.set_user_brands(user, payload.brand_ids)
