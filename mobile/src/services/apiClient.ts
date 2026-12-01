import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import type {
  AssessmentQuestion,
  Brand,
  BuiltRoutinePlan,
  CompatibilityCheckResult,
  ContextualChatResponse,
  ConversationalAssessmentResult,
  DiscoverSuitedResponse,
  IntelligentRoutineEvaluation,
  MilestoneCheckResult,
  NotificationPreferences,
  ProductDetail,
  ProductDetailPersonalizedResponse,
  ProductDiscoveryResult,
  ProductPreferences,
  ProductSummary,
  ProgressPhoto,
  ProgressPhotoList,
  RecommendationsResult,
  Routine,
  RoutineItem,
  RoutineSummaryStats,
  RoutineUpdate,
  StreakSummary,
  UserProfile,
  WeeklyWellnessSummary,
  WellnessProfile,
} from '../types/api';
import type { ChatResponse, OcrScanResponse } from '../types/chat';
import { API_CONFIG, isSupabaseClientConfigured } from './apiConfig';
import {
  clearAllCachedData,
  enqueueIdempotentRoutineLog,
  getCachedData,
  getQueuedRoutineLogs,
  removeCachedData,
  saveCachedData,
  setQueuedRoutineLogs,
} from './offlineCache';

const AUTH_TOKEN_KEY = '@mosaic_smartcare/supabase_auth_token_v1';
const REFRESH_TOKEN_KEY = '@mosaic_smartcare/supabase_refresh_token_v1';

const DEFAULT_TIMEOUT_MS = 15000;
const EXTENDED_TIMEOUT_MS = 30000;
const MAX_GET_RETRIES = 2;

export interface NetworkSyncState {
  isOffline: boolean;
  isUsingCachedData: boolean;
  lastCachedAt: string | null;
  queuedCount: number;
  sessionExpired: boolean;
}

type NetworkListener = (state: NetworkSyncState) => void;

export interface AuthActionResult {
  userEmail: string | null;
  accessToken: string | null;
  requiresEmailConfirmation?: boolean;
}

export class ApiClient {
  private token: string | null = null;
  private refreshToken: string | null = null;
  private initPromise: Promise<void> | null = null;
  private initialized: boolean = false;
  private inFlightMutations: Set<string> = new Set();
  private listeners: Set<NetworkListener> = new Set();
  private networkState: NetworkSyncState = {
    isOffline: false,
    isUsingCachedData: false,
    lastCachedAt: null,
    queuedCount: 0,
    sessionExpired: false,
  };

  private async readStoredValue(key: string): Promise<string | null> {
    if (Platform.OS === 'web') {
      return AsyncStorage.getItem(key);
    }
    return SecureStore.getItemAsync(key);
  }

  private async writeStoredValue(key: string, value: string | null): Promise<void> {
    if (Platform.OS === 'web') {
      if (value) {
        await AsyncStorage.setItem(key, value);
      } else {
        await AsyncStorage.removeItem(key);
      }
      return;
    }
    if (value) {
      await SecureStore.setItemAsync(key, value);
    } else {
      await SecureStore.deleteItemAsync(key);
    }
  }

