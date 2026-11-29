/**
 * Public client configuration for FastAPI and Supabase endpoints.
 * NEVER place private secrets (Groq API key, Supabase service role, Cloudinary secret) here.
 */
export const API_CONFIG = {
  baseUrl: process.env.EXPO_PUBLIC_API_BASE_URL ?? 'http://localhost:8000/api/v1',
  supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL ?? '',
  supabaseAnonKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '',
} as const;

export function isSupabaseClientConfigured(): boolean {
  return Boolean(API_CONFIG.supabaseUrl && API_CONFIG.supabaseAnonKey);
}
