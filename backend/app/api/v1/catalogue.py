"""FastAPI endpoints for Brands and Products Catalogue."""

from typing import List, Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.middleware.auth import get_current_user, get_optional_user
from app.repositories.core import CoreDataRepository, get_repository
from app.repositories.phase5 import get_phase5_repository
from app.schemas.phase2 import (
    BrandResponse,
    ProductDetailResponse,
    ProductSummaryResponse,
    UserContext,
)
from app.schemas.phase6_1 import (
    DiscoverSuitedResponse,
    ProductCompatibilityMatchResponse,
    ProductDetailPersonalizedResponse,
    SuitedProductItem,
)
from app.services.compatibility import (
    build_ingredient_intelligence,
    compute_deterministic_compatibility,
)

router = APIRouter(tags=["catalogue"])


@router.get("/brands", response_model=List[BrandResponse], summary="List verified Mosaic brands")
async def list_brands(
    repo: CoreDataRepository = Depends(get_repository),
) -> List[BrandResponse]:
    return repo.list_brands()


@router.get("/products", response_model=List[ProductSummaryResponse], summary="Search and filter product catalogue")
async def list_products(
    brand_id: Optional[str] = Query(None, description="Filter by brand slug (man_matters, be_bodywise, little_joys)"),
    category: Optional[str] = Query(None, description="Filter by category (Hair Care, Skin & Glow, Daily Nutrition, etc)"),
    search: Optional[str] = Query(None, description="Search query for product name or ingredients"),
    saved_only: bool = Query(False, description="Filter to saved products only"),
    user: Optional[UserContext] = Depends(get_optional_user),
    repo: CoreDataRepository = Depends(get_repository),
) -> List[ProductSummaryResponse]:
    return repo.list_products(
        user=user,
        brand_id=brand_id,
        category=category,
        search=search,
        saved_only=saved_only,
    )


@router.get("/products/{product_id}", response_model=ProductDetailResponse, summary="Get verified product details and citations")
async def get_product_details(
    product_id: UUID,
    user: Optional[UserContext] = Depends(get_optional_user),
    repo: CoreDataRepository = Depends(get_repository),
) -> ProductDetailResponse:
    prod = repo.get_product(product_id, user=user)
    if not prod:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Product with ID '{product_id}' was not found in the verified catalogue.",
        )
    return prod


@router.post("/products/{product_id}/save", summary="Toggle bookmarking/saving a product")
async def toggle_save_product(
    product_id: UUID,
    user: UserContext = Depends(get_current_user),
    repo: CoreDataRepository = Depends(get_repository),
) -> dict:
    prod = repo.get_product(product_id, user=user)
    if not prod:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Product with ID '{product_id}' was not found in the catalogue.",
        )
    is_saved = repo.toggle_save_product(user, product_id)
    return {"product_id": product_id, "is_saved": is_saved}


