"""FastAPI endpoints for Brands and Products Catalogue."""

from typing import List, Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.middleware.auth import get_current_user
from app.repositories.core import CoreDataRepository, get_repository
from app.schemas.phase2 import (
    BrandResponse,
    ProductDetailResponse,
    ProductSummaryResponse,
    UserContext,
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
    user: UserContext = Depends(get_current_user),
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
    user: UserContext = Depends(get_current_user),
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
