import * as SecureStore from 'expo-secure-store';

import type {
  AnswerOption,
  AssessmentQuestion,
  Brand,
  BuiltRoutinePlan,
  CompatibilityCheckResult,
  ContextualChatResponse,
  ConversationalAssessmentResult,
  MilestoneBadge,
  MilestoneCheckResult,
  NotificationPreferences,
  ProductDetail,
  ProductDiscoveryResult,
  ProductPreferences,
  ProductSummary,
  ProgressPhoto,
  ProgressPhotoList,
  RecommendationsResult,
  RecommendedProductItem,
  Routine,
  RoutineItem,
  RoutineSummaryStats,
  StreakSummary,
  UserProfile,
  WellnessProfile,
} from '../types/api';
import type { ChatMessage, ChatResponse, OcrScanResponse } from '../types/chat';
import type { ThemeId } from '../types/theme';
import { API_CONFIG } from './apiConfig';

const AUTH_TOKEN_KEY = '@mosaic_smartcare/supabase_auth_token_v1';

export class ApiClient {
  private token: string | null = null;

  async init(): Promise<void> {
    try {
      const stored = await SecureStore.getItemAsync(AUTH_TOKEN_KEY);
      if (stored) {
        this.token = stored;
      }
    } catch {
      // SecureStore unmounted or unsupported
    }
  }

  async setToken(token: string | null): Promise<void> {
    this.token = token;
    try {
      if (token) {
        await SecureStore.setItemAsync(AUTH_TOKEN_KEY, token);
      } else {
        await SecureStore.deleteItemAsync(AUTH_TOKEN_KEY);
      }
    } catch {
      // SecureStore ignore
    }
  }

  getToken(): string | null {
    return this.token;
  }

  private async request<T>(path: string, options: RequestInit = {}): Promise<T> {
    const url = `${API_CONFIG.baseUrl}${path}`;
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      ...(options.headers as Record<string, string> || {}),
    };

    if (this.token) {
      headers['Authorization'] = `Bearer ${this.token}`;
    }

