"""Pydantic schemas for Phase 2 Core Mobile API."""

from datetime import date, datetime, time
from typing import List, Optional
from uuid import UUID

from pydantic import BaseModel, Field


# -----------------------------------------------------------------------------
# Auth & Profile Schemas
# -----------------------------------------------------------------------------
class UserContext(BaseModel):
    user_id: UUID
    email: Optional[str] = None
    role: str = "authenticated"


class ProfileBase(BaseModel):
    display_name: Optional[str] = None
    theme_preference: str = Field(default="warmth", pattern="^(warmth|monochrome|sage|midnight)$")
    wellness_concerns: List[str] = Field(default_factory=list)
    is_parent_guardian: bool = False
    child_age_group: Optional[str] = None
    guardian_consent_confirmed: bool = False
    avatar_url: Optional[str] = None


class ProfileCreate(ProfileBase):
    pass


class ProfileUpdate(BaseModel):
    display_name: Optional[str] = None
    theme_preference: Optional[str] = Field(default=None, pattern="^(warmth|monochrome|sage|midnight)$")
    wellness_concerns: Optional[List[str]] = None
    is_parent_guardian: Optional[bool] = None
    child_age_group: Optional[str] = None
    guardian_consent_confirmed: Optional[bool] = None
    avatar_url: Optional[str] = None


class ProfileResponse(ProfileBase):
    id: UUID
    email: Optional[str] = None
    selected_brands: List[str] = Field(default_factory=list)
    created_at: datetime
    updated_at: datetime


class BrandSelectionRequest(BaseModel):
    brand_ids: List[str]


# -----------------------------------------------------------------------------
# Brand & Product Schemas
# -----------------------------------------------------------------------------
class BrandResponse(BaseModel):
    id: str
    name: str
    slug: str
    audience: str
    tagline: str
    description: Optional[str] = None
    logo_url: Optional[str] = None
    accent_color: str
    requires_guardian_consent: bool


class ProductIngredientResponse(BaseModel):
    id: UUID
    name: str
    inci_name: Optional[str] = None
    purpose: str
    description: Optional[str] = None
    is_key_active: bool
    display_order: int


class ProductSourceResponse(BaseModel):
    id: UUID
    title: str
    source_type: str
    citation_reference: str
    external_url: Optional[str] = None
    summary: Optional[str] = None


class ProductSummaryResponse(BaseModel):
    id: UUID
    brand_id: str
    brand_name: str
    title: str
    slug: str
    category: str
    subtitle: Optional[str] = None
    description: str
    dosage_guide: Optional[str] = None
    frequency_recommendation: str
    reorder_url: Optional[str] = None
    is_saved: bool = False


class ProductDetailResponse(ProductSummaryResponse):
    usage_instructions: str
    precautions: str
    ingredients: List[ProductIngredientResponse] = Field(default_factory=list)
    sources: List[ProductSourceResponse] = Field(default_factory=list)


# -----------------------------------------------------------------------------
# Routine Schemas
# -----------------------------------------------------------------------------
class RoutineItemCreate(BaseModel):
    product_id: Optional[UUID] = None
    custom_item_name: Optional[str] = None
    custom_instructions: Optional[str] = None
    dosage: Optional[str] = None
    order_index: int = 0


class RoutineItemResponse(BaseModel):
    id: UUID
    routine_id: UUID
    product_id: Optional[UUID] = None
    product_title: Optional[str] = None
    brand_id: Optional[str] = None
    custom_item_name: Optional[str] = None
    custom_instructions: Optional[str] = None
    dosage: Optional[str] = None
    order_index: int


class RoutineCreate(BaseModel):
    title: str = Field(min_length=1, max_length=120)
    category: str = Field(default="morning", pattern="^(morning|evening|custom)$")
    description: Optional[str] = None
    scheduled_time: str = Field(default="08:00:00", description="HH:MM:SS format")
    scheduled_days: List[int] = Field(default_factory=lambda: [1, 2, 3, 4, 5, 6, 7])
    is_active: bool = True
    items: List[RoutineItemCreate] = Field(default_factory=list)


class RoutineUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=1, max_length=120)
    category: Optional[str] = Field(default=None, pattern="^(morning|evening|custom)$")
    description: Optional[str] = None
    scheduled_time: Optional[str] = None
    scheduled_days: Optional[List[int]] = None
    is_active: Optional[bool] = None
    items: Optional[List[RoutineItemCreate]] = None


class RoutineResponse(BaseModel):
    id: UUID
    user_id: UUID
    title: str
    category: str
    description: Optional[str] = None
    scheduled_time: str
    scheduled_days: List[int]
    is_active: bool
    items: List[RoutineItemResponse] = Field(default_factory=list)
    is_completed_today: bool = False
    created_at: datetime
    updated_at: datetime


# -----------------------------------------------------------------------------
# Routine Log & Completion Schemas
# -----------------------------------------------------------------------------
class RoutineLogCreate(BaseModel):
    routine_id: UUID
    logged_date: Optional[date] = None
    status: str = Field(default="completed", pattern="^(completed|skipped)$")
    skip_reason: Optional[str] = None
    notes: Optional[str] = None


class RoutineLogResponse(BaseModel):
    id: UUID
    routine_id: UUID
    routine_title: str
    user_id: UUID
    logged_date: date
    status: str
    skip_reason: Optional[str] = None
    notes: Optional[str] = None
    completed_at: datetime


class RoutineSummaryStats(BaseModel):
    active_routines_count: int
    completed_today_count: int
    total_due_today_count: int
    current_streak_days: int
