import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const metaEnv: Record<string, any> =
  typeof import.meta !== 'undefined' && (import.meta as any).env ? (import.meta as any).env : {};

const supabaseUrl = String(metaEnv.VITE_SUPABASE_URL || '').trim();
const supabaseAnonKey = String(metaEnv.VITE_SUPABASE_ANON_KEY || '').trim();

let cachedClient: SupabaseClient | null = null;

export function isSupabaseClientConfigured(): boolean {
  return Boolean(supabaseUrl && supabaseAnonKey);
}

export function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseClientConfigured()) {
    return null;
  }
  if (!cachedClient) {
    cachedClient = createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true
      }
    });
  }
  return cachedClient;
}

export async function getCurrentSupabaseAccessToken(): Promise<string | null> {
  const client = getSupabaseClient();
  if (!client) return null;
  const { data } = await client.auth.getSession();
  return data.session?.access_token ?? null;
}

export function isDemoLoginEnabled(): boolean {
  return Boolean(metaEnv.DEV && metaEnv.VITE_ENABLE_DEMO_LOGIN === 'true');
}
