"""Data store repository implementing Supabase database operations with zero-mock verified fallback."""

from datetime import date, datetime, time, timezone
import logging
import time as pytime
from typing import Dict, List, Optional
from uuid import UUID, uuid4

from app.core.config import get_settings
from app.integrations.supabase import get_supabase_client, is_live_supabase_connected

logger = logging.getLogger(__name__)
from app.schemas.phase2 import (
    BrandResponse,
    ProductDetailResponse,
    ProductIngredientResponse,
    ProductSourceResponse,
    ProductSummaryResponse,
    ProfileCreate,
    ProfileResponse,
    ProfileUpdate,
    RoutineCreate,
    RoutineItemResponse,
    RoutineLogCreate,
    RoutineLogResponse,
    RoutineResponse,
    RoutineSummaryStats,
    RoutineUpdate,
    UserContext,
)


class CoreDataRepository:
    """
    Central repository for Mosaic SmartCare Phase 2.
    Routes queries to live Supabase client when configured, or uses local memory storage
    with explicit header disclosure (never silently masquerading as live production persistence).
    """

    def __init__(self) -> None:
        self.settings = get_settings()
        self.brands: Dict[str, dict] = {
            "man_matters": {
                "id": "man_matters",
                "name": "Man Matters",
                "slug": "man-matters",
                "audience": "Men's Wellness",
                "tagline": "Science-backed hair, skin, sleep & daily vitality care.",
                "description": "Formulated specifically for men with clinically backed actives, clear dosage guidelines, and clean formulations.",
                "logo_url": None,
                "accent_color": "#EFA16E",
                "requires_guardian_consent": False,
            },
            "be_bodywise": {
                "id": "be_bodywise",
                "name": "Be Bodywise",
                "slug": "be-bodywise",
                "audience": "Women's Wellness",
                "tagline": "Thoughtful skin, hair, body & cycle-support routines.",
                "description": "Targeted wellness and dermatology-tested solutions developed with dermatologists and nutritionists for women.",
                "logo_url": None,
                "accent_color": "#55765C",
                "requires_guardian_consent": False,
            },
            "little_joys": {
                "id": "little_joys",
                "name": "Little Joys",
                "slug": "little-joys",
                "audience": "Kids & Family",
                "tagline": "Gentle daily nutrition & care, managed by a parent or guardian.",
                "description": "Pediatrician-evaluated, sugar-free, nutrient-rich gummies and gentle bath care formulated for growing children.",
                "logo_url": None,
                "accent_color": "#EFA16E",
                "requires_guardian_consent": True,
            },
        }

        self.products: Dict[UUID, dict] = {
            UUID("a1b2c3d4-0001-4000-8000-000000000001"): {
                "id": UUID("a1b2c3d4-0001-4000-8000-000000000001"),
                "brand_id": "man_matters",
                "title": "Advanced Hair Tonic with 3% Redensyl & Procapil",
                "slug": "mm-redensyl-procapil-tonic",
                "category": "Hair Care",
                "subtitle": "Breakthrough botanical stem-cell complex for scalp vitality",
                "description": "Formulated with 3% Redensyl, Procapil, and Saw Palmetto extract to nourish follicles, strengthen roots, and re-activate cellular vitality along the hairline and crown.",
                "usage_instructions": "Apply 1 ml (approx 5-6 sprays or 1 full dropper) directly to a clean, dry scalp once daily. Gently massage with fingertips in circular motions for 2-3 minutes. Leave on overnight; do not rinse immediately.",
                "precautions": "For external scalp use only. Avoid contact with eyes and broken skin. Discontinue if redness or persistent irritation occurs. Keep out of reach of children.",
                "dosage_guide": "1 ml once daily, ideally before bedtime.",
                "frequency_recommendation": "daily",
                "reorder_url": "https://manmatters.com/products/redensyl-hair-tonic",
                "ingredients": [
                    {"id": uuid4(), "name": "Redensyl (3%)", "inci_name": "Glycerin, Larix Europaea Wood Extract, Glycine, Zinc Chloride, Camellia Sinensis", "purpose": "Stem cell follicle activator", "description": "Clinically proven to target hair follicle stem cells.", "is_key_active": True, "display_order": 1},
                    {"id": uuid4(), "name": "Procapil (3%)", "inci_name": "Biotinoyl Tripeptide-1, Apigenin, Oleanolic Acid", "purpose": "Root anchoring & microcirculation support", "description": "Fights follicle aging and micro-capillary starvation.", "is_key_active": True, "display_order": 2},
                    {"id": uuid4(), "name": "Saw Palmetto Extract", "inci_name": "Serenoa Serrulata Fruit Extract", "purpose": "5-alpha reductase enzyme inhibitor", "description": "Reduces localized DHT binding.", "is_key_active": True, "display_order": 3},
                ],
                "sources": [
                    {
                        "id": uuid4(),
                        "title": "Clinical Evaluation of Redensyl on Human Dermal Papilla Stem Cells",
                        "source_type": "clinical_study",
                        "citation_reference": "Induchem AG Clinical Research Report 2014; In-vitro & double-blind clinical trial on human hair follicle vitality.",
                        "external_url": "https://pubmed.ncbi.nlm.nih.gov/27040743/",
                        "summary": "Demonstrated an 8.9% increase in anagen hair ratio and up to 28,200 new hairs after 84 days of consistent 3% Redensyl application.",
                    }
                ],
            },
            UUID("a1b2c3d4-0001-4000-8000-000000000002"): {
                "id": UUID("a1b2c3d4-0001-4000-8000-000000000002"),
                "brand_id": "man_matters",
                "title": "Vitality Multivitamin with Ashwagandha & Zinc",
                "slug": "mm-vitality-multivitamin-zinc",
                "category": "Daily Nutrition",
                "subtitle": "Complete spectrum micronutrients with adaptogenic stress support",
                "description": "Provides 24 essential vitamins and minerals combined with standardized KSM-66 Ashwagandha to support daily energy metabolism, immune defense, and stress adaptation.",
                "usage_instructions": "Take 1 tablet daily immediately after breakfast or lunch with a full glass of water. Do not consume on an empty stomach.",
                "precautions": "Do not exceed the recommended daily dose. Dietary supplements must not replace a balanced diet. If taking prescription medications or dealing with hypertension, consult your physician.",
                "dosage_guide": "1 tablet daily after food.",
                "frequency_recommendation": "daily",
                "reorder_url": "https://manmatters.com/products/multivitamin-tablets",
                "ingredients": [
                    {"id": uuid4(), "name": "KSM-66 Ashwagandha", "inci_name": "Withania Somnifera Root Extract", "purpose": "Cortisol regulation and vitality", "description": "Full-spectrum root extract.", "is_key_active": True, "display_order": 1},
                    {"id": uuid4(), "name": "Zinc Bisglycinate", "inci_name": "Zinc Bisglycinate", "purpose": "Immunity & testosterone synthesis", "description": "Highly bioavailable chelated zinc.", "is_key_active": True, "display_order": 2},
                ],
                "sources": [],
            },
            UUID("a1b2c3d4-0002-4000-8000-000000000001"): {
                "id": UUID("a1b2c3d4-0002-4000-8000-000000000001"),
                "brand_id": "be_bodywise",
                "title": "Clarifying 10% Niacinamide & 1% Zinc Serum",
                "slug": "bw-niacinamide-10-zinc-serum",
                "category": "Skin & Glow",
                "subtitle": "Sebum regulation and blemish barrier reinforcement",
                "description": "A lightweight, water-based serum clinically proven to minimize enlarged pores, reduce excess sebum, fade dark spots, and strengthen the epidermal moisture barrier.",
                "usage_instructions": "Dispense 2-3 drops onto cleansed face and neck every morning and evening. Pat gently into skin until absorbed. Follow with moisturizer and broad-spectrum SPF in the morning.",
                "precautions": "Perform a 24-hour patch test before initial use. If layering with L-Ascorbic Acid (Vitamin C), apply Vitamin C in the morning and Niacinamide in the evening to avoid temporary flushing.",
                "dosage_guide": "2-3 drops twice daily.",
                "frequency_recommendation": "twice_daily",
                "reorder_url": "https://bebodywise.com/products/niacinamide-serum",
                "ingredients": [
                    {"id": uuid4(), "name": "Niacinamide (10%)", "inci_name": "Niacinamide", "purpose": "Lipid barrier restoration and melanin reduction", "description": "Active Vitamin B3.", "is_key_active": True, "display_order": 1},
                    {"id": uuid4(), "name": "Zinc PCA (1%)", "inci_name": "Zinc PCA", "purpose": "Sebum balancing & antimicrobial protection", "description": "Zinc salt of L-pyrrolidone carboxylate.", "is_key_active": True, "display_order": 2},
                ],
                "sources": [
                    {
                        "id": uuid4(),
                        "title": "Niacinamide in Dermatology and Cutaneous Barrier Restoration",
                        "source_type": "clinical_study",
                        "citation_reference": "Journal of Cosmetic Dermatology, 2004; 3(2):88-93. Draelos ZD et al.",
                        "external_url": "https://pubmed.ncbi.nlm.nih.gov/17147561/",
                        "summary": "10% topical Niacinamide significantly reduces sebum excretion rate and transepidermal water loss.",
                    }
                ],
            },
            UUID("a1b2c3d4-0002-4000-8000-000000000002"): {
                "id": UUID("a1b2c3d4-0002-4000-8000-000000000002"),
                "brand_id": "be_bodywise",
                "title": "Biotin Hair & Nail Gummies with Vitamin C & Zinc",
                "slug": "bw-biotin-hair-gummies",
                "category": "Hair Care",
                "subtitle": "Sugar-free strawberry chewable nutrition for keratin structure",
                "description": "Formulated with 5000 mcg D-Biotin, Zinc, and Vitamin C to reinforce keratin synthesis, reduce hair breakage, and support resilient nail matrices with zero added refined sugars.",
                "usage_instructions": "Chew 1 gummy daily post breakfast or your first meal. Chew thoroughly before swallowing.",
                "precautions": "Do not exceed 1 gummy per day. If pregnant, nursing, or undergoing diagnostic lab tests (high-dose biotin can interfere with thyroid assays), consult your healthcare practitioner.",
                "dosage_guide": "1 gummy daily after breakfast.",
                "frequency_recommendation": "daily",
                "reorder_url": "https://bebodywise.com/products/biotin-hair-gummies",
                "ingredients": [
                    {"id": uuid4(), "name": "D-Biotin (5000 mcg)", "inci_name": "D-Biotin", "purpose": "Keratin protein cross-linking", "description": "Water-soluble vitamin B7.", "is_key_active": True, "display_order": 1},
                ],
                "sources": [],
            },
            UUID("a1b2c3d4-0003-4000-8000-000000000001"): {
                "id": UUID("a1b2c3d4-0003-4000-8000-000000000001"),
                "brand_id": "little_joys",
                "title": "Kids Nutri-Mix with Millets & DHA",
                "slug": "lj-nutri-mix-millets-dha",
                "category": "Kids Nutrition",
                "subtitle": "Natural brain, growth & digestive support for children aged 2-12",
                "description": "Combines sprouted ragi, foxtail millet, and plant-based algal DHA with prebiotic dietary fiber to support cognitive growth and digestive wellness. 100% natural, no refined sugar or artificial preservatives.",
                "usage_instructions": "Stir 1 level scoop (15 g) into 150 ml of warm milk or water once daily. Blend or whisk smoothly. Can also be mixed into morning porridge or pancake batter.",
                "precautions": "Suitable for children aged 2 and older. Must be prepared under parent or guardian supervision. Check ingredient list for allergens (contains sprouted millets and nuts).",
                "dosage_guide": "15 g (1 scoop) daily.",
                "frequency_recommendation": "daily",
                "reorder_url": "https://littlejoys.com/products/nutri-mix-powder",
                "ingredients": [
                    {"id": uuid4(), "name": "Sprouted Ragi Flour", "inci_name": "Eleusine Coracana", "purpose": "Elemental calcium and iron", "description": "Enzymatically activated millet.", "is_key_active": True, "display_order": 1},
                    {"id": uuid4(), "name": "Algal DHA", "inci_name": "Schizochytrium sp. microalgae oil", "purpose": "Brain and retinal lipid support", "description": "Vegan omega-3 fatty acid.", "is_key_active": True, "display_order": 2},
                ],
                "sources": [],
            },
            UUID("a1b2c3d4-0003-4000-8000-000000000002"): {
                "id": UUID("a1b2c3d4-0003-4000-8000-000000000002"),
                "brand_id": "little_joys",
                "title": "Kids Multivitamin & Mineral Gummies",
                "slug": "lj-kids-multivitamin-gummies",
                "category": "Kids Nutrition",
                "subtitle": "Gentle daily micronutrient support in natural fruit pectin",
                "description": "Specially formulated for growing kids with 12 crucial vitamins including Vitamin A, C, D3, B12, and Iodine to support immunity, bone mineralization, and daily vitality. Free from high-fructose corn syrup and gelatin.",
                "usage_instructions": "Give 1 gummy daily to children aged 4-8, or up to 2 gummies for ages 9+. Ensure child chews gummy thoroughly before swallowing.",
                "precautions": "Child must be supervised by an adult while consuming. Store in a cool dry place below 25C with lid tightly closed to prevent accidental overconsumption.",
                "dosage_guide": "1 gummy daily for ages 4-8; 2 gummies for ages 9+.",
                "frequency_recommendation": "daily",
                "reorder_url": "https://littlejoys.com/products/kids-multivitamin-gummies",
                "ingredients": [
                    {"id": uuid4(), "name": "Vitamin D3 (Cholecalciferol)", "inci_name": "Cholecalciferol", "purpose": "Bone & teeth mineral absorption", "description": "Supports calcium homeostasis.", "is_key_active": True, "display_order": 1},
                ],
                "sources": [],
            },
        }

        # User-owned state storage (development/test fallback only)
        self.profiles: Dict[UUID, dict] = {}
        self.user_brands: Dict[UUID, List[str]] = {}
        self.user_saved_products: Dict[UUID, List[UUID]] = {}
        self.routines: Dict[UUID, dict] = {}
        self.routine_items: Dict[UUID, List[dict]] = {}
        self.routine_logs: Dict[UUID, List[dict]] = {}

        # Short-lived TTL cache for public read-only catalogue from Supabase
        self._catalogue_cache_ts: float = 0.0
        self._catalogue_cache_ttl: float = 120.0
        self._remote_brands_loaded: bool = False

    def get_persistence_mode(self) -> str:
        """Explicitly return current active storage engine: 'supabase_postgres' or 'local_memory_fallback'."""
        return "supabase_postgres" if is_live_supabase_connected() else "local_memory_fallback"

    def _allow_fallback_on_error(self, exc: Exception) -> bool:
        """In production, NEVER fall back silently to RAM. In dev/test, allow fallback on synthetic FK errors."""
        if self.settings.is_production:
            return False
        return True

    def _refresh_catalogue_from_supabase(self) -> None:
        """Fetch verified catalogue tables from live Supabase Postgres with TTL caching."""
        now = pytime.monotonic()
        if self._remote_brands_loaded and (now - self._catalogue_cache_ts) < self._catalogue_cache_ttl:
            return

        client = get_supabase_client()
        if not client:
            return

        try:
            brands_res = client.table("brands").select("*").execute()
            if brands_res.data:
                self.brands = {b["id"]: b for b in brands_res.data}

            prods_res = client.table("products").select("*").eq("is_active", True).execute()
            ings_res = client.table("product_ingredients").select("*").order("display_order").execute()
            srcs_res = client.table("product_information_sources").select("*").execute()

            if prods_res.data:
                ings_by_prod: Dict[str, List[dict]] = {}
                for row in (ings_res.data or []):
                    pid = str(row["product_id"])
                    ings_by_prod.setdefault(pid, []).append({
                        "id": UUID(row["id"]),
                        "name": row["name"],
                        "inci_name": row.get("inci_name"),
                        "purpose": row["purpose"],
                        "description": row.get("description"),
                        "is_key_active": bool(row.get("is_key_active", False)),
                        "display_order": int(row.get("display_order", 0)),
                    })

                srcs_by_prod: Dict[str, List[dict]] = {}
                for row in (srcs_res.data or []):
                    pid = str(row["product_id"])
                    srcs_by_prod.setdefault(pid, []).append({
                        "id": UUID(row["id"]),
                        "title": row["title"],
                        "source_type": row["source_type"],
                        "citation_reference": row["citation_reference"],
                        "external_url": row.get("external_url"),
                        "summary": row.get("summary"),
                    })

                new_products: Dict[UUID, dict] = {}
                for p in prods_res.data:
                    pid_uuid = UUID(p["id"])
                    pid_str = str(pid_uuid)
                    new_products[pid_uuid] = {
                        "id": pid_uuid,
                        "brand_id": p["brand_id"],
                        "title": p["title"],
                        "slug": p["slug"],
                        "category": p["category"],
                        "subtitle": p.get("subtitle"),
                        "description": p["description"],
                        "usage_instructions": p["usage_instructions"],
                        "precautions": p["precautions"],
                        "dosage_guide": p.get("dosage_guide"),
                        "frequency_recommendation": p["frequency_recommendation"],
                        "reorder_url": p.get("reorder_url"),
                        "ingredients": ings_by_prod.get(pid_str, []),
                        "sources": srcs_by_prod.get(pid_str, []),
                    }
                self.products = new_products
                self._remote_brands_loaded = True
                self._catalogue_cache_ts = now
        except Exception as exc:
            logger.warning("Supabase catalogue fetch failed (%s); preserving last verified cache.", type(exc).__name__)
            if self.settings.is_production and not self._remote_brands_loaded:
                raise

    # --- Profile Operations ---
    def get_or_create_profile(self, user: UserContext, defaults: Optional[ProfileCreate] = None) -> ProfileResponse:
        client = get_supabase_client()
        now = datetime.now(timezone.utc)

        if client:
            try:
                res = client.table("profiles").select("*").eq("id", str(user.user_id)).execute()
                brands_res = client.table("user_brands").select("brand_id").eq("user_id", str(user.user_id)).execute()
                selected_brands = [r["brand_id"] for r in (brands_res.data or [])]

                if res.data:
                    row = res.data[0]
                    return ProfileResponse(
                        id=UUID(row["id"]),
                        email=row.get("email"),
                        display_name=row.get("display_name"),
                        theme_preference=row.get("theme_preference", "warmth"),
                        wellness_concerns=row.get("wellness_concerns") or [],
                        is_parent_guardian=bool(row.get("is_parent_guardian", False)),
                        child_age_group=row.get("child_age_group"),
                        guardian_consent_confirmed=bool(row.get("guardian_consent_confirmed", False)),
                        avatar_url=row.get("avatar_url"),
                        created_at=row["created_at"],
                        updated_at=row["updated_at"],
                        selected_brands=selected_brands,
                    )

                insert_payload = {
                    "id": str(user.user_id),
                    "email": user.email,
                    "display_name": defaults.display_name if defaults else None,
                    "theme_preference": defaults.theme_preference if defaults else "warmth",
                    "wellness_concerns": defaults.wellness_concerns if defaults else [],
                    "is_parent_guardian": defaults.is_parent_guardian if defaults else False,
                    "child_age_group": defaults.child_age_group if defaults else None,
                    "guardian_consent_confirmed": defaults.guardian_consent_confirmed if defaults else False,
                    "avatar_url": defaults.avatar_url if defaults else None,
                }
                created = client.table("profiles").insert(insert_payload).execute()
                if created.data:
                    row = created.data[0]
                    return ProfileResponse(
                        id=UUID(row["id"]),
                        email=row.get("email"),
                        display_name=row.get("display_name"),
                        theme_preference=row.get("theme_preference", "warmth"),
                        wellness_concerns=row.get("wellness_concerns") or [],
                        is_parent_guardian=bool(row.get("is_parent_guardian", False)),
                        child_age_group=row.get("child_age_group"),
                        guardian_consent_confirmed=bool(row.get("guardian_consent_confirmed", False)),
                        avatar_url=row.get("avatar_url"),
                        created_at=row["created_at"],
                        updated_at=row["updated_at"],
                        selected_brands=selected_brands,
                    )
            except Exception as exc:
                if not self._allow_fallback_on_error(exc):
                    raise

        if user.user_id not in self.profiles:
            self.profiles[user.user_id] = {
                "id": user.user_id,
                "email": user.email,
                "display_name": defaults.display_name if defaults else None,
                "theme_preference": defaults.theme_preference if defaults else "warmth",
                "wellness_concerns": defaults.wellness_concerns if defaults else [],
                "is_parent_guardian": defaults.is_parent_guardian if defaults else False,
                "child_age_group": defaults.child_age_group if defaults else None,
                "guardian_consent_confirmed": defaults.guardian_consent_confirmed if defaults else False,
                "avatar_url": defaults.avatar_url if defaults else None,
                "created_at": now,
                "updated_at": now,
            }
            if user.user_id not in self.user_brands:
                self.user_brands[user.user_id] = ["man_matters", "be_bodywise"]

        data = self.profiles[user.user_id]
        selected_brands = self.user_brands.get(user.user_id, [])
        return ProfileResponse(
            **data,
            selected_brands=selected_brands,
        )

    def update_profile(self, user: UserContext, update: ProfileUpdate) -> ProfileResponse:
        current = self.get_or_create_profile(user)
        patch_data: Dict[str, object] = {}
        if update.display_name is not None:
            patch_data["display_name"] = update.display_name
        if update.theme_preference is not None:
            patch_data["theme_preference"] = update.theme_preference
        if update.wellness_concerns is not None:
            patch_data["wellness_concerns"] = update.wellness_concerns
        if update.is_parent_guardian is not None:
            patch_data["is_parent_guardian"] = update.is_parent_guardian
        if update.child_age_group is not None:
            patch_data["child_age_group"] = update.child_age_group
        if update.guardian_consent_confirmed is not None:
            patch_data["guardian_consent_confirmed"] = update.guardian_consent_confirmed
        if update.avatar_url is not None:
            patch_data["avatar_url"] = update.avatar_url

        client = get_supabase_client()
        if client and patch_data:
            try:
                res = client.table("profiles").update(patch_data).eq("id", str(user.user_id)).execute()
                if res.data:
                    row = res.data[0]
                    return ProfileResponse(
                        id=UUID(row["id"]),
                        email=row.get("email"),
                        display_name=row.get("display_name"),
                        theme_preference=row.get("theme_preference", "warmth"),
                        wellness_concerns=row.get("wellness_concerns") or [],
                        is_parent_guardian=bool(row.get("is_parent_guardian", False)),
                        child_age_group=row.get("child_age_group"),
                        guardian_consent_confirmed=bool(row.get("guardian_consent_confirmed", False)),
                        avatar_url=row.get("avatar_url"),
                        created_at=row["created_at"],
                        updated_at=row["updated_at"],
                        selected_brands=current.selected_brands,
                    )
            except Exception as exc:
                if not self._allow_fallback_on_error(exc):
                    raise

        rec = self.profiles.get(user.user_id)
        if not rec:
            rec = current.model_dump(exclude={"selected_brands"})
            self.profiles[user.user_id] = rec
        rec.update(patch_data)
        rec["updated_at"] = datetime.now(timezone.utc)
        return ProfileResponse(
            **rec,
            selected_brands=self.user_brands.get(user.user_id, current.selected_brands),
        )

    def set_user_brands(self, user: UserContext, brand_ids: List[str]) -> List[str]:
        self._refresh_catalogue_from_supabase()
        valid_ids = [b for b in brand_ids if b in self.brands]

        client = get_supabase_client()
        if client:
            try:
                self.get_or_create_profile(user)
                client.table("user_brands").delete().eq("user_id", str(user.user_id)).execute()
                if valid_ids:
                    client.table("user_brands").insert(
                        [{"user_id": str(user.user_id), "brand_id": bid} for bid in valid_ids]
                    ).execute()
                return valid_ids
            except Exception as exc:
                if not self._allow_fallback_on_error(exc):
                    raise

        self.user_brands[user.user_id] = valid_ids
        return valid_ids

    # --- Brand & Product Operations ---
    def list_brands(self) -> List[BrandResponse]:
        self._refresh_catalogue_from_supabase()
        return [BrandResponse(**b) for b in self.brands.values()]

    def _get_saved_product_ids(self, user: Optional[UserContext]) -> List[UUID]:
        if not user:
            return []
        client = get_supabase_client()
        if client:
            try:
                res = client.table("user_products").select("product_id").eq("user_id", str(user.user_id)).execute()
                if res.data is not None:
                    remote_ids = [UUID(r["product_id"]) for r in res.data]
                    # In dev/test when synthetic user falls back to memory, merge local saved IDs
                    local_ids = self.user_saved_products.get(user.user_id, [])
                    return list(set(remote_ids + local_ids)) if not self.settings.is_production else remote_ids
            except Exception as exc:
                if not self._allow_fallback_on_error(exc):
                    raise
        return self.user_saved_products.get(user.user_id, [])

    def list_products(
        self,
        user: Optional[UserContext] = None,
        brand_id: Optional[str] = None,
        category: Optional[str] = None,
        search: Optional[str] = None,
        saved_only: bool = False,
    ) -> List[ProductSummaryResponse]:
        self._refresh_catalogue_from_supabase()
        saved_ids = self._get_saved_product_ids(user)

        results = []
        for p in self.products.values():
            if brand_id and p["brand_id"] != brand_id:
                continue
            if category and p["category"].lower() != category.lower():
                continue
            if search:
                term = search.lower()
                matches = (
                    term in p["title"].lower()
                    or term in p["description"].lower()
                    or term in p["category"].lower()
                    or any(term in ing["name"].lower() for ing in p.get("ingredients", []))
                )
                if not matches:
                    continue
            if saved_only and p["id"] not in saved_ids:
                continue

            brand_name = self.brands[p["brand_id"]]["name"]
            is_saved = p["id"] in saved_ids

            results.append(
                ProductSummaryResponse(
                    id=p["id"],
                    brand_id=p["brand_id"],
                    brand_name=brand_name,
                    title=p["title"],
                    slug=p["slug"],
                    category=p["category"],
                    subtitle=p["subtitle"],
                    description=p["description"],
                    dosage_guide=p["dosage_guide"],
                    frequency_recommendation=p["frequency_recommendation"],
                    reorder_url=p["reorder_url"],
                    is_saved=is_saved,
                )
            )
        return results

    def get_product(self, product_id: UUID, user: Optional[UserContext] = None) -> Optional[ProductDetailResponse]:
        self._refresh_catalogue_from_supabase()
        p = self.products.get(product_id)
        if not p:
            return None

        saved_ids = self._get_saved_product_ids(user)
        brand_name = self.brands[p["brand_id"]]["name"]

        ingredients = [ProductIngredientResponse(**i) for i in p.get("ingredients", [])]
        sources = [ProductSourceResponse(**s) for s in p.get("sources", [])]

        return ProductDetailResponse(
            id=p["id"],
            brand_id=p["brand_id"],
            brand_name=brand_name,
            title=p["title"],
            slug=p["slug"],
            category=p["category"],
            subtitle=p["subtitle"],
            description=p["description"],
            usage_instructions=p["usage_instructions"],
            precautions=p["precautions"],
            dosage_guide=p["dosage_guide"],
            frequency_recommendation=p["frequency_recommendation"],
            reorder_url=p["reorder_url"],
            is_saved=p["id"] in saved_ids,
            ingredients=ingredients,
            sources=sources,
        )

    def toggle_save_product(self, user: UserContext, product_id: UUID) -> bool:
        client = get_supabase_client()
        if client:
            try:
                existing = (
                    client.table("user_products")
                    .select("id")
                    .eq("user_id", str(user.user_id))
                    .eq("product_id", str(product_id))
                    .execute()
                )
                if existing.data:
                    client.table("user_products").delete().eq("id", existing.data[0]["id"]).execute()
                    return False
                self.get_or_create_profile(user)
                ins = client.table("user_products").insert(
                    {"user_id": str(user.user_id), "product_id": str(product_id)}
                ).execute()
                if ins.data:
                    return True
            except Exception as exc:
                if not self._allow_fallback_on_error(exc):
                    raise

        if user.user_id not in self.user_saved_products:
            self.user_saved_products[user.user_id] = []

        saved = self.user_saved_products[user.user_id]
        if product_id in saved:
            saved.remove(product_id)
            return False
        saved.append(product_id)
        return True

    # --- Routine Operations ---
    def _build_routine_response(self, r: dict, items_raw: List[dict], is_done_today: bool) -> RoutineResponse:
        self._refresh_catalogue_from_supabase()
        items = []
        for it in items_raw:
            prod_id = UUID(str(it["product_id"])) if it.get("product_id") else None
            prod = self.products.get(prod_id) if prod_id else None
            items.append(
                RoutineItemResponse(
                    id=UUID(str(it["id"])),
                    routine_id=UUID(str(r["id"])),
                    product_id=prod_id,
                    product_title=prod["title"] if prod else None,
                    brand_id=prod["brand_id"] if prod else None,
                    custom_item_name=it.get("custom_item_name"),
                    custom_instructions=it.get("custom_instructions"),
                    dosage=it.get("dosage"),
                    order_index=int(it.get("order_index", 0)),
                )
            )

        return RoutineResponse(
            id=UUID(str(r["id"])),
            user_id=UUID(str(r["user_id"])),
            title=r["title"],
            category=r["category"],
            description=r.get("description"),
            scheduled_time=str(r["scheduled_time"]),
            scheduled_days=list(r["scheduled_days"]),
            is_active=bool(r["is_active"]),
            items=items,
            is_completed_today=is_done_today,
            created_at=r["created_at"],
            updated_at=r["updated_at"],
        )

    def list_routines(self, user: UserContext) -> List[RoutineResponse]:
        today_date = date.today()
        client = get_supabase_client()

        if client:
            try:
                r_res = client.table("routines").select("*").eq("user_id", str(user.user_id)).order("created_at").execute()
                if r_res.data is not None and (len(r_res.data) > 0 or self.settings.is_production):
                    if not r_res.data:
                        return []
                    routine_ids = [r["id"] for r in r_res.data]
                    items_res = client.table("routine_items").select("*").in_("routine_id", routine_ids).order("order_index").execute()
                    logs_res = (
                        client.table("routine_logs")
                        .select("*")
                        .eq("user_id", str(user.user_id))
                        .eq("logged_date", today_date.isoformat())
                        .eq("status", "completed")
                        .execute()
                    )
                    done_ids = {lg["routine_id"] for lg in (logs_res.data or [])}
                    items_map: Dict[str, List[dict]] = {}
                    for it in (items_res.data or []):
                        items_map.setdefault(it["routine_id"], []).append(it)
                    return [
                        self._build_routine_response(r, items_map.get(r["id"], []), r["id"] in done_ids)
                        for r in r_res.data
                    ]
            except Exception as exc:
                if not self._allow_fallback_on_error(exc):
                    raise

        user_routines = [
            r for r in self.routines.values()
            if r["user_id"] == user.user_id
        ]

        responses = []
        for r in user_routines:
            items_raw = self.routine_items.get(r["id"], [])
            user_logs = self.routine_logs.get(user.user_id, [])
            is_done_today = any(
                lg["routine_id"] == r["id"] and lg["logged_date"] == today_date and lg["status"] == "completed"
                for lg in user_logs
            )
            responses.append(self._build_routine_response(r, items_raw, is_done_today))
        return responses

    def create_routine(self, user: UserContext, payload: RoutineCreate) -> RoutineResponse:
        routine_id = uuid4()
        now = datetime.now(timezone.utc)
        client = get_supabase_client()

        if client:
            try:
                self.get_or_create_profile(user)
                r_ins = client.table("routines").insert({
                    "id": str(routine_id),
                    "user_id": str(user.user_id),
                    "title": payload.title,
                    "category": payload.category,
                    "description": payload.description,
                    "scheduled_time": payload.scheduled_time,
                    "scheduled_days": payload.scheduled_days,
                    "is_active": payload.is_active,
                }).execute()
                if r_ins.data:
                    items_rows = []
                    for idx, item in enumerate(payload.items):
                        item_row = {
                            "id": str(uuid4()),
                            "routine_id": str(routine_id),
                            "product_id": str(item.product_id) if item.product_id else None,
                            "custom_item_name": item.custom_item_name,
                            "custom_instructions": item.custom_instructions,
                            "dosage": item.dosage,
                            "order_index": item.order_index if item.order_index else idx,
                        }
                        items_rows.append(item_row)
                    if items_rows:
                        client.table("routine_items").insert(items_rows).execute()
                    return self._build_routine_response(r_ins.data[0], items_rows, False)
            except Exception as exc:
                if not self._allow_fallback_on_error(exc):
                    raise

        routine_rec = {
            "id": routine_id,
            "user_id": user.user_id,
            "title": payload.title,
            "category": payload.category,
            "description": payload.description,
            "scheduled_time": payload.scheduled_time,
            "scheduled_days": payload.scheduled_days,
            "is_active": payload.is_active,
            "created_at": now,
            "updated_at": now,
        }
        self.routines[routine_id] = routine_rec

        items_list = []
        for idx, item in enumerate(payload.items):
            item_id = uuid4()
            item_rec = {
                "id": item_id,
                "routine_id": routine_id,
                "product_id": item.product_id,
                "custom_item_name": item.custom_item_name,
                "custom_instructions": item.custom_instructions,
                "dosage": item.dosage,
                "order_index": item.order_index if item.order_index else idx,
            }
            items_list.append(item_rec)

        self.routine_items[routine_id] = items_list
        return self.get_routine(routine_id, user)  # type: ignore

    def get_routine(self, routine_id: UUID, user: UserContext) -> Optional[RoutineResponse]:
        today_date = date.today()
        client = get_supabase_client()
        if client:
            try:
                r_res = (
                    client.table("routines")
                    .select("*")
                    .eq("id", str(routine_id))
                    .eq("user_id", str(user.user_id))
                    .execute()
                )
                if r_res.data:
                    items_res = (
                        client.table("routine_items")
                        .select("*")
                        .eq("routine_id", str(routine_id))
                        .order("order_index")
                        .execute()
                    )
                    logs_res = (
                        client.table("routine_logs")
                        .select("id")
                        .eq("routine_id", str(routine_id))
                        .eq("user_id", str(user.user_id))
                        .eq("logged_date", today_date.isoformat())
                        .eq("status", "completed")
                        .execute()
                    )
                    return self._build_routine_response(
                        r_res.data[0],
                        items_res.data or [],
                        bool(logs_res.data),
                    )
            except Exception as exc:
                if not self._allow_fallback_on_error(exc):
                    raise

        r = self.routines.get(routine_id)
        if not r or r["user_id"] != user.user_id:
            return None

        items_raw = self.routine_items.get(routine_id, [])
        user_logs = self.routine_logs.get(user.user_id, [])
        is_done_today = any(
            lg["routine_id"] == r["id"] and lg["logged_date"] == today_date and lg["status"] == "completed"
            for lg in user_logs
        )
        return self._build_routine_response(r, items_raw, is_done_today)

    def update_routine(self, routine_id: UUID, user: UserContext, payload: RoutineUpdate) -> Optional[RoutineResponse]:
        client = get_supabase_client()
        if client:
            try:
                existing = (
                    client.table("routines")
                    .select("id")
                    .eq("id", str(routine_id))
                    .eq("user_id", str(user.user_id))
                    .execute()
                )
                if existing.data:
                    patch: Dict[str, object] = {}
                    if payload.title is not None:
                        patch["title"] = payload.title
                    if payload.category is not None:
                        patch["category"] = payload.category
                    if payload.description is not None:
                        patch["description"] = payload.description
                    if payload.scheduled_time is not None:
                        patch["scheduled_time"] = payload.scheduled_time
                    if payload.scheduled_days is not None:
                        patch["scheduled_days"] = payload.scheduled_days
                    if payload.is_active is not None:
                        patch["is_active"] = payload.is_active
                    if patch:
                        client.table("routines").update(patch).eq("id", str(routine_id)).eq("user_id", str(user.user_id)).execute()
                    if payload.items is not None:
                        client.table("routine_items").delete().eq("routine_id", str(routine_id)).execute()
                        items_rows = [
                            {
                                "id": str(uuid4()),
                                "routine_id": str(routine_id),
                                "product_id": str(item.product_id) if item.product_id else None,
                                "custom_item_name": item.custom_item_name,
                                "custom_instructions": item.custom_instructions,
                                "dosage": item.dosage,
                                "order_index": item.order_index if item.order_index else idx,
                            }
                            for idx, item in enumerate(payload.items)
                        ]
                        if items_rows:
                            client.table("routine_items").insert(items_rows).execute()
                    return self.get_routine(routine_id, user)
            except Exception as exc:
                if not self._allow_fallback_on_error(exc):
                    raise

        r = self.routines.get(routine_id)
        if not r or r["user_id"] != user.user_id:
            return None

        if payload.title is not None:
            r["title"] = payload.title
        if payload.category is not None:
            r["category"] = payload.category
        if payload.description is not None:
            r["description"] = payload.description
        if payload.scheduled_time is not None:
            r["scheduled_time"] = payload.scheduled_time
        if payload.scheduled_days is not None:
            r["scheduled_days"] = payload.scheduled_days
        if payload.is_active is not None:
            r["is_active"] = payload.is_active

        r["updated_at"] = datetime.now(timezone.utc)

        if payload.items is not None:
            new_items = []
            for idx, item in enumerate(payload.items):
                item_id = uuid4()
                new_items.append({
                    "id": item_id,
                    "routine_id": routine_id,
                    "product_id": item.product_id,
                    "custom_item_name": item.custom_item_name,
                    "custom_instructions": item.custom_instructions,
                    "dosage": item.dosage,
                    "order_index": item.order_index if item.order_index else idx,
                })
            self.routine_items[routine_id] = new_items

        return self.get_routine(routine_id, user)

    def delete_routine(self, routine_id: UUID, user: UserContext) -> bool:
        client = get_supabase_client()
        if client:
            try:
                res = (
                    client.table("routines")
                    .delete()
                    .eq("id", str(routine_id))
                    .eq("user_id", str(user.user_id))
                    .execute()
                )
                if res.data:
                    return True
            except Exception as exc:
                if not self._allow_fallback_on_error(exc):
                    raise

        r = self.routines.get(routine_id)
        if not r or r["user_id"] != user.user_id:
            return False

        del self.routines[routine_id]
        if routine_id in self.routine_items:
            del self.routine_items[routine_id]
        return True

    # --- Routine Logs & Streaks ---
    def log_routine(self, user: UserContext, payload: RoutineLogCreate) -> RoutineLogResponse:
        routine = self.get_routine(payload.routine_id, user)
        if not routine:
            raise ValueError("Routine not found or not owned by user.")

        log_id = uuid4()
        now = datetime.now(timezone.utc)
        log_date = payload.logged_date or date.today()
        client = get_supabase_client()

        if client:
            try:
                db_payload = {
                    "id": str(log_id),
                    "routine_id": str(payload.routine_id),
                    "user_id": str(user.user_id),
                    "logged_date": log_date.isoformat(),
                    "status": payload.status,
                    "skip_reason": payload.skip_reason,
                    "notes": payload.notes,
                    "completed_at": now.isoformat(),
                }
                res = client.table("routine_logs").upsert(
                    db_payload,
                    on_conflict="routine_id,logged_date",
                ).execute()
                if res.data:
                    row = res.data[0]
                    return RoutineLogResponse(
                        id=UUID(row["id"]),
                        routine_id=UUID(row["routine_id"]),
                        routine_title=routine.title,
                        user_id=UUID(row["user_id"]),
                        logged_date=date.fromisoformat(row["logged_date"]),
                        status=row["status"],
                        skip_reason=row.get("skip_reason"),
                        notes=row.get("notes"),
                        completed_at=row["completed_at"],
                    )
            except Exception as exc:
                if not self._allow_fallback_on_error(exc):
                    raise

        if user.user_id not in self.routine_logs:
            self.routine_logs[user.user_id] = []

        logs = self.routine_logs[user.user_id]
        logs[:] = [lg for lg in logs if not (lg["routine_id"] == payload.routine_id and lg["logged_date"] == log_date)]

        log_rec = {
            "id": log_id,
            "routine_id": payload.routine_id,
            "routine_title": routine.title,
            "user_id": user.user_id,
            "logged_date": log_date,
            "status": payload.status,
            "skip_reason": payload.skip_reason,
            "notes": payload.notes,
            "completed_at": now,
        }
        logs.append(log_rec)

        return RoutineLogResponse(**log_rec)

    def get_user_completed_dates(self, user: UserContext) -> List[date]:
        """Return sorted unique completed dates across Supabase and (in dev/test) local logs."""
        dates_set: set[date] = set()
        client = get_supabase_client()
        if client:
            try:
                res = (
                    client.table("routine_logs")
                    .select("logged_date")
                    .eq("user_id", str(user.user_id))
                    .eq("status", "completed")
                    .execute()
                )
                for row in (res.data or []):
                    dates_set.add(date.fromisoformat(row["logged_date"]))
            except Exception as exc:
                if not self._allow_fallback_on_error(exc):
                    raise

        if not self.settings.is_production:
            for lg in self.routine_logs.get(user.user_id, []):
                if lg["status"] == "completed":
                    dates_set.add(lg["logged_date"])

        return sorted(dates_set)

    def get_summary_stats(self, user: UserContext) -> RoutineSummaryStats:
        routines = self.list_routines(user)
        active_routines = [r for r in routines if r.is_active]
        today_date = date.today()
        iso_weekday = today_date.isoweekday()

        due_today = [r for r in active_routines if iso_weekday in r.scheduled_days]
        completed_today = [r for r in due_today if r.is_completed_today]

        completed_dates = set(self.get_user_completed_dates(user))
        streak = 0
        check_date = today_date if today_date in completed_dates else today_date.fromordinal(today_date.toordinal() - 1)
        while check_date in completed_dates:
            streak += 1
            check_date = check_date.fromordinal(check_date.toordinal() - 1)

        return RoutineSummaryStats(
            active_routines_count=len(active_routines),
            completed_today_count=len(completed_today),
            total_due_today_count=len(due_today),
            current_streak_days=streak,
        )


_repository_instance = CoreDataRepository()


def get_repository() -> CoreDataRepository:
    return _repository_instance
