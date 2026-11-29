-- =============================================================================
-- Mosaic SmartCare — Phase 5 Database Schema & Security Migrations
-- Target: Supabase PostgreSQL (Supports auth.users and RLS)
-- Tables: wellness_assessments, assessment_answers, user_product_preferences, recommendation_history
-- =============================================================================

-- Ensure uuid extension is available
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- -----------------------------------------------------------------------------
-- 1. Wellness Assessments Table
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.wellness_assessments (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    shopping_for TEXT NOT NULL DEFAULT 'myself', -- 'myself' | 'child' | 'partner'
    selected_categories TEXT[] NOT NULL DEFAULT '{}',
    stated_concerns TEXT[] NOT NULL DEFAULT '{}',
    characteristics JSONB NOT NULL DEFAULT '{}', -- e.g. {"skin_type": "combination", "scalp_type": "oily"}
    provisional_classifications JSONB NOT NULL DEFAULT '{}', -- e.g. {"skin_type_provisional": "oily", "confidence": 0.85}
    user_confirmed_classifications JSONB NOT NULL DEFAULT '{}',
    is_completed BOOLEAN NOT NULL DEFAULT FALSE,
    completion_step TEXT NOT NULL DEFAULT 'categories',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_wellness_assessments_updated_at
BEFORE UPDATE ON public.wellness_assessments
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX IF NOT EXISTS idx_wellness_assessments_user 
ON public.wellness_assessments(user_id);

-- RLS for wellness_assessments
ALTER TABLE public.wellness_assessments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can only read own wellness assessments"
ON public.wellness_assessments FOR SELECT
TO authenticated
USING (auth.uid() = user_id);

CREATE POLICY "Users can only insert own wellness assessments"
ON public.wellness_assessments FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can only update own wellness assessments"
ON public.wellness_assessments FOR UPDATE
TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can only delete own wellness assessments"
ON public.wellness_assessments FOR DELETE
TO authenticated
USING (auth.uid() = user_id);

CREATE POLICY "Service role full access to wellness assessments"
ON public.wellness_assessments FOR ALL
TO service_role
USING (true)
WITH CHECK (true);


-- -----------------------------------------------------------------------------
-- 2. Assessment Answers Table (Conversational Q&A Log)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.assessment_answers (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    assessment_id UUID NOT NULL REFERENCES public.wellness_assessments(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    domain TEXT NOT NULL, -- 'skincare' | 'haircare' | 'hair_growth' | 'personal_care' | 'little_joys'
    question_key TEXT NOT NULL,
    question_text TEXT NOT NULL,
    answer_key TEXT NOT NULL,
    answer_text TEXT NOT NULL,
    is_unsure_response BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_assessment_answers_assessment 
ON public.assessment_answers(assessment_id);

CREATE INDEX IF NOT EXISTS idx_assessment_answers_user 
ON public.assessment_answers(user_id);

-- RLS for assessment_answers
ALTER TABLE public.assessment_answers ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can only read own assessment answers"
ON public.assessment_answers FOR SELECT
TO authenticated
USING (auth.uid() = user_id);

CREATE POLICY "Users can only insert own assessment answers"
ON public.assessment_answers FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Service role full access to assessment answers"
ON public.assessment_answers FOR ALL
TO service_role
USING (true)
WITH CHECK (true);


-- -----------------------------------------------------------------------------
-- 3. User Product Preferences Table (Sensitivities, Formats, Routine Complexity)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.user_product_preferences (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE UNIQUE,
    current_products_used TEXT[] DEFAULT '{}',
    preferred_ingredients TEXT[] DEFAULT '{}',
    avoid_ingredients TEXT[] DEFAULT '{}',
    known_sensitivities TEXT[] DEFAULT '{}',
    routine_complexity TEXT NOT NULL DEFAULT 'moderate', -- 'minimal' | 'moderate' | 'detailed'
    budget_preference TEXT NOT NULL DEFAULT 'balanced', -- 'budget' | 'balanced' | 'premium'
    preferred_formats TEXT[] DEFAULT '{}', -- 'serum', 'gummies', 'tonic', 'cream'
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_user_product_preferences_updated_at
BEFORE UPDATE ON public.user_product_preferences
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- RLS for user_product_preferences
ALTER TABLE public.user_product_preferences ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can only read own product preferences"
ON public.user_product_preferences FOR SELECT
TO authenticated
USING (auth.uid() = user_id);

CREATE POLICY "Users can only insert own product preferences"
ON public.user_product_preferences FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can only update own product preferences"
ON public.user_product_preferences FOR UPDATE
TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Service role full access to user product preferences"
ON public.user_product_preferences FOR ALL
TO service_role
USING (true)
WITH CHECK (true);


-- -----------------------------------------------------------------------------
-- 4. Recommendation History Table
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.recommendation_history (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
    matched_concerns TEXT[] NOT NULL DEFAULT '{}',
    why_recommended TEXT NOT NULL,
    suitability_score FLOAT NOT NULL DEFAULT 1.0,
    user_feedback TEXT, -- 'saved' | 'added_to_routine' | 'dismissed' | 'unsuitable'
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_recommendation_history_updated_at
BEFORE UPDATE ON public.recommendation_history
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX IF NOT EXISTS idx_recommendation_history_user 
ON public.recommendation_history(user_id, created_at DESC);

-- RLS for recommendation_history
ALTER TABLE public.recommendation_history ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can only read own recommendation history"
ON public.recommendation_history FOR SELECT
TO authenticated
USING (auth.uid() = user_id);

CREATE POLICY "Users can only insert own recommendation history"
ON public.recommendation_history FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can only update own recommendation history"
ON public.recommendation_history FOR UPDATE
TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Service role full access to recommendation history"
ON public.recommendation_history FOR ALL
TO service_role
USING (true)
WITH CHECK (true);
