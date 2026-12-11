import {
  UserAccount,
  PhotographerProfile,
  OrderRecord,
  PriceListDefinition,
  DynamicCatalogConfig,
  PricingRulesConfig,
  OrderStatus,
  LayoutWorkStatus,
  OrderPriority,
  AdminAuditEntry,
  EmailSettingsConfig,
  EmailLogEntry,
  BackupRecord
} from '../types';
import { getCurrentSupabaseAccessToken, getSupabaseClient } from './supabaseClient';
import {
  buildUploadFingerprint,
  deleteUploadCheckpoint,
  deleteUploadCheckpointByUploadId,
  getUploadCheckpoint,
  saveUploadCheckpoint
} from './uploadResumeDb';

async function buildAuthHeaders(
  extraHeaders?: Record<string, string>,
  explicitToken?: string,
  includeJsonContentType: boolean = true
): Promise<Record<string, string>> {
  const headers: Record<string, string> = {};
  if (includeJsonContentType) {
    headers['Content-Type'] = 'application/json';
  }
  Object.assign(headers, extraHeaders || {});
  const token = explicitToken ?? (await getCurrentSupabaseAccessToken());
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

async function apiRequest<T>(url: string, options: RequestInit = {}, explicitToken?: string): Promise<T | null> {
  try {
    const headers = await buildAuthHeaders(
      (options.headers as Record<string, string>) || {},
      explicitToken,
      true
    );
    const res = await fetch(url, { ...options, headers });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

async function apiRequestStrict<T>(
  url: string,
  options: RequestInit = {},
  explicitToken?: string
): Promise<{ ok: boolean; status?: number; data?: T; code?: string; error?: string }> {
  try {
    const headers = await buildAuthHeaders(
      (options.headers as Record<string, string>) || {},
      explicitToken,
      true
    );
    const res = await fetch(url, { ...options, headers });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        code: json?.code,
        error: json?.error || `Errore HTTP ${res.status}`
      };
    }
    return { ok: true, status: res.status, data: json as T };
  } catch (err: any) {
    return { ok: false, error: String(err?.message || 'Errore di rete') };
  }
}

// ============================================================================
// REAL AUTHENTICATION (SUPABASE JWT + ONE-TIME ADMIN BOOTSTRAP)
// ============================================================================
export interface AuthBootstrapStatus {
  supabaseConfigured: boolean;
  serviceRoleConfigured: boolean;
  needsBootstrap: boolean;
  demoLoginAllowed: boolean;
}

export async function fetchAuthBootstrapStatus(): Promise<AuthBootstrapStatus | null> {
  return apiRequest<AuthBootstrapStatus>('/api/auth/bootstrap-status', { method: 'GET' });
}

export async function bootstrapFirstAdminOnServer(params: {
  email: string;
  name: string;
  password: string;
  bootstrapSecret: string;
}): Promise<{ ok: boolean; email?: string; error?: string }> {
  const res = await apiRequestStrict<{ ok: boolean; email: string }>('/api/auth/bootstrap-admin', {
    method: 'POST',
    body: JSON.stringify(params)
  });
  return { ok: res.ok, email: res.data?.email, error: res.error };
}

export async function registerProfileOnServer(
  params: {
    name: string;
    role: 'private_client' | 'photographer';
    phone?: string;
    referralCode?: string;
    photographerStudioName?: string;
  },
  explicitToken?: string
): Promise<{ ok: boolean; user?: UserAccount; error?: string }> {
  const res = await apiRequestStrict<{ user: UserAccount }>(
    '/api/auth/register-profile',
    {
      method: 'POST',
      body: JSON.stringify(params)
    },
    explicitToken
  );
  return { ok: res.ok, user: res.data?.user, error: res.error };
}

export async function fetchCurrentAuthProfile(
  explicitToken?: string
): Promise<{ ok: boolean; user?: UserAccount; code?: string; error?: string }> {
  const token = explicitToken ?? (await getCurrentSupabaseAccessToken());
  if (!token) {
    return { ok: false, error: 'Nessuna sessione attiva.' };
  }
  const res = await apiRequestStrict<{ user: UserAccount }>(
    '/api/auth/me',
    { method: 'GET' },
    token
  );
  return {
    ok: res.ok,
    user: res.data?.user,
    code: res.code,
    error: res.error
  };
}

export async function logoutViaServer(): Promise<void> {
  const token = await getCurrentSupabaseAccessToken();
  if (token) {
    await apiRequest('/api/auth/logout', { method: 'POST' }, token);
  }
  const supabase = getSupabaseClient();
  if (supabase) {
    await supabase.auth.signOut().catch(() => undefined);
  }
}

export async function adminUpdateUserApprovalOnServer(
  userId: string,
  payload: {
    status: 'approved' | 'rejected' | 'suspended';
    rejectionReason?: string;
    assignedPriceListId?: string;
    priceListCode?: string;
    manualDiscountType?: 'percentage' | 'fixed';
    manualDiscountValue?: number;
    referralCode?: string;
    discountPercent?: number;
    commissionPercent?: number;
    deferredPayment?: boolean;
  }
): Promise<{ ok: boolean; user?: UserAccount; error?: string }> {
  const token = await getCurrentSupabaseAccessToken();
  if (!token) return { ok: false, error: 'Sessione server non attiva.' };
  const res = await apiRequestStrict<{ ok: boolean; user: UserAccount }>(
    `/api/admin/users/${encodeURIComponent(userId)}/approval`,
    {
      method: 'POST',
      body: JSON.stringify(payload)
    },
    token
  );
  return { ok: res.ok, user: res.data?.user, error: res.error };
}

// ============================================================================
// ADMIN SYNC ENDPOINTS
// ============================================================================
export async function syncAdminCatalogToServer(catalog: DynamicCatalogConfig): Promise<void> {
  const token = await getCurrentSupabaseAccessToken();
  if (!token) return;
  await apiRequest('/api/admin/products', {
    method: 'PUT',
    body: JSON.stringify({ catalog })
  }, token);
}

export async function syncAdminPricingRulesToServer(pricingRules: PricingRulesConfig): Promise<void> {
  const token = await getCurrentSupabaseAccessToken();
  if (!token) return;
  await apiRequest('/api/admin/pricing-rules', {
    method: 'PUT',
    body: JSON.stringify({ pricingRules })
  }, token);
}

export async function syncAdminPriceListsToServer(priceLists: PriceListDefinition[]): Promise<void> {
  const token = await getCurrentSupabaseAccessToken();
  if (!token) return;
  await apiRequest('/api/admin/pricelists', {
    method: 'PUT',
    body: JSON.stringify({ priceLists })
  }, token);
}

export async function syncAdminPhotographersToServer(
  photographers: PhotographerProfile[],
  users: UserAccount[]
): Promise<void> {
  const token = await getCurrentSupabaseAccessToken();
  if (!token) return;
  await apiRequest('/api/admin/photographers', {
    method: 'PUT',
    body: JSON.stringify({ photographers, users })
  }, token);
}

export async function syncAdminClientsToServer(users: UserAccount[]): Promise<void> {
  const token = await getCurrentSupabaseAccessToken();
  if (!token) return;
  await apiRequest('/api/admin/clients', {
    method: 'PUT',
    body: JSON.stringify({ users })
  }, token);
}

export async function syncAdminOrdersToServer(orders: OrderRecord[]): Promise<void> {
  const token = await getCurrentSupabaseAccessToken();
  if (!token) return;
  await apiRequest('/api/admin/orders', {
    method: 'PUT',
    body: JSON.stringify({ orders })
  }, token);
}

export async function createOrderOnServer(
  order: OrderRecord,
  pdfBase64?: string
): Promise<{ ok: boolean; order?: OrderRecord; error?: string; deduplicated?: boolean }> {
  const token = await getCurrentSupabaseAccessToken();
  if (!token) {
    return { ok: false, error: 'Sessione server non attiva.' };
  }
  const res = await apiRequestStrict<{ order: OrderRecord; deduplicated?: boolean }>('/api/orders', {
    method: 'POST',
    body: JSON.stringify({ order, pdfBase64 })
  }, token);
  return {
    ok: res.ok,
    order: res.data?.order,
    error: res.error,
    deduplicated: res.data?.deduplicated
  };
}

export async function fetchMyOrdersFromServer(explicitToken?: string): Promise<OrderRecord[] | null> {
  const token = explicitToken ?? (await getCurrentSupabaseAccessToken());
  if (!token) return null;
  const data = await apiRequest<{ orders: OrderRecord[] }>('/api/orders/mine', {
    method: 'GET'
  }, token);
  return Array.isArray(data?.orders) ? data.orders : null;
}

export async function approveOrderDraftOnServer(orderId: string): Promise<{ ok: boolean; order?: OrderRecord; error?: string }> {
  const token = await getCurrentSupabaseAccessToken();
  if (!token) return { ok: false, error: 'Sessione non attiva' };
  const res = await apiRequestStrict<{ ok: boolean; order: OrderRecord }>(
    `/api/orders/${encodeURIComponent(orderId)}/approve-draft`,
    { method: 'POST' },
    token
  );
  return { ok: res.ok, order: res.data?.order, error: res.error };
}

export async function requestOrderModificationOnServer(
  orderId: string,
  message: string
): Promise<{ ok: boolean; order?: OrderRecord; error?: string }> {
  const token = await getCurrentSupabaseAccessToken();
  if (!token) return { ok: false, error: 'Sessione non attiva' };
  const res = await apiRequestStrict<{ ok: boolean; order: OrderRecord }>(
    `/api/orders/${encodeURIComponent(orderId)}/request-modification`,
    {
      method: 'POST',
      body: JSON.stringify({ message })
    },
    token
  );
  return { ok: res.ok, order: res.data?.order, error: res.error };
}

export async function updateProductionOrderOnServer(
  orderId: string,
  updates: {
    status?: OrderStatus;
    layoutStatus?: LayoutWorkStatus;
    dropboxUrl?: string;
    priority?: OrderPriority;
    noteInterneText?: string;
  }
): Promise<OrderRecord | null> {
  const token = await getCurrentSupabaseAccessToken();
  if (!token) return null;
  const data = await apiRequest<{ ok: boolean; order: OrderRecord }>(
    `/api/production/orders/${encodeURIComponent(orderId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(updates)
    },
    token
  );
  return data?.order || null;
}

export async function bulkUpdateProductionStatusOnServer(
  orderIds: string[],
  status: OrderStatus
): Promise<OrderRecord[] | null> {
  const token = await getCurrentSupabaseAccessToken();
  if (!token) return null;
  const data = await apiRequest<{ ok: boolean; orders: OrderRecord[] }>(
    '/api/production/orders/bulk-status',
    {
      method: 'PATCH',
      body: JSON.stringify({ orderIds, status })
    },
    token
  );
  return Array.isArray(data?.orders) ? data.orders : null;
}

// ============================================================================
// CHUNKED UNCOMPRESSED BINARY UPLOAD (4 MiB + IndexedDB RESUME)
// ============================================================================
export async function cancelUploadOnServer(uploadId: string): Promise<void> {
  await deleteUploadCheckpointByUploadId(uploadId);
  const token = await getCurrentSupabaseAccessToken();
  if (!token) return;
  await apiRequest(`/api/uploads/${encodeURIComponent(uploadId)}`, { method: 'DELETE' }, token);
}

export async function uploadFileInChunks(params: {
  file: File;
  scope: 'album' | 'photo_group';
  groupId?: string;
  imageMetrics?: {
    widthPx?: number;
    heightPx?: number;
    dpiCalculated?: number;
    qualityWarning?: boolean;
  };
  onUploadCreated?: (uploadId: string) => void;
  onProgress?: (percent: number, uploadedBytes: number) => void;
}): Promise<{
  ok: boolean;
  uploadId?: string;
  fileName?: string;
  expectedBytes?: number;
  receivedBytes?: number;
  integrityStatus?: 'verified' | 'failed';
  dropboxStatus?: 'synced' | 'local_staging' | 'error';
  dropboxPath?: string;
  dropboxUrl?: string;
  localPath?: string;
  error?: string;
}> {
  const { file, scope, groupId, imageMetrics, onUploadCreated, onProgress } = params;
  const token = await getCurrentSupabaseAccessToken();
  if (!token) {
    return { ok: false, error: 'Sessione server non attiva per upload.' };
  }

  const fingerprint = buildUploadFingerprint(file, scope, groupId);
  const defaultChunkSize = 4 * 1024 * 1024; // 4 MiB chunks
  let uploadId = '';
  let chunkSize = defaultChunkSize;
  let startChunkIndex = 0;

  // Check IndexedDB for an interrupted upload session for the exact same file
  const existingCheckpoint = await getUploadCheckpoint(fingerprint);
  if (existingCheckpoint) {
    const statusRes = await apiRequestStrict<{
      uploadId: string;
      expectedBytes: number;
      receivedBytes: number;
      nextChunkIndex: number;
      chunkSize: number;
      canResume: boolean;
    }>(`/api/uploads/${encodeURIComponent(existingCheckpoint.uploadId)}/status`, { method: 'GET' }, token);

    if (
      statusRes.ok &&
      statusRes.data?.canResume &&
      statusRes.data.expectedBytes === file.size
    ) {
      uploadId = statusRes.data.uploadId;
      chunkSize = statusRes.data.chunkSize || defaultChunkSize;
      startChunkIndex = Math.max(0, Number(statusRes.data.nextChunkIndex || 0));
      if (onUploadCreated) onUploadCreated(uploadId);
      if (onProgress && statusRes.data.receivedBytes > 0) {
        onProgress(
          Math.round((statusRes.data.receivedBytes / file.size) * 100),
          statusRes.data.receivedBytes
        );
      }
    } else {
      await deleteUploadCheckpoint(fingerprint);
    }
  }

  if (!uploadId) {
    const init = await apiRequestStrict<{ uploadId: string; fileName: string; chunkSize?: number }>(
      '/api/uploads/init',
      {
        method: 'POST',
        body: JSON.stringify({
          fileName: file.name,
          expectedBytes: file.size,
          mimeType: file.type || 'application/octet-stream',
          scope,
          groupId
        })
      },
      token
    );
    if (!init.ok || !init.data?.uploadId) {
      return { ok: false, error: init.error || 'Inizializzazione upload fallita.' };
    }
    uploadId = init.data.uploadId;
    chunkSize = init.data.chunkSize || defaultChunkSize;
    if (onUploadCreated) onUploadCreated(uploadId);
    await saveUploadCheckpoint({
      fingerprint,
      uploadId,
      fileName: file.name,
      expectedBytes: file.size,
      chunkSize,
      updatedAt: Date.now()
    });
  }

  const totalChunks = Math.max(1, Math.ceil(file.size / chunkSize));

  for (let i = startChunkIndex; i < totalChunks; i++) {
    const start = i * chunkSize;
    const end = Math.min(file.size, start + chunkSize);
    // Stream slice on demand; never retain full file in memory or localStorage
    const buf = await file.slice(start, end).arrayBuffer();
    const freshToken = (await getCurrentSupabaseAccessToken()) || token;

    const chunkRes = await fetch(`/api/uploads/${encodeURIComponent(uploadId)}/chunk/${i}`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${freshToken}`,
        'Content-Type': 'application/octet-stream'
      },
      body: buf
    });
    if (!chunkRes.ok) {
      const errJson = await chunkRes.json().catch(() => ({}));
      if (chunkRes.status >= 400 && chunkRes.status < 500 && chunkRes.status !== 409) {
        await deleteUploadCheckpoint(fingerprint);
      }
      return {
        ok: false,
        uploadId,
        integrityStatus: 'failed',
        error: errJson?.error || `Errore blocco ${i + 1}`
      };
    }

    await saveUploadCheckpoint({
      fingerprint,
      uploadId,
      fileName: file.name,
      expectedBytes: file.size,
      chunkSize,
      updatedAt: Date.now()
    });

    if (onProgress) {
      onProgress(Math.round((end / file.size) * 100), end);
    }
  }

  const freshToken = (await getCurrentSupabaseAccessToken()) || token;
  const complete = await apiRequestStrict<any>(
    `/api/uploads/${encodeURIComponent(uploadId)}/complete`,
    {
      method: 'POST',
      body: JSON.stringify(imageMetrics || {})
    },
    freshToken
  );
  await deleteUploadCheckpoint(fingerprint);

  if (!complete.ok || !complete.data) {
    return {
      ok: false,
      uploadId,
      integrityStatus: 'failed',
      error: complete.error || 'Verifica integrità fallita.'
    };
  }
  return {
    ok: true,
    uploadId: complete.data.uploadId,
    fileName: complete.data.fileName,
    expectedBytes: complete.data.expectedBytes,
    receivedBytes: complete.data.receivedBytes,
    integrityStatus: complete.data.integrityStatus,
    dropboxStatus: complete.data.dropboxStatus,
    dropboxPath: complete.data.dropboxPath,
    dropboxUrl: complete.data.dropboxUrl,
    localPath: complete.data.localPath
  };
}

