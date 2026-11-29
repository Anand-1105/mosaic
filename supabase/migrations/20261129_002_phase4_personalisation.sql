-- =============================================================================
-- Mosaic SmartCare — Phase 4 Database Schema & Security Migrations
-- Target: Supabase PostgreSQL (Supports auth.users and RLS)
-- Tables: progress_photos, user_achievements, push_devices, notification_preferences
-- =============================================================================

-- Ensure uuid extension is available
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- -----------------------------------------------------------------------------
-- 1. Progress Photos Table (Strict User Owned)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.progress_photos (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    cloudinary_public_id TEXT NOT NULL,
    secure_url TEXT NOT NULL,
    caption TEXT,
    category TEXT NOT NULL DEFAULT 'skin', -- 'skin' | 'hair' | 'wellness' | 'overall'
    notes TEXT,
    taken_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_progress_photos_updated_at
BEFORE UPDATE ON public.progress_photos
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX IF NOT EXISTS idx_progress_photos_user_date 
ON public.progress_photos(user_id, taken_at DESC);

-- RLS for progress_photos (Private by default)
ALTER TABLE public.progress_photos ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can only read own progress photos"
ON public.progress_photos FOR SELECT
TO authenticated
USING (auth.uid() = user_id);

CREATE POLICY "Users can only insert own progress photos"
ON public.progress_photos FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can only update own progress photos"
ON public.progress_photos FOR UPDATE
TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can only delete own progress photos"
ON public.progress_photos FOR DELETE
TO authenticated
USING (auth.uid() = user_id);

-- Service role bypass
CREATE POLICY "Service role full access to progress photos"
ON public.progress_photos FOR ALL
TO service_role
USING (true)
WITH CHECK (true);


-- -----------------------------------------------------------------------------
-- 2. User Achievements Table (Idempotent Milestone Tracking)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.user_achievements (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    milestone_key TEXT NOT NULL, -- 'streak_3' | 'streak_7' | 'streak_10' | 'streak_30' | 'streak_100'
    streak_days INTEGER NOT NULL,
    celebrated_at TIMESTAMPTZ DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(user_id, milestone_key)
);

CREATE INDEX IF NOT EXISTS idx_user_achievements_user 
ON public.user_achievements(user_id);

-- RLS for user_achievements
ALTER TABLE public.user_achievements ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can only read own achievements"
ON public.user_achievements FOR SELECT
TO authenticated
USING (auth.uid() = user_id);

CREATE POLICY "Users can only insert own achievements"
ON public.user_achievements FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can only update own achievements"
ON public.user_achievements FOR UPDATE
TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Service role full access to user achievements"
ON public.user_achievements FOR ALL
TO service_role
USING (true)
WITH CHECK (true);


-- -----------------------------------------------------------------------------
-- 3. Push Devices Table (Device Token Registration & Invalidation)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.push_devices (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    expo_push_token TEXT NOT NULL,
    device_name TEXT,
    platform TEXT, -- 'ios' | 'android' | 'web'
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(user_id, expo_push_token)
);

CREATE TRIGGER trg_push_devices_updated_at
BEFORE UPDATE ON public.push_devices
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX IF NOT EXISTS idx_push_devices_user 
ON public.push_devices(user_id) WHERE is_active = TRUE;

-- RLS for push_devices
ALTER TABLE public.push_devices ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can only read own push devices"
ON public.push_devices FOR SELECT
TO authenticated
USING (auth.uid() = user_id);

CREATE POLICY "Users can only insert own push devices"
ON public.push_devices FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can only update own push devices"
ON public.push_devices FOR UPDATE
TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can only delete own push devices"
ON public.push_devices FOR DELETE
TO authenticated
USING (auth.uid() = user_id);

CREATE POLICY "Service role full access to push devices"
ON public.push_devices FOR ALL
TO service_role
USING (true)
WITH CHECK (true);


-- -----------------------------------------------------------------------------
-- 4. Notification Preferences Table (User Configurable Quiet Hours & Reminders)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.notification_preferences (
    user_id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
    reminders_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    morning_reminder_time TIME NOT NULL DEFAULT '08:00:00',
    evening_reminder_time TIME NOT NULL DEFAULT '20:30:00',
    quiet_hours_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    quiet_hours_start TIME NOT NULL DEFAULT '22:00:00',
    quiet_hours_end TIME NOT NULL DEFAULT '07:00:00',
    timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_notification_preferences_updated_at
BEFORE UPDATE ON public.notification_preferences
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- RLS for notification_preferences
ALTER TABLE public.notification_preferences ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can only read own notification preferences"
ON public.notification_preferences FOR SELECT
TO authenticated
USING (auth.uid() = user_id);

CREATE POLICY "Users can only insert own notification preferences"
ON public.notification_preferences FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can only update own notification preferences"
ON public.notification_preferences FOR UPDATE
TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Service role full access to notification preferences"
ON public.notification_preferences FOR ALL
TO service_role
USING (true)
WITH CHECK (true);
