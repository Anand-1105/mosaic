"""Pydantic schemas for Phase 6.1: Personalized Product Discovery & Ingredient Intelligence."""

from typing import List, Optional
from uuid import UUID

from pydantic import BaseModel, Field


class IngredientIntelligenceItem(BaseModel):
    id: UUID
    name: str
    inci_name: Optional[str] = None
    purpose: str
    description: Optional[str] = None
    is_key_active: bool
    verified_concentration: Optional[str] = None  # Extracted strictly from verified records (e.g. "10%")
    what_is_it: str  # Plain English explanation: "What is it?"
    what_it_does: str  # Plain English explanation: "What does it do?" based on evidence
    why_it_matters_to_user: Optional[str] = None  # Connected to user's stated concerns or skin/scalp traits
    precautions: Optional[str] = None
    evidence_sources: List[str] = Field(default_factory=list)
    evidence_urls: List[str] = Field(default_factory=list)


class ScoreComponentBreakdown(BaseModel):
    concern_relevance: int = Field(..., description="Up to 40 points for matching primary stated concerns")
    profile_compatibility: int = Field(..., description="Up to 30 points for skin/scalp type alignment")
    routine_compatibility: int = Field(..., description="Up to 20 points for synergy with existing routines")
    brand_alignment: int = Field(..., description="Up to 10 points for user brand preferences")
    total_score: int = Field(..., description="0-100 deterministic compatibility score")


class ProductCompatibilityMatchResponse(BaseModel):
    product_id: UUID
    compatibility_score: int = Field(..., ge=0, le=100)
    score_breakdown: ScoreComponentBreakdown
    match_status: str  # "high_match" | "moderate_match" | "low_match" | "excluded" | "unassessed"
    match_label: str  # e.g. "Best suited for you" | "Good match" | "Neutral"
    short_personalized_reason: str
    detailed_match_reasons: List[str] = Field(default_factory=list)
    addressed_concerns: List[str] = Field(default_factory=list)
    verified_supporting_ingredients: List[str] = Field(default_factory=list)
    missing_information: List[str] = Field(default_factory=list)
    preference_warnings: List[str] = Field(default_factory=list)
    safety_exclusions: List[str] = Field(default_factory=list)
    is_hard_excluded: bool = False
    is_preference_flagged: bool = False
    evidence_citations: List[str] = Field(default_factory=list)


class SuitedProductItem(BaseModel):
    product_id: UUID
    title: str
    slug: str
    brand_id: str
    brand_name: str
    category: str
    subtitle: Optional[str] = None
    frequency_recommendation: str
    is_saved: bool = False
    compatibility_score: int
    match_label: str
    short_personalized_reason: str
    relevant_tag: str  # Primary matching concern or profile trait
    preference_warning: Optional[str] = None
    has_preference_conflict: bool = False


class DiscoverSuitedResponse(BaseModel):
    has_assessment: bool
    is_assessment_complete: bool
    best_suited: List[SuitedProductItem] = Field(default_factory=list)
    other_products: List[SuitedProductItem] = Field(default_factory=list)
    user_avoided_ingredients: List[str] = Field(default_factory=list)
    summary_message: str


class ProductDetailPersonalizedResponse(BaseModel):
    product_id: UUID
    compatibility: ProductCompatibilityMatchResponse
    ingredient_intelligence: List[IngredientIntelligenceItem] = Field(default_factory=list)