export async function downloadUploadedFileFromServer(uploadId: string, fileName: string): Promise<void> {
  const token = await getCurrentSupabaseAccessToken();
  if (!token) return;
  const res = await fetch(`/api/files/${encodeURIComponent(uploadId)}/download`, {
    headers: { Authorization: `Bearer ${token}` }
  });
  if (!res.ok) return;
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
}

// ============================================================================
// ADMIN RELEASE, PAYMENT, PRIORITY, AUDIT, EMAIL, BACKUPS, CSV
// ============================================================================
export async function adminConfirmPaymentOnServer(
  orderId: string,
  paymentStatus: 'paid' | 'deferred_approved' = 'paid'
): Promise<OrderRecord | null> {
  const data = await apiRequest<{ ok: boolean; order: OrderRecord }>(
    `/api/admin/orders/${encodeURIComponent(orderId)}/confirm-payment`,
    { method: 'POST', body: JSON.stringify({ paymentStatus }) }
  );
  return data?.order || null;
}

export async function adminReleaseProductionOnServer(orderId: string): Promise<{ ok: boolean; order?: OrderRecord; error?: string }> {
  const res = await apiRequestStrict<{ ok: boolean; order: OrderRecord }>(
    `/api/admin/orders/${encodeURIComponent(orderId)}/release-production`,
    { method: 'POST' }
  );
  return { ok: res.ok, order: res.data?.order, error: res.error };
}

