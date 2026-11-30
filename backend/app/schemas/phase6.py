"""Pydantic schemas for Phase 6: Context-Aware AI, Routine Builder, and Compatibility Engine."""

from typing import Any, Dict, List, Optional
from uuid import UUID

from pydantic import BaseModel, Field


# -----------------------------------------------------------------------------
# Context-Aware Chat
# -----------------------------------------------------------------------------
class ContextualChatMessage(BaseModel):
    role: str = Field(..., description="user or assistant")
    content: str = Field(..., min_length=1, max_length=4000)


class ContextualChatRequest(BaseModel):
    messages: List[ContextualChatMessage]
    brand_focus: Optional[List[str]] = None
    include_routines_context: bool = True
    include_progress_context: bool = True
    include_profile_context: bool = True


class ContextualChatResponse(BaseModel):
    role: str = "assistant"
    content: str
    model: str
    key_index_used: int = 0
    referenced_products: List[str] = []
    context_signals: Dict[str, Any] = {}
    suggested_actions: List[str] = []
    suggested_followups: List[str] = []


# -----------------------------------------------------------------------------
# Intelligent Routine Builder
# -----------------------------------------------------------------------------
class RoutineBuildRequest(BaseModel):
    goal: str = Field(..., description="e.g. 'Build me a simple skincare routine' or 'hair fall morning routine'")
    category: str = Field("morning", description="morning, evening, or custom")
    complexity: Optional[str] = Field("moderate", description="minimal, moderate, or detailed")
    target_domains: Optional[List[str]] = Field(default_factory=lambda: ["skincare", "haircare"])
    use_saved_products: bool = True


class BuiltRoutineItem(BaseModel):
    product_id: Optional[UUID] = None
    title: str
    brand_id: Optional[str] = None
    brand_name: Optional[str] = None
    order_index: int
    dosage: Optional[str] = None
    step_instruction: str
    why_included: str


class BuiltRoutinePlan(BaseModel):
    title: str
    category: str
    scheduled_time: str
    scheduled_days: List[int]
    complexity: str
    steps: List[BuiltRoutineItem]
    rationale: str
    precautions: List[str]


# -----------------------------------------------------------------------------
# Product Compatibility & Analysis
# -----------------------------------------------------------------------------
class CompatibilityCheckRequest(BaseModel):
    product_ids: List[UUID]
    routine_time: Optional[str] = "same_routine"  # 'same_routine' | 'alternate_days'


class CompatibilityConflict(BaseModel):
    ingredient_1: str
    ingredient_2: str
    severity: str  # 'caution' | 'incompatible' | 'precautionary'
    reason: str
    recommendation: str


class CompatibilityCheckResponse(BaseModel):
    is_compatible: bool
    summary: str
    conflicts: List[CompatibilityConflict]
    synergies: List[str]
    usage_guidance: str
    source_citations: List[str]


# -----------------------------------------------------------------------------
# Conversational Product Discovery
# -----------------------------------------------------------------------------
class ProductDiscoveryRequest(BaseModel):
    query: str = Field(..., description="e.g. 'Find me something for oily skin' or 'Products with Zinc'")
    max_results: int = 4


class DiscoveredProductItem(BaseModel):
    product_id: UUID
    title: str
    brand_id: str
    brand_name: str
    category: str
    key_actives: List[str]
    match_rationale: str
    is_saved: bool = False
    dosage: Optional[str] = None
    reorder_url: Optional[str] = None


class ProductDiscoveryResponse(BaseModel):
    query: str
    total_matches: int
    items: List[DiscoveredProductItem]
    mosi_explanation: str
