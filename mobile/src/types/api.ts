import type { ThemeId } from './theme';

export interface Brand {
  id: 'man_matters' | 'be_bodywise' | 'little_joys';
  name: string;
  slug: string;
  audience: string;
  tagline: string;
  description?: string;
  accent_color: string;
  requires_guardian_consent: boolean;
}

export interface ProductIngredient {
  id: string;
  name: string;
  inci_name?: string;
  purpose: string;
  description?: string;
  is_key_active: boolean;
  display_order: number;
}

export interface ProductSource {
  id: string;
  title: string;
  source_type: string;
  citation_reference: string;
  external_url?: string;
  summary?: string;
}

export interface ProductSummary {
  id: string;
  brand_id: string;
  brand_name: string;
  title: string;
  slug: string;
  category: string;
  subtitle?: string;
  description: string;
  dosage_guide?: string;
  frequency_recommendation: string;
  reorder_url?: string;
  is_saved: boolean;
}

export interface ProductDetail extends ProductSummary {
  usage_instructions: string;
  precautions: string;
  ingredients: ProductIngredient[];
  sources: ProductSource[];
}

export interface RoutineItem {
  id: string;
  routine_id: string;
  product_id?: string;
  product_title?: string;
  brand_id?: string;
  custom_item_name?: string;
  custom_instructions?: string;
  dosage?: string;
  order_index: number;
}

export interface Routine {
  id: string;
  user_id: string;
  title: string;
  category: 'morning' | 'evening' | 'custom';
  description?: string;
  scheduled_time: string;
  scheduled_days: number[]; // 1..7 (Mon..Sun)
  is_active: boolean;
  items: RoutineItem[];
  is_completed_today: boolean;
  created_at: string;
  updated_at: string;
}

export interface RoutineSummaryStats {
  active_routines_count: number;
  completed_today_count: number;
  total_due_today_count: number;
  current_streak_days: number;
}

export interface UserProfile {
  id: string;
  email?: string;
  display_name?: string;
  theme_preference: ThemeId;
  wellness_concerns: string[];
  selected_brands: string[];
  is_parent_guardian: boolean;
  child_age_group?: string;
  guardian_consent_confirmed: boolean;
  avatar_url?: string;
  created_at: string;
  updated_at: string;
}

// -----------------------------------------------------------------------------
// Phase 4: Gallery, Streaks, Notifications
// -----------------------------------------------------------------------------
export interface ProgressPhoto {
  id: string;
  user_id: string;
  cloudinary_public_id: string;
  secure_url: string;
  caption?: string;
  category: 'skin' | 'hair' | 'wellness' | 'overall';
  notes?: string;
  taken_at: string;
  created_at: string;
  updated_at: string;
}

export interface ProgressPhotoList {
  items: ProgressPhoto[];
  total: number;
}

export interface MilestoneBadge {
  key: string;
  title: string;
  target_days: number;
  unlocked: boolean;
  unlocked_at?: string;
}

export interface StreakSummary {
  current_streak: number;
  longest_streak: number;
  total_completions: number;
  last_completed_date?: string;
  milestones: MilestoneBadge[];
  active_routines_count: number;
}

export interface MilestoneCheckResult {
  newly_unlocked: MilestoneBadge[];
  trigger_mosi_celebration: boolean;
  current_streak: number;
}

export interface NotificationPreferences {
  user_id: string;
  reminders_enabled: boolean;
  morning_reminder_time: string;
  evening_reminder_time: string;
  quiet_hours_enabled: boolean;
  quiet_hours_start: string;
  quiet_hours_end: string;
  timezone: string;
  updated_at: string;
}
