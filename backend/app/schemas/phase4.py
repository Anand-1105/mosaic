"""Pydantic schemas for Phase 4: Gallery, Streaks & Milestones, Push Notifications."""

from datetime import datetime, time
from typing import List, Optional
from uuid import UUID

from pydantic import BaseModel, Field


# -----------------------------------------------------------------------------
# Progress Photo Schemas
# -----------------------------------------------------------------------------
class ProgressPhotoBase(BaseModel):
    caption: Optional[str] = Field(None, max_length=200, description="Optional caption for progress snapshot")
    category: str = Field("skin", description="Category: skin, hair, wellness, or overall")
    notes: Optional[str] = Field(None, max_length=1000, description="Optional progress observation notes")


class ProgressPhotoCreate(ProgressPhotoBase):
    pass


class ProgressPhotoResponse(ProgressPhotoBase):
    id: UUID
    user_id: UUID
    cloudinary_public_id: str
    secure_url: str
    taken_at: datetime
    created_at: datetime
    updated_at: datetime


class ProgressPhotoListResponse(BaseModel):
    items: List[ProgressPhotoResponse]
    total: int


# -----------------------------------------------------------------------------
# Streaks & Milestone Schemas
# -----------------------------------------------------------------------------
class MilestoneBadge(BaseModel):
    key: str  # streak_3, streak_7, streak_10, streak_30, streak_100
    title: str
    target_days: int
    unlocked: bool
    unlocked_at: Optional[datetime] = None


class StreakSummaryResponse(BaseModel):
    current_streak: int
    longest_streak: int
    total_completions: int
    last_completed_date: Optional[str] = None
    milestones: List[MilestoneBadge]
    active_routines_count: int


class MilestoneCheckResponse(BaseModel):
    newly_unlocked: List[MilestoneBadge]
    trigger_mosi_celebration: bool  # True if 10-day milestone newly unlocked
    current_streak: int


# -----------------------------------------------------------------------------
# Notification & Device Schemas
# -----------------------------------------------------------------------------
class PushDeviceRegister(BaseModel):
    expo_push_token: str = Field(..., description="Expo push token ExponentPushToken[...] or similar")
    device_name: Optional[str] = Field(None, description="e.g. Pixel 8, iPhone 15")
    platform: Optional[str] = Field("android", description="ios, android, or web")


class PushDeviceResponse(BaseModel):
    id: UUID
    expo_push_token: str
    device_name: Optional[str] = None
    platform: Optional[str] = None
    is_active: bool
    updated_at: datetime


class NotificationPreferencesUpdate(BaseModel):
    reminders_enabled: Optional[bool] = None
    morning_reminder_time: Optional[str] = None  # HH:MM:SS
    evening_reminder_time: Optional[str] = None  # HH:MM:SS
    quiet_hours_enabled: Optional[bool] = None
    quiet_hours_start: Optional[str] = None      # HH:MM:SS
    quiet_hours_end: Optional[str] = None        # HH:MM:SS
    timezone: Optional[str] = None


class NotificationPreferencesResponse(BaseModel):
    user_id: UUID
    reminders_enabled: bool
    morning_reminder_time: str
    evening_reminder_time: str
    quiet_hours_enabled: bool
    quiet_hours_start: str
    quiet_hours_end: str
    timezone: str
    updated_at: datetime