export async function adminUpdatePriorityOnServer(orderId: string, priority: OrderPriority): Promise<OrderRecord | null> {
  const data = await apiRequest<{ ok: boolean; order: OrderRecord }>(
    `/api/admin/orders/${encodeURIComponent(orderId)}/priority`,
    { method: 'PATCH', body: JSON.stringify({ priority }) }
  );
  return data?.order || null;
}

export async function adminResolveModificationOnServer(orderId: string): Promise<OrderRecord | null> {
  const data = await apiRequest<{ ok: boolean; order: OrderRecord }>(
    `/api/admin/orders/${encodeURIComponent(orderId)}/resolve-modification`,
    { method: 'POST' }
  );
  return data?.order || null;
}

export async function adminSendOrderNotificationOnServer(
  orderId: string,
  templateKey: 'order_confirmation' | 'draft_ready' | 'order_shipped'
): Promise<{ ok: boolean; order?: OrderRecord; emailLog?: EmailLogEntry; error?: string }> {
  const res = await apiRequestStrict<{ ok: boolean; order: OrderRecord; emailLog: EmailLogEntry }>(
    `/api/admin/orders/${encodeURIComponent(orderId)}/notify`,
    { method: 'POST', body: JSON.stringify({ templateKey }) }
  );
  return { ok: res.ok, order: res.data?.order, emailLog: res.data?.emailLog, error: res.error };
}

