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

// -----------------------------------------------------------------------------
// Phase 5: Personalisation & Adaptive Assessment
// -----------------------------------------------------------------------------
export interface AnswerOption {
  key: string;
  label: string;
  is_unsure: boolean;
  follow_up_hint?: string;
}

export interface AssessmentQuestion {
  question_key: string;
  domain: string;
  prompt: string;
  mosi_dialogue: string;
  mosi_state: 'greeting' | 'thinking' | 'listening' | 'responding' | 'encouraging' | 'celebrating';
  options: AnswerOption[];
  allows_multiple: boolean;
  can_skip: boolean;
}

export interface ConversationalAssessmentResult {
  next_question?: AssessmentQuestion;
  is_completed: boolean;
  provisional_classification?: {
    domain: string;
    type_key: string;
    display_name: string;
    confidence: number;
    explanation: string;
    is_sensitive?: boolean;
  };
  mosi_explanation?: string;
  current_step: string;
  total_answered: number;
}

export interface WellnessProfile {
  id: string;
  user_id: string;
  shopping_for: string;
  selected_categories: string[];
  stated_concerns: string[];
  characteristics: Record<string, any>;
  provisional_classifications: Record<string, any>;
  user_confirmed_classifications: Record<string, any>;
  is_completed: boolean;
  completion_step: string;
  created_at: string;
  updated_at: string;
}

export interface ProductPreferences {
  user_id: string;
  current_products_used: string[];
  preferred_ingredients: string[];
  avoid_ingredients: string[];
  known_sensitivities: string[];
  routine_complexity: string;
  budget_preference: string;
  preferred_formats: string[];
  updated_at: string;
}

export interface RecommendedProductItem {
  product_id: string;
  title: string;
  brand_id: string;
  brand_name: string;
  category: string;
  subtitle?: string;
  key_ingredients: string[];
  why_recommended: string;
  usage_guidance: string;
  precautions: string;
  source_citations: string[];
  suitability_score: number;
  is_saved: boolean;
}

export interface RecommendationsResult {
  items: RecommendedProductItem[];
  summary_message: string;
  matched_concerns: string[];
  classified_skin_type?: string;
  classified_scalp_type?: string;
}

// -----------------------------------------------------------------------------
// Phase 6: Context-Aware Intelligence, Routine Builder, Compatibility
// -----------------------------------------------------------------------------
export interface ContextualChatResponse {
  role: 'assistant';
  content: string;
  model: string;
  key_index_used: number;
  referenced_products: string[];
  context_signals: Record<string, any>;
  suggested_actions: string[];
}

export interface BuiltRoutineItem {
  product_id?: string;
  title: string;
  brand_id?: string;
  brand_name?: string;
  order_index: number;
  dosage?: string;
  step_instruction: string;
  why_included: string;
}

export interface BuiltRoutinePlan {
  title: string;
  category: 'morning' | 'evening' | 'custom';
  scheduled_time: string;
  scheduled_days: number[];
  complexity: string;
  steps: BuiltRoutineItem[];
  rationale: string;
  precautions: string[];
}

export interface CompatibilityConflict {
  ingredient_1: string;
  ingredient_2: string;
  severity: 'caution' | 'incompatible' | 'precautionary';
  reason: string;
  recommendation: string;
}

export interface CompatibilityCheckResult {
  is_compatible: boolean;
  summary: string;
  conflicts: CompatibilityConflict[];
  synergies: string[];
  usage_guidance: string;
  source_citations: string[];
}

export interface DiscoveredProductItem {
  product_id: string;
  title: string;
  brand_id: string;
  brand_name: string;
  category: string;
  key_actives: string[];
  match_rationale: string;
  is_saved: boolean;
  dosage?: string;
  reorder_url?: string;
}

export interface ProductDiscoveryResult {
  query: string;
  total_matches: number;
  items: DiscoveredProductItem[];
  mosi_explanation: string;
}

// -----------------------------------------------------------------------------
// Phase 6.1: Personalized Product Discovery & Ingredient Intelligence
// -----------------------------------------------------------------------------
export interface SuitedProductItem {
  product_id: string;
  title: string;
  slug: string;
  brand_id: string;
  brand_name: string;
  category: string;
  subtitle?: string;
  frequency_recommendation: string;
  is_saved: boolean;
  compatibility_score: number;
  match_label: string;
  short_personalized_reason: string;
  relevant_tag: string;
  preference_warning?: string;
  has_preference_conflict: boolean;
}

export interface DiscoverSuitedResponse {
  has_assessment: boolean;
  is_assessment_complete: boolean;
  best_suited: SuitedProductItem[];
  other_products: SuitedProductItem[];
  user_avoided_ingredients: string[];
  summary_message: string;
}

export interface ScoreComponentBreakdown {
  concern_relevance: number;
  profile_compatibility: number;
  routine_compatibility: number;
  brand_alignment: number;
  total_score: number;
}

export interface ProductCompatibilityMatch {
  product_id: string;
  compatibility_score: number;
  score_breakdown: ScoreComponentBreakdown;
  match_status: 'high_match' | 'moderate_match' | 'low_match' | 'excluded' | 'unassessed' | 'preference_flagged';
  match_label: string;
  short_personalized_reason: string;
  detailed_match_reasons: string[];
  addressed_concerns: string[];
  verified_supporting_ingredients: string[];
  missing_information: string[];
  preference_warnings: string[];
  safety_exclusions: string[];
  is_hard_excluded: boolean;
  is_preference_flagged: boolean;
  evidence_citations: string[];
}

export interface IngredientIntelligenceItem {
  id: string;
  name: string;
  inci_name?: string;
  purpose: string;
  description?: string;
  is_key_active: boolean;
  verified_concentration?: string;
  what_is_it: string;
  what_it_does: string;
  why_it_matters_to_user?: string;
  precautions?: string;
  evidence_sources: string[];
  evidence_urls: string[];
}

export interface ProductDetailPersonalizedResponse {
  product_id: string;
  compatibility: ProductCompatibilityMatch;
  ingredient_intelligence: IngredientIntelligenceItem[];
}

