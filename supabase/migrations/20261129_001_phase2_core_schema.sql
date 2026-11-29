-- =============================================================================
-- Mosaic SmartCare — Phase 2 Database Schema & Security Migrations
-- Target: Supabase PostgreSQL (Supports auth.users and RLS)
-- =============================================================================

-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- -----------------------------------------------------------------------------
-- 1. Helper function for updated_at timestamps
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- -----------------------------------------------------------------------------
-- 2. Brands Table (Public Read, Admin Write)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.brands (
    id TEXT PRIMARY KEY, -- 'man_matters' | 'be_bodywise' | 'little_joys'
    name TEXT NOT NULL,
    slug TEXT NOT NULL UNIQUE,
    audience TEXT NOT NULL,
    tagline TEXT NOT NULL,
    description TEXT,
    logo_url TEXT,
    accent_color TEXT DEFAULT '#EFA16E',
    requires_guardian_consent BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_brands_updated_at
BEFORE UPDATE ON public.brands
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 3. Products Table (Public Read, Admin Write)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.products (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    brand_id TEXT NOT NULL REFERENCES public.brands(id) ON DELETE RESTRICT,
    title TEXT NOT NULL,
    slug TEXT NOT NULL UNIQUE,
    category TEXT NOT NULL,
    subtitle TEXT,
    description TEXT NOT NULL,
    usage_instructions TEXT NOT NULL,
    precautions TEXT NOT NULL,
    dosage_guide TEXT,
    frequency_recommendation TEXT NOT NULL DEFAULT 'daily',
    image_url TEXT,
    reorder_url TEXT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_products_brand ON public.products(brand_id);
CREATE INDEX IF NOT EXISTS idx_products_category ON public.products(category);
CREATE INDEX IF NOT EXISTS idx_products_slug ON public.products(slug);

CREATE TRIGGER trg_products_updated_at
BEFORE UPDATE ON public.products
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 4. Product Ingredients Table (Public Read)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.product_ingredients (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    inci_name TEXT,
    purpose TEXT NOT NULL,
    description TEXT,
    is_key_active BOOLEAN NOT NULL DEFAULT FALSE,
    display_order INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_product_ingredients_product ON public.product_ingredients(product_id);

-- -----------------------------------------------------------------------------
-- 5. Product Information Sources Table (Public Read, Verified RAG Citations)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.product_information_sources (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    source_type TEXT NOT NULL DEFAULT 'clinical_study', -- 'clinical_study' | 'formulation_sheet' | 'regulatory_filing'
    citation_reference TEXT NOT NULL,
    external_url TEXT,
    summary TEXT,
    verified_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_prod_sources_product ON public.product_information_sources(product_id);

-- -----------------------------------------------------------------------------
-- 6. User Profiles Table (Owned by auth.users)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    display_name TEXT,
    email TEXT,
    avatar_url TEXT,
    theme_preference TEXT NOT NULL DEFAULT 'warmth', -- 'warmth' | 'monochrome' | 'sage' | 'midnight'
    wellness_concerns TEXT[] DEFAULT '{}',
    is_parent_guardian BOOLEAN NOT NULL DEFAULT FALSE,
    child_age_group TEXT, -- '2-4' | '5-8' | '9-12' | '13+'
    guardian_consent_confirmed BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_profiles_updated_at
BEFORE UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 7. User Selected Brands Table (User Owned)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.user_brands (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    brand_id TEXT NOT NULL REFERENCES public.brands(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(user_id, brand_id)
);

CREATE INDEX IF NOT EXISTS idx_user_brands_user ON public.user_brands(user_id);

-- -----------------------------------------------------------------------------
-- 8. User Saved Products Table (User Owned Bookmarks)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.user_products (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(user_id, product_id)
);

CREATE INDEX IF NOT EXISTS idx_user_products_user ON public.user_products(user_id);

-- -----------------------------------------------------------------------------
-- 9. User Routines Table (User Owned)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.routines (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'morning', -- 'morning' | 'evening' | 'custom'
    description TEXT,
    scheduled_time TIME NOT NULL DEFAULT '08:00:00',
    scheduled_days INT[] NOT NULL DEFAULT '{1,2,3,4,5,6,7}', -- ISO day 1..7 (Monday..Sunday)
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_routines_user ON public.routines(user_id);
CREATE INDEX IF NOT EXISTS idx_routines_active ON public.routines(user_id, is_active);

CREATE TRIGGER trg_routines_updated_at
BEFORE UPDATE ON public.routines
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 10. Routine Items Table (Products associated with a routine)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.routine_items (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    routine_id UUID NOT NULL REFERENCES public.routines(id) ON DELETE CASCADE,
    product_id UUID REFERENCES public.products(id) ON DELETE SET NULL,
    custom_item_name TEXT,
    custom_instructions TEXT,
    dosage TEXT,
    order_index INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_routine_items_routine ON public.routine_items(routine_id);

-- -----------------------------------------------------------------------------
-- 11. Routine Execution Logs Table (User Owned)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.routine_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    routine_id UUID NOT NULL REFERENCES public.routines(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    logged_date DATE NOT NULL DEFAULT CURRENT_DATE,
    status TEXT NOT NULL DEFAULT 'completed', -- 'completed' | 'skipped'
    skip_reason TEXT,
    notes TEXT,
    completed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(routine_id, logged_date)
);

CREATE INDEX IF NOT EXISTS idx_routine_logs_user_date ON public.routine_logs(user_id, logged_date);
CREATE INDEX IF NOT EXISTS idx_routine_logs_routine ON public.routine_logs(routine_id);

-- =============================================================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- =============================================================================

-- Enable RLS on all tables
ALTER TABLE public.brands ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_ingredients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_information_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_brands ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.routines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.routine_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.routine_logs ENABLE ROW LEVEL SECURITY;

-- 1. Public Read Catalog Policies
CREATE POLICY "Public can view active brands"
    ON public.brands FOR SELECT
    USING (true);

CREATE POLICY "Public can view active products"
    ON public.products FOR SELECT
    USING (is_active = true);

CREATE POLICY "Public can view product ingredients"
    ON public.product_ingredients FOR SELECT
    USING (true);

CREATE POLICY "Public can view product sources"
    ON public.product_information_sources FOR SELECT
    USING (true);

-- 2. Profiles: Users can view, insert, and update only their own profile
CREATE POLICY "Users can view own profile"
    ON public.profiles FOR SELECT
    USING (auth.uid() = id);

CREATE POLICY "Users can insert own profile"
    ON public.profiles FOR INSERT
    WITH CHECK (auth.uid() = id);

CREATE POLICY "Users can update own profile"
    ON public.profiles FOR UPDATE
    USING (auth.uid() = id)
    WITH CHECK (auth.uid() = id);

-- 3. User Brands: Users manage only their own brand selections
CREATE POLICY "Users can select own brands"
    ON public.user_brands FOR SELECT
    USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own brands"
    ON public.user_brands FOR INSERT
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own brands"
    ON public.user_brands FOR DELETE
    USING (auth.uid() = user_id);

-- 4. User Products (Saved / Wishlist): Users manage only their own saved items
CREATE POLICY "Users can view own saved products"
    ON public.user_products FOR SELECT
    USING (auth.uid() = user_id);

CREATE POLICY "Users can save products"
    ON public.user_products FOR INSERT
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete saved products"
    ON public.user_products FOR DELETE
    USING (auth.uid() = user_id);

-- 5. Routines: Users manage only their own routines
CREATE POLICY "Users can view own routines"
    ON public.routines FOR SELECT
    USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own routines"
    ON public.routines FOR INSERT
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own routines"
    ON public.routines FOR UPDATE
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own routines"
    ON public.routines FOR DELETE
    USING (auth.uid() = user_id);

-- 6. Routine Items: Inherit ownership from routine parent
CREATE POLICY "Users can view own routine items"
    ON public.routine_items FOR SELECT
    USING (
        EXISTS (
            SELECT 1 FROM public.routines r
            WHERE r.id = routine_items.routine_id AND r.user_id = auth.uid()
        )
    );

CREATE POLICY "Users can insert own routine items"
    ON public.routine_items FOR INSERT
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.routines r
            WHERE r.id = routine_items.routine_id AND r.user_id = auth.uid()
        )
    );

CREATE POLICY "Users can update own routine items"
    ON public.routine_items FOR UPDATE
    USING (
        EXISTS (
            SELECT 1 FROM public.routines r
            WHERE r.id = routine_items.routine_id AND r.user_id = auth.uid()
        )
    );

CREATE POLICY "Users can delete own routine items"
    ON public.routine_items FOR DELETE
    USING (
        EXISTS (
            SELECT 1 FROM public.routines r
            WHERE r.id = routine_items.routine_id AND r.user_id = auth.uid()
        )
    );

-- 7. Routine Logs: Users manage only their own execution history
CREATE POLICY "Users can view own routine logs"
    ON public.routine_logs FOR SELECT
    USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own routine logs"
    ON public.routine_logs FOR INSERT
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own routine logs"
    ON public.routine_logs FOR UPDATE
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own routine logs"
    ON public.routine_logs FOR DELETE
    USING (auth.uid() = user_id);