@router.get("/discover/suited", response_model=DiscoverSuitedResponse, summary="Retrieve personalized Best Suited vs Other products for Discover")
async def get_discover_suited_products(
    brand_id: Optional[str] = Query(None, description="Filter by brand slug"),
    category: Optional[str] = Query(None, description="Filter by category"),
    search: Optional[str] = Query(None, description="Search query"),
    saved_only: bool = Query(False, description="Filter to saved products only"),
    user: UserContext = Depends(get_current_user),
    core_repo: CoreDataRepository = Depends(get_repository),
) -> DiscoverSuitedResponse:
    """
    Ranks verified catalogue products using the authenticated user's Phase 5 assessment and Phase 6.1
    deterministic compatibility engine (40 pts concerns, 30 pts profile, 20 pts routines, 10 pts brands).
    Splits results into 'Best suited for you' (high matches >= 70) and 'Explore other products' without duplication.
    """
    phase5_repo = get_phase5_repository()
    profile = phase5_repo.get_or_create_wellness_profile(user)
    preferences = phase5_repo.get_product_preferences(user)
    user_routines = core_repo.list_routines(user)
    user_profile = core_repo.get_or_create_profile(user)
    user_brand_ids = user_profile.selected_brands if user_profile.selected_brands else None

    # Retrieve all catalogue products matching standard query filters
    summaries = core_repo.list_products(
        user=user,
        brand_id=brand_id,
        category=category,
        search=search,
        saved_only=saved_only,
    )

    has_assessment = bool(profile and (profile.stated_concerns or profile.selected_categories))
    is_completed = bool(profile and profile.is_completed)

    best_suited: List[SuitedProductItem] = []
    other_products: List[SuitedProductItem] = []

    # Pre-fetch product details once to eliminate N+1 lookups during routine-synergy checks
    products_by_id = {}
    for s in summaries:
        d = core_repo.get_product(s.id, user=user)
        if d:
            products_by_id[s.id] = d

    for s in summaries:
        prod_detail = products_by_id.get(s.id)
        if not prod_detail:
            continue

        match = compute_deterministic_compatibility(
            product=prod_detail,
            profile=profile,
            preferences=preferences,
            user_routines=user_routines,
            user_brands=user_brand_ids,
            products_by_id=products_by_id,
        )

        # Do not include hard safety exclusions in recommendations or other catalogue if age/safety violated
        if match.is_hard_excluded:
            continue

        relevant_tag = match.addressed_concerns[0] if match.addressed_concerns else (
            prod_detail.category
        )
        pref_warning = match.preference_warnings[0] if match.preference_warnings else None

        item = SuitedProductItem(
            product_id=prod_detail.id,
            title=prod_detail.title,
            slug=prod_detail.slug,
            brand_id=prod_detail.brand_id,
            brand_name=prod_detail.brand_name,
            category=prod_detail.category,
            subtitle=prod_detail.subtitle,
            frequency_recommendation=prod_detail.frequency_recommendation,
            is_saved=prod_detail.is_saved,
            compatibility_score=match.compatibility_score,
            match_label=match.match_label,
            short_personalized_reason=match.short_personalized_reason,
            relevant_tag=relevant_tag,
            preference_warning=pref_warning,
            has_preference_conflict=match.is_preference_flagged,
        )

        # High match threshold: 70+ without preference conflicts
        if has_assessment and match.compatibility_score >= 70 and not match.is_preference_flagged:
            best_suited.append(item)
        else:
            other_products.append(item)

    # Sort best_suited by compatibility_score descending
    best_suited.sort(key=lambda x: x.compatibility_score, reverse=True)
    # Sort other_products so preference conflicts or zero scores appear at the bottom
    other_products.sort(key=lambda x: (not x.has_preference_conflict, x.compatibility_score), reverse=True)

    summary_msg = ""
    if not has_assessment:
        summary_msg = "Take Mosi's quick assessment to unlock personalized product matching."
    elif best_suited:
        summary_msg = f"Found {len(best_suited)} verified product(s) aligned with your profile."
    else:
        summary_msg = "Explore verified catalogue products tailored to your preferences."

    return DiscoverSuitedResponse(
        has_assessment=has_assessment,
        is_assessment_complete=is_completed,
        best_suited=best_suited,
        other_products=other_products,
        user_avoided_ingredients=preferences.avoid_ingredients if preferences else [],
        summary_message=summary_msg,
    )


def user_brand_ids_exist(brands_list):
    return brands_list is not None and len(brands_list) > 0


@router.get("/products/{product_id}/match", response_model=ProductDetailPersonalizedResponse, summary="Get personalized match and ingredient intelligence for product")
async def get_product_personalized_match(
    product_id: UUID,
    user: UserContext = Depends(get_current_user),
    core_repo: CoreDataRepository = Depends(get_repository),
) -> ProductDetailPersonalizedResponse:
    """
    Returns deterministic compatibility score breakdown, personalized 'Why Mosi picked this for you',
    and verified Ingredient Intelligence with plain-English breakdowns and clinical citations.
    """
    prod = core_repo.get_product(product_id, user=user)
    if not prod:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Product with ID '{product_id}' was not found in the verified catalogue.",
        )

    phase5_repo = get_phase5_repository()
    profile = phase5_repo.get_or_create_wellness_profile(user)
    preferences = phase5_repo.get_product_preferences(user)
    user_routines = core_repo.list_routines(user)
    user_profile = core_repo.get_or_create_profile(user)
    user_brand_ids = user_profile.selected_brands if user_profile.selected_brands else None

    compat = compute_deterministic_compatibility(
        product=prod,
        profile=profile,
        preferences=preferences,
        user_routines=user_routines,
        user_brands=user_brand_ids,
    )

    ingredients = build_ingredient_intelligence(
        product=prod,
        profile=profile,
    )

    return ProductDetailPersonalizedResponse(
        product_id=prod.id,
        compatibility=compat,
        ingredient_intelligence=ingredients,
    )