  async init(): Promise<void> {
    if (this.initialized) return;
    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
      try {
        const [storedAccess, storedRefresh, queued] = await Promise.all([
          this.readStoredValue(AUTH_TOKEN_KEY),
          this.readStoredValue(REFRESH_TOKEN_KEY),
          getQueuedRoutineLogs(),
        ]);
        if (storedAccess && !this.token) this.token = storedAccess;
        if (storedRefresh && !this.refreshToken) this.refreshToken = storedRefresh;
        this.updateNetworkState({ queuedCount: queued.length });
      } catch {
        // Storage fallback ignored
      } finally {
        this.initialized = true;
      }
    })();

    return this.initPromise;
  }

  subscribeNetworkState(listener: NetworkListener): () => void {
    this.listeners.add(listener);
    listener(this.networkState);
    return () => {
      this.listeners.delete(listener);
    };
  }

  getNetworkState(): NetworkSyncState {
    return this.networkState;
  }

  private updateNetworkState(patch: Partial<NetworkSyncState>): void {
    this.networkState = { ...this.networkState, ...patch };
    for (const listener of this.listeners) {
      listener(this.networkState);
    }
  }

  async setToken(token: string | null, refreshToken?: string | null): Promise<void> {
    this.token = token;
    this.initialized = true;
    if (refreshToken !== undefined) {
      this.refreshToken = refreshToken;
    }
    if (token) {
      this.updateNetworkState({ sessionExpired: false });
    }
    try {
      await this.writeStoredValue(AUTH_TOKEN_KEY, token);
      if (refreshToken !== undefined) {
        await this.writeStoredValue(REFRESH_TOKEN_KEY, refreshToken);
      }
    } catch {
      // Ignore storage persistence errors cleanly
    }
  }

  getToken(): string | null {
    return this.token;
  }

  // --- Live Supabase Auth REST Operations ---
  async signUpWithEmail(email: string, password: string): Promise<AuthActionResult> {
    if (!isSupabaseClientConfigured()) {
      throw new Error('Supabase configuration missing.');
    }
    const res = await this.fetchWithTimeout(`${API_CONFIG.supabaseUrl}/auth/v1/signup`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: API_CONFIG.supabaseAnonKey,
      },
      body: JSON.stringify({ email: email.trim(), password }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(body?.msg || body?.error_description || body?.message || 'Registration failed.');
    }
    const accessToken = body?.access_token ?? body?.session?.access_token ?? null;
    const refresh = body?.refresh_token ?? body?.session?.refresh_token ?? null;
    if (accessToken) {
      await this.setToken(accessToken, refresh);
      return { userEmail: email.trim(), accessToken, requiresEmailConfirmation: false };
    }
    return { userEmail: email.trim(), accessToken: null, requiresEmailConfirmation: true };
  }

  async signInWithEmail(email: string, password: string): Promise<AuthActionResult> {
    if (!isSupabaseClientConfigured()) {
      throw new Error('Supabase configuration missing.');
    }
    const res = await this.fetchWithTimeout(`${API_CONFIG.supabaseUrl}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: API_CONFIG.supabaseAnonKey,
      },
      body: JSON.stringify({ email: email.trim(), password }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(body?.error_description || body?.msg || 'Invalid email or password.');
    }
    await this.setToken(body.access_token ?? null, body.refresh_token ?? null);
    return { userEmail: body?.user?.email ?? email.trim(), accessToken: body.access_token ?? null };
  }

  async sendPasswordReset(email: string): Promise<void> {
    if (!isSupabaseClientConfigured()) {
      throw new Error('Supabase configuration missing.');
    }
    const res = await this.fetchWithTimeout(`${API_CONFIG.supabaseUrl}/auth/v1/recover`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: API_CONFIG.supabaseAnonKey,
      },
      body: JSON.stringify({ email: email.trim() }),
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body?.msg || body?.error_description || 'Could not send reset email.');
    }
  }

  async signOut(): Promise<void> {
    if (this.token && isSupabaseClientConfigured()) {
      try {
        await this.fetchWithTimeout(`${API_CONFIG.supabaseUrl}/auth/v1/logout`, {
          method: 'POST',
          headers: {
            apikey: API_CONFIG.supabaseAnonKey,
            Authorization: `Bearer ${this.token}`,
          },
        });
      } catch {
        // Proceed with local token cleanup even if offline
      }
    }
    await this.setToken(null, null);
    await clearAllCachedData();
    this.updateNetworkState({
      isUsingCachedData: false,
      lastCachedAt: null,
      queuedCount: 0,
      sessionExpired: false,
    });
  }

  private async attemptRefreshSession(): Promise<boolean> {
    if (!this.refreshToken || !isSupabaseClientConfigured()) {
      return false;
    }
    try {
      const res = await this.fetchWithTimeout(`${API_CONFIG.supabaseUrl}/auth/v1/token?grant_type=refresh_token`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: API_CONFIG.supabaseAnonKey,
        },
        body: JSON.stringify({ refresh_token: this.refreshToken }),
      });
      if (!res.ok) return false;
      const body = await res.json();
      if (body?.access_token) {
        await this.setToken(body.access_token, body.refresh_token ?? this.refreshToken);
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }

  private async fetchWithTimeout(
    url: string,
    options: RequestInit,
    timeoutMs: number = DEFAULT_TIMEOUT_MS
  ): Promise<Response> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await fetch(url, { ...options, signal: controller.signal });
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        throw new Error('Request timed out. Please check your connection and retry.');
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  private isNetworkError(err: any): boolean {
    const msg = String(err?.message || '').toLowerCase();
    return (
      msg.includes('network request failed') ||
      msg.includes('failed to fetch') ||
      msg.includes('timed out') ||
      msg.includes('networkerror')
    );
  }

  private isCacheableGet(path: string, method: string): boolean {
    if (method !== 'GET') return false;
    return (
      path === '/brands' ||
      path.startsWith('/products') ||
      path.startsWith('/discover/suited') ||
      path === '/routines' ||
      path === '/routines/summary'
    );
  }

  async flushOfflineQueue(): Promise<number> {
    const queued = await getQueuedRoutineLogs();
    if (queued.length === 0) return 0;

    const remaining = [];
    let syncedCount = 0;

    for (const item of queued) {
      try {
        await this.request('/routines/logs', {
          method: 'POST',
          body: JSON.stringify({
            routine_id: item.routine_id,
            logged_date: item.logged_date,
            status: item.status,
            skip_reason: item.skip_reason,
            notes: item.notes,
          }),
        });
        syncedCount += 1;
      } catch {
        remaining.push(item);
      }
    }

    await setQueuedRoutineLogs(remaining);
    this.updateNetworkState({ queuedCount: remaining.length });
    return syncedCount;
  }

  private async request<T>(
    path: string,
    options: RequestInit = {},
    config?: { cacheKey?: string; mutationLockKey?: string; allowOfflineCache?: boolean; timeoutMs?: number }
  ): Promise<T> {
    const method = (options.method || 'GET').toUpperCase();
    const url = `${API_CONFIG.baseUrl}${path}`;
    await this.init();
    const timeoutMs =
      config?.timeoutMs ||
      (path.includes('/ai/') || path.includes('/intelligence/') || path.includes('/scans/')
        ? EXTENDED_TIMEOUT_MS
        : DEFAULT_TIMEOUT_MS);

    const lockKey = config?.mutationLockKey;
    if (lockKey) {
      if (this.inFlightMutations.has(lockKey)) {
        throw new Error('Submission already in progress.');
      }
      this.inFlightMutations.add(lockKey);
    }

    const executeFetch = async (): Promise<Response> => {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        ...((options.headers as Record<string, string>) || {}),
      };
      if (this.token) {
        headers['Authorization'] = `Bearer ${this.token}`;
      }
      return this.fetchWithTimeout(url, { ...options, method, headers }, timeoutMs);
    };

    try {
      let attempt = 0;
      const maxAttempts = method === 'GET' ? 1 + MAX_GET_RETRIES : 1;
      let lastError: any = null;

      while (attempt < maxAttempts) {
        try {
          let res = await executeFetch();

          // Handle 401 session expiry or unauthenticated production access cleanly
          if (res.status === 401) {
            if (this.token) {
              const refreshed = await this.attemptRefreshSession();
              if (refreshed) {
                res = await executeFetch();
              } else {
                await this.setToken(null, null);
                this.updateNetworkState({ sessionExpired: true });
                throw new Error('Your session has expired. Please sign in again.');
              }
            } else {
              this.updateNetworkState({ sessionExpired: true });
              throw new Error('Please sign in to save and sync your data.');
            }
          }

          // Retry transient 502/503/504 on GET only
          if (method === 'GET' && [502, 503, 504].includes(res.status) && attempt < maxAttempts - 1) {
            attempt += 1;
            await new Promise((r) => setTimeout(r, 400 * attempt));
            continue;
          }

          if (!res.ok) {
            let errMessage = `Request failed (${res.status})`;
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

          this.updateNetworkState({ isOffline: false, isUsingCachedData: false });

          if (res.status === 204) {
            return null as unknown as T;
          }

          const jsonData = (await res.json()) as T;

          // Flush queued offline completions seamlessly after online response succeeds
          if (this.networkState.queuedCount > 0 && path !== '/routines/logs') {
            void this.flushOfflineQueue();
          }

          if (this.isCacheableGet(path, method) || config?.cacheKey) {
            void saveCachedData(config?.cacheKey || path, jsonData);
          }

          return jsonData;
        } catch (err: any) {
          lastError = err;
          if (method === 'GET' && this.isNetworkError(err) && attempt < maxAttempts - 1) {
            attempt += 1;
            await new Promise((r) => setTimeout(r, 450 * attempt));
            continue;
          }
          break;
        }
      }

      // If network failure on cacheable GET, explicitly return cached entry (marked stale, NEVER disguised as fresh)
      if (this.isNetworkError(lastError)) {
        this.updateNetworkState({ isOffline: true });
        if (this.isCacheableGet(path, method) || (method === 'GET' && config?.cacheKey)) {
          const cached = await getCachedData<T>(config?.cacheKey || path);
          if (cached) {
            this.updateNetworkState({
              isUsingCachedData: true,
              lastCachedAt: cached.cachedAt,
            });
            return cached.data;
          }
        }
      }

      throw lastError;
    } finally {
      if (lockKey) {
        this.inFlightMutations.delete(lockKey);
      }
    }
  }

  // --- API Methods ---
  async getProfile(): Promise<UserProfile> {
    return this.request<UserProfile>('/profiles/me', {}, { cacheKey: 'profile_me' });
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
    return this.request<{ product_id: string; is_saved: boolean }>(
      `/products/${id}/save`,
      { method: 'POST' },
      { mutationLockKey: `save:${id}` }
    );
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
    return this.request<Routine>(
      '/routines',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      { mutationLockKey: `create_routine:${payload.title}` }
    );
  }

  async updateRoutine(id: string, payload: RoutineUpdate): Promise<Routine> {
    return this.request<Routine>(
      `/routines/${id}`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      },
      { mutationLockKey: `update_routine:${id}` }
    );
  }

  async deleteRoutine(id: string): Promise<void> {
    return this.request<void>(
      `/routines/${id}`,
      { method: 'DELETE' },
      { mutationLockKey: `delete_routine:${id}` }
    );
  }

  async logRoutine(payload: {
    routine_id: string;
    status: 'completed' | 'skipped';
    logged_date?: string;
    skip_reason?: string;
    notes?: string;
  }): Promise<{ queuedOffline?: boolean; [key: string]: any }> {
    const todayIso = payload.logged_date || new Date().toISOString().slice(0, 10);
    try {
      return await this.request(
        '/routines/logs',
        {
          method: 'POST',
          body: JSON.stringify({ ...payload, logged_date: todayIso }),
        },
        { mutationLockKey: `log:${payload.routine_id}:${todayIso}` }
      );
    } catch (err: any) {
      if (this.isNetworkError(err)) {
        const queue = await enqueueIdempotentRoutineLog({
          routine_id: payload.routine_id,
          logged_date: todayIso,
          status: payload.status,
          skip_reason: payload.skip_reason,
          notes: payload.notes,
        });
        this.updateNetworkState({ isOffline: true, queuedCount: queue.length });
        return { queuedOffline: true, routine_id: payload.routine_id, status: payload.status, logged_date: todayIso };
      }
      throw err;
    }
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
    return this.request<OcrScanResponse>(
      '/scans/ocr',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      { mutationLockKey: 'ocr_scan' }
    );
  }

  // --- Phase 4: Gallery, Streaks & Notifications ---
  async getProgressPhotos(category?: string): Promise<ProgressPhotoList> {
    const query = category ? `?category=${category}` : '';
    return this.request<ProgressPhotoList>(
      `/gallery${query}`,
      {},
      { cacheKey: `gallery_${category || 'all'}` }
    );
  }

  async uploadProgressPhoto(formData: FormData): Promise<ProgressPhoto> {
    if (this.inFlightMutations.has('upload_photo')) {
      throw new Error('A photo upload is already in progress.');
    }
    this.inFlightMutations.add('upload_photo');

    try {
      await this.init();
      const url = `${API_CONFIG.baseUrl}/gallery/upload`;
      const sendUpload = async (): Promise<Response> => {
        const headers: Record<string, string> = {};
        if (this.token) {
          headers['Authorization'] = `Bearer ${this.token}`;
        }
        return this.fetchWithTimeout(
          url,
          {
            method: 'POST',
            headers,
            body: formData,
          },
          EXTENDED_TIMEOUT_MS
        );
      };

      let res = await sendUpload();
      if (res.status === 401) {
        if (this.token) {
          const refreshed = await this.attemptRefreshSession();
          if (refreshed) {
            res = await sendUpload();
          } else {
            await this.setToken(null, null);
            this.updateNetworkState({ sessionExpired: true });
            throw new Error('Your session has expired. Please sign in again.');
          }
        } else {
          this.updateNetworkState({ sessionExpired: true });
          throw new Error('Please sign in to upload progress photos.');
        }
      }

      if (!res.ok) {
        let errMessage = `Upload failed (${res.status})`;
        try {
          const body = await res.json();
          if (body?.detail) {
            errMessage = typeof body.detail === 'string' ? body.detail : JSON.stringify(body.detail);
          }
        } catch {}
        throw new Error(errMessage);
      }
      return await res.json();
    } finally {
      this.inFlightMutations.delete('upload_photo');
    }
  }

  async deleteProgressPhoto(photoId: string): Promise<void> {
    await this.request<void>(
      `/gallery/${photoId}`,
      { method: 'DELETE' },
      { mutationLockKey: `del_photo:${photoId}` }
    );
    // Invalidate cached gallery lists across categories so fresh data loads immediately
    for (const cat of ['all', 'skin', 'hair', 'wellness', 'overall']) {
      void removeCachedData(`gallery_${cat}`);
    }
  }

  async getStreakSummary(): Promise<StreakSummary> {
    return this.request<StreakSummary>('/streaks/summary', {}, { cacheKey: 'streak_summary' });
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
    return this.request<void>(
      `/personalisation/recommendations/${productId}/feedback`,
      {
        method: 'POST',
        body: JSON.stringify({ feedback }),
      },
      { mutationLockKey: `feedback:${productId}` }
    );
  }

  // --- Phase 6: Context-Aware Intelligence, Routine Builder, Compatibility ---
  async sendContextualChat(messages: { role: string; content: string }[], brandFocus?: string[]): Promise<ContextualChatResponse> {
    return this.request<ContextualChatResponse>(
      '/intelligence/chat',
      {
        method: 'POST',
        body: JSON.stringify({
          messages,
          brand_focus: brandFocus,
          include_routines_context: true,
          include_progress_context: true,
          include_profile_context: true,
        }),
      },
      { mutationLockKey: 'contextual_chat' }
    );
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
    return this.request<Routine>(
      '/intelligence/routine/save',
      {
        method: 'POST',
        body: JSON.stringify(plan),
      },
      { mutationLockKey: `save_built:${plan.title}` }
    );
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
  }): Promise<DiscoverSuitedResponse> {
    const q = new URLSearchParams();
    if (params?.brand_id) q.set('brand_id', params.brand_id);
    if (params?.category) q.set('category', params.category);
    if (params?.search) q.set('search', params.search);
    if (params?.saved_only) q.set('saved_only', 'true');
    const queryStr = q.toString() ? `?${q.toString()}` : '';
    return this.request<DiscoverSuitedResponse>(`/discover/suited${queryStr}`);
  }

  async getProductPersonalizedMatch(productId: string): Promise<ProductDetailPersonalizedResponse> {
    return this.request<ProductDetailPersonalizedResponse>(
      `/products/${productId}/match`,
      {},
      { cacheKey: `match_${productId}` }
    );
  }

  // --- Phase 8A: Universal AI Product Scanner ---
  async extractScannerLabels(payload: {
    images: import('../types/api').ScannerImageInput[];
    manual_text?: string;
  }): Promise<import('../types/api').ScannerExtractResponse> {
    return this.request<import('../types/api').ScannerExtractResponse>(
      '/scanner/extract',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      { mutationLockKey: 'scanner_extract', timeoutMs: EXTENDED_TIMEOUT_MS }
    );
  }

  async analyseScannedProduct(payload: {
    ocr_text: string;
    corrected_text?: string;
    selected_category: import('../types/api').ScannerCategory;
    selected_subcategory?: string;
    product_name_override?: string;
    brand_override?: string;
    image_count?: number;
    guardian_confirmed?: boolean;
  }): Promise<import('../types/api').ScannerAnalyseResponse> {
    return this.request<import('../types/api').ScannerAnalyseResponse>(
      '/scanner/analyse',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      { mutationLockKey: 'scanner_analyse', timeoutMs: EXTENDED_TIMEOUT_MS }
    );
  }

  async reanalyseScannedProduct(payload: {
    ocr_text: string;
    corrected_text?: string;
    selected_category: import('../types/api').ScannerCategory;
    selected_subcategory?: string;
    product_name_override?: string;
    brand_override?: string;
    image_count?: number;
    guardian_confirmed?: boolean;
  }): Promise<import('../types/api').ScannerAnalyseResponse> {
    return this.request<import('../types/api').ScannerAnalyseResponse>(
      '/scanner/reanalyse',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      { mutationLockKey: 'scanner_reanalyse', timeoutMs: EXTENDED_TIMEOUT_MS }
    );
  }

  async saveScanReport(payload: {
    extracted_ocr_text: string;
    corrected_user_text?: string;
    image_count: number;
    report: import('../types/api').ScannerAnalyseResponse;
  }): Promise<import('../types/api').ScanHistoryItem> {
    return this.request<import('../types/api').ScanHistoryItem>(
      '/scanner/history',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      { mutationLockKey: 'scanner_save' }
    );
  }

  async getScanHistory(): Promise<import('../types/api').ScanHistoryListResponse> {
    return this.request<import('../types/api').ScanHistoryListResponse>(
      '/scanner/history',
      {},
      { cacheKey: 'scanner_history' }
    );
  }

  async getWeeklyWellnessSummary(): Promise<WeeklyWellnessSummary> {
    return this.request<WeeklyWellnessSummary>(
      '/intelligence/summary/weekly',
      {},
      { cacheKey: 'weekly_wellness_summary' }
    );
  }

  async evaluateRoutine(payload: {
    routine_id?: string;
    product_ids?: string[];
    title?: string;
    category?: string;
    complexity?: string;
  }): Promise<IntelligentRoutineEvaluation> {
    return this.request<IntelligentRoutineEvaluation>('/intelligence/routine/evaluate', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async deleteScanHistoryItem(scanId: string): Promise<void> {
    return this.request<void>(
      `/scanner/history/${scanId}`,
      { method: 'DELETE' },
      { mutationLockKey: `scanner_del:${scanId}` }
    );
  }
}

export const api = new ApiClient();
