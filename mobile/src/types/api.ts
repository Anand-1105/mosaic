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

export interface RoutineUpdate {
  title?: string;
  category?: 'morning' | 'evening' | 'custom';
  description?: string;
  scheduled_time?: string;
  scheduled_days?: number[];
  is_active?: boolean;
  items?: {
    product_id?: string;
    custom_item_name?: string;
    custom_instructions?: string;
    dosage?: string;
    order_index?: number;
  }[];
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
  suggested_followups?: string[];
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

// -----------------------------------------------------------------------------
// Phase 8A: Universal AI Product Scanner
// -----------------------------------------------------------------------------
export type ScannerCategory = 'skincare' | 'haircare' | 'nutrition' | 'unknown';
export type ScannerPanelType = 'front' | 'ingredients' | 'nutrition' | 'other';
export type ScannerCompatibilityStatus =
  | 'good_match'
  | 'potential_match'
  | 'limited_information'
  | 'not_recommended'
  | 'unable_to_assess';

export interface ScannerImageInput {
  panel_type: ScannerPanelType;
  image_base64?: string;
  manual_panel_text?: string;
}

export interface ExtractedLabelFields {
  product_name?: string | null;
  brand?: string | null;
  product_category_hint?: string | null;
  ingredient_list: string[];
  declared_concentrations: Record<string, string>;
  nutrition_facts: Record<string, string>;
  serving_size?: string | null;
  allergen_declarations: string[];
  intended_age_range?: string | null;
  usage_directions?: string | null;
  warnings_and_precautions: string[];
  manufacturer_claims: string[];
  missing_fields: string[];
}

export interface ScannerExtractResponse {
  merged_ocr_text: string;
  per_panel_texts: { panel_type: ScannerPanelType; extracted_text: string; character_count: number }[];
  extraction_confidence: number;
  multi_product_mismatch_detected: boolean;
  mismatch_reason?: string | null;
  extracted_fields: ExtractedLabelFields;
  matched_catalogue_product?: ProductDetail | null;
  is_catalogue_verified: boolean;
  suggested_category: ScannerCategory;
  suggested_subcategory?: string | null;
  category_confidence: number;
  needs_category_confirmation: boolean;
}

export interface ScannedIngredientAnalysis {
  name: string;
  declared_concentration?: string | null;
  what_is_it: string;
  what_does_it_do: string;
  why_it_matters_to_user: string;
  precautions?: string | null;
  evidence_level: 'well_established' | 'limited_or_emerging' | 'unavailable';
  evidence_provenance: string;
  evidence_url?: string | null;
}

export interface ScannerAnalyseResponse {
  identification: {
    product_name: string;
    brand: string;
    category: ScannerCategory;
    subcategory?: string | null;
    identification_confidence: number;
    is_mosaic_catalogue: boolean;
    catalogue_product_id?: string | null;
  };
  compatibility: {
    status: ScannerCompatibilityStatus;
    compatibility_score?: number | null;
    match_reasons: string[];
    preference_conflicts: string[];
    safety_warnings: string[];
    allergen_warnings: string[];
    missing_information: string[];
    evidence_confidence: 'high' | 'moderate' | 'low';
    requires_professional_guidance: boolean;
    guardian_authorisation_required: boolean;
    age_suitability_status: 'appropriate' | 'restricted_age' | 'unknown_age_suitability' | 'not_applicable';
    explanation: string;
  };
  ingredient_breakdown: ScannedIngredientAnalysis[];
  intended_suitability: {
    target_audience_or_type: string;
    declared_age_suitability?: string | null;
    manufacturer_claims: string[];
    independent_evidence_notes: string[];
  };
  potential_concerns: {
    ingredient_avoidances: string[];
    allergens: string[];
    missing_information: string[];
    precautions: string[];
  };
  mosi_final_explanation: string;
  ocr_extracted_facts: ExtractedLabelFields;
  ai_inferred_classifications: Record<string, any>;
  unknown_information: string[];
  ai_model: string;
  analysis_warnings: string[];
}

export interface ScanHistoryItem {
  id: string;
  user_id: string;
  product_name?: string | null;
  brand_name?: string | null;
  category: ScannerCategory;
  subcategory?: string | null;
  extracted_ocr_text: string;
  corrected_user_text?: string | null;
  classification: Record<string, any>;
  analysis_result: ScannerAnalyseResponse;
  evidence_references: any[];
  compatibility_result: Record<string, any>;
  image_count: number;
  scan_timestamp: string;
}

export interface ScanHistoryListResponse {
  items: ScanHistoryItem[];
  total: number;
}

// -----------------------------------------------------------------------------
// Phase 8B / 8C: Wellness Insights & Shared Intelligence
// -----------------------------------------------------------------------------
export interface RoutineConsistencyDay {
  date: string;
  day_name: string;
  completed: boolean;
  routines_logged: number;
}

export interface DomainCoverageSummary {
  domain: 'skincare' | 'haircare' | 'nutrition';
  is_active: boolean;
  active_product_count: number;
  addressed_concerns: string[];
}

export interface WellnessInsightCard {
  id: string;
  category: 'consistency' | 'celebration' | 'formulation_note' | 'gentle_reminder';
  title: string;
  message: string;
  action_label?: string;
  action_route?: string;
}

export interface WeeklyWellnessSummary {
  user_id: string;
  period_start: string;
  period_end: string;
  consistency_rate_pct: number;
  current_streak_days: number;
  longest_streak_days: number;
  daily_history: RoutineConsistencyDay[];
  domain_coverage: DomainCoverageSummary[];
  insights: WellnessInsightCard[];
  non_causal_disclaimer: string;
}

export interface RoutineConflictReport {
  has_clashes: boolean;
  has_duplicate_actives: boolean;
  clash_warnings: string[];
  duplicate_active_warnings: string[];
  avoidance_warnings: string[];
  synergies: string[];
  sequencing_recommendations: string[];
}

export interface EvaluatedRoutineItem {
  order_index: number;
  product_name: string;
  brand_name: string;
  origin: string;
  category: string;
  active_actives: string[];
  dosage?: string | null;
  step_instruction?: string | null;
  why_included: string;
}

export interface IntelligentRoutineEvaluation {
  title: string;
  category: string;
  complexity: string;
  items: EvaluatedRoutineItem[];
  conflict_report: RoutineConflictReport;
  overall_safety_status: 'optimal' | 'caution' | 'requires_adjustment';
  explanation: string;
}

