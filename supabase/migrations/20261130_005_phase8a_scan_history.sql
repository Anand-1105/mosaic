-- =============================================================================
-- Mosaic SmartCare — Phase 8A Universal AI Product Scanner Migration
-- Target: Supabase PostgreSQL
-- Table: scan_history (Private per-user saved scan analyses, strict RLS)
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.scan_history (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    product_name TEXT,
    brand_name TEXT,
    category TEXT NOT NULL DEFAULT 'unknown', -- 'skincare' | 'haircare' | 'nutrition' | 'unknown'
    subcategory TEXT,
    extracted_ocr_text TEXT NOT NULL,
    corrected_user_text TEXT,
    classification JSONB NOT NULL DEFAULT '{}',
    analysis_result JSONB NOT NULL DEFAULT '{}',
    evidence_references JSONB NOT NULL DEFAULT '[]',
    compatibility_result JSONB NOT NULL DEFAULT '{}',
    image_count INT NOT NULL DEFAULT 0,
    scan_timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_scan_history_user_time
    ON public.scan_history(user_id, scan_timestamp DESC);

ALTER TABLE public.scan_history ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.scan_history FROM anon;

CREATE POLICY "Users can only read own scan history"
    ON public.scan_history FOR SELECT
    TO authenticated
    USING (auth.uid() = user_id);

CREATE POLICY "Users can only insert own scan history"
    ON public.scan_history FOR INSERT
    TO authenticated
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can only delete own scan history"
    ON public.scan_history FOR DELETE
    TO authenticated
    USING (auth.uid() = user_id);

CREATE POLICY "Service role full access to scan history"
    ON public.scan_history FOR ALL
    TO service_role
    USING (true)
    WITH CHECK (true);