export async function downloadAdminOrdersCsvFromServer(): Promise<boolean> {
  const token = await getCurrentSupabaseAccessToken();
  if (!token) return false;
  const res = await fetch('/api/admin/orders/export-csv', {
    headers: { Authorization: `Bearer ${token}` }
  });
  if (!res.ok) return false;
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `BottegaLiber-Ordini-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
  return true;
}

export async function fetchAdminAuditLogs(): Promise<AdminAuditEntry[]> {
  const data = await apiRequest<{ logs: AdminAuditEntry[] }>('/api/admin/audit-logs');
  return Array.isArray(data?.logs) ? data.logs : [];
}

export async function fetchAdminEmailSettings(): Promise<{ emailSettings: EmailSettingsConfig | null; dropboxConfigured: boolean }> {
  const data = await apiRequest<{ emailSettings: EmailSettingsConfig; dropboxConfigured: boolean }>('/api/admin/email-settings');
  return {
    emailSettings: data?.emailSettings || null,
    dropboxConfigured: Boolean(data?.dropboxConfigured)
  };
}

export async function saveAdminEmailSettings(emailSettings: EmailSettingsConfig): Promise<EmailSettingsConfig | null> {
  const data = await apiRequest<{ ok: boolean; emailSettings: EmailSettingsConfig }>('/api/admin/email-settings', {
    method: 'PUT',
    body: JSON.stringify({ emailSettings })
  });
  return data?.emailSettings || null;
}

export async function fetchAdminEmailLogs(): Promise<EmailLogEntry[]> {
  const data = await apiRequest<{ logs: EmailLogEntry[] }>('/api/admin/email-logs');
  return Array.isArray(data?.logs) ? data.logs : [];
}

export async function fetchAdminBackups(): Promise<BackupRecord[]> {
  const data = await apiRequest<{ backups: BackupRecord[] }>('/api/admin/backups');
  return Array.isArray(data?.backups) ? data.backups : [];
}

export async function runAdminManualBackup(): Promise<BackupRecord | null> {
  const data = await apiRequest<{ ok: boolean; backup: BackupRecord }>('/api/admin/backups/run', { method: 'POST' });
  return data?.backup || null;
}

export async function downloadAdminBackupZip(backupId: string, fileName: string): Promise<void> {
  const token = await getCurrentSupabaseAccessToken();
  if (!token) return;
  const res = await fetch(`/api/admin/backups/${encodeURIComponent(backupId)}/download`, {
    headers: { Authorization: `Bearer ${token}` }
  });
  if (!res.ok) return;
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
}

// ============================================================================
// PHASE 3: CATALOG, COUPON VALIDATION, AFFILIATION & ADMIN WORKSPACE APIS
// ============================================================================
export interface PublicShowcaseModel {
  id: string;
  name: string;
  description: string;
  imageUrl?: string;
}

export async function fetchPublicShowcaseFromServer(): Promise<PublicShowcaseModel[] | null> {
  const data = await apiRequest<{ models: PublicShowcaseModel[] }>('/api/public/showcase', {
    method: 'GET'
  });
  return Array.isArray(data?.models) ? data.models : null;
}

export interface ConfiguredCatalogResponse {
  catalog: DynamicCatalogConfig;
  pricingRules?: PricingRulesConfig;
  assignedPriceList?: PriceListDefinition | null;
  priceLists?: PriceListDefinition[];
}

export async function fetchConfiguredCatalogFromServer(
  explicitToken?: string
): Promise<ConfiguredCatalogResponse | null> {
  const token = explicitToken ?? (await getCurrentSupabaseAccessToken());
  if (!token) return null;
  return apiRequest<ConfiguredCatalogResponse>(
    '/api/catalog/configured',
    { method: 'GET' },
    token
  );
}

export interface CouponValidationResult {
  valid: boolean;
  code?: string;
  discountType?: 'percentage' | 'fixed';
  value?: number;
  minOrderAmount?: number;
  error?: string;
}

export async function validateCouponOnServer(
  code: string,
  orderAmount: number
): Promise<CouponValidationResult> {
  const token = await getCurrentSupabaseAccessToken();
  if (!token) {
    return { valid: false, error: 'Sessione non attiva.' };
  }
  const res = await apiRequestStrict<CouponValidationResult>(
    '/api/coupons/validate',
    {
      method: 'POST',
      body: JSON.stringify({ code, orderAmount })
    },
    token
  );
  if (res.ok && res.data) {
    return res.data;
  }
  return { valid: false, error: res.error || 'Codice coupon non valido.' };
}

export async function updateClientAffiliationOnServer(referralCode: string): Promise<{
  ok: boolean;
  referralCode?: string;
  photographerStudio?: string;
  priceListCode?: string;
  error?: string;
}> {
  const token = await getCurrentSupabaseAccessToken();
  if (!token) return { ok: false, error: 'Sessione non attiva.' };
  const res = await apiRequestStrict<{
    ok: boolean;
    referralCode: string;
    photographerStudio: string;
    priceListCode: string;
    error?: string;
  }>(
    '/api/client/affiliation',
    {
      method: 'POST',
      body: JSON.stringify({ referralCode })
    },
    token
  );
  return {
    ok: res.ok && Boolean(res.data?.ok),
    referralCode: res.data?.referralCode,
    photographerStudio: res.data?.photographerStudio,
    priceListCode: res.data?.priceListCode,
    error: res.data?.error || res.error
  };
}

export interface AdminWorkspaceResponse {
  users: UserAccount[];
  photographers: PhotographerProfile[];
  priceLists: PriceListDefinition[];
  coupons: import('../types').CouponDefinition[];
  leads: import('../types').MarketingLead[];
}

export async function fetchAdminWorkspaceFromServer(
  explicitToken?: string
): Promise<AdminWorkspaceResponse | null> {
  const token = explicitToken ?? (await getCurrentSupabaseAccessToken());
  if (!token) return null;
  return apiRequest<AdminWorkspaceResponse>(
    '/api/admin/workspace',
    { method: 'GET' },
    token
  );
}

export async function syncAdminCouponsToServer(
  coupons: import('../types').CouponDefinition[]
): Promise<void> {
  const token = await getCurrentSupabaseAccessToken();
  if (!token) return;
  await apiRequest(
    '/api/admin/coupons',
    {
      method: 'PUT',
      body: JSON.stringify({ coupons })
    },
    token
  );
}

export async function syncAdminLeadsToServer(
  leads: import('../types').MarketingLead[]
): Promise<void> {
  const token = await getCurrentSupabaseAccessToken();
  if (!token) return;
  await apiRequest(
    '/api/admin/leads',
    {
      method: 'PUT',
      body: JSON.stringify({ leads })
    },
    token
  );
}

// ============================================================================
// PHASE 5: STRIPE HOSTED CHECKOUT & SYSTEM EXPIRATION SETTINGS
// ============================================================================
export async function createStripeCheckoutSessionOnServer(orderId: string): Promise<{
  ok: boolean;
  sessionId?: string;
  checkoutUrl?: string;
  code?: string;
  error?: string;
}> {
  const token = await getCurrentSupabaseAccessToken();
  if (!token) {
    return { ok: false, error: 'Sessione non attiva.' };
  }
  const res = await apiRequestStrict<{
    ok: boolean;
    sessionId: string;
    checkoutUrl: string;
  }>(
    '/api/stripe/create-checkout-session',
    {
      method: 'POST',
      body: JSON.stringify({ orderId })
    },
    token
  );
  return {
    ok: res.ok && Boolean(res.data?.checkoutUrl),
    sessionId: res.data?.sessionId,
    checkoutUrl: res.data?.checkoutUrl,
    code: res.code,
    error: res.error
  };
}

export interface AdminSystemSettingsResponse {
  settings: {
    taxRatePercent: number;
    deferredPhotographerEnabled: boolean;
    unpaidOrderExpiryDays: number;
    unpaidFilesRetentionPolicy: 'archive_then_delete_after_30d' | 'delete_immediately_on_cancel';
  };
  integrations: {
    stripeConfigured: boolean;
    stripeWebhookConfigured: boolean;
    stripeTestMode: boolean;
    dropboxConfigured: boolean;
    emailConfigured: boolean;
    supabaseConfigured: boolean;
  };
}

export async function fetchAdminSystemSettings(): Promise<AdminSystemSettingsResponse | null> {
  const token = await getCurrentSupabaseAccessToken();
  if (!token) return null;
  return apiRequest<AdminSystemSettingsResponse>('/api/admin/system-settings', { method: 'GET' }, token);
}

export async function saveAdminSystemSettings(payload: {
  taxRatePercent: number;
  deferredPhotographerEnabled: boolean;
  unpaidOrderExpiryDays: number;
  unpaidFilesRetentionPolicy: 'archive_then_delete_after_30d' | 'delete_immediately_on_cancel';
}): Promise<{ ok: boolean; settings?: AdminSystemSettingsResponse['settings']; error?: string }> {
  const token = await getCurrentSupabaseAccessToken();
  if (!token) return { ok: false, error: 'Sessione non attiva.' };
  const res = await apiRequestStrict<{ ok: boolean; settings: AdminSystemSettingsResponse['settings'] }>(
    '/api/admin/system-settings',
    {
      method: 'PUT',
      body: JSON.stringify(payload)
    },
    token
  );
  return { ok: res.ok, settings: res.data?.settings, error: res.error };
}

export async function runAdminExpireUnpaidOrders(): Promise<{
  ok: boolean;
  cancelledCount: number;
  policy?: string;
  expiryDays?: number;
}> {
  const token = await getCurrentSupabaseAccessToken();
  if (!token) return { ok: false, cancelledCount: 0 };
  const res = await apiRequestStrict<{ ok: boolean; cancelledCount: number; policy: string; expiryDays: number }>(
    '/api/admin/orders/expire-unpaid',
    { method: 'POST' },
    token
  );
  return {
    ok: res.ok,
    cancelledCount: Number(res.data?.cancelledCount || 0),
    policy: res.data?.policy,
    expiryDays: res.data?.expiryDays
  };
}