    try {
      const res = await fetch(url, { ...options, headers });
      if (!res.ok) {
        let errMessage = `HTTP ${res.status}: ${res.statusText}`;
        try {
          const body = await res.json();
          if (body?.detail) {
            errMessage = typeof body.detail === 'string' ? body.detail : JSON.stringify(body.detail);
          }
        } catch {
          // ignore json parse error
        }
        throw new Error(errMessage);
      }
      if (res.status === 204) {
        return null as unknown as T;
      }
      return await res.json();
    } catch (err: any) {
      // Provide robust fallback to verified client catalogue if backend server is offline
      if (err.message && (err.message.includes('Network request failed') || err.message.includes('Failed to fetch'))) {
        return this.offlineFallback<T>(path, options);
      }
      throw err;
    }
  }

  // --- Offline Fallback for Seamless Development Operation ---
  private offlineFallback<T>(path: string, options: RequestInit): T {
    if (path === '/brands') {
      return [
        {
          id: 'man_matters',
          name: 'Man Matters',
          slug: 'man-matters',
          audience: "Men's Wellness",
          tagline: 'Science-backed hair, skin, sleep & daily vitality care.',
          accent_color: '#EFA16E',
          requires_guardian_consent: false,
        },
        {
          id: 'be_bodywise',
          name: 'Be Bodywise',
          slug: 'be-bodywise',
          audience: "Women's Wellness",
          tagline: 'Thoughtful skin, hair, body & cycle-support routines.',
          accent_color: '#55765C',
          requires_guardian_consent: false,
        },
        {
          id: 'little_joys',
          name: 'Little Joys',
          slug: 'little-joys',
          audience: 'Kids & Family',
          tagline: 'Gentle daily nutrition & care, managed by a parent or guardian.',
          accent_color: '#EFA16E',
          requires_guardian_consent: true,
        },
      ] as unknown as T;
    }
    if (path.startsWith('/discover/suited')) {
      return {
        has_assessment: false,
        is_assessment_complete: false,
        best_suited: [],
        other_products: [],
        user_avoided_ingredients: [],
        summary_message: 'Explore verified catalogue products.',
      } as unknown as T;
    }
    if (path.startsWith('/products')) {
      return [] as unknown as T;
    }
    if (path === '/routines/summary') {
      return {
        active_routines_count: 0,
        completed_today_count: 0,
        total_due_today_count: 0,
        current_streak_days: 0,
      } as unknown as T;
    }
    if (path === '/routines') {
      return [] as unknown as T;
    }
    return {} as unknown as T;
  }

  // --- API Methods ---
  async getProfile(): Promise<UserProfile> {
    return this.request<UserProfile>('/profiles/me');
  }

  async updateProfile(patch: Partial<UserProfile>): Promise<UserProfile> {
    return this.request<UserProfile>('/profiles/me', {
      method: 'PUT',
      body: JSON.stringify(patch),
    });
  }

  async updateBrands(brandIds: string[]): Promise<string[]> {
    return this.request<string[]>('/profiles/me/brands', {
      method: 'PUT',
      body: JSON.stringify({ brand_ids: brandIds }),
    });
  }

  async getBrands(): Promise<Brand[]> {
    return this.request<Brand[]>('/brands');
  }

  async getProducts(params?: {
    brand_id?: string;
    category?: string;
    search?: string;
    saved_only?: boolean;
  }): Promise<ProductSummary[]> {
    const query = new URLSearchParams();
    if (params?.brand_id) query.append('brand_id', params.brand_id);
    if (params?.category) query.append('category', params.category);
    if (params?.search) query.append('search', params.search);
    if (params?.saved_only) query.append('saved_only', 'true');
    const qs = query.toString();
    return this.request<ProductSummary[]>(`/products${qs ? `?${qs}` : ''}`);
  }

  async getProductDetails(id: string): Promise<ProductDetail> {
    return this.request<ProductDetail>(`/products/${id}`);
  }

  async toggleSaveProduct(id: string): Promise<{ product_id: string; is_saved: boolean }> {
    return this.request<{ product_id: string; is_saved: boolean }>(`/products/${id}/save`, {
      method: 'POST',
    });
  }

  async getRoutines(): Promise<Routine[]> {
    return this.request<Routine[]>('/routines');
  }

  async getRoutine(id: string): Promise<Routine> {
    return this.request<Routine>(`/routines/${id}`);
  }

  async createRoutine(payload: {
    title: string;
    category: 'morning' | 'evening' | 'custom';
    description?: string;
    scheduled_time: string;
    scheduled_days: number[];
    is_active?: boolean;
    items?: Partial<RoutineItem>[];
  }): Promise<Routine> {
    return this.request<Routine>('/routines', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async updateRoutine(id: string, payload: Partial<Routine>): Promise<Routine> {
    return this.request<Routine>(`/routines/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }

  async deleteRoutine(id: string): Promise<void> {
    return this.request<void>(`/routines/${id}`, {
      method: 'DELETE',
    });
  }

  async logRoutine(payload: {
    routine_id: string;
    status: 'completed' | 'skipped';
    skip_reason?: string;
    notes?: string;
  }): Promise<any> {
    return this.request('/routines/logs', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async getRoutineSummary(): Promise<RoutineSummaryStats> {
    return this.request<RoutineSummaryStats>('/routines/summary');
  }

  // --- AI & OCR Methods ---
  async sendChatMessage(messages: { role: string; content: string }[], brandFocus?: string[]): Promise<ChatResponse> {
    return this.request<ChatResponse>('/ai/chat', {
      method: 'POST',
      body: JSON.stringify({ messages, brand_focus: brandFocus }),
    });
  }

  async scanLabelOcr(payload: { image_base64?: string; manual_text?: string }): Promise<OcrScanResponse> {
    return this.request<OcrScanResponse>('/scans/ocr', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  // --- Phase 4: Gallery, Streaks & Notifications ---
  async getProgressPhotos(category?: string): Promise<ProgressPhotoList> {
    const query = category ? `?category=${category}` : '';
    return this.request<ProgressPhotoList>(`/gallery${query}`);
  }

  async uploadProgressPhoto(formData: FormData): Promise<ProgressPhoto> {
    const url = `${API_CONFIG.baseUrl}/gallery/upload`;
    const headers: Record<string, string> = {};
    if (this.token) {
      headers['Authorization'] = `Bearer ${this.token}`;
    }
    const res = await fetch(url, {
      method: 'POST',
      headers,
      body: formData,
    });
    if (!res.ok) {
      let errMessage = `HTTP ${res.status}: ${res.statusText}`;
      try {
        const body = await res.json();
        if (body?.detail) {
          errMessage = typeof body.detail === 'string' ? body.detail : JSON.stringify(body.detail);
        }
      } catch {}
      throw new Error(errMessage);
    }
    return await res.json();
  }

  async deleteProgressPhoto(photoId: string): Promise<void> {
    return this.request<void>(`/gallery/${photoId}`, {
      method: 'DELETE',
    });
  }

  async getStreakSummary(): Promise<StreakSummary> {
    return this.request<StreakSummary>('/streaks/summary');
  }

  async checkMilestones(): Promise<MilestoneCheckResult> {
    return this.request<MilestoneCheckResult>('/streaks/check-milestone', {
      method: 'POST',
    });
  }

  async registerPushDevice(payload: {
    expo_push_token: string;
    device_name?: string;
    platform?: string;
  }): Promise<any> {
    return this.request('/notifications/devices', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async unregisterPushDevice(token: string): Promise<void> {
    return this.request<void>(`/notifications/devices/${token}`, {
      method: 'DELETE',
    });
  }

  async getNotificationPreferences(): Promise<NotificationPreferences> {
    return this.request<NotificationPreferences>('/notifications/preferences');
  }

  async updateNotificationPreferences(
    payload: Partial<NotificationPreferences>
  ): Promise<NotificationPreferences> {
    return this.request<NotificationPreferences>('/notifications/preferences', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }

  // --- Phase 5: Personalisation & Adaptive Assessment ---
  async getWellnessProfile(): Promise<WellnessProfile> {
    return this.request<WellnessProfile>('/personalisation/profile');
  }

  async updateWellnessProfile(payload: Partial<WellnessProfile>): Promise<WellnessProfile> {
    return this.request<WellnessProfile>('/personalisation/profile', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }

  async getInitialAssessmentQuestion(domain: string = 'skincare'): Promise<AssessmentQuestion> {
    return this.request<AssessmentQuestion>(`/personalisation/assessment/initial?domain=${domain}`);
  }

  async submitAssessmentAnswer(payload: {
    question_key: string;
    domain: string;
    selected_option_keys: string[];
    notes?: string;
  }): Promise<ConversationalAssessmentResult> {
    return this.request<ConversationalAssessmentResult>('/personalisation/assessment/answer', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async getProductPreferences(): Promise<ProductPreferences> {
    return this.request<ProductPreferences>('/personalisation/preferences');
  }

  async updateProductPreferences(payload: Partial<ProductPreferences>): Promise<ProductPreferences> {
    return this.request<ProductPreferences>('/personalisation/preferences', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }

  async getRecommendations(): Promise<RecommendationsResult> {
    return this.request<RecommendationsResult>('/personalisation/recommendations');
  }

  async submitRecommendationFeedback(productId: string, feedback: string): Promise<void> {
    return this.request<void>(`/personalisation/recommendations/${productId}/feedback`, {
      method: 'POST',
      body: JSON.stringify({ feedback }),
    });
  }

  // --- Phase 6: Context-Aware Intelligence, Routine Builder, Compatibility ---
  async sendContextualChat(messages: { role: string; content: string }[], brandFocus?: string[]): Promise<ContextualChatResponse> {
    return this.request<ContextualChatResponse>('/intelligence/chat', {
      method: 'POST',
      body: JSON.stringify({
        messages,
        brand_focus: brandFocus,
        include_routines_context: true,
        include_progress_context: true,
        include_profile_context: true,
      }),
    });
  }

  async buildRoutinePlan(payload: {
    goal: string;
    category?: 'morning' | 'evening' | 'custom';
    complexity?: string;
    target_domains?: string[];
    use_saved_products?: boolean;
  }): Promise<BuiltRoutinePlan> {
    return this.request<BuiltRoutinePlan>('/intelligence/routine/build', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async saveBuiltRoutine(plan: BuiltRoutinePlan): Promise<Routine> {
    return this.request<Routine>('/intelligence/routine/save', {
      method: 'POST',
      body: JSON.stringify(plan),
    });
  }

  async checkProductCompatibility(productIds: string[]): Promise<CompatibilityCheckResult> {
    return this.request<CompatibilityCheckResult>('/intelligence/compatibility/check', {
      method: 'POST',
      body: JSON.stringify({ product_ids: productIds }),
    });
  }

  async discoverProductsConversational(query: string, maxResults: number = 4): Promise<ProductDiscoveryResult> {
    return this.request<ProductDiscoveryResult>('/intelligence/discover/conversational', {
      method: 'POST',
      body: JSON.stringify({ query, max_results: maxResults }),
    });
  }

  // --- Phase 6.1: Personalized Product Discovery & Ingredient Intelligence ---
  async getDiscoverSuited(params?: {
    brand_id?: string;
    category?: string;
    search?: string;
    saved_only?: boolean;
  }): Promise<import('../types/api').DiscoverSuitedResponse> {
    const q = new URLSearchParams();
    if (params?.brand_id) q.set('brand_id', params.brand_id);
    if (params?.category) q.set('category', params.category);
    if (params?.search) q.set('search', params.search);
    if (params?.saved_only) q.set('saved_only', 'true');
    const queryStr = q.toString() ? `?${q.toString()}` : '';
    return this.request<import('../types/api').DiscoverSuitedResponse>(`/discover/suited${queryStr}`);
  }

  async getProductPersonalizedMatch(productId: string): Promise<import('../types/api').ProductDetailPersonalizedResponse> {
    return this.request<import('../types/api').ProductDetailPersonalizedResponse>(`/products/${productId}/match`);
  }
}

export const api = new ApiClient();
