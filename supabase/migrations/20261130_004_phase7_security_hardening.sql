-- =============================================================================
-- Mosaic SmartCare — Phase 7 Security Hardening & RLS Completeness Migration
-- Target: Supabase PostgreSQL
-- Audits and closes remaining RLS DELETE/function search_path gaps across Phases 1-6.1
-- =============================================================================

-- 1. Harden trigger function search_path against schema-hijacking
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$;

-- 2. Add missing user-owned DELETE policies (GDPR / user account cleanup)
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'profiles' AND policyname = 'Users can delete own profile'
    ) THEN
        CREATE POLICY "Users can delete own profile"
            ON public.profiles FOR DELETE
            TO authenticated
            USING (auth.uid() = id);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'user_product_preferences' AND policyname = 'Users can only delete own product preferences'
    ) THEN
        CREATE POLICY "Users can only delete own product preferences"
            ON public.user_product_preferences FOR DELETE
            TO authenticated
            USING (auth.uid() = user_id);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'recommendation_history' AND policyname = 'Users can only delete own recommendation history'
    ) THEN
        CREATE POLICY "Users can only delete own recommendation history"
            ON public.recommendation_history FOR DELETE
            TO authenticated
            USING (auth.uid() = user_id);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'assessment_answers' AND policyname = 'Users can only delete own assessment answers'
    ) THEN
        CREATE POLICY "Users can only delete own assessment answers"
            ON public.assessment_answers FOR DELETE
            TO authenticated
            USING (auth.uid() = user_id);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'notification_preferences' AND policyname = 'Users can only delete own notification preferences'
    ) THEN
        CREATE POLICY "Users can only delete own notification preferences"
            ON public.notification_preferences FOR DELETE
            TO authenticated
            USING (auth.uid() = user_id);
    END IF;
END
$$;

-- 3. Ensure one primary wellness_assessment per user to match upsert semantics cleanly
CREATE UNIQUE INDEX IF NOT EXISTS uq_wellness_assessments_user
    ON public.wellness_assessments(user_id);

-- 4. Revoke excessive PUBLIC privileges on user-owned tables (enforce RLS strictly via authenticated)
REVOKE ALL ON public.profiles FROM anon;
REVOKE ALL ON public.user_brands FROM anon;
REVOKE ALL ON public.user_products FROM anon;
REVOKE ALL ON public.routines FROM anon;
REVOKE ALL ON public.routine_items FROM anon;
REVOKE ALL ON public.routine_logs FROM anon;
REVOKE ALL ON public.progress_photos FROM anon;
REVOKE ALL ON public.user_achievements FROM anon;
REVOKE ALL ON public.push_devices FROM anon;
REVOKE ALL ON public.notification_preferences FROM anon;
REVOKE ALL ON public.wellness_assessments FROM anon;
REVOKE ALL ON public.assessment_answers FROM anon;
REVOKE ALL ON public.user_product_preferences FROM anon;
REVOKE ALL ON public.recommendation_history FROM anon;
