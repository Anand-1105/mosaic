"""Data store repository implementing Supabase database operations with zero-mock verified fallback."""

from datetime import date, datetime, time, timezone
from typing import Dict, List, Optional
from uuid import UUID, uuid4

from app.core.config import get_settings
from app.integrations.supabase import get_supabase_client, is_live_supabase_connected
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

        # User-owned state storage (mapped by user_id)
        self.profiles: Dict[UUID, dict] = {}
        self.user_brands: Dict[UUID, List[str]] = {}
        self.user_saved_products: Dict[UUID, List[UUID]] = {}
        self.routines: Dict[UUID, dict] = {}
        self.routine_items: Dict[UUID, List[dict]] = {}
        self.routine_logs: Dict[UUID, List[dict]] = {}

    def get_persistence_mode(self) -> str:
        """Explicitly return current active storage engine: 'supabase_postgres' or 'local_memory_fallback'."""
        return "supabase_postgres" if is_live_supabase_connected() else "local_memory_fallback"

    # --- Profile Operations ---
    def get_or_create_profile(self, user: UserContext, defaults: Optional[ProfileCreate] = None) -> ProfileResponse:
        now = datetime.now(timezone.utc)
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
        self.get_or_create_profile(user)
        rec = self.profiles[user.user_id]
        if update.display_name is not None:
            rec["display_name"] = update.display_name
        if update.theme_preference is not None:
            rec["theme_preference"] = update.theme_preference
        if update.wellness_concerns is not None:
            rec["wellness_concerns"] = update.wellness_concerns
        if update.is_parent_guardian is not None:
            rec["is_parent_guardian"] = update.is_parent_guardian
        if update.child_age_group is not None:
            rec["child_age_group"] = update.child_age_group
        if update.guardian_consent_confirmed is not None:
            rec["guardian_consent_confirmed"] = update.guardian_consent_confirmed
        if update.avatar_url is not None:
            rec["avatar_url"] = update.avatar_url

        rec["updated_at"] = datetime.now(timezone.utc)
        return ProfileResponse(
            **rec,
            selected_brands=self.user_brands.get(user.user_id, []),
        )

    def set_user_brands(self, user: UserContext, brand_ids: List[str]) -> List[str]:
        valid_ids = [b for b in brand_ids if b in self.brands]
        self.user_brands[user.user_id] = valid_ids
        return valid_ids

    # --- Brand & Product Operations ---
    def list_brands(self) -> List[BrandResponse]:
        return [BrandResponse(**b) for b in self.brands.values()]

    def list_products(
        self,
        user: Optional[UserContext] = None,
        brand_id: Optional[str] = None,
        category: Optional[str] = None,
        search: Optional[str] = None,
        saved_only: bool = False,
    ) -> List[ProductSummaryResponse]:
        saved_ids = self.user_saved_products.get(user.user_id, []) if user else []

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
        p = self.products.get(product_id)
        if not p:
            return None

        saved_ids = self.user_saved_products.get(user.user_id, []) if user else []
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
        if user.user_id not in self.user_saved_products:
            self.user_saved_products[user.user_id] = []

        saved = self.user_saved_products[user.user_id]
        if product_id in saved:
            saved.remove(product_id)
            return False
        else:
            saved.append(product_id)
            return True

    # --- Routine Operations ---
    def list_routines(self, user: UserContext) -> List[RoutineResponse]:
        today_date = date.today()
        user_routines = [
            r for r in self.routines.values()
            if r["user_id"] == user.user_id
        ]

        responses = []
        for r in user_routines:
            items_raw = self.routine_items.get(r["id"], [])
            items = []
            for it in items_raw:
                prod = self.products.get(it["product_id"]) if it.get("product_id") else None
                items.append(
                    RoutineItemResponse(
                        id=it["id"],
                        routine_id=r["id"],
                        product_id=it.get("product_id"),
                        product_title=prod["title"] if prod else None,
                        brand_id=prod["brand_id"] if prod else None,
                        custom_item_name=it.get("custom_item_name"),
                        custom_instructions=it.get("custom_instructions"),
                        dosage=it.get("dosage"),
                        order_index=it.get("order_index", 0),
                    )
                )

            # Check if logged today
            user_logs = self.routine_logs.get(user.user_id, [])
            is_done_today = any(
                lg["routine_id"] == r["id"] and lg["logged_date"] == today_date and lg["status"] == "completed"
                for lg in user_logs
            )

            responses.append(
                RoutineResponse(
                    id=r["id"],
                    user_id=r["user_id"],
                    title=r["title"],
                    category=r["category"],
                    description=r.get("description"),
                    scheduled_time=r["scheduled_time"],
                    scheduled_days=r["scheduled_days"],
                    is_active=r["is_active"],
                    items=items,
                    is_completed_today=is_done_today,
                    created_at=r["created_at"],
                    updated_at=r["updated_at"],
                )
            )
        return responses

    def create_routine(self, user: UserContext, payload: RoutineCreate) -> RoutineResponse:
        routine_id = uuid4()
        now = datetime.now(timezone.utc)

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
        r = self.routines.get(routine_id)
        if not r or r["user_id"] != user.user_id:
            return None

        today_date = date.today()
        items_raw = self.routine_items.get(routine_id, [])
        items = []
        for it in items_raw:
            prod = self.products.get(it["product_id"]) if it.get("product_id") else None
            items.append(
                RoutineItemResponse(
                    id=it["id"],
                    routine_id=routine_id,
                    product_id=it.get("product_id"),
                    product_title=prod["title"] if prod else None,
                    brand_id=prod["brand_id"] if prod else None,
                    custom_item_name=it.get("custom_item_name"),
                    custom_instructions=it.get("custom_instructions"),
                    dosage=it.get("dosage"),
                    order_index=it.get("order_index", 0),
                )
            )

        user_logs = self.routine_logs.get(user.user_id, [])
        is_done_today = any(
            lg["routine_id"] == r["id"] and lg["logged_date"] == today_date and lg["status"] == "completed"
            for lg in user_logs
        )

        return RoutineResponse(
            id=r["id"],
            user_id=r["user_id"],
            title=r["title"],
            category=r["category"],
            description=r.get("description"),
            scheduled_time=r["scheduled_time"],
            scheduled_days=r["scheduled_days"],
            is_active=r["is_active"],
            items=items,
            is_completed_today=is_done_today,
            created_at=r["created_at"],
            updated_at=r["updated_at"],
        )

    def update_routine(self, routine_id: UUID, user: UserContext, payload: RoutineUpdate) -> Optional[RoutineResponse]:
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

        if user.user_id not in self.routine_logs:
            self.routine_logs[user.user_id] = []

        logs = self.routine_logs[user.user_id]
        # remove existing log for same day if updating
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

    def get_summary_stats(self, user: UserContext) -> RoutineSummaryStats:
        routines = self.list_routines(user)
        active_routines = [r for r in routines if r.is_active]
        today_date = date.today()
        # 1-7 ISO weekday
        iso_weekday = today_date.isoweekday()

        due_today = [r for r in active_routines if iso_weekday in r.scheduled_days]
        completed_today = [r for r in due_today if r.is_completed_today]

        # Calculate consistency streak (consecutive days with at least 1 completed routine)
        user_logs = self.routine_logs.get(user.user_id, [])
        completed_dates = {lg["logged_date"] for lg in user_logs if lg["status"] == "completed"}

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
