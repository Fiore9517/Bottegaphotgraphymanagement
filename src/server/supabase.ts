import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { UserAccount, UserRole } from '../types/index.ts';

function getSupabaseEnv() {
  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
  const anonKey = (process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '').trim();
  const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  return { url, anonKey, serviceRoleKey };
}

export function isSupabaseConfigured(): boolean {
  const { url, anonKey } = getSupabaseEnv();
  return Boolean(url && anonKey);
}

export function isSupabaseServiceConfigured(): boolean {
  const { url, serviceRoleKey } = getSupabaseEnv();
  return Boolean(url && serviceRoleKey);
}

/**
 * User-scoped Supabase client using the caller's Bearer JWT + Anon Key.
 * All queries executed through this client enforce PostgreSQL Row Level Security (RLS).
 */
export function createUserScopedSupabase(accessToken: string): SupabaseClient | null {
  const { url, anonKey } = getSupabaseEnv();
  if (!url || !anonKey || !accessToken) return null;
  return createClient(url, anonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false
    },
    global: {
      headers: {
        Authorization: `Bearer ${accessToken}`
      }
    }
  });
}

let cachedServiceClient: SupabaseClient | null = null;

/**
 * Service-role Supabase client strictly restricted to:
 * - First-admin bootstrap
 * - Stripe signed webhook processing
 * - System migrations & admin-only privileged operations
 */
export function getServiceSupabase(): SupabaseClient | null {
  const { url, serviceRoleKey } = getSupabaseEnv();
  if (!url || !serviceRoleKey) return null;
  if (!cachedServiceClient) {
    cachedServiceClient = createClient(url, serviceRoleKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false
      }
    });
  }
  return cachedServiceClient;
}

export function mapDbProfileToUserAccount(profile: any, photographer?: any): UserAccount {
  return {
    id: String(profile.id),
    email: String(profile.email),
    name: String(profile.name),
    role: profile.role as UserRole,
    phone: profile.phone || undefined,
    photographerProfileId: photographer?.id || undefined,
    affiliatedPhotographerCode:
      photographer?.referral_code || profile.affiliated_photographer_code || undefined,
    affiliatedPhotographerStudio: photographer?.nome_studio || undefined,
    priceList: profile.legacy_price_list_code || 'standard_public',
    approvalStatus: profile.approval_status || 'pending',
    rejectionReason: profile.rejection_reason || undefined,
    assignedDiscountPercent:
      photographer?.sconto_percentuale !== undefined
        ? Number(photographer.sconto_percentuale)
        : profile.manual_discount_type === 'percentage'
        ? Number(profile.manual_discount_value || 0)
        : 0,
    manualDiscountType: profile.manual_discount_type || 'percentage',
    manualDiscountValue: Number(profile.manual_discount_value || 0),
    assignedPriceListId: profile.assigned_price_list_id || undefined,
    approvalDate: profile.approval_date || undefined,
    createdAt: profile.created_at || new Date().toISOString(),
    notes: profile.notes || undefined,
    shippingAddress: profile.shipping_address || undefined
  };
}
