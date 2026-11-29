"""Notification preferences and push device registration endpoints."""

from fastapi import APIRouter, Depends, HTTPException, status

from app.middleware.auth import get_current_user
from app.repositories.phase4 import get_phase4_repository
from app.schemas.phase2 import UserContext
from app.schemas.phase4 import (
    NotificationPreferencesResponse,
    NotificationPreferencesUpdate,
    PushDeviceRegister,
    PushDeviceResponse,
)

router = APIRouter(prefix="/notifications", tags=["Smart Reminders & Push Notifications"])


@router.post("/devices", response_model=PushDeviceResponse, status_code=status.HTTP_201_CREATED)
async def register_push_device(
    payload: PushDeviceRegister,
    user: UserContext = Depends(get_current_user),
):
    """Register or update an Expo push token for the authenticated user."""
    repo = get_phase4_repository()
    return repo.register_device(user=user, payload=payload)


@router.delete("/devices/{token}", status_code=status.HTTP_204_NO_CONTENT)
async def unregister_push_device(
    token: str,
    user: UserContext = Depends(get_current_user),
):
    """Deactivate or remove a device push token."""
    repo = get_phase4_repository()
    repo.deactivate_device(user=user, token=token)
    return None


@router.get("/preferences", response_model=NotificationPreferencesResponse)
async def get_preferences(
    user: UserContext = Depends(get_current_user),
):
    """Retrieve user's routine reminder schedule, quiet hours, and timezone settings."""
    repo = get_phase4_repository()
    return repo.get_notification_preferences(user=user)


@router.put("/preferences", response_model=NotificationPreferencesResponse)
async def update_preferences(
    payload: NotificationPreferencesUpdate,
    user: UserContext = Depends(get_current_user),
):
    """Update user's routine reminder schedule, quiet hours, and timezone settings."""
    repo = get_phase4_repository()
    return repo.update_notification_preferences(user=user, payload=payload)
