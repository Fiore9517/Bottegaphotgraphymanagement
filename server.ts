import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import crypto from 'crypto';
import dotenv from 'dotenv';
import JSZip from 'jszip';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  createUserScopedSupabase,
  getServiceSupabase,
  isSupabaseConfigured,
  isSupabaseServiceConfigured,
  mapDbProfileToUserAccount
} from './src/server/supabase.ts';
import {
  securityHeadersMiddleware,
  authRateLimiter,
  apiWriteRateLimiter,
  timingSafeSecretMatch,
  registerProfileSchema,
  bootstrapAdminSchema,
  adminApprovalActionSchema
} from './src/server/security.ts';
import {
  fetchConfiguredCatalogFromPostgres,
  saveAdminCatalogToPostgres,
  saveAdminPricingRulesToPostgres,
  saveAdminPriceListsToPostgres,
  fetchOrdersForUserFromPostgres,
  createOrderInPostgres,
  fetchAdminWorkspaceFromPostgres,
  fetchAuditLogsFromPostgres,
  fetchEmailSettingsFromPostgres,
  fetchEmailLogsFromPostgres
} from './src/server/dbRepository.ts';
import {
  DROPBOX_CHUNK_BYTES,
  deleteDropboxFile,
  downloadFromDropbox,
  isDropboxConfigured,
  uploadFileViaDropboxSession
} from './src/server/dropbox.ts';
import {
  constructVerifiedStripeEvent,
  createStripeCheckoutSession,
  isStripeConfigured,
  isStripeTestMode,
  isStripeWebhookConfigured,
  resolveSafeAppBaseUrl
} from './src/server/stripe.ts';
import { recalculateOrderPricingInPostgres } from './src/server/orderPricing.ts';
import { assembleOrderRecord } from './src/server/dbRepository.ts';

dotenv.config();

interface DbSchema {
  users: any[];
  photographers: any[];
  orders: any[];
  priceLists: any[];
  catalog: any;
  pricingRules: any;
  coupons: any[];
  leads: any[];
  orderSequence: number;
  uploads: Record<string, any>;
  adminAuditLogs: any[];
  emailSettings: any;
  emailLogs: any[];
  backups: any[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
const BACKUPS_DIR = path.join(DATA_DIR, 'backups');
const DB_FILE = path.join(DATA_DIR, 'bottega-db.json');
const MAX_UPLOAD_BYTES = 500 * 1024 * 1024; // 500 MB
const ALLOWED_UPLOAD_EXT = new Set(['.jpg', '.jpeg', '.png', '.tif', '.tiff', '.pdf', '.zip']);
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const CAP_RE = /^\d{5}$/;
const PROV_RE = /^[A-Za-z]{2}$/;
const CF_RE = /^[A-Za-z]{6}\d{2}[A-Za-z]\d{2}[A-Za-z]\d{3}[A-Za-z]$/;
const PIVA_RE = /^\d{11}$/;
const SDI_RE = /^[A-Za-z0-9]{7}$/;

function ensureDir(dir: string) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function resolveSafeChild(baseDir: string, relativeOrFile: string): string | null {
  const safeBase = path.resolve(baseDir);
  const resolved = path.resolve(safeBase, relativeOrFile);
  if (!resolved.startsWith(safeBase + path.sep)) {
    return null;
  }
  return resolved;
}

function createDefaultEmailSettings() {
  return {
    provider: (process.env.EMAIL_PROVIDER === 'sendgrid' || process.env.EMAIL_PROVIDER === 'resend')
      ? process.env.EMAIL_PROVIDER
      : 'resend',
    fromEmail: process.env.EMAIL_FROM || 'ordini@bottegaliber.it',
    fromName: 'Bottega Liber Atelier',
    templates: {
      order_confirmation: {
        key: 'order_confirmation',
        label: 'Conferma Ordine con PDF Allegato',
        subject: 'Conferma Ordine {{orderNumber}} · Bottega Liber',
        body: 'Gentile {{customerName}},\n\nabbiamo ricevuto correttamente il tuo ordine {{orderNumber}} ({{eventName}}).\nIn allegato trovi il riepilogo ufficiale in PDF A4.\n\nPriorità selezionata: {{priorityLabel}}\nTotale ordine: € {{totalAmount}}\n\nTi aggiorneremo non appena l’ordine entrerà in lavorazione.\nUn cordiale saluto,\nBottega Liber',
        enabled: true
      },
      draft_ready: {
        key: 'draft_ready',
        label: 'Bozza Impaginazione Pronta',
        subject: 'Bozza impaginazione pronta per {{orderNumber}} · Bottega Liber',
        body: 'Gentile {{customerName}},\n\nla bozza dell’impaginazione per il tuo album {{orderNumber}} ({{eventName}}) è pronta.\nAccedi alla tua area riservata Bottega Liber per visionarla e cliccare sul pulsante "Approva Bozza" così da autorizzare la stampa.\n\nUn cordiale saluto,\nBottega Liber',
        enabled: true
      },
      order_shipped: {
        key: 'order_shipped',
        label: 'Ordine Spedito',
        subject: 'Il tuo ordine {{orderNumber}} è stato spedito · Bottega Liber',
        body: 'Gentile {{customerName}},\n\nil tuo album artigianale {{orderNumber}} ({{eventName}}) ha completato il controllo qualità ed è stato affidato al corriere per la spedizione.\n\nGrazie per aver scelto l’artigianalità Bottega Liber.',
        enabled: true
      }
    }
  };
}

function createDefaultDb(): DbSchema {
  return {
    users: [],
    photographers: [],
    orders: [],
    priceLists: [],
    catalog: null,
    pricingRules: null,
    coupons: [],
    leads: [],
    orderSequence: 103,
    uploads: {},
    adminAuditLogs: [],
    emailSettings: createDefaultEmailSettings(),
    emailLogs: [],
    backups: []
  };
}

function normalizeDbOnRead(parsed: any): DbSchema {
  const defaults = createDefaultDb();
  const merged: DbSchema = {
    ...defaults,
    ...parsed,
    uploads: parsed?.uploads || {},
    adminAuditLogs: Array.isArray(parsed?.adminAuditLogs) ? parsed.adminAuditLogs : [],
    emailSettings: {
      ...defaults.emailSettings,
      ...(parsed?.emailSettings || {}),
      templates: {
        ...defaults.emailSettings.templates,
        ...(parsed?.emailSettings?.templates || {})
      }
    },
    emailLogs: Array.isArray(parsed?.emailLogs) ? parsed.emailLogs : [],
    backups: Array.isArray(parsed?.backups) ? parsed.backups : []
  };
  delete (merged as any).capacity;

  let maxSeq = Number(merged.orderSequence) || 103;
  merged.orders = (merged.orders || []).map((o: any) => {
    if (!o || typeof o !== 'object') return o;
    const { statusHistory: _h, requestedDeliveryDate: _r, estimatedDeliveryDate: _e, ...clean } = o;
    if (clean.layoutMode === 'self_service') {
      clean.layoutMode = 'ready_file';
      clean.layoutStatus = 'file_pronto';
    }
    if (!clean.priority) clean.priority = 'normal';
    if (clean.approvedForProduction === undefined && ['ord-101', 'ord-102', 'ord-103'].includes(clean.id)) {
      clean.approvedForProduction = true;
    }
    const match = typeof clean.orderNumber === 'string' ? clean.orderNumber.match(/(\d{6})$/) : null;
    if (match) {
      const seqNum = parseInt(match[1], 10);
      if (Number.isFinite(seqNum) && seqNum > maxSeq) maxSeq = seqNum;
    }
    return clean;
  });
  merged.orderSequence = maxSeq;

  merged.users = (merged.users || []).map((u: any) =>
    u && typeof u === 'object' && !u.approvalStatus ? { ...u, approvalStatus: 'approved' } : u
  );

  if (merged.catalog?.layoutModes) {
    merged.catalog = {
      ...merged.catalog,
      layoutModes: merged.catalog.layoutModes.filter(
        (l: any) => l && (l.id === 'ready_file' || l.id === 'bottega_liber')
      )
    };
  }
  return merged;
}

function readDb(): DbSchema {
  try {
    ensureDir(DATA_DIR);
    ensureDir(UPLOADS_DIR);
    ensureDir(BACKUPS_DIR);
    if (!fs.existsSync(DB_FILE)) {
      const initial = createDefaultDb();
      fs.writeFileSync(DB_FILE, JSON.stringify(initial, null, 2), 'utf-8');
      return initial;
    }
    const raw = fs.readFileSync(DB_FILE, 'utf-8');
    return normalizeDbOnRead(JSON.parse(raw));
  } catch {
    return createDefaultDb();
  }
}

function writeDb(db: DbSchema): void {
  ensureDir(DATA_DIR);
  const { capacity: _c, ...cleanDb } = db as any;
  const tmpFile = `${DB_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(cleanDb, null, 2), 'utf-8');
  fs.renameSync(tmpFile, DB_FILE);
}

function appendAuditLog(
  db: DbSchema,
  actor: any,
  entityType: string,
  summary: string,
  entityId?: string,
  beforeSummary?: string,
  afterSummary?: string
) {
  const entry = {
    id: `audit-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    timestamp: new Date().toISOString(),
    actorUserId: actor?.id || 'system',
    actorName: actor?.name || 'Admin',
    actorEmail: actor?.email || '',
    entityType,
    entityId,
    summary,
    beforeSummary,
    afterSummary
  };
  db.adminAuditLogs = [entry, ...(db.adminAuditLogs || [])].slice(0, 500);
}

function extractBearerToken(req: Request): string | null {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer ')) return null;
  return auth.slice(7).trim() || null;
}

interface AuthedRequest extends Request {
  authUser?: any;
  authToken?: string;
  supabaseUserClient?: SupabaseClient;
}

async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  if (!isSupabaseConfigured()) {
    res.status(503).json({
      error: 'Autenticazione Supabase non ancora configurata nelle variabili d’ambiente.',
      code: 'SUPABASE_NOT_CONFIGURED'
    });
    return;
  }

  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Autenticazione richiesta' });
    return;
  }

  const userClient = createUserScopedSupabase(token);
  if (!userClient) {
    res.status(401).json({ error: 'Token di sessione non valido' });
    return;
  }

  const { data: userData, error: authErr } = await userClient.auth.getUser(token);
  if (authErr || !userData?.user) {
    res.status(401).json({ error: 'Sessione scaduta o token non valido' });
    return;
  }

  // Query user_profiles using the user-scoped client so RLS policies are enforced directly
  const { data: profile, error: profErr } = await userClient
    .from('user_profiles')
    .select('*')
    .eq('id', userData.user.id)
    .maybeSingle();

  if (profErr) {
    res.status(500).json({ error: 'Errore caricamento profilo utente.' });
    return;
  }

  if (!profile) {
    res.status(403).json({
      error: 'Profilo utente non ancora completato.',
      code: 'PROFILE_MISSING'
    });
    return;
  }

  let photographerRow: any = null;
  if (profile.role === 'photographer') {
    const { data: photoData } = await userClient
      .from('photographers')
      .select('*')
      .eq('user_id', userData.user.id)
      .maybeSingle();
    photographerRow = photoData || null;
  }

  req.authUser = mapDbProfileToUserAccount(profile, photographerRow);
  req.authToken = token;
  req.supabaseUserClient = userClient;
  next();
}

function requireApproved(req: AuthedRequest, res: Response, next: NextFunction) {
  if (!req.authUser) {
    res.status(401).json({ error: 'Non autenticato' });
    return;
  }
  if (req.authUser.approvalStatus !== 'approved') {
    res.status(403).json({
      error: 'Account in attesa di approvazione o sospeso',
      approvalStatus: req.authUser.approvalStatus
    });
    return;
  }
  next();
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  if (!req.authUser) {
    res.status(401).json({ error: 'Non autenticato' });
    return;
  }
  if (req.authUser.role !== 'admin') {
    res.status(403).json({ error: 'Accesso riservato esclusivamente agli amministratori Bottega Liber' });
    return;
  }
  next();
}

function requireProductionOrAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  if (!req.authUser) {
    res.status(401).json({ error: 'Non autenticato' });
    return;
  }
  if (req.authUser.role !== 'admin' && req.authUser.role !== 'production_operator') {
    res.status(403).json({ error: 'Accesso riservato al laboratorio di produzione o admin' });
    return;
  }
  next();
}

const VALID_ORDER_STATUSES = new Set([
  'draft',
  'awaiting_files',
  'awaiting_payment',
  'to_layout',
  'in_layout',
  'in_production',
  'ready',
  'shipped',
  'completed',
  'cancelled'
]);

const VALID_LAYOUT_STATUSES = new Set([
  'file_pronto',
  'da_impaginare',
  'bozza_inviata',
  'bozza_approvata'
]);

const VALID_PRIORITIES = new Set(['normal', 'high', 'urgent']);

function isSafeHttpUrl(val: string): boolean {
  try {
    const parsed = new URL(val);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function isOrderReleasedForProduction(order: any): boolean {
  const paidOk = order?.paymentStatus === 'paid' || order?.paymentStatus === 'deferred_approved';
  return Boolean(order?.approvedForProduction) && paidOk;
}

function sanitizeOrderForProduction(order: any) {
  const isReadyForShipping = order?.status === 'ready';
  const rawCust = order?.customer || {};
  return {
    id: order.id,
    orderNumber: order.orderNumber,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
    status: order.status,
    priority: order.priority || 'normal',
    prioritySurchargeAmount: 0,
    layoutMode: order.layoutMode,
    layoutStatus: order.layoutStatus,
    draftApproval: order.draftApproval,
    modificationRequest: order.modificationRequest,
    dropboxUrl: order.dropboxUrl,
    uploadRegistry: Array.isArray(order.uploadRegistry) ? order.uploadRegistry : undefined,
    needsManualLayout: order.needsManualLayout,
    pdfGenerated: order.pdfGenerated,
    approvedForProduction: Boolean(order.approvedForProduction),
    noteInterne: Array.isArray(order.noteInterne) ? order.noteInterne : [],
    album: order.album,
    miniAlbum: order.miniAlbum
      ? {
          ...order.miniAlbum,
          pricePerUnit: 0
        }
      : { enabled: false, quantity: 0 },
    packagings: Array.isArray(order.packagings)
      ? order.packagings.map((p: any) => ({
          id: p.id,
          modello: p.modello,
          materiale: p.materiale,
          colore: p.colore,
          quantity: p.quantity,
          info: p.info,
          pricePerUnit: 0
        }))
      : [],
    photoGroups: Array.isArray(order.photoGroups)
      ? order.photoGroups.map((g: any) => ({
          id: g.id,
          label: g.label,
          formato: g.formato,
          carta: g.carta,
          quantity: g.quantity,
          packagingModello: g.packagingModello,
          packagingMateriale: g.packagingMateriale,
          packagingColore: g.packagingColore,
          packagingQuantity: g.packagingQuantity,
          indicazioni: g.indicazioni,
          files: Array.isArray(g.files) ? g.files : [],
          unitPrice: 0,
          totalPrice: 0
        }))
      : [],
    selectedExtras: Array.isArray(order.selectedExtras)
      ? order.selectedExtras.map((e: any) => ({
          id: e.id,
          name: e.name,
          quantity: e.quantity,
          unitPrice: 0
        }))
      : undefined,
    customer: {
      nomeCliente: rawCust.nomeCliente || '',
      email: '',
      telefono: '',
      indirizzo: isReadyForShipping ? (rawCust.indirizzo || '') : '',
      citta: isReadyForShipping ? (rawCust.citta || '') : '',
      cap: isReadyForShipping ? (rawCust.cap || '') : '',
      provincia: isReadyForShipping ? (rawCust.provincia || '') : '',
      codiceFiscale: '',
      richiestaFattura: false,
      nomeEvento: rawCust.nomeEvento || '',
      dataEvento: rawCust.dataEvento || '',
      noteSpedizione: isReadyForShipping ? rawCust.noteSpedizione : undefined
    },
    utmSource: '',
    discountAmount: 0,
    subtotal: 0,
    taxAmount: 0,
    totalAmount: 0,
    paymentMethod: 'stripe',
    paymentStatus: 'paid'
  };
}

function validateOrderServerPayload(order: any): string | null {
  if (!order || typeof order !== 'object') return 'Payload ordine mancante.';
  if (order.layoutMode !== 'ready_file' && order.layoutMode !== 'bottega_liber') {
    return 'Modalità di impaginazione non valida.';
  }
  if (!VALID_PRIORITIES.has(order.priority || 'normal')) {
    return 'Priorità lavorazione non valida.';
  }

  const c = order.customer;
  if (!c || typeof c !== 'object') return 'Dati cliente mancanti.';
  if (!String(c.nomeCliente || '').trim()) return 'Nome cliente obbligatorio.';
  if (!EMAIL_RE.test(String(c.email || '').trim())) return 'Email cliente non valida.';
  if (!String(c.telefono || '').trim() || String(c.telefono).trim().length < 7) return 'Telefono cliente non valido.';
  if (!String(c.indirizzo || '').trim()) return 'Indirizzo di spedizione obbligatorio.';
  if (!CAP_RE.test(String(c.cap || '').trim())) return 'CAP non valido (5 cifre richieste).';
  if (!String(c.citta || '').trim()) return 'Città obbligatoria.';
  if (!PROV_RE.test(String(c.provincia || '').trim())) return 'Provincia non valida (2 lettere).';
  if (!CF_RE.test(String(c.codiceFiscale || '').trim())) return 'Codice Fiscale italiano non valido (16 caratteri).';
  if (!String(c.nomeEvento || '').trim()) return 'Nome evento obbligatorio.';
  if (!String(c.dataEvento || '').trim()) return 'Data evento obbligatoria.';
  if (c.richiestaFattura) {
    if (!PIVA_RE.test(String(c.partitaIva || '').trim())) return 'Partita IVA non valida (11 cifre).';
    const hasSdi = SDI_RE.test(String(c.codiceSdi || '').trim());
    const hasPec = EMAIL_RE.test(String(c.pec || '').trim());
    if (!hasSdi && !hasPec) return 'Con fattura richiesta è obbligatorio Codice SDI o PEC.';
  }

  const a = order.album;
  if (!a || !a.formato || !a.tipologiaBlocco || !a.tipologiaCarta || !a.modello || !a.materiale || !a.colore) {
    return 'Specifiche album principale incomplete.';
  }
  if (a.personalizzazioneCover && a.personalizzazioneCover !== 'Nessuna') {
    if (!String(a.indicazioniPersonalizzazione || '').trim()) {
      return 'Indicazioni personalizzazione cover obbligatorie.';
    }
  }

  const albumFiles = Array.isArray(a.printFiles) ? a.printFiles : [];
  if (order.layoutMode === 'ready_file' && albumFiles.length < 1) {
    return 'Carica almeno 1 file pronto per l’impaginazione "File già impaginato".';
  }
  if (order.layoutMode === 'bottega_liber') {
    const minPhotos = Math.ceil(Math.max(20, Number(a.numeroInterni) || 30) / 2);
    if (albumFiles.length < minPhotos) {
      return `Servono almeno ${minPhotos} foto per l’impaginazione Bottega Liber.`;
    }
  }

  if (order.miniAlbum?.enabled) {
    const m = order.miniAlbum;
    if (!m.quantity || m.quantity < 1 || !m.formato || !m.tipologiaBlocco || !m.tipologiaCarta) {
      return 'Campi obbligatori Mini Album incompleti.';
    }
    if (!String(m.informazioniAggiuntive || '').trim()) {
      return 'Informazioni aggiuntive Mini Album obbligatorie (o "Nessuna").';
    }
    if (!m.abbinatoCover && (!m.modello || !m.materiale || !m.colore)) {
      return 'Copertina Mini Album incompleta.';
    }
  }

  if (Array.isArray(order.packagings)) {
    for (const p of order.packagings) {
      if (!p.modello || !p.materiale || !p.colore || !p.quantity || p.quantity < 1 || !String(p.info || '').trim()) {
        return 'Tutte le confezioni packaging richiedono modello, materiale, colore, quantità e note (o "Nessuna").';
      }
    }
  }

  if (Array.isArray(order.photoGroups)) {
    for (const g of order.photoGroups) {
      if (!g.formato || !g.carta || !g.quantity || g.quantity < 1) {
        return 'Gruppi foto singole incompleti (formato, carta, copie).';
      }
      if (!Array.isArray(g.files) || g.files.length === 0) {
        return 'Ogni gruppo di foto singole richiede almeno 1 file caricato.';
      }
      if (!String(g.indicazioni || '').trim()) {
        return 'Indicazioni di stampa obbligatorie su ogni gruppo di foto singole (o "Nessuna").';
      }
      if (!g.packagingModello) {
        return 'Seleziona packaging o "Nessuna" su ogni gruppo di foto singole.';
      }
      if (g.packagingModello !== 'Nessuna' && (!g.packagingMateriale || !g.packagingColore || !g.packagingQuantity)) {
        return 'Completa materiale, colore e quantità per il packaging del gruppo foto singole.';
      }
    }
  }

  if (typeof order.totalAmount !== 'number' || !Number.isFinite(order.totalAmount) || order.totalAmount < 0) {
    return 'Importo totale non valido.';
  }
  return null;
}

const TEMP_UPLOAD_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isValidUploadId(uploadId: string): boolean {
  return UUID_RE.test(uploadId);
}

function validateUploadMagicBytes(ext: string, firstChunk: Buffer): boolean {
  if (!firstChunk || firstChunk.length < 4) return false;
  switch (ext) {
    case '.jpg':
    case '.jpeg':
      return firstChunk[0] === 0xff && firstChunk[1] === 0xd8 && firstChunk[2] === 0xff;
    case '.png':
      return (
        firstChunk.length >= 8 &&
        firstChunk[0] === 0x89 &&
        firstChunk[1] === 0x50 &&
        firstChunk[2] === 0x4e &&
        firstChunk[3] === 0x47 &&
        firstChunk[4] === 0x0d &&
        firstChunk[5] === 0x0a &&
        firstChunk[6] === 0x1a &&
        firstChunk[7] === 0x0a
      );
    case '.tif':
    case '.tiff':
      return (
        (firstChunk[0] === 0x49 && firstChunk[1] === 0x49 && firstChunk[2] === 0x2a && firstChunk[3] === 0x00) ||
        (firstChunk[0] === 0x4d && firstChunk[1] === 0x4d && firstChunk[2] === 0x00 && firstChunk[3] === 0x2a)
      );
    case '.pdf':
      return firstChunk.subarray(0, 4).toString('ascii') === '%PDF';
    case '.zip':
      return (
        firstChunk[0] === 0x50 &&
        firstChunk[1] === 0x4b &&
        ((firstChunk[2] === 0x03 && firstChunk[3] === 0x04) ||
          (firstChunk[2] === 0x05 && firstChunk[3] === 0x06))
      );
    default:
      return false;
  }
}

async function computeFileSha256Stream(filePath: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = fs.createReadStream(filePath);
    stream.on('data', chunk => hash.update(chunk));
    stream.on('end', () => resolve(hash.digest('hex')));
    stream.on('error', reject);
  });
}

function cleanTempUploadDir(uploadId: string): void {
  if (!isValidUploadId(uploadId)) return;
  const targetDir = resolveSafeChild(UPLOADS_DIR, uploadId);
  if (!targetDir) return;
  try {
    if (fs.existsSync(targetDir)) {
      fs.rmSync(targetDir, { recursive: true, force: true });
    }
  } catch (err) {
    console.warn(`Failed cleaning temp upload dir ${uploadId}:`, err);
  }
}

async function cleanupExpiredTempUploads(): Promise<void> {
  try {
    ensureDir(UPLOADS_DIR);
    const now = Date.now();
    const entries = await fs.promises.readdir(UPLOADS_DIR, { withFileTypes: true });
    const cleanedIds: string[] = [];

    for (const dirent of entries) {
      if (!dirent.isDirectory()) continue;
      const dirPath = resolveSafeChild(UPLOADS_DIR, dirent.name);
      if (!dirPath) continue;

      let latestMtime = 0;
      try {
        const dirStat = await fs.promises.stat(dirPath);
        latestMtime = dirStat.mtimeMs;
        const innerFiles = await fs.promises.readdir(dirPath);
        for (const f of innerFiles) {
          const fPath = resolveSafeChild(dirPath, f);
          if (!fPath) continue;
          const fStat = await fs.promises.stat(fPath);
          if (fStat.mtimeMs > latestMtime) latestMtime = fStat.mtimeMs;
        }
      } catch {
        continue;
      }

      if (now - latestMtime > TEMP_UPLOAD_TTL_MS) {
        await fs.promises.rm(dirPath, { recursive: true, force: true }).catch(() => undefined);
        cleanedIds.push(dirent.name);
      }
    }

    if (cleanedIds.length > 0) {
      const nowIso = new Date().toISOString();
      if (isSupabaseConfigured() && isSupabaseServiceConfigured()) {
        const svc = getServiceSupabase();
        const uuidCleaned = cleanedIds.filter(isValidUploadId);
        if (svc && uuidCleaned.length > 0) {
          await svc
            .from('order_uploads')
            .update({
              local_temp_cleaned_at: nowIso,
              local_temp_path: null
            })
            .in('id', uuidCleaned)
            .is('local_temp_cleaned_at', null);

          await svc
            .from('order_uploads')
            .update({
              upload_status: 'cleaned',
              error_message: 'Area temporanea upload scaduta (>24 ore)'
            })
            .in('id', uuidCleaned)
            .eq('upload_status', 'uploading');
        }
      } else {
        const db = readDb();
        let dirty = false;
        for (const id of cleanedIds) {
          if (db.uploads?.[id]) {
            db.uploads[id].localTempCleanedAt = nowIso;
            if (db.uploads[id].integrityStatus === 'uploading') {
              db.uploads[id].integrityStatus = 'failed';
            }
            dirty = true;
          }
        }
        if (dirty) writeDb(db);
      }
    }
  } catch (err) {
    console.warn('Temp upload cleanup sweeper error:', err);
  }
}

function renderTemplate(str: string, vars: Record<string, string>): string {
  return Object.entries(vars).reduce(
    (acc, [k, v]) => acc.replaceAll(`{{${k}}}`, v ?? ''),
    str || ''
  );
}

async function sendAutomatedEmail(
  db: DbSchema,
  params: {
    templateKey: 'order_confirmation' | 'draft_ready' | 'order_shipped';
    to: string;
    order: any;
    pdfBase64?: string;
  }
) {
  const { templateKey, to, order, pdfBase64 } = params;
  const settings = db.emailSettings || createDefaultEmailSettings();
  const tpl = settings.templates?.[templateKey];
  if (!tpl || tpl.enabled === false) return null;

  const prioMap: Record<string, string> = { normal: 'Normale', high: 'Alta', urgent: 'Urgente' };
  const vars: Record<string, string> = {
    orderNumber: order.orderNumber || '',
    customerName: order.customer?.nomeCliente || 'Cliente',
    eventName: order.customer?.nomeEvento || '',
    priorityLabel: prioMap[order.priority || 'normal'] || 'Normale',
    totalAmount: Number(order.totalAmount || 0).toFixed(2)
  };

  const subject = renderTemplate(tpl.subject, vars);
  const body = renderTemplate(tpl.body, vars);
  const provider = process.env.EMAIL_PROVIDER || settings.provider || 'resend';
  const apiKey = process.env.EMAIL_API_KEY || '';
  const fromEmail = process.env.EMAIL_FROM || settings.fromEmail || 'ordini@bottegaliber.it';
  const fromName = settings.fromName || 'Bottega Liber Atelier';

  let status: 'sent' | 'logged_no_key' | 'error' = 'logged_no_key';
  let detail = 'Email salvata nel registro locale (EMAIL_API_KEY non configurata).';

  const safeAttachment =
    typeof pdfBase64 === 'string' && pdfBase64.length > 0 && pdfBase64.length <= 7_000_000
      ? pdfBase64
      : undefined;

  if (apiKey && provider === 'resend') {
    try {
      const payload: any = {
        from: `${fromName} <${fromEmail}>`,
        to: [to],
        subject,
        text: body
      };
      if (safeAttachment) {
        payload.attachments = [
          {
            filename: `BottegaLiber-${order.orderNumber || 'Ordine'}.pdf`,
            content: safeAttachment
          }
        ];
      }
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(payload)
      });
      if (res.ok) {
        status = 'sent';
        detail = 'Inviata tramite Resend API';
      } else {
        status = 'error';
        detail = `Resend HTTP ${res.status}: ${(await res.text()).slice(0, 160)}`;
      }
    } catch (e: any) {
      status = 'error';
      detail = String(e?.message || e);
    }
  } else if (apiKey && provider === 'sendgrid') {
    try {
      const payload: any = {
        personalizations: [{ to: [{ email: to }] }],
        from: { email: fromEmail, name: fromName },
        subject,
        content: [{ type: 'text/plain', value: body }]
      };
      if (safeAttachment) {
        payload.attachments = [
          {
            content: safeAttachment,
            type: 'application/pdf',
            filename: `BottegaLiber-${order.orderNumber || 'Ordine'}.pdf`,
            disposition: 'attachment'
          }
        ];
      }
      const res = await fetch('https://api.sendgrid.com/v3/mail/send', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(payload)
      });
      if (res.ok) {
        status = 'sent';
        detail = 'Inviata tramite SendGrid API';
      } else {
        status = 'error';
        detail = `SendGrid HTTP ${res.status}: ${(await res.text()).slice(0, 160)}`;
      }
    } catch (e: any) {
      status = 'error';
      detail = String(e?.message || e);
    }
  }

  const logEntry = {
    id: `mail-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    timestamp: new Date().toISOString(),
    to,
    templateKey,
    subject,
    orderNumber: order.orderNumber,
    hasPdfAttachment: Boolean(safeAttachment),
    status,
    provider,
    detail
  };
  db.emailLogs = [logEntry, ...(db.emailLogs || [])].slice(0, 300);
  return logEntry;
}

async function createZipBackup(kind: 'daily_auto' | 'manual_zip') {
  const db = readDb();
  ensureDir(BACKUPS_DIR);
  const zip = new JSZip();

  zip.file('bottega-db.json', JSON.stringify(db, null, 2));

  let filesCount = 0;
  if (fs.existsSync(UPLOADS_DIR)) {
    const uploadEntries = fs.readdirSync(UPLOADS_DIR, { withFileTypes: true });
    for (const dirent of uploadEntries) {
      if (!dirent.isDirectory()) continue;
      const subDir = path.join(UPLOADS_DIR, dirent.name);
      const innerFiles = fs.readdirSync(subDir);
      for (const fname of innerFiles) {
        if (fname.endsWith('.part')) continue;
        const full = path.join(subDir, fname);
        if (fs.statSync(full).isFile()) {
          zip.file(`uploads/${dirent.name}/${fname}`, fs.readFileSync(full));
          filesCount++;
        }
      }
    }
  }

  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const fileName = `bottega-backup-${kind}-${stamp}.zip`;
  const zipBuffer = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
  const targetPath = resolveSafeChild(BACKUPS_DIR, fileName);
  if (!targetPath) throw new Error('Invalid backup path');
  fs.writeFileSync(targetPath, zipBuffer);

  const record = {
    id: `bkp-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
    fileName,
    createdAt: new Date().toISOString(),
    sizeBytes: zipBuffer.byteLength,
    kind,
    ordersCount: (db.orders || []).length,
    filesCount
  };
  db.backups = [record, ...(db.backups || [])].slice(0, 30);
  writeDb(db);
  return record;
}

function ensureDailyBackupIfMissing() {
  const db = readDb();
  const todayPrefix = new Date().toISOString().slice(0, 10);
  const alreadyToday = (db.backups || []).some(
    (b: any) => b.kind === 'daily_auto' && String(b.createdAt || '').startsWith(todayPrefix)
  );
  if (!alreadyToday) {
    void createZipBackup('daily_auto').catch(err => {
      console.warn('Daily auto-backup error:', err);
    });
  }
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  const runUnpaidOrderExpirationJob = async (): Promise<{
    cancelledCount: number;
    policy: string;
    expiryDays: number;
  }> => {
    try {
      if (isSupabaseConfigured() && isSupabaseServiceConfigured()) {
        const svc = getServiceSupabase();
        if (svc) {
          const { data, error } = await svc.rpc('cancel_expired_unpaid_orders');
          if (!error && data) {
            const cancelledCount = Number(data.cancelledCount || 0);
            const affectedUploadIds: string[] = Array.isArray(data.affectedUploadIds) ? data.affectedUploadIds : [];
            const policy = String(data.policy || 'archive_then_delete_after_30d');
            const expiryDays = Number(data.expiryDays || 7);

            for (const upId of affectedUploadIds) {
              cleanTempUploadDir(upId);
            }

            if (cancelledCount > 0 && policy === 'delete_immediately_on_cancel' && affectedUploadIds.length > 0 && isDropboxConfigured()) {
              const { data: uploadRows } = await svc
                .from('order_uploads')
                .select('id, dropbox_path')
                .in('id', affectedUploadIds);
              for (const row of uploadRows || []) {
                if (row?.dropbox_path) {
                  await deleteDropboxFile(row.dropbox_path).catch(() => undefined);
                }
              }
            }

            if (cancelledCount > 0) {
              await svc.from('admin_audit_logs').insert({
                actor_user_id: null,
                actor_name: 'Sistema Scadenza Ordini',
                actor_email: 'system@bottegaliber.it',
                entity_type: 'order_expiration',
                summary: `Annullati automaticamente ${cancelledCount} ordini online non pagati dopo ${expiryDays} giorni (policy file: ${policy})`
              });
            }

            return { cancelledCount, policy, expiryDays };
          }
        }
      }

      // JSON fallback expiration (respecting bank_transfer / deferred manual confirmation rule)
      const db = readDb();
      const expiryDays = Math.max(1, Math.min(90, Number(db.pricingRules?.unpaidOrderExpiryDays ?? 7)));
      const policy =
        db.pricingRules?.unpaidFilesRetentionPolicy === 'delete_immediately_on_cancel'
          ? 'delete_immediately_on_cancel'
          : 'archive_then_delete_after_30d';
      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();
      let cancelledCount = 0;

      db.orders = (db.orders || []).map((ord: any) => {
        if (!ord || ord.status === 'cancelled') return ord;
        const isOnlineUnpaid =
          (ord.paymentStatus === 'awaiting_payment' || ord.paymentStatus === 'failed') &&
          (ord.paymentMethod === 'stripe' || ord.paymentMethod === 'paypal');
        if (!isOnlineUnpaid) return ord;

        const expMs = ord.unpaidExpiresAt
          ? Date.parse(ord.unpaidExpiresAt)
          : Date.parse(ord.createdAt) + expiryDays * 24 * 60 * 60 * 1000;
        if (!Number.isFinite(expMs) || expMs > nowMs) return ord;

        cancelledCount++;
        const linkedUploads: string[] = Array.isArray(ord.uploadRegistry)
          ? ord.uploadRegistry.map((u: any) => u.uploadId).filter(Boolean)
          : [];
        for (const upId of linkedUploads) {
          cleanTempUploadDir(upId);
          if (policy === 'delete_immediately_on_cancel' && db.uploads?.[upId]?.dropboxPath && isDropboxConfigured()) {
            void deleteDropboxFile(db.uploads[upId].dropboxPath).catch(() => undefined);
          }
        }
        return {
          ...ord,
          status: 'cancelled',
          approvedForProduction: false,
          cancelledAt: nowIso,
          cancellationReason: `Pagamento online non completato entro ${expiryDays} giorni.`,
          updatedAt: nowIso
        };
      });

      if (cancelledCount > 0) {
        appendAuditLog(
          db,
          { id: 'system', name: 'Sistema Scadenza Ordini', email: 'system@bottegaliber.it' },
          'order_expiration',
          `Annullati automaticamente ${cancelledCount} ordini online non pagati dopo ${expiryDays} giorni (policy file: ${policy})`
        );
        writeDb(db);
      }

      return { cancelledCount, policy, expiryDays };
    } catch (err) {
      console.warn('Unpaid order expiration job error:', err);
      return { cancelledCount: 0, policy: 'archive_then_delete_after_30d', expiryDays: 7 };
    }
  };

  app.set('trust proxy', 1);
  app.use(securityHeadersMiddleware());

  // CRITICAL: Stripe Webhook MUST receive raw unparsed JSON Buffer BEFORE express.json()
  app.post(
    '/api/stripe/webhook',
    express.raw({ type: 'application/json', limit: '2mb' }),
    async (req: Request, res: Response) => {
      if (!isStripeWebhookConfigured()) {
        res.status(503).json({ error: 'Stripe Webhook non ancora configurato nelle variabili d’ambiente.' });
        return;
      }

      const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from(req.body || '');
      const signature = typeof req.headers['stripe-signature'] === 'string'
        ? req.headers['stripe-signature']
        : undefined;

      const verified = constructVerifiedStripeEvent(rawBody, signature);
      if (!verified.ok || !verified.event) {
        res.status(400).json({ error: verified.error || 'Firma webhook Stripe non valida.' });
        return;
      }

      const event = verified.event;
      const svc = isSupabaseConfigured() && isSupabaseServiceConfigured() ? getServiceSupabase() : null;
      if (!svc) {
        res.status(503).json({ error: 'Supabase Service Role non configurato per elaborare il webhook.' });
        return;
      }

      // Idempotent lock on event_id to prevent double processing / duplicate state updates
      const { error: dedupErr } = await svc.from('stripe_webhook_events').insert({
        event_id: event.id,
        event_type: event.type,
        processing_status: 'processing',
        payload_summary: { livemode: event.livemode, created: event.created }
      });

      if (dedupErr) {
        if (dedupErr.code === '23505') {
          res.json({ received: true, deduplicated: true });
          return;
        }
        res.status(500).json({ error: 'Errore registrazione idempotenza webhook Stripe.' });
        return;
      }

      let linkedOrderId: string | null = null;
      try {
        if (
          event.type === 'checkout.session.completed' ||
          event.type === 'checkout.session.async_payment_succeeded'
        ) {
          const session = event.data.object as any;
          const candidateOrderId = session.metadata?.order_id || session.client_reference_id || null;
          let orderRow: any = null;

          if (candidateOrderId && isValidUploadId(candidateOrderId)) {
            const { data } = await svc.from('orders').select('*').eq('id', candidateOrderId).maybeSingle();
            orderRow = data;
          }
          if (!orderRow && session.id) {
            const { data } = await svc
              .from('orders')
              .select('*')
              .eq('stripe_checkout_session_id', session.id)
              .maybeSingle();
            orderRow = data;
          }

          if (orderRow) {
            linkedOrderId = orderRow.id;
            const expectedCents = Math.round(Number(orderRow.total_amount || 0) * 100);
            const receivedCents = Number(session.amount_total ?? 0);
            const currencyOk = String(session.currency || '').toLowerCase() === 'eur';
            const paidOk = session.payment_status === 'paid';
            const amountOk = Math.abs(receivedCents - expectedCents) <= 1;

            if (!currencyOk || !amountOk || !paidOk) {
              await svc.from('admin_audit_logs').insert({
                actor_user_id: null,
                actor_name: 'Stripe Webhook',
                actor_email: 'stripe@bottegaliber.it',
                entity_type: 'stripe_webhook',
                entity_id: orderRow.id,
                summary: `Anomalia pagamento Stripe su ordine ${orderRow.order_number}: attesi ${expectedCents}c EUR, ricevuti ${receivedCents}c ${session.currency} (${session.payment_status})`
              });
            } else if (orderRow.status === 'cancelled') {
              await svc.from('admin_audit_logs').insert({
                actor_user_id: null,
                actor_name: 'Stripe Webhook',
                actor_email: 'stripe@bottegaliber.it',
                entity_type: 'stripe_webhook',
                entity_id: orderRow.id,
                summary: `Pagamento Stripe completato su ordine già annullato ${orderRow.order_number}: verifica manuale / rimborso richiesto`
              });
            } else if (orderRow.payment_status !== 'paid') {
              const nextStatus =
                orderRow.status === 'awaiting_payment'
                  ? orderRow.layout_mode === 'bottega_liber'
                    ? 'to_layout'
                    : 'awaiting_files'
                  : orderRow.status;

              const paymentIntentId =
                typeof session.payment_intent === 'string'
                  ? session.payment_intent
                  : session.payment_intent?.id || null;

              await svc
                .from('orders')
                .update({
                  payment_status: 'paid',
                  status: nextStatus,
                  stripe_checkout_session_id: session.id,
                  stripe_payment_intent_id: paymentIntentId,
                  paid_at: new Date().toISOString(),
                  unpaid_expires_at: null
                })
                .eq('id', orderRow.id);

              if (orderRow.coupon_code) {
                const { data: coup } = await svc
                  .from('coupons')
                  .select('id, usage_count')
                  .ilike('code', orderRow.coupon_code)
                  .maybeSingle();
                if (coup) {
                  await svc
                    .from('coupons')
                    .update({ usage_count: Number(coup.usage_count || 0) + 1 })
                    .eq('id', coup.id);
                }
              }

              await svc.from('admin_audit_logs').insert({
                actor_user_id: null,
                actor_name: 'Stripe Webhook',
                actor_email: 'stripe@bottegaliber.it',
                entity_type: 'stripe_payment',
                entity_id: orderRow.id,
                summary: `Pagamento Stripe verificato via webhook per ordine ${orderRow.order_number} (€${Number(orderRow.total_amount || 0).toFixed(2)})`
              });
            }
          }
        } else if (
          event.type === 'checkout.session.expired' ||
          event.type === 'checkout.session.async_payment_failed' ||
          event.type === 'payment_intent.payment_failed'
        ) {
          const obj = event.data.object as any;
          const candidateOrderId = obj.metadata?.order_id || obj.client_reference_id || null;
          let orderRow: any = null;
          if (candidateOrderId && isValidUploadId(candidateOrderId)) {
            const { data } = await svc.from('orders').select('*').eq('id', candidateOrderId).maybeSingle();
            orderRow = data;
          } else if (obj.id && event.type.startsWith('checkout.session')) {
            const { data } = await svc
              .from('orders')
              .select('*')
              .eq('stripe_checkout_session_id', obj.id)
              .maybeSingle();
            orderRow = data;
          } else if (obj.id && event.type === 'payment_intent.payment_failed') {
            const { data } = await svc
              .from('orders')
              .select('*')
              .eq('stripe_payment_intent_id', obj.id)
              .maybeSingle();
            orderRow = data;
          }

          if (orderRow && orderRow.payment_status !== 'paid' && orderRow.payment_status !== 'refunded') {
            linkedOrderId = orderRow.id;
            await svc
              .from('orders')
              .update({ payment_status: 'failed' })
              .eq('id', orderRow.id);
          }
        } else if (event.type === 'charge.refunded') {
          const charge = event.data.object as any;
          const piId = typeof charge.payment_intent === 'string' ? charge.payment_intent : charge.payment_intent?.id;
          const candidateOrderId = charge.metadata?.order_id || null;
          let orderRow: any = null;
          if (piId) {
            const { data } = await svc
              .from('orders')
              .select('*')
              .eq('stripe_payment_intent_id', piId)
              .maybeSingle();
            orderRow = data;
          } else if (candidateOrderId && isValidUploadId(candidateOrderId)) {
            const { data } = await svc.from('orders').select('*').eq('id', candidateOrderId).maybeSingle();
            orderRow = data;
          }

          if (orderRow) {
            linkedOrderId = orderRow.id;
            await svc
              .from('orders')
              .update({
                payment_status: 'refunded',
                approved_for_production: false
              })
              .eq('id', orderRow.id);
            await svc.from('admin_audit_logs').insert({
              actor_user_id: null,
              actor_name: 'Stripe Webhook',
              actor_email: 'stripe@bottegaliber.it',
              entity_type: 'stripe_refund',
              entity_id: orderRow.id,
              summary: `Rimborso Stripe registrato via webhook per ordine ${orderRow.order_number}: sblocco produzione revocato`
            });
          }
        }

        await svc
          .from('stripe_webhook_events')
          .update({
            order_id: linkedOrderId,
            processing_status: 'processed'
          })
          .eq('event_id', event.id);

        res.json({ received: true });
      } catch (err: any) {
        await svc.from('stripe_webhook_events').delete().eq('event_id', event.id);
        console.error('Stripe webhook processing failure:', err);
        res.status(500).json({ error: 'Errore elaborazione evento Stripe.' });
      }
    }
  );

  app.use('/api', apiWriteRateLimiter);

  // Raw octet-stream parser ONLY for chunked uncompressed file chunks (4 MiB max checked in handler)
  app.use(
    '/api/uploads',
    express.raw({ type: 'application/octet-stream', limit: '5mb' })
  );
  app.use(express.json({ limit: '10mb' }));

  ensureDailyBackupIfMissing();
  const backupTimer = setInterval(ensureDailyBackupIfMissing, 1000 * 60 * 60 * 6);
  backupTimer.unref?.();

  void cleanupExpiredTempUploads();
  const cleanupTimer = setInterval(() => {
    void cleanupExpiredTempUploads();
  }, 1000 * 60 * 60);
  cleanupTimer.unref?.();

  void runUnpaidOrderExpirationJob();
  const expiryTimer = setInterval(() => {
    void runUnpaidOrderExpirationJob();
  }, 1000 * 60 * 60 * 6);
  expiryTimer.unref?.();

  // Legacy client-driven DB bootstrap endpoint disabled for production security
  app.post('/api/bootstrap', (_req: Request, res: Response) => {
    res.status(410).json({
      error: 'Endpoint disabilitato: usa Supabase Auth e la migrazione PostgreSQL.'
    });
  });

  // Public Showcase: strictly NO prices, NO emails, NO internal numbers
  app.get('/api/public/showcase', async (_req: Request, res: Response) => {
    if (isSupabaseConfigured()) {
      const anonClient = createUserScopedSupabase(process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '');
      if (anonClient) {
        const { data, error } = await anonClient.rpc('get_public_showcase');
        if (!error && Array.isArray(data) && data.length > 0) {
          res.json({
            models: data.map((m: any) => ({
              id: m.id,
              name: m.name,
              description: m.description,
              imageUrl: m.image_url
            }))
          });
          return;
        }
      }
    }
    const db = readDb();
    const models = (db.catalog?.models || [])
      .filter((m: any) => m.active !== false)
      .map((m: any) => ({
        id: m.id,
        name: m.name,
        description: m.description,
        imageUrl: m.imageUrl
      }));
    res.json({ models });
  });

  // =========================================================================
  // AUTHENTICATION (SUPABASE AUTH + FIRST ADMIN BOOTSTRAP + USER-SCOPED RLS)
  // =========================================================================
  app.get('/api/auth/bootstrap-status', authRateLimiter, async (_req: Request, res: Response) => {
    const supabaseReady = isSupabaseConfigured();
    const serviceReady = isSupabaseServiceConfigured();
    const demoLoginAllowed = process.env.NODE_ENV !== 'production' && process.env.VITE_ENABLE_DEMO_LOGIN === 'true';

    if (!supabaseReady || !serviceReady) {
      res.json({
        supabaseConfigured: supabaseReady,
        serviceRoleConfigured: serviceReady,
        needsBootstrap: false,
        demoLoginAllowed
      });
      return;
    }

    const serviceClient = getServiceSupabase();
    if (!serviceClient) {
      res.json({
        supabaseConfigured: supabaseReady,
        serviceRoleConfigured: false,
        needsBootstrap: false,
        demoLoginAllowed
      });
      return;
    }

    const { data: stateRow } = await serviceClient
      .from('admin_bootstrap_state')
      .select('bootstrapped')
      .eq('id', 1)
      .maybeSingle();

    const { count: adminCount } = await serviceClient
      .from('user_profiles')
      .select('id', { count: 'exact', head: true })
      .eq('role', 'admin');

    const needsBootstrap = !stateRow?.bootstrapped && (adminCount ?? 0) === 0;
    res.json({
      supabaseConfigured: true,
      serviceRoleConfigured: true,
      needsBootstrap,
      demoLoginAllowed
    });
  });

  // One-time secure first-admin creation (strictly requires ADMIN_BOOTSTRAP_SECRET)
  app.post('/api/auth/bootstrap-admin', authRateLimiter, async (req: Request, res: Response) => {
    if (!isSupabaseServiceConfigured()) {
      res.status(503).json({ error: 'Supabase Service Role non configurato.' });
      return;
    }
    const expectedSecret = (process.env.ADMIN_BOOTSTRAP_SECRET || '').trim();
    if (!expectedSecret) {
      res.status(403).json({
        error: 'ADMIN_BOOTSTRAP_SECRET non configurato nelle variabili d’ambiente del server.'
      });
      return;
    }

    const parsed = bootstrapAdminSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Dati non validi.' });
      return;
    }

    const { email, name, password, bootstrapSecret } = parsed.data;
    if (!timingSafeSecretMatch(bootstrapSecret, expectedSecret)) {
      res.status(403).json({ error: 'Codice segreto di attivazione Admin non valido.' });
      return;
    }

    const serviceClient = getServiceSupabase()!;
    const { data: stateRow } = await serviceClient
      .from('admin_bootstrap_state')
      .select('bootstrapped')
      .eq('id', 1)
      .maybeSingle();

    const { count: adminCount } = await serviceClient
      .from('user_profiles')
      .select('id', { count: 'exact', head: true })
      .eq('role', 'admin');

    if (stateRow?.bootstrapped || (adminCount ?? 0) > 0) {
      res.status(403).json({ error: 'Procedura primo Admin già completata e disabilitata.' });
      return;
    }

    const cleanEmail = email.trim().toLowerCase();
    const { data: createdAuth, error: createAuthErr } = await serviceClient.auth.admin.createUser({
      email: cleanEmail,
      password,
      email_confirm: true,
      user_metadata: { name: name.trim() }
    });

    if (createAuthErr || !createdAuth?.user) {
      res.status(400).json({ error: createAuthErr?.message || 'Impossibile creare account Admin su Supabase Auth.' });
      return;
    }

    const adminId = createdAuth.user.id;
    const { error: upsertErr } = await serviceClient
      .from('user_profiles')
      .upsert({
        id: adminId,
        email: cleanEmail,
        name: name.trim(),
        role: 'admin',
        approval_status: 'approved',
        legacy_price_list_code: 'standard_public',
        approval_date: new Date().toISOString()
      });

    if (upsertErr) {
      res.status(500).json({ error: 'Errore creazione profilo Admin su database.' });
      return;
    }

    await serviceClient
      .from('admin_bootstrap_state')
      .upsert({
        id: 1,
        bootstrapped: true,
        bootstrapped_at: new Date().toISOString(),
        bootstrapped_user_id: adminId
      });

    await serviceClient.from('admin_audit_logs').insert({
      actor_user_id: adminId,
      actor_name: name.trim(),
      actor_email: cleanEmail,
      entity_type: 'admin_bootstrap',
      entity_id: adminId,
      summary: 'Attivazione sicura del primo account Admin Bottega Liber'
    });

    res.status(201).json({ ok: true, email: cleanEmail });
  });

  // Completes profile row in PostgreSQL after supabase.auth.signUp() using user's JWT (RLS enforced)
  app.post('/api/auth/register-profile', authRateLimiter, async (req: AuthedRequest, res: Response) => {
    if (!isSupabaseConfigured()) {
      res.status(503).json({ error: 'Supabase non ancora configurato su server.' });
      return;
    }

    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({ error: 'Token sessione mancante.' });
      return;
    }

    const userClient = createUserScopedSupabase(token);
    if (!userClient) {
      res.status(401).json({ error: 'Client sessione non valido.' });
      return;
    }

    const { data: userData, error: authErr } = await userClient.auth.getUser(token);
    if (authErr || !userData?.user || !userData.user.email) {
      res.status(401).json({ error: 'Token utente non valido o scaduto.' });
      return;
    }

    const parsed = registerProfileSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Dati registrazione non validi.' });
      return;
    }

    const authUser = userData.user;
    const cleanEmail = authUser.email!.trim().toLowerCase();
    const { name, role, phone, referralCode, photographerStudioName } = parsed.data;

    // Check if profile already exists under RLS
    const { data: existingProfile } = await userClient
      .from('user_profiles')
      .select('*')
      .eq('id', authUser.id)
      .maybeSingle();

    if (existingProfile) {
      res.json({ user: mapDbProfileToUserAccount(existingProfile) });
      return;
    }

    const serviceClient = getServiceSupabase();
    let legacyPriceListCode = role === 'photographer' ? 'photographer_b2b' : 'standard_public';
    let affiliatedCode: string | null = null;

    if (role === 'private_client' && referralCode && serviceClient) {
      const refUpper = referralCode.trim().toUpperCase();
      const { data: matchedPhoto } = await serviceClient
        .from('photographers')
        .select('referral_code')
        .eq('referral_code', refUpper)
        .eq('stato_approvazione', 'approved')
        .maybeSingle();
      if (matchedPhoto) {
        affiliatedCode = matchedPhoto.referral_code;
        legacyPriceListCode = 'affiliated_client';
      }
    }

    // Insert user_profiles strictly via user-scoped RLS client (approval_status forced to pending)
    const { data: createdProfile, error: insErr } = await userClient
      .from('user_profiles')
      .insert({
        id: authUser.id,
        email: cleanEmail,
        name: name.trim(),
        phone: phone || null,
        role,
        approval_status: 'pending',
        legacy_price_list_code: legacyPriceListCode,
        affiliated_photographer_code: affiliatedCode
      })
      .select('*')
      .single();

    if (insErr || !createdProfile) {
      res.status(400).json({ error: insErr?.message || 'Errore salvataggio profilo utente.' });
      return;
    }

    let createdPhotographer: any = null;
    if (role === 'photographer' && serviceClient) {
      const refCandidate = referralCode
        ? referralCode.trim().toUpperCase()
        : `FOTO${Math.floor(1000 + Math.random() * 9000)}`;
      const { data: photoRow } = await serviceClient
        .from('photographers')
        .insert({
          user_id: authUser.id,
          nome_studio: photographerStudioName?.trim() || `${name.trim()} Photography`,
          titolare: name.trim(),
          email: cleanEmail,
          telefono: phone || '',
          referral_code: refCandidate,
          sconto_percentuale: 25,
          provvigione_percentuale: 15,
          stato_approvazione: 'pending',
          pagamento_differito_abilitato: false
        })
        .select('*')
        .maybeSingle();
      createdPhotographer = photoRow;
    }

    res.status(201).json({
      user: mapDbProfileToUserAccount(createdProfile, createdPhotographer)
    });
  });

  app.post('/api/auth/logout', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res: Response) => {
    res.json({ user: req.authUser });
  });

  // Admin: Approve, Reject (with reason) or Suspend user account
  app.post('/api/admin/users/:userId/approval', requireAuth, requireApproved, requireAdmin, async (req: AuthedRequest, res: Response) => {
    const parsed = adminApprovalActionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Dati approvazione non validi.' });
      return;
    }

    const targetUserId = req.params.userId;
    const body = parsed.data;
    const serviceClient = getServiceSupabase();

    if (!serviceClient) {
      res.status(503).json({ error: 'Supabase Service Role non configurato.' });
      return;
    }

    const updatePayload: any = {
      approval_status: body.status,
      rejection_reason: body.status === 'rejected' ? (body.rejectionReason || null) : null
    };

    if (body.status === 'approved') {
      updatePayload.approval_date = new Date().toISOString();
      if (body.assignedPriceListId) updatePayload.assigned_price_list_id = body.assignedPriceListId;
      if (body.priceListCode) updatePayload.legacy_price_list_code = body.priceListCode;
      if (body.manualDiscountType) updatePayload.manual_discount_type = body.manualDiscountType;
      if (body.manualDiscountValue !== undefined) updatePayload.manual_discount_value = body.manualDiscountValue;
    }

    const { data: updatedProfile, error } = await serviceClient
      .from('user_profiles')
      .update(updatePayload)
      .eq('id', targetUserId)
      .select('*')
      .maybeSingle();

    if (error || !updatedProfile) {
      res.status(404).json({ error: 'Profilo utente non trovato.' });
      return;
    }

    if (updatedProfile.role === 'photographer') {
      const photoPatch: any = { stato_approvazione: body.status };
      if (body.status === 'approved') {
        if (body.referralCode) photoPatch.referral_code = body.referralCode.toUpperCase();
        if (body.discountPercent !== undefined) photoPatch.sconto_percentuale = body.discountPercent;
        if (body.commissionPercent !== undefined) photoPatch.provvigione_percentuale = body.commissionPercent;
        if (body.deferredPayment !== undefined) photoPatch.pagamento_differito_abilitato = body.deferredPayment;
        if (body.assignedPriceListId) photoPatch.assigned_price_list_id = body.assignedPriceListId;
      }
      await serviceClient
        .from('photographers')
        .update(photoPatch)
        .eq('user_id', targetUserId);
    }

    await serviceClient.from('admin_audit_logs').insert({
      actor_user_id: req.authUser.id,
      actor_name: req.authUser.name,
      actor_email: req.authUser.email,
      entity_type: updatedProfile.role === 'photographer' ? 'photographer' : 'client',
      entity_id: targetUserId,
      summary: `Stato account aggiornato a "${body.status}" per ${updatedProfile.email}${
        body.rejectionReason ? ` (Motivo: ${body.rejectionReason})` : ''
      }`
    });

    res.json({ ok: true, user: mapDbProfileToUserAccount(updatedProfile) });
  });

  // Configured Catalog & Pricing Context (RLS-enforced via user JWT when Supabase configured)
  app.get('/api/catalog/configured', requireAuth, requireApproved, async (req: AuthedRequest, res: Response) => {
    if (isSupabaseConfigured() && req.supabaseUserClient) {
      const pgData = await fetchConfiguredCatalogFromPostgres(req.supabaseUserClient, req.authUser.role);
      if (pgData) {
        res.json(pgData);
        return;
      }
    }

    const db = readDb();
    if (!db.catalog) {
      res.status(404).json({ error: 'Catalogo non inizializzato' });
      return;
    }
    const isAdmin = req.authUser.role === 'admin';
    const isProduction = req.authUser.role === 'production_operator';
    const isPhoto = req.authUser.role === 'photographer';

    if (isAdmin) {
      res.json({
        catalog: db.catalog,
        pricingRules: db.pricingRules,
        priceLists: db.priceLists
      });
      return;
    }

    if (isProduction) {
      const prodCatalog = {
        ...db.catalog,
        formats: (db.catalog.formats || []).map((f: any) => ({ ...f, basePrice: 0, photographerPrice: 0 })),
        blockTypes: (db.catalog.blockTypes || []).map((b: any) => ({ ...b, priceDelta: 0 })),
        papers: (db.catalog.papers || []).map((p: any) => ({ ...p, priceDelta: 0, photographerPriceDelta: 0 })),
        models: (db.catalog.models || []).map((m: any) => ({ ...m, basePriceDelta: 0 })),
        materials: (db.catalog.materials || []).map((m: any) => ({ ...m, priceDelta: 0 })),
        customizations: (db.catalog.customizations || []).map((c: any) => ({ ...c, priceDelta: 0, photographerPriceDelta: 0 })),
        packagingCatalog: (db.catalog.packagingCatalog || []).map((p: any) => ({ ...p, basePrice: 0, photographerPrice: 0 })),
        singlePhotoFormats: (db.catalog.singlePhotoFormats || []).map((s: any) => ({ ...s, unitPrice: 0, photographerPrice: 0 })),
        layoutModes: (db.catalog.layoutModes || []).map((l: any) => ({ ...l, fee: 0, photographerFee: 0 })),
        extras: (db.catalog.extras || []).map((e: any) => ({ ...e, basePrice: 0, photographerPrice: 0 }))
      };
      res.json({ catalog: prodCatalog });
      return;
    }

    const filteredCatalog = {
      ...db.catalog,
      formats: (db.catalog.formats || [])
        .filter((f: any) => f.active !== false)
        .map((f: any) => isPhoto ? f : { ...f, photographerPrice: f.basePrice }),
      models: (db.catalog.models || []).filter((m: any) => m.active !== false),
      papers: (db.catalog.papers || []).filter((p: any) => p.active !== false),
      materials: (db.catalog.materials || []).filter((m: any) => m.active !== false),
      customizations: (db.catalog.customizations || []).filter((c: any) => c.active !== false),
      packagingCatalog: (db.catalog.packagingCatalog || [])
        .filter((p: any) => p.active !== false)
        .map((p: any) => isPhoto ? p : { ...p, photographerPrice: p.basePrice }),
      singlePhotoFormats: (db.catalog.singlePhotoFormats || [])
        .filter((s: any) => s.active !== false)
        .map((s: any) => isPhoto ? s : { ...s, photographerPrice: s.unitPrice }),
      layoutModes: (db.catalog.layoutModes || []).filter((l: any) => l.active !== false),
      extras: (db.catalog.extras || [])
        .filter((e: any) => e.active !== false)
        .map((e: any) => isPhoto ? e : { ...e, photographerPrice: e.basePrice })
    };

    const userPriceList = (db.priceLists || []).find(
      (pl: any) => pl.id === req.authUser.assignedPriceListId || pl.code === req.authUser.priceList
    ) || null;

    res.json({
      catalog: filteredCatalog,
      pricingRules: db.pricingRules,
      assignedPriceList: userPriceList
    });
  });

  // Exact-match coupon validation (zero coupon list leakage)
  app.post('/api/coupons/validate', requireAuth, requireApproved, async (req: AuthedRequest, res: Response) => {
    const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
    const orderAmount = Number(req.body?.orderAmount || 0);
    if (!code) {
      res.status(400).json({ valid: false, error: 'Inserisci un codice coupon.' });
      return;
    }

    if (isSupabaseConfigured() && req.supabaseUserClient) {
      const { data, error } = await req.supabaseUserClient.rpc('validate_coupon_code', {
        p_code: code,
        p_order_amount: Number.isFinite(orderAmount) ? orderAmount : 0
      });
      if (error) {
        res.status(400).json({ valid: false, error: error.message });
        return;
      }
      res.json(data);
      return;
    }

    const db = readDb();
    const matched = (db.coupons || []).find(
      (c: any) => c.code?.toUpperCase() === code.toUpperCase() && c.status === 'active'
    );
    if (!matched) {
      res.json({ valid: false, error: 'Codice coupon non valido o scaduto.' });
      return;
    }
    res.json({
      valid: true,
      code: matched.code,
      discountType: matched.discountType,
      value: matched.value,
      minOrderAmount: matched.minOrderAmount || 0
    });
  });

  // Client referral affiliation binding via validated RPC
  app.post('/api/client/affiliation', requireAuth, requireApproved, async (req: AuthedRequest, res: Response) => {
    const referralCode = typeof req.body?.referralCode === 'string' ? req.body.referralCode.trim().toUpperCase() : '';
    if (!referralCode) {
      res.status(400).json({ ok: false, error: 'Inserisci un codice fotografo valido.' });
      return;
    }

    if (isSupabaseConfigured() && req.supabaseUserClient) {
      const { data, error } = await req.supabaseUserClient.rpc('update_my_referral_affiliation', {
        p_referral_code: referralCode
      });
      if (error || !data?.ok) {
        res.status(400).json({ ok: false, error: data?.error || error?.message || 'Codice non trovato.' });
        return;
      }
      res.json(data);
      return;
    }

    const db = readDb();
    const photo = (db.photographers || []).find(
      (p: any) => p.referralCode?.toUpperCase() === referralCode && p.statoApprovazione === 'approved'
    );
    if (!photo) {
      res.status(404).json({ ok: false, error: 'Codice non trovato.' });
      return;
    }
    res.json({
      ok: true,
      referralCode: photo.referralCode,
      photographerStudio: photo.nomeStudio,
      priceListCode: 'affiliated_client'
    });
  });

  // =========================================================================
  // CHUNKED UNCOMPRESSED FILE UPLOADS (4 MiB) + DROPBOX UPLOAD SESSIONS
  // =========================================================================
  app.post('/api/uploads/init', requireAuth, requireApproved, async (req: AuthedRequest, res: Response) => {
    const { fileName, expectedBytes, scope, mimeType } = req.body || {};
    if (typeof fileName !== 'string' || !fileName.trim()) {
      res.status(400).json({ error: 'Nome file obbligatorio.' });
      return;
    }
    const cleanName = path.basename(fileName.trim()).replace(/[^A-Za-z0-9._-]/g, '_');
    const ext = path.extname(cleanName).toLowerCase();
    if (!ALLOWED_UPLOAD_EXT.has(ext)) {
      res.status(400).json({ error: `Estensione non consentita (${ext}). Ammesse: JPG, PNG, TIFF, PDF, ZIP.` });
      return;
    }
    const size = Number(expectedBytes);
    if (!Number.isFinite(size) || size <= 0 || size > MAX_UPLOAD_BYTES || !Number.isInteger(size)) {
      res.status(400).json({ error: 'Dimensione file non valida (max 500 MB per file).' });
      return;
    }

    const normalizedScope = scope === 'photo_group' ? 'photo_group' : 'album';
    const cleanMime = typeof mimeType === 'string' && mimeType.trim() ? mimeType.trim().slice(0, 120) : 'application/octet-stream';
    const uploadId = crypto.randomUUID();
    const targetDir = resolveSafeChild(UPLOADS_DIR, uploadId);
    if (!targetDir) {
      res.status(400).json({ error: 'Percorso upload non valido.' });
      return;
    }
    ensureDir(targetDir);
    const partPath = resolveSafeChild(targetDir, `${cleanName}.part`);
    if (!partPath) {
      cleanTempUploadDir(uploadId);
      res.status(400).json({ error: 'Nome file non valido.' });
      return;
    }
    fs.writeFileSync(partPath, Buffer.alloc(0));

    if (isSupabaseConfigured() && req.supabaseUserClient) {
      const { error: dbErr } = await req.supabaseUserClient.from('order_uploads').insert({
        id: uploadId,
        owner_user_id: req.authUser.id,
        scope: normalizedScope,
        file_name: cleanName,
        mime_type: cleanMime,
        expected_bytes: size,
        received_bytes: 0,
        upload_status: 'uploading',
        local_temp_path: `${uploadId}/${cleanName}.part`
      });
      if (dbErr) {
        cleanTempUploadDir(uploadId);
        res.status(500).json({ error: 'Errore registrazione upload su database.' });
        return;
      }
    } else {
      const db = readDb();
      db.uploads[uploadId] = {
        uploadId,
        ownerUserId: req.authUser.id,
        ownerEmail: req.authUser.email,
        fileName: cleanName,
        extension: ext,
        mimeType: cleanMime,
        scope: normalizedScope,
        expectedBytes: size,
        receivedBytes: 0,
        integrityStatus: 'uploading',
        partFileName: `${cleanName}.part`,
        finalFileName: cleanName,
        createdAt: new Date().toISOString()
      };
      writeDb(db);
    }

    res.status(201).json({
      uploadId,
      fileName: cleanName,
      chunkSize: DROPBOX_CHUNK_BYTES
    });
  });

  app.get('/api/uploads/:uploadId/status', requireAuth, requireApproved, async (req: AuthedRequest, res: Response) => {
    const { uploadId } = req.params;
    if (!isValidUploadId(uploadId)) {
      res.status(400).json({ error: 'ID upload non valido.' });
      return;
    }

    let entry: any = null;
    if (isSupabaseConfigured() && req.supabaseUserClient) {
      const { data } = await req.supabaseUserClient
        .from('order_uploads')
        .select('*')
        .eq('id', uploadId)
        .maybeSingle();
      if (!data) {
        res.status(404).json({ error: 'Upload non trovato.' });
        return;
      }
      if (data.owner_user_id !== req.authUser.id && req.authUser.role !== 'admin') {
        res.status(403).json({ error: 'Non autorizzato per questo upload.' });
        return;
      }
      entry = {
        uploadId: data.id,
        fileName: data.file_name,
        expectedBytes: Number(data.expected_bytes),
        receivedBytes: Number(data.received_bytes),
        uploadStatus: data.upload_status
      };
    } else {
      const db = readDb();
      const row = db.uploads[uploadId];
      if (!row) {
        res.status(404).json({ error: 'Upload non trovato.' });
        return;
      }
      if (row.ownerUserId !== req.authUser.id && req.authUser.role !== 'admin') {
        res.status(403).json({ error: 'Non autorizzato per questo upload.' });
        return;
      }
      entry = {
        uploadId: row.uploadId,
        fileName: row.finalFileName || row.fileName,
        expectedBytes: Number(row.expectedBytes),
        receivedBytes: Number(row.receivedBytes),
        uploadStatus: row.integrityStatus === 'verified' ? (row.dropboxStatus === 'synced' ? 'dropbox_synced' : 'local_staging') : row.integrityStatus
      };
    }

    const partPath = resolveSafeChild(UPLOADS_DIR, path.join(uploadId, `${entry.fileName}.part`));
    let alignedBytes = 0;
    if (entry.uploadStatus === 'uploading') {
      if (!partPath || !fs.existsSync(partPath)) {
        res.json({
          ...entry,
          canResume: false,
          receivedBytes: 0,
          nextChunkIndex: 0,
          chunkSize: DROPBOX_CHUNK_BYTES
        });
        return;
      }
      const stat = fs.statSync(partPath);
      const completedChunks = Math.floor(stat.size / DROPBOX_CHUNK_BYTES);
      alignedBytes = Math.min(stat.size, completedChunks * DROPBOX_CHUNK_BYTES);
      if (alignedBytes !== stat.size) {
        fs.truncateSync(partPath, alignedBytes);
      }
      if (isSupabaseConfigured() && req.supabaseUserClient && alignedBytes !== entry.receivedBytes) {
        await req.supabaseUserClient
          .from('order_uploads')
          .update({ received_bytes: alignedBytes })
          .eq('id', uploadId);
      }
      res.json({
        ...entry,
        canResume: true,
        receivedBytes: alignedBytes,
        nextChunkIndex: completedChunks,
        chunkSize: DROPBOX_CHUNK_BYTES
      });
      return;
    }

    res.json({
      ...entry,
      canResume: false,
      nextChunkIndex: Math.ceil(entry.expectedBytes / DROPBOX_CHUNK_BYTES),
      chunkSize: DROPBOX_CHUNK_BYTES
    });
  });

  app.put('/api/uploads/:uploadId/chunk/:index', requireAuth, requireApproved, async (req: AuthedRequest, res: Response) => {
    const { uploadId, index } = req.params;
    if (!isValidUploadId(uploadId)) {
      res.status(400).json({ error: 'ID upload non valido.' });
      return;
    }
    const chunkIndex = Number(index);
    if (!Number.isInteger(chunkIndex) || chunkIndex < 0) {
      res.status(400).json({ error: 'Indice blocco non valido.' });
      return;
    }

    const chunkBuf = Buffer.isBuffer(req.body) ? req.body : Buffer.from(req.body || '');
    if (!chunkBuf.length) {
      res.status(400).json({ error: 'Chunk vuoto.' });
      return;
    }
    if (chunkBuf.length > DROPBOX_CHUNK_BYTES) {
      res.status(413).json({ error: 'Dimensione singolo blocco superiore al limite di 4 MiB.' });
      return;
    }

    let fileName = '';
    let expectedBytes = 0;
    if (isSupabaseConfigured() && req.supabaseUserClient) {
      const { data: row } = await req.supabaseUserClient
        .from('order_uploads')
        .select('*')
        .eq('id', uploadId)
        .maybeSingle();
      if (!row) {
        res.status(404).json({ error: 'Upload non trovato.' });
        return;
      }
      if (row.owner_user_id !== req.authUser.id && req.authUser.role !== 'admin') {
        res.status(403).json({ error: 'Non autorizzato per questo upload.' });
        return;
      }
      if (row.upload_status !== 'uploading') {
        res.status(409).json({ error: 'Upload non più modificabile.' });
        return;
      }
      fileName = row.file_name;
      expectedBytes = Number(row.expected_bytes);
    } else {
      const db = readDb();
      const row = db.uploads[uploadId];
      if (!row) {
        res.status(404).json({ error: 'Upload non trovato.' });
        return;
      }
      if (row.ownerUserId !== req.authUser.id && req.authUser.role !== 'admin') {
        res.status(403).json({ error: 'Non autorizzato per questo upload.' });
        return;
      }
      if (row.integrityStatus !== 'uploading') {
        res.status(409).json({ error: 'Upload non più modificabile.' });
        return;
      }
      fileName = row.finalFileName || row.fileName;
      expectedBytes = Number(row.expectedBytes);
    }

    const partPath = resolveSafeChild(UPLOADS_DIR, path.join(uploadId, `${fileName}.part`));
    if (!partPath || !fs.existsSync(partPath)) {
      res.status(404).json({ error: 'File temporaneo non trovato.' });
      return;
    }

    const currentSize = fs.statSync(partPath).size;
    const expectedOffset = chunkIndex * DROPBOX_CHUNK_BYTES;
    if (expectedOffset !== currentSize) {
      res.status(409).json({
        error: `Sequenza blocco non valida (atteso offset ${currentSize}, ricevuto ${expectedOffset}).`,
        receivedBytes: currentSize,
        nextChunkIndex: Math.floor(currentSize / DROPBOX_CHUNK_BYTES)
      });
      return;
    }

    if (currentSize + chunkBuf.length > expectedBytes) {
      cleanTempUploadDir(uploadId);
      if (isSupabaseConfigured() && req.supabaseUserClient) {
        await req.supabaseUserClient
          .from('order_uploads')
          .update({
            upload_status: 'failed',
            error_message: 'Dimensione ricevuta superiore al dichiarato.',
            local_temp_cleaned_at: new Date().toISOString(),
            local_temp_path: null
          })
          .eq('id', uploadId);
      }
      res.status(400).json({ error: 'Dimensione ricevuta superiore al dichiarato. Upload annullato.' });
      return;
    }

    if (chunkIndex === 0) {
      const ext = path.extname(fileName).toLowerCase();
      if (!validateUploadMagicBytes(ext, chunkBuf)) {
        cleanTempUploadDir(uploadId);
        if (isSupabaseConfigured() && req.supabaseUserClient) {
          await req.supabaseUserClient
            .from('order_uploads')
            .update({
              upload_status: 'failed',
              error_message: 'Firma binaria del file non valida rispetto all estensione.',
              local_temp_cleaned_at: new Date().toISOString(),
              local_temp_path: null
            })
            .eq('id', uploadId);
        } else {
          const db = readDb();
          if (db.uploads[uploadId]) {
            db.uploads[uploadId].integrityStatus = 'failed';
            writeDb(db);
          }
        }
        res.status(400).json({ error: 'Contenuto binario non corrispondente all’estensione dichiarata.' });
        return;
      }
    }

    await fs.promises.appendFile(partPath, chunkBuf);
    const updatedStat = await fs.promises.stat(partPath);
    const receivedBytes = updatedStat.size;

    if (isSupabaseConfigured() && req.supabaseUserClient) {
      await req.supabaseUserClient
        .from('order_uploads')
        .update({ received_bytes: receivedBytes })
        .eq('id', uploadId);
    } else {
      const db = readDb();
      if (db.uploads[uploadId]) {
        db.uploads[uploadId].receivedBytes = receivedBytes;
        writeDb(db);
      }
    }

    res.json({ ok: true, receivedBytes, expectedBytes });
  });

  app.post('/api/uploads/:uploadId/complete', requireAuth, requireApproved, async (req: AuthedRequest, res: Response) => {
    const { uploadId } = req.params;
    if (!isValidUploadId(uploadId)) {
      res.status(400).json({ error: 'ID upload non valido.' });
      return;
    }

    const rawMetrics = req.body || {};
    const widthPx = Number.isFinite(Number(rawMetrics.widthPx)) ? Math.round(Number(rawMetrics.widthPx)) : null;
    const heightPx = Number.isFinite(Number(rawMetrics.heightPx)) ? Math.round(Number(rawMetrics.heightPx)) : null;
    const dpiCalculated = Number.isFinite(Number(rawMetrics.dpiCalculated)) ? Math.round(Number(rawMetrics.dpiCalculated)) : null;
    const qualityWarning = Boolean(rawMetrics.qualityWarning);

    let fileName = '';
    let expectedBytes = 0;
    let ownerId = '';
    let currentDbEntry: any = null;

    if (isSupabaseConfigured() && req.supabaseUserClient) {
      const { data: row } = await req.supabaseUserClient
        .from('order_uploads')
        .select('*')
        .eq('id', uploadId)
        .maybeSingle();
      if (!row) {
        res.status(404).json({ error: 'Upload non trovato.' });
        return;
      }
      if (row.owner_user_id !== req.authUser.id && req.authUser.role !== 'admin') {
        res.status(403).json({ error: 'Non autorizzato.' });
        return;
      }
      fileName = row.file_name;
      expectedBytes = Number(row.expected_bytes);
      ownerId = row.owner_user_id;
    } else {
      const db = readDb();
      currentDbEntry = db.uploads[uploadId];
      if (!currentDbEntry) {
        res.status(404).json({ error: 'Upload non trovato.' });
        return;
      }
      if (currentDbEntry.ownerUserId !== req.authUser.id && req.authUser.role !== 'admin') {
        res.status(403).json({ error: 'Non autorizzato.' });
        return;
      }
      fileName = currentDbEntry.finalFileName || currentDbEntry.fileName;
      expectedBytes = Number(currentDbEntry.expectedBytes);
      ownerId = currentDbEntry.ownerUserId;
    }

    const partPath = resolveSafeChild(UPLOADS_DIR, path.join(uploadId, `${fileName}.part`));
    const finalPath = resolveSafeChild(UPLOADS_DIR, path.join(uploadId, fileName));
    if (!partPath || !finalPath || !fs.existsSync(partPath)) {
      cleanTempUploadDir(uploadId);
      res.status(400).json({ error: 'File temporaneo mancante.' });
      return;
    }

    const actualSize = fs.statSync(partPath).size;
    if (actualSize !== expectedBytes) {
      cleanTempUploadDir(uploadId);
      const nowIso = new Date().toISOString();
      const errMsg = `Integrità fallita: attesi ${expectedBytes} byte, ricevuti ${actualSize} byte.`;
      if (isSupabaseConfigured() && req.supabaseUserClient) {
        await req.supabaseUserClient
          .from('order_uploads')
          .update({
            upload_status: 'failed',
            error_message: errMsg,
            local_temp_cleaned_at: nowIso,
            local_temp_path: null
          })
          .eq('id', uploadId);
      } else if (currentDbEntry) {
        const db = readDb();
        db.uploads[uploadId] = { ...currentDbEntry, integrityStatus: 'failed', localTempCleanedAt: nowIso };
        writeDb(db);
      }
      res.status(400).json({ error: errMsg });
      return;
    }

    await fs.promises.rename(partPath, finalPath);
    const sha256Hash = await computeFileSha256Stream(finalPath);
    const nowIso = new Date().toISOString();
    const yearMonth = nowIso.slice(0, 7);
    const dropboxRelDest = `${yearMonth}/${ownerId.slice(0, 8)}/${uploadId}/${fileName}`;

    let finalUploadStatus: 'dropbox_synced' | 'temp_verified' | 'failed' = 'temp_verified';
    let dropboxPath: string | undefined;
    let dropboxUrl: string | undefined;
    let localTempCleanedAt: string | null = null;
    let localTempPath: string | null = `${uploadId}/${fileName}`;

    if (isDropboxConfigured()) {
      const dbxRes = await uploadFileViaDropboxSession(finalPath, dropboxRelDest, expectedBytes);
      cleanTempUploadDir(uploadId);
      localTempCleanedAt = new Date().toISOString();
      localTempPath = null;

      if (!dbxRes.ok || !dbxRes.dropboxPath) {
        finalUploadStatus = 'failed';
        if (isSupabaseConfigured() && req.supabaseUserClient) {
          await req.supabaseUserClient
            .from('order_uploads')
            .update({
              received_bytes: actualSize,
              sha256_hash: sha256Hash,
              width_px: widthPx,
              height_px: heightPx,
              dpi_calculated: dpiCalculated,
              quality_warning: qualityWarning,
              upload_status: 'failed',
              error_message: dbxRes.error || 'Sincronizzazione Dropbox fallita.',
              local_temp_cleaned_at: localTempCleanedAt,
              local_temp_path: null
            })
            .eq('id', uploadId);
        }
        res.status(502).json({ error: dbxRes.error || 'Sincronizzazione Dropbox fallita.' });
        return;
      }
      finalUploadStatus = 'dropbox_synced';
      dropboxPath = dbxRes.dropboxPath;
      dropboxUrl = dbxRes.dropboxUrl;
    } else {
      const rootFolder = (process.env.DROPBOX_ROOT_FOLDER || '/BottegaLiber').replace(/\/+$/, '');
      dropboxPath = `${rootFolder}/${dropboxRelDest}`;
    }

    if (isSupabaseConfigured() && req.supabaseUserClient) {
      await req.supabaseUserClient
        .from('order_uploads')
        .update({
          received_bytes: actualSize,
          sha256_hash: sha256Hash,
          width_px: widthPx,
          height_px: heightPx,
          dpi_calculated: dpiCalculated,
          quality_warning: qualityWarning,
          upload_status: finalUploadStatus,
          dropbox_path: dropboxPath || null,
          dropbox_url: dropboxUrl || null,
          local_temp_path: localTempPath,
          local_temp_cleaned_at: localTempCleanedAt,
          completed_at: nowIso
        })
        .eq('id', uploadId);
    } else if (currentDbEntry) {
      const db = readDb();
      db.uploads[uploadId] = {
        ...currentDbEntry,
        receivedBytes: actualSize,
        sha256Hash,
        integrityStatus: 'verified',
        dropboxStatus: finalUploadStatus === 'dropbox_synced' ? 'synced' : 'local_staging',
        dropboxPath,
        dropboxUrl,
        localPath: localTempPath ? `/uploads/${localTempPath}` : undefined,
        localTempCleanedAt,
        completedAt: nowIso
      };
      writeDb(db);
    }

    res.json({
      ok: true,
      uploadId,
      fileName,
      expectedBytes,
      receivedBytes: actualSize,
      sha256Hash,
      integrityStatus: 'verified',
      dropboxStatus: finalUploadStatus === 'dropbox_synced' ? 'synced' : 'local_staging',
      dropboxPath,
      dropboxUrl,
      localPath: localTempPath ? `/uploads/${localTempPath}` : undefined
    });
  });

  app.delete('/api/uploads/:uploadId', requireAuth, requireApproved, async (req: AuthedRequest, res: Response) => {
    const { uploadId } = req.params;
    if (!isValidUploadId(uploadId)) {
      res.status(400).json({ error: 'ID upload non valido.' });
      return;
    }

    if (isSupabaseConfigured() && req.supabaseUserClient) {
      const { data: row } = await req.supabaseUserClient
        .from('order_uploads')
        .select('id, owner_user_id, order_id')
        .eq('id', uploadId)
        .maybeSingle();
      if (!row) {
        cleanTempUploadDir(uploadId);
        res.status(404).json({ error: 'Upload non trovato.' });
        return;
      }
      if (row.owner_user_id !== req.authUser.id && req.authUser.role !== 'admin') {
        res.status(403).json({ error: 'Non autorizzato.' });
        return;
      }
      if (row.order_id && req.authUser.role !== 'admin') {
        res.status(409).json({ error: 'Impossibile eliminare un file già associato ad un ordine inviato.' });
        return;
      }

      cleanTempUploadDir(uploadId);
      const { error: delErr } = await req.supabaseUserClient
        .from('order_uploads')
        .delete()
        .eq('id', uploadId);
      if (delErr) {
        res.status(500).json({ error: 'Errore rimozione record upload.' });
        return;
      }
      res.json({ ok: true, uploadId });
      return;
    }

    const db = readDb();
    const row = db.uploads[uploadId];
    if (!row) {
      cleanTempUploadDir(uploadId);
      res.status(404).json({ error: 'Upload non trovato.' });
      return;
    }
    if (row.ownerUserId !== req.authUser.id && req.authUser.role !== 'admin') {
      res.status(403).json({ error: 'Non autorizzato.' });
      return;
    }
    cleanTempUploadDir(uploadId);
    delete db.uploads[uploadId];
    writeDb(db);
    res.json({ ok: true, uploadId });
  });

  app.get('/api/files/:uploadId/download', requireAuth, requireApproved, async (req: AuthedRequest, res: Response) => {
    const { uploadId } = req.params;
    if (!isValidUploadId(uploadId)) {
      res.status(400).json({ error: 'ID upload non valido.' });
      return;
    }

    let fileName = '';
    let dropboxPath = '';
    let localTempCleanedAt: string | null = null;

    if (isSupabaseConfigured() && req.supabaseUserClient) {
      // RLS on public.order_uploads enforces: owner, admin, or production_operator on released+paid orders only
      const { data: row } = await req.supabaseUserClient
        .from('order_uploads')
        .select('id, file_name, dropbox_path, local_temp_cleaned_at, upload_status')
        .eq('id', uploadId)
        .maybeSingle();
      if (!row) {
        res.status(404).json({ error: 'File non trovato o accesso non consentito.' });
        return;
      }
      fileName = row.file_name;
      dropboxPath = row.dropbox_path || '';
      localTempCleanedAt = row.local_temp_cleaned_at || null;
    } else {
      const db = readDb();
      const entry = db.uploads[uploadId];
      if (!entry) {
        res.status(404).json({ error: 'File non trovato nel registro upload.' });
        return;
      }
      const isStaff = req.authUser.role === 'admin' || req.authUser.role === 'production_operator';
      const isOwner = entry.ownerUserId === req.authUser.id || entry.ownerEmail?.toLowerCase() === req.authUser.email?.toLowerCase();
      if (!isStaff && !isOwner) {
        res.status(403).json({ error: 'Non autorizzato al download.' });
        return;
      }
      fileName = entry.finalFileName || entry.fileName;
      dropboxPath = entry.dropboxPath || '';
      localTempCleanedAt = entry.localTempCleanedAt || null;
    }

    const safeDownloadName = path.basename(String(fileName || 'file')).replace(/[^A-Za-z0-9._-]/g, '_') || 'file';
    const finalPath = resolveSafeChild(UPLOADS_DIR, path.join(uploadId, safeDownloadName));
    if (!localTempCleanedAt && finalPath && fs.existsSync(finalPath)) {
      res.download(finalPath, safeDownloadName);
      return;
    }

    if (dropboxPath && isDropboxConfigured()) {
      const dbxDownload = await downloadFromDropbox(dropboxPath);
      if (dbxDownload.ok && dbxDownload.buffer) {
        res.setHeader('Content-Type', 'application/octet-stream');
        res.setHeader('Content-Disposition', `attachment; filename="${safeDownloadName}"`);
        res.send(dbxDownload.buffer);
        return;
      }
      res.status(502).json({ error: dbxDownload.error || 'Errore recupero file da Dropbox.' });
      return;
    }

    res.status(404).json({ error: 'File rimosso dall area temporanea e Dropbox non configurato.' });
  });

  // =========================================================================
  // ORDERS: SCOPED READ, IDEMPOTENT CREATE, DRAFT APPROVAL, MOD REQUEST
  // =========================================================================
  app.get('/api/orders/mine', requireAuth, requireApproved, async (req: AuthedRequest, res: Response) => {
    if (isSupabaseConfigured() && req.supabaseUserClient) {
      const orders = await fetchOrdersForUserFromPostgres(req.supabaseUserClient, req.authUser);
      res.json({ orders });
      return;
    }

    const db = readDb();
    const user = req.authUser;
    if (user.role === 'admin') {
      res.json({
        orders: db.orders.map((o: any) => {
          const { statusHistory: _removedHistory, ...clean } = o;
          return clean;
        })
      });
      return;
    }
    if (user.role === 'production_operator') {
      const released = db.orders.filter(isOrderReleasedForProduction);
      res.json({ orders: released.map(sanitizeOrderForProduction) });
      return;
    }
    if (user.role === 'photographer') {
      const profile = db.photographers.find(
        (p: any) => p.id === user.photographerProfileId || p.email.toLowerCase() === user.email.toLowerCase()
      );
      const filtered = db.orders
        .filter(
          (o: any) =>
            (profile && o.photographerId === profile.id) ||
            (profile && o.referralCode && o.referralCode.toUpperCase() === profile.referralCode.toUpperCase())
        )
        .map((o: any) => {
          const { noteInterne, statusHistory, ...safeOrder } = o;
          return safeOrder;
        });
      res.json({ orders: filtered });
      return;
    }
    const clientOrders = db.orders
      .filter((o: any) => o.customer?.email?.toLowerCase().trim() === user.email.toLowerCase().trim())
      .map((o: any) => {
        const { noteInterne, statusHistory, manualCommissionAmount, manualCommissionPercentSnapshot, ...safeOrder } = o;
        return safeOrder;
      });
    res.json({ orders: clientOrders });
  });

  app.post('/api/orders', requireAuth, requireApproved, async (req: AuthedRequest, res: Response) => {
    const rawBody = req.body || {};
    const pdfBase64 = typeof rawBody.pdfBase64 === 'string' ? rawBody.pdfBase64 : undefined;
    const orderPayload = rawBody.order && typeof rawBody.order === 'object' ? rawBody.order : rawBody;

    const validationErr = validateOrderServerPayload(orderPayload);
    if (validationErr) {
      res.status(400).json({ error: validationErr });
      return;
    }

    delete orderPayload.statusHistory;
    delete orderPayload.requestedDeliveryDate;
    delete orderPayload.estimatedDeliveryDate;

    if (req.authUser.role === 'private_client') {
      orderPayload.customer.email = req.authUser.email;
      orderPayload.appliedPriceList = req.authUser.priceList;
      delete orderPayload.manualCommissionAmount;
      delete orderPayload.manualCommissionPercentSnapshot;
    }

    if (isSupabaseConfigured() && req.supabaseUserClient) {
      const priced = await recalculateOrderPricingInPostgres(
        req.supabaseUserClient,
        req.authUser,
        orderPayload
      );
      if (!priced.ok || !priced.order) {
        res.status(priced.statusCode || 400).json({
          error: priced.error || 'Impossibile validare i prezzi dell’ordine su server.'
        });
        return;
      }

      const pgRes = await createOrderInPostgres(req.supabaseUserClient, req.authUser, priced.order);
      if (pgRes.error || !pgRes.order) {
        res.status(400).json({ error: pgRes.error || 'Impossibile salvare ordine su database.' });
        return;
      }
      if (!pgRes.deduplicated) {
        const db = readDb();
        const emailLog = await sendAutomatedEmail(db, {
          templateKey: 'order_confirmation',
          to: pgRes.order.customer.email,
          order: pgRes.order,
          pdfBase64
        });
        if (emailLog) {
          try {
            await req.supabaseUserClient
              .from('email_logs')
              .insert({
                order_id: pgRes.order.id,
                order_number: pgRes.order.orderNumber,
                recipient: emailLog.to,
                template_key: emailLog.templateKey,
                subject: emailLog.subject,
                has_pdf_attachment: emailLog.hasPdfAttachment,
                status: emailLog.status,
                provider: emailLog.provider,
                detail: emailLog.detail || null
              });
          } catch {
            // ignore email log insert error
          }
        }
      }
      res.status(pgRes.deduplicated ? 200 : 201).json({
        order: pgRes.order,
        deduplicated: Boolean(pgRes.deduplicated)
      });
      return;
    }

    const db = readDb();

    // Idempotency check
    if (typeof orderPayload.idempotencyKey === 'string' && orderPayload.idempotencyKey.trim()) {
      const existing = db.orders.find((o: any) => o.idempotencyKey === orderPayload.idempotencyKey.trim());
      if (existing) {
        res.status(200).json({ order: existing, deduplicated: true });
        return;
      }
    }

    if (req.authUser.role !== 'admin' && req.authUser.role !== 'production_operator') {
      orderPayload.noteInterne = [];
    } else {
      orderPayload.noteInterne = Array.isArray(orderPayload.noteInterne)
        ? orderPayload.noteInterne.filter((n: any) => typeof n === 'string' && n.trim())
        : [];
    }

    orderPayload.priority = VALID_PRIORITIES.has(orderPayload.priority) ? orderPayload.priority : 'normal';
    if (!db.pricingRules?.priorityPricingEnabled) {
      orderPayload.prioritySurchargeAmount = 0;
    }

    // Atomic sequential BL-AAAA-NNNNNN order number
    db.orderSequence = Math.max(Number(db.orderSequence) || 103, 103) + 1;
    const year = new Date().getFullYear();
    orderPayload.id = orderPayload.id || `ord-${Date.now()}`;
    orderPayload.orderNumber = `BL-${year}-${String(db.orderSequence).padStart(6, '0')}`;
    orderPayload.createdAt = new Date().toISOString();
    orderPayload.updatedAt = orderPayload.createdAt;
    orderPayload.needsManualLayout = orderPayload.layoutMode === 'bottega_liber';
    orderPayload.layoutStatus = orderPayload.layoutMode === 'ready_file' ? 'file_pronto' : 'da_impaginare';
    orderPayload.paymentStatus =
      orderPayload.paymentMethod === 'deferred_photographer' ? 'deferred_pending' : 'awaiting_payment';
    orderPayload.status =
      orderPayload.paymentStatus === 'awaiting_payment'
        ? 'awaiting_payment'
        : orderPayload.layoutMode === 'bottega_liber'
        ? 'to_layout'
        : 'awaiting_payment';

    if (orderPayload.paymentMethod === 'stripe' || orderPayload.paymentMethod === 'paypal') {
      const expiryDays = Math.max(1, Math.min(90, Number(db.pricingRules?.unpaidOrderExpiryDays ?? 7)));
      orderPayload.unpaidExpiresAt = new Date(Date.now() + expiryDays * 24 * 60 * 60 * 1000).toISOString();
    }

    // Manual release gate on ALL orders (admin unlocks explicitly after verifying payment)
    orderPayload.approvedForProduction = false;
    orderPayload.modificationRequest = { status: 'none', message: '', requestedAt: '', requestedBy: '' };

    // Collect verified uploadRegistry records
    const registry: any[] = [];
    for (const f of orderPayload.album?.printFiles || []) {
      if (f.uploadId && db.uploads[f.uploadId]) {
        const u = db.uploads[f.uploadId];
        registry.push({
          uploadId: u.uploadId,
          scope: 'album',
          fileName: u.fileName,
          expectedBytes: u.expectedBytes,
          receivedBytes: u.receivedBytes,
          integrityStatus: u.integrityStatus,
          dropboxPath: u.dropboxPath,
          dropboxStatus: u.dropboxStatus,
          localPath: u.localPath,
          uploadedAt: u.completedAt || u.createdAt
        });
      }
    }
    for (const g of orderPayload.photoGroups || []) {
      for (const f of g.files || []) {
        if (f.uploadId && db.uploads[f.uploadId]) {
          const u = db.uploads[f.uploadId];
          registry.push({
            uploadId: u.uploadId,
            scope: 'photo_group',
            groupId: g.id,
            fileName: u.fileName,
            expectedBytes: u.expectedBytes,
            receivedBytes: u.receivedBytes,
            integrityStatus: u.integrityStatus,
            dropboxPath: u.dropboxPath,
            dropboxStatus: u.dropboxStatus,
            localPath: u.localPath,
            uploadedAt: u.completedAt || u.createdAt
          });
        }
      }
    }
    orderPayload.uploadRegistry = registry;

    // Auto-confirmation email with PDF attached (via Resend/SendGrid or local log)
    await sendAutomatedEmail(db, {
      templateKey: 'order_confirmation',
      to: orderPayload.customer.email,
      order: orderPayload,
      pdfBase64
    });

    db.orders.unshift(orderPayload);
    writeDb(db);
    res.status(201).json({ order: orderPayload });
  });

  // Stripe Hosted Checkout Session (server-side price verified via RLS-scoped user client)
  app.post('/api/stripe/create-checkout-session', requireAuth, requireApproved, async (req: AuthedRequest, res: Response) => {
    const orderId = typeof req.body?.orderId === 'string' ? req.body.orderId.trim() : '';
    if (!orderId) {
      res.status(400).json({ error: 'ID ordine mancante.' });
      return;
    }
    if (!isStripeConfigured()) {
      res.status(503).json({
        error: 'Stripe non ancora configurato nelle variabili d’ambiente del server (STRIPE_SECRET_KEY).',
        code: 'STRIPE_NOT_CONFIGURED'
      });
      return;
    }

    let orderForCheckout: any = null;

    if (isSupabaseConfigured() && req.supabaseUserClient) {
      if (!isValidUploadId(orderId)) {
        res.status(400).json({ error: 'ID ordine non valido.' });
        return;
      }
      // User-scoped RLS ensures client/photographer can only load their own order
      const { data: orderRow, error: orderErr } = await req.supabaseUserClient
        .from('orders')
        .select('*')
        .eq('id', orderId)
        .maybeSingle();

      if (orderErr || !orderRow) {
        res.status(404).json({ error: 'Ordine non trovato o accesso non consentito.' });
        return;
      }
      const { data: items } = await req.supabaseUserClient
        .from('order_items')
        .select('*')
        .eq('order_id', orderRow.id);
      orderForCheckout = assembleOrderRecord(orderRow, items || []);
    } else {
      const db = readDb();
      const found = (db.orders || []).find((o: any) => o.id === orderId);
      if (!found) {
        res.status(404).json({ error: 'Ordine non trovato.' });
        return;
      }
      const isOwner =
        req.authUser.role === 'admin' ||
        found.customer?.email?.toLowerCase().trim() === req.authUser.email.toLowerCase().trim() ||
        (req.authUser.role === 'photographer' && found.photographerId === req.authUser.photographerProfileId);
      if (!isOwner) {
        res.status(403).json({ error: 'Non sei autorizzato a pagare questo ordine.' });
        return;
      }
      orderForCheckout = found;
    }

    if (orderForCheckout.status === 'cancelled') {
      res.status(409).json({ error: 'Ordine annullato per scadenza termini: non è più possibile completare il pagamento.' });
      return;
    }
    if (orderForCheckout.paymentMethod !== 'stripe') {
      res.status(400).json({ error: 'Il metodo di pagamento di questo ordine non è Stripe.' });
      return;
    }
    if (orderForCheckout.paymentStatus !== 'awaiting_payment' && orderForCheckout.paymentStatus !== 'failed') {
      res.status(409).json({ error: 'Questo ordine risulta già pagato o non richiede un checkout Stripe.' });
      return;
    }

    const baseUrl = resolveSafeAppBaseUrl(
      typeof req.headers.origin === 'string' ? req.headers.origin : undefined
    );
    const sessionRes = await createStripeCheckoutSession({
      order: orderForCheckout,
      baseUrl
    });

    if (!sessionRes.ok || !sessionRes.sessionId || !sessionRes.checkoutUrl) {
      res.status(502).json({ error: sessionRes.error || 'Impossibile creare sessione Stripe Checkout.' });
      return;
    }

    if (isSupabaseConfigured() && isSupabaseServiceConfigured()) {
      const svc = getServiceSupabase();
      if (svc) {
        await svc
          .from('orders')
          .update({ stripe_checkout_session_id: sessionRes.sessionId })
          .eq('id', orderForCheckout.id);
      }
    } else {
      const db = readDb();
      const idx = db.orders.findIndex((o: any) => o.id === orderForCheckout.id);
      if (idx !== -1) {
        db.orders[idx] = {
          ...db.orders[idx],
          stripeCheckoutSessionId: sessionRes.sessionId,
          updatedAt: new Date().toISOString()
        };
        writeDb(db);
      }
    }

    res.json({
      ok: true,
      sessionId: sessionRes.sessionId,
      checkoutUrl: sessionRes.checkoutUrl
    });
  });

  app.post('/api/orders/:id/approve-draft', requireAuth, requireApproved, async (req: AuthedRequest, res: Response) => {
    if (isSupabaseConfigured() && req.supabaseUserClient) {
      const { data, error } = await req.supabaseUserClient.rpc('approve_order_draft', {
        p_order_id: req.params.id
      });
      if (error || !data?.ok) {
        res.status(400).json({ error: data?.error || error?.message || 'Impossibile approvare la bozza.' });
        return;
      }
      const orders = await fetchOrdersForUserFromPostgres(req.supabaseUserClient, req.authUser);
      const updated = orders.find(o => o.id === req.params.id);
      res.json({ ok: true, order: updated });
      return;
    }

    const db = readDb();
    const idx = db.orders.findIndex((o: any) => o.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Ordine non trovato.' });
      return;
    }
    const order = db.orders[idx];
    const user = req.authUser;
    const isAdmin = user.role === 'admin';
    const isClientOwner = order.customer?.email?.toLowerCase().trim() === user.email.toLowerCase().trim();
    const isReferringPhoto =
      user.role === 'photographer' &&
      (order.photographerId === user.photographerProfileId ||
        (order.referralCode && db.photographers.some(
          (p: any) => p.id === user.photographerProfileId && p.referralCode.toUpperCase() === order.referralCode.toUpperCase()
        )));

    if (!isAdmin && !isClientOwner && !isReferringPhoto) {
      res.status(403).json({ error: 'Non sei autorizzato ad approvare la bozza per questo ordine.' });
      return;
    }
    if (order.layoutMode !== 'bottega_liber' || order.layoutStatus !== 'bozza_inviata') {
      res.status(400).json({ error: 'La bozza può essere approvata solo nello stato "Bozza inviata".' });
      return;
    }

    const nowIso = new Date().toISOString();
    const next = {
      ...order,
      layoutStatus: 'bozza_approvata',
      status: isOrderReleasedForProduction(order) ? 'in_production' : order.status,
      draftApproval: {
        approvedAt: nowIso,
        approvedByUserId: user.id,
        approvedByName: user.name
      },
      updatedAt: nowIso
    };
    db.orders[idx] = next;
    writeDb(db);
    res.json({ ok: true, order: next });
  });

  app.post('/api/orders/:id/request-modification', requireAuth, requireApproved, async (req: AuthedRequest, res: Response) => {
    const { message } = req.body || {};
    if (typeof message !== 'string' || !message.trim()) {
      res.status(400).json({ error: 'Descrivi la modifica richiesta.' });
      return;
    }

    if (isSupabaseConfigured() && req.supabaseUserClient) {
      const { data, error } = await req.supabaseUserClient.rpc('request_order_modification', {
        p_order_id: req.params.id,
        p_message: message.trim()
      });
      if (error || !data?.ok) {
        res.status(400).json({ error: data?.error || error?.message || 'Impossibile inviare la richiesta di modifica.' });
        return;
      }
      const orders = await fetchOrdersForUserFromPostgres(req.supabaseUserClient, req.authUser);
      const updated = orders.find(o => o.id === req.params.id);
      res.json({ ok: true, order: updated });
      return;
    }

    const db = readDb();
    const idx = db.orders.findIndex((o: any) => o.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Ordine non trovato.' });
      return;
    }
    const order = db.orders[idx];
    const user = req.authUser;
    const isAdmin = user.role === 'admin';
    const isClientOwner = order.customer?.email?.toLowerCase().trim() === user.email.toLowerCase().trim();
    const isReferringPhoto =
      user.role === 'photographer' &&
      (order.photographerId === user.photographerProfileId ||
        (order.referralCode && db.photographers.some(
          (p: any) => p.id === user.photographerProfileId && p.referralCode.toUpperCase() === order.referralCode.toUpperCase()
        )));

    if (!isAdmin && !isClientOwner && !isReferringPhoto) {
      res.status(403).json({ error: 'Non sei autorizzato per questo ordine.' });
      return;
    }

    const nowIso = new Date().toISOString();
    const next = {
      ...order,
      modificationRequest: {
        status: 'pending',
        message: message.trim().slice(0, 1000),
        requestedAt: nowIso,
        requestedBy: `${user.name} (${user.email})`
      },
      updatedAt: nowIso
    };
    db.orders[idx] = next;
    writeDb(db);
    res.json({ ok: true, order: next });
  });

  // =========================================================================
  // PRODUCTION & ADMIN WORKFLOW ENDPOINTS
  // =========================================================================
  app.patch('/api/production/orders/bulk-status', requireAuth, requireApproved, requireProductionOrAdmin, async (req: AuthedRequest, res: Response) => {
    const { orderIds, status } = req.body || {};
    if (!Array.isArray(orderIds) || orderIds.length === 0 || !orderIds.every((id: any) => typeof id === 'string')) {
      res.status(400).json({ error: 'Seleziona almeno un ordine valido.' });
      return;
    }
    if (typeof status !== 'string' || !VALID_ORDER_STATUSES.has(status)) {
      res.status(400).json({ error: 'Stato produzione non valido.' });
      return;
    }

    if (isSupabaseConfigured() && req.supabaseUserClient) {
      for (const orderId of orderIds) {
        await req.supabaseUserClient.rpc('update_production_order', {
          p_order_id: orderId,
          p_status: status
        });
      }
      const orders = await fetchOrdersForUserFromPostgres(req.supabaseUserClient, req.authUser);
      res.json({ ok: true, orders: orders.filter(o => orderIds.includes(o.id)) });
      return;
    }

    const db = readDb();
    const idSet = new Set(orderIds);
    const nowIso = new Date().toISOString();
    const updatedOrders: any[] = [];

    db.orders = db.orders.map((ord: any) => {
      if (!idSet.has(ord.id)) return ord;
      if (req.authUser.role === 'production_operator' && !isOrderReleasedForProduction(ord)) {
        return ord;
      }
      if (req.authUser.role === 'production_operator' && ord.modificationRequest?.status === 'pending') {
        return ord;
      }
      const { statusHistory: _removedHistory, ...rest } = ord;
      const next = {
        ...rest,
        status,
        updatedAt: nowIso
      };
      updatedOrders.push(next);
      return next;
    });

    writeDb(db);
    const responseOrders = req.authUser.role === 'production_operator'
      ? updatedOrders.map(sanitizeOrderForProduction)
      : updatedOrders;
    res.json({ ok: true, orders: responseOrders });
  });

  app.patch('/api/production/orders/:id', requireAuth, requireApproved, requireProductionOrAdmin, async (req: AuthedRequest, res: Response) => {
    const orderId = req.params.id;
    const { status, layoutStatus, dropboxUrl, priority, noteInterneText } = req.body || {};

    if (status !== undefined && (typeof status !== 'string' || !VALID_ORDER_STATUSES.has(status))) {
      res.status(400).json({ error: 'Stato produzione non valido.' });
      return;
    }
    if (layoutStatus !== undefined && (typeof layoutStatus !== 'string' || !VALID_LAYOUT_STATUSES.has(layoutStatus))) {
      res.status(400).json({ error: 'Stato impaginazione non valido.' });
      return;
    }
    if (priority !== undefined && (typeof priority !== 'string' || !VALID_PRIORITIES.has(priority))) {
      res.status(400).json({ error: 'Priorità non valida.' });
      return;
    }
    if (dropboxUrl !== undefined) {
      if (typeof dropboxUrl !== 'string') {
        res.status(400).json({ error: 'Link Dropbox non valido.' });
        return;
      }
      const trimmedUrl = dropboxUrl.trim();
      if (trimmedUrl && !isSafeHttpUrl(trimmedUrl)) {
        res.status(400).json({ error: 'Il link Dropbox deve iniziare con https:// o http://' });
        return;
      }
    }

    if (isSupabaseConfigured() && req.supabaseUserClient) {
      const { data, error } = await req.supabaseUserClient.rpc('update_production_order', {
        p_order_id: orderId,
        p_status: status ?? null,
        p_layout_status: layoutStatus ?? null,
        p_dropbox_url: dropboxUrl !== undefined ? dropboxUrl.trim() : null,
        p_priority: priority ?? null,
        p_note_text: typeof noteInterneText === 'string' && noteInterneText.trim() ? noteInterneText.trim() : null
      });
      if (error || !data?.ok) {
        res.status(400).json({ error: data?.error || error?.message || 'Aggiornamento ordine non riuscito.' });
        return;
      }
      const orders = await fetchOrdersForUserFromPostgres(req.supabaseUserClient, req.authUser);
      const updated = orders.find(o => o.id === orderId);
      res.json({ ok: true, order: updated });
      return;
    }
    const db = readDb();
    const idx = db.orders.findIndex((o: any) => o.id === orderId);
    if (idx === -1) {
      res.status(404).json({ error: 'Ordine non trovato.' });
      return;
    }

    const current = db.orders[idx];
    if (req.authUser.role === 'production_operator' && !isOrderReleasedForProduction(current)) {
      res.status(403).json({ error: 'Ordine non ancora sbloccato per la produzione.' });
      return;
    }

    const nowIso = new Date().toISOString();
    const { statusHistory: _removedHistory, ...restCurrent } = current;
    const next = { ...restCurrent, updatedAt: nowIso };

    if (status !== undefined) {
      if (typeof status !== 'string' || !VALID_ORDER_STATUSES.has(status)) {
        res.status(400).json({ error: 'Stato produzione non valido.' });
        return;
      }
      if (req.authUser.role === 'production_operator' && current.modificationRequest?.status === 'pending') {
        res.status(409).json({ error: 'Lavorazione sospesa per richiesta modifica cliente in attesa di verifica Admin.' });
        return;
      }
      next.status = status;
    }

    if (layoutStatus !== undefined) {
      if (typeof layoutStatus !== 'string' || !VALID_LAYOUT_STATUSES.has(layoutStatus)) {
        res.status(400).json({ error: 'Stato impaginazione non valido.' });
        return;
      }
      next.layoutStatus = layoutStatus;
    }

    if (priority !== undefined) {
      if (typeof priority !== 'string' || !VALID_PRIORITIES.has(priority)) {
        res.status(400).json({ error: 'Priorità non valida.' });
        return;
      }
      next.priority = priority;
    }

    if (dropboxUrl !== undefined) {
      if (typeof dropboxUrl !== 'string') {
        res.status(400).json({ error: 'Link Dropbox non valido.' });
        return;
      }
      const trimmedUrl = dropboxUrl.trim();
      if (trimmedUrl && !isSafeHttpUrl(trimmedUrl)) {
        res.status(400).json({ error: 'Il link Dropbox deve iniziare con https:// o http://' });
        return;
      }
      next.dropboxUrl = trimmedUrl || undefined;
    }

    if (typeof noteInterneText === 'string' && noteInterneText.trim()) {
      const text = noteInterneText.trim().slice(0, 1000);
      const alreadyIncluded = Array.isArray(current.noteInterne) && current.noteInterne.includes(text);
      if (!alreadyIncluded) {
        next.noteInterne = [...(current.noteInterne || []), text];
      }
    }

    db.orders[idx] = next;
    writeDb(db);
    res.json({
      ok: true,
      order: req.authUser.role === 'production_operator' ? sanitizeOrderForProduction(next) : next
    });
  });

  // =========================================================================
  // ADMIN-ONLY ENDPOINTS (POSTGRESQL RLS-ENFORCED + AUDIT LOGGED)
  // =========================================================================
  app.get('/api/admin/workspace', requireAuth, requireApproved, requireAdmin, async (req: AuthedRequest, res: Response) => {
    if (isSupabaseConfigured() && req.supabaseUserClient) {
      const workspace = await fetchAdminWorkspaceFromPostgres(req.supabaseUserClient);
      res.json(workspace);
      return;
    }
    const db = readDb();
    res.json({
      users: db.users || [],
      photographers: db.photographers || [],
      priceLists: db.priceLists || [],
      coupons: db.coupons || [],
      leads: db.leads || []
    });
  });

  app.put('/api/admin/coupons', requireAuth, requireApproved, requireAdmin, async (req: AuthedRequest, res: Response) => {
    if (!Array.isArray(req.body?.coupons)) {
      res.status(400).json({ error: 'Coupon non validi' });
      return;
    }
    if (isSupabaseConfigured() && req.supabaseUserClient) {
      for (const c of req.body.coupons) {
        await req.supabaseUserClient.from('coupons').upsert(
          {
            code: String(c.code || '').trim().toUpperCase(),
            discount_type: c.discountType === 'fixed' ? 'fixed' : 'percentage',
            value: Number(c.value || 0),
            min_order_amount: Number(c.minOrderAmount || 0),
            valid_until: c.validUntil || null,
            usage_count: Number(c.usageCount || 0),
            max_usage_limit: c.maxUsageLimit ?? null,
            status: c.status === 'active' ? 'active' : 'inactive'
          },
          { onConflict: 'code' }
        );
      }
      const ws = await fetchAdminWorkspaceFromPostgres(req.supabaseUserClient);
      res.json({ ok: true, coupons: ws.coupons });
      return;
    }
    const db = readDb();
    db.coupons = req.body.coupons;
    writeDb(db);
    res.json({ ok: true, coupons: db.coupons });
  });

  app.put('/api/admin/leads', requireAuth, requireApproved, requireAdmin, async (req: AuthedRequest, res: Response) => {
    if (!Array.isArray(req.body?.leads)) {
      res.status(400).json({ error: 'Lead non validi' });
      return;
    }
    if (isSupabaseConfigured() && req.supabaseUserClient) {
      for (const l of req.body.leads) {
        const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(l.id || '');
        const payload: any = {
          email: l.email,
          name: l.name,
          phone: l.phone || null,
          cart_status: l.cartStatus || 'active_draft',
          album_draft_preview: l.albumDraftPreview || null,
          referral_code: l.referralCode || null,
          notes: l.notes || null,
          last_active_at: l.lastActiveAt || new Date().toISOString()
        };
        if (isUuid) payload.id = l.id;
        await req.supabaseUserClient.from('leads').upsert(payload);
      }
      const ws = await fetchAdminWorkspaceFromPostgres(req.supabaseUserClient);
      res.json({ ok: true, leads: ws.leads });
      return;
    }
    const db = readDb();
    db.leads = req.body.leads;
    writeDb(db);
    res.json({ ok: true, leads: db.leads });
  });

  app.put('/api/admin/products', requireAuth, requireApproved, requireAdmin, async (req: AuthedRequest, res: Response) => {
    if (!req.body?.catalog || typeof req.body.catalog !== 'object') {
      res.status(400).json({ error: 'Catalogo non valido' });
      return;
    }
    const cleanedCatalog = {
      ...req.body.catalog,
      layoutModes: (req.body.catalog.layoutModes || []).filter(
        (l: any) => l.id === 'ready_file' || l.id === 'bottega_liber'
      )
    };
    if (isSupabaseConfigured() && req.supabaseUserClient) {
      await saveAdminCatalogToPostgres(req.supabaseUserClient, cleanedCatalog, req.authUser);
      res.json({ ok: true, catalog: cleanedCatalog });
      return;
    }
    const db = readDb();
    db.catalog = cleanedCatalog;
    appendAuditLog(
      db,
      req.authUser,
      'catalog_products',
      'Aggiornamento catalogo prodotti / prezzi base / varianti'
    );
    writeDb(db);
    res.json({ ok: true, catalog: db.catalog });
  });

  app.put('/api/admin/pricing-rules', requireAuth, requireApproved, requireAdmin, async (req: AuthedRequest, res: Response) => {
    if (!req.body?.pricingRules || typeof req.body.pricingRules !== 'object') {
      res.status(400).json({ error: 'Regole prezzi non valide' });
      return;
    }
    if (isSupabaseConfigured() && req.supabaseUserClient) {
      await saveAdminPricingRulesToPostgres(req.supabaseUserClient, req.body.pricingRules, req.authUser);
      res.json({ ok: true, pricingRules: req.body.pricingRules });
      return;
    }
    const db = readDb();
    const prev = db.pricingRules;
    db.pricingRules = req.body.pricingRules;
    appendAuditLog(
      db,
      req.authUser,
      'pricing_rules',
      `Aggiornate regole listino & priorità (Priorità a pagamento: ${db.pricingRules.priorityPricingEnabled ? 'ATTIVA' : 'DISATTIVA'})`,
      'global',
      prev ? `Priorità a pagamento: ${Boolean(prev.priorityPricingEnabled)}` : undefined,
      `Priorità a pagamento: ${Boolean(db.pricingRules.priorityPricingEnabled)}, IVA: ${db.pricingRules.taxRatePercent}%`
    );
    writeDb(db);
    res.json({ ok: true, pricingRules: db.pricingRules });
  });

  app.put('/api/admin/pricelists', requireAuth, requireApproved, requireAdmin, async (req: AuthedRequest, res: Response) => {
    if (!Array.isArray(req.body?.priceLists)) {
      res.status(400).json({ error: 'Listini non validi' });
      return;
    }
    if (isSupabaseConfigured() && req.supabaseUserClient) {
      const saved = await saveAdminPriceListsToPostgres(req.supabaseUserClient, req.body.priceLists, req.authUser);
      res.json({ ok: true, priceLists: saved });
      return;
    }
    const db = readDb();
    db.priceLists = req.body.priceLists;
    appendAuditLog(
      db,
      req.authUser,
      'price_lists',
      `Aggiornati ${db.priceLists.length} listini e sconti dedicati`
    );
    writeDb(db);
    res.json({ ok: true, priceLists: db.priceLists });
  });

  app.put('/api/admin/photographers', requireAuth, requireApproved, requireAdmin, async (req: AuthedRequest, res: Response) => {
    if (isSupabaseConfigured() && req.supabaseUserClient) {
      const photos = Array.isArray(req.body?.photographers) ? req.body.photographers : [];
      for (const p of photos) {
        const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(p.id || '');
        const payload: any = {
          nome_studio: p.nomeStudio,
          titolare: p.titolare,
          email: String(p.email || '').trim().toLowerCase(),
          telefono: p.telefono || '',
          referral_code: String(p.referralCode || '').trim().toUpperCase(),
          sconto_percentuale: Number(p.scontoPercentuale || 0),
          provvigione_percentuale: Number(p.provvigionePercentuale || 0),
          stato_approvazione: p.statoApprovazione || 'pending',
          pagamento_differito_abilitato: Boolean(p.pagamentoDifferitoAbilitato),
          notes: p.notes || null
        };
        if (isUuid) payload.id = p.id;
        await req.supabaseUserClient.from('photographers').upsert(payload, { onConflict: 'email' });
      }
      await req.supabaseUserClient.from('admin_audit_logs').insert({
        actor_user_id: req.authUser.id,
        actor_name: req.authUser.name,
        actor_email: req.authUser.email,
        entity_type: 'photographer',
        summary: `Aggiornata anagrafica fotografi (${photos.length} studi)`
      });
      const ws = await fetchAdminWorkspaceFromPostgres(req.supabaseUserClient);
      res.json({ ok: true, photographers: ws.photographers });
      return;
    }

    const db = readDb();
    if (Array.isArray(req.body?.photographers)) {
      db.photographers = req.body.photographers;
    }
    if (Array.isArray(req.body?.users)) {
      db.users = req.body.users;
    }
    appendAuditLog(
      db,
      req.authUser,
      'photographer',
      `Aggiornata anagrafica fotografi (${db.photographers.length} studi): provvigioni, sconti o stati approvazione`
    );
    writeDb(db);
    res.json({ ok: true, photographers: db.photographers });
  });

  app.put('/api/admin/clients', requireAuth, requireApproved, requireAdmin, async (req: AuthedRequest, res: Response) => {
    if (!Array.isArray(req.body?.users)) {
      res.status(400).json({ error: 'Utenti non validi' });
      return;
    }
    if (isSupabaseConfigured() && req.supabaseUserClient) {
      for (const u of req.body.users) {
        const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(u.id || '');
        if (!isUuid) continue;
        await req.supabaseUserClient
          .from('user_profiles')
          .update({
            name: u.name,
            phone: u.phone || null,
            approval_status: u.approvalStatus,
            rejection_reason: u.rejectionReason || null,
            legacy_price_list_code: u.priceList || 'standard_public',
            manual_discount_type: u.manualDiscountType || 'percentage',
            manual_discount_value: Number(u.manualDiscountValue ?? u.assignedDiscountPercent ?? 0),
            notes: u.notes || null
          })
          .eq('id', u.id);
      }
      await req.supabaseUserClient.from('admin_audit_logs').insert({
        actor_user_id: req.authUser.id,
        actor_name: req.authUser.name,
        actor_email: req.authUser.email,
        entity_type: 'client',
        summary: `Aggiornati account clienti, sconti manuali e listini`
      });
      const ws = await fetchAdminWorkspaceFromPostgres(req.supabaseUserClient);
      res.json({ ok: true, users: ws.users });
      return;
    }

    const db = readDb();
    db.users = req.body.users;
    appendAuditLog(
      db,
      req.authUser,
      'client',
      `Aggiornati account clienti, sconti manuali e listini (${db.users.length} utenti)`
    );
    writeDb(db);
    res.json({ ok: true, users: db.users });
  });

  app.put('/api/admin/orders', requireAuth, requireApproved, requireAdmin, (req: AuthedRequest, res: Response) => {
    if (!Array.isArray(req.body?.orders)) {
      res.status(400).json({ error: 'Ordini non validi' });
      return;
    }
    const db = readDb();
    db.orders = req.body.orders.map((o: any) => {
      if (!o || typeof o !== 'object') return o;
      const { statusHistory: _removedHistory, ...clean } = o;
      return clean;
    });
    writeDb(db);
    res.json({ ok: true, orders: db.orders });
  });

  app.post('/api/admin/orders/:id/confirm-payment', requireAuth, requireApproved, requireAdmin, async (req: AuthedRequest, res: Response) => {
    const paymentStatus = req.body?.paymentStatus === 'deferred_approved' ? 'deferred_approved' : 'paid';
    if (isSupabaseConfigured() && req.supabaseUserClient) {
      const { data: curr } = await req.supabaseUserClient
        .from('orders')
        .select('*')
        .eq('id', req.params.id)
        .maybeSingle();
      if (!curr) {
        res.status(404).json({ error: 'Ordine non trovato.' });
        return;
      }
      const nextStatus =
        curr.status === 'awaiting_payment'
          ? curr.layout_mode === 'bottega_liber'
            ? 'to_layout'
            : 'awaiting_files'
          : curr.status;
      await req.supabaseUserClient
        .from('orders')
        .update({
          payment_status: paymentStatus,
          status: nextStatus,
          paid_at: paymentStatus === 'paid' ? new Date().toISOString() : curr.paid_at
        })
        .eq('id', req.params.id);
      const orders = await fetchOrdersForUserFromPostgres(req.supabaseUserClient, req.authUser);
      res.json({ ok: true, order: orders.find(o => o.id === req.params.id) });
      return;
    }

    const db = readDb();
    const idx = db.orders.findIndex((o: any) => o.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Ordine non trovato.' });
      return;
    }
    const order = db.orders[idx];
    const next = {
      ...order,
      paymentStatus,
      status: order.status === 'awaiting_payment'
        ? (order.layoutMode === 'bottega_liber' ? 'to_layout' : 'awaiting_files')
        : order.status,
      updatedAt: new Date().toISOString()
    };
    db.orders[idx] = next;
    writeDb(db);
    res.json({ ok: true, order: next });
  });

  app.post('/api/admin/orders/:id/release-production', requireAuth, requireApproved, requireAdmin, async (req: AuthedRequest, res: Response) => {
    if (isSupabaseConfigured() && req.supabaseUserClient) {
      const { data: curr } = await req.supabaseUserClient
        .from('orders')
        .select('*')
        .eq('id', req.params.id)
        .maybeSingle();
      if (!curr) {
        res.status(404).json({ error: 'Ordine non trovato.' });
        return;
      }
      if (curr.payment_status !== 'paid' && curr.payment_status !== 'deferred_approved') {
        res.status(400).json({ error: 'Conferma prima il pagamento prima di sbloccare l’ordine per la produzione.' });
        return;
      }
      const nextStatus =
        curr.layout_mode === 'bottega_liber'
          ? curr.layout_status === 'bozza_approvata'
            ? 'in_production'
            : 'to_layout'
          : ['draft', 'awaiting_files', 'awaiting_payment'].includes(curr.status)
          ? 'in_production'
          : curr.status;
      await req.supabaseUserClient
        .from('orders')
        .update({
          approved_for_production: true,
          approved_for_production_at: new Date().toISOString(),
          approved_for_production_by: req.authUser.id,
          status: nextStatus
        })
        .eq('id', req.params.id);
      const orders = await fetchOrdersForUserFromPostgres(req.supabaseUserClient, req.authUser);
      res.json({ ok: true, order: orders.find(o => o.id === req.params.id) });
      return;
    }

    const db = readDb();
    const idx = db.orders.findIndex((o: any) => o.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Ordine non trovato.' });
      return;
    }
    const order = db.orders[idx];
    if (order.paymentStatus !== 'paid' && order.paymentStatus !== 'deferred_approved') {
      res.status(400).json({ error: 'Conferma prima il pagamento prima di sbloccare l’ordine per la produzione.' });
      return;
    }
    const nowIso = new Date().toISOString();
    const next = {
      ...order,
      approvedForProduction: true,
      approvedForProductionAt: nowIso,
      approvedForProductionBy: req.authUser.name,
      status: order.layoutMode === 'bottega_liber'
        ? (order.layoutStatus === 'bozza_approvata' ? 'in_production' : 'to_layout')
        : (['draft', 'awaiting_files', 'awaiting_payment'].includes(order.status) ? 'in_production' : order.status),
      updatedAt: nowIso
    };
    db.orders[idx] = next;
    writeDb(db);
    res.json({ ok: true, order: next });
  });

  app.patch('/api/admin/orders/:id/priority', requireAuth, requireApproved, requireAdmin, async (req: AuthedRequest, res: Response) => {
    const { priority } = req.body || {};
    if (!VALID_PRIORITIES.has(priority)) {
      res.status(400).json({ error: 'Priorità non valida.' });
      return;
    }
    if (isSupabaseConfigured() && req.supabaseUserClient) {
      const { data: curr } = await req.supabaseUserClient
        .from('orders')
        .select('id, order_number, priority')
        .eq('id', req.params.id)
        .maybeSingle();
      if (!curr) {
        res.status(404).json({ error: 'Ordine non trovato.' });
        return;
      }
      await req.supabaseUserClient.from('orders').update({ priority }).eq('id', req.params.id);
      await req.supabaseUserClient.from('admin_audit_logs').insert({
        actor_user_id: req.authUser.id,
        actor_name: req.authUser.name,
        actor_email: req.authUser.email,
        entity_type: 'order_priority',
        entity_id: curr.id,
        summary: `Priorità ordine ${curr.order_number} cambiata da ${curr.priority} a ${priority}`,
        before_summary: curr.priority,
        after_summary: priority
      });
      const orders = await fetchOrdersForUserFromPostgres(req.supabaseUserClient, req.authUser);
      res.json({ ok: true, order: orders.find(o => o.id === req.params.id) });
      return;
    }

    const db = readDb();
    const idx = db.orders.findIndex((o: any) => o.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Ordine non trovato.' });
      return;
    }
    const prevPrio = db.orders[idx].priority || 'normal';
    const next = {
      ...db.orders[idx],
      priority,
      updatedAt: new Date().toISOString()
    };
    db.orders[idx] = next;
    appendAuditLog(
      db,
      req.authUser,
      'order_priority',
      `Priorità ordine ${next.orderNumber} cambiata da ${prevPrio} a ${priority}`,
      next.id,
      prevPrio,
      priority
    );
    writeDb(db);
    res.json({ ok: true, order: next });
  });

  app.post('/api/admin/orders/:id/resolve-modification', requireAuth, requireApproved, requireAdmin, async (req: AuthedRequest, res: Response) => {
    if (isSupabaseConfigured() && req.supabaseUserClient) {
      const { data: curr } = await req.supabaseUserClient
        .from('orders')
        .select('id, modification_request')
        .eq('id', req.params.id)
        .maybeSingle();
      if (!curr) {
        res.status(404).json({ error: 'Ordine non trovato.' });
        return;
      }
      const nextMod = {
        ...(curr.modification_request || { message: '', requestedAt: '', requestedBy: '' }),
        status: 'resolved',
        resolvedAt: new Date().toISOString(),
        resolvedBy: req.authUser.name
      };
      await req.supabaseUserClient
        .from('orders')
        .update({ modification_request: nextMod })
        .eq('id', req.params.id);
      const orders = await fetchOrdersForUserFromPostgres(req.supabaseUserClient, req.authUser);
      res.json({ ok: true, order: orders.find(o => o.id === req.params.id) });
      return;
    }

    const db = readDb();
    const idx = db.orders.findIndex((o: any) => o.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Ordine non trovato.' });
      return;
    }
    const current = db.orders[idx];
    const nowIso = new Date().toISOString();
    const next = {
      ...current,
      modificationRequest: {
        ...(current.modificationRequest || { message: '', requestedAt: '', requestedBy: '' }),
        status: 'resolved',
        resolvedAt: nowIso,
        resolvedBy: req.authUser.name
      },
      updatedAt: nowIso
    };
    db.orders[idx] = next;
    writeDb(db);
    res.json({ ok: true, order: next });
  });

  app.post('/api/admin/orders/:id/notify', requireAuth, requireApproved, requireAdmin, async (req: AuthedRequest, res: Response) => {
    const { templateKey } = req.body || {};
    if (templateKey !== 'draft_ready' && templateKey !== 'order_shipped' && templateKey !== 'order_confirmation') {
      res.status(400).json({ error: 'Template email non valido.' });
      return;
    }

    if (isSupabaseConfigured() && req.supabaseUserClient) {
      const ordersBefore = await fetchOrdersForUserFromPostgres(req.supabaseUserClient, req.authUser);
      const order = ordersBefore.find(o => o.id === req.params.id);
      if (!order) {
        res.status(404).json({ error: 'Ordine non trovato.' });
        return;
      }
      const patch: any = {};
      if (templateKey === 'draft_ready') {
        patch.layout_status = 'bozza_inviata';
        patch.status = 'in_layout';
      } else if (templateKey === 'order_shipped') {
        patch.status = 'shipped';
      }
      if (Object.keys(patch).length > 0) {
        await req.supabaseUserClient.from('orders').update(patch).eq('id', req.params.id);
      }
      const pgEmailSettings = await fetchEmailSettingsFromPostgres(req.supabaseUserClient);
      const db = readDb();
      if (pgEmailSettings) db.emailSettings = pgEmailSettings;
      const updatedOrders = await fetchOrdersForUserFromPostgres(req.supabaseUserClient, req.authUser);
      const updated = updatedOrders.find(o => o.id === req.params.id) || order;
      const log = await sendAutomatedEmail(db, {
        templateKey,
        to: updated.customer?.email || '',
        order: updated
      });
      if (log) {
        await req.supabaseUserClient.from('email_logs').insert({
          order_id: updated.id,
          order_number: updated.orderNumber,
          recipient: log.to,
          template_key: log.templateKey,
          subject: log.subject,
          has_pdf_attachment: log.hasPdfAttachment,
          status: log.status,
          provider: log.provider,
          detail: log.detail || null
        });
      }
      res.json({ ok: true, order: updated, emailLog: log });
      return;
    }

    const db = readDb();
    const idx = db.orders.findIndex((o: any) => o.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Ordine non trovato.' });
      return;
    }
    const order = db.orders[idx];
    const nowIso = new Date().toISOString();
    const next = { ...order, updatedAt: nowIso };
    if (templateKey === 'draft_ready') {
      next.layoutStatus = 'bozza_inviata';
      next.status = 'in_layout';
    } else if (templateKey === 'order_shipped') {
      next.status = 'shipped';
    }
    db.orders[idx] = next;
    const log = await sendAutomatedEmail(db, {
      templateKey,
      to: order.customer?.email || '',
      order: next
    });
    writeDb(db);
    res.json({ ok: true, order: next, emailLog: log });
  });

  app.get('/api/admin/orders/export-csv', requireAuth, requireApproved, requireAdmin, async (req: AuthedRequest, res: Response) => {
    const ordersList =
      isSupabaseConfigured() && req.supabaseUserClient
        ? await fetchOrdersForUserFromPostgres(req.supabaseUserClient, req.authUser)
        : readDb().orders || [];
    const esc = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const headers = [
      'Numero Ordine',
      'Data Ordine',
      'Stato',
      'Priorita',
      'Supplemento Priorita EUR',
      'Sbloccato Produzione',
      'Stato Pagamento',
      'Metodo Pagamento',
      'Cliente',
      'Email',
      'Telefono',
      'Citta',
      'Provincia',
      'Evento',
      'Data Evento',
      'Album Formato',
      'Modello Cover',
      'Carta',
      'Pagine',
      'Impaginazione',
      'Stato Impaginazione',
      'Approvazione Bozza Data',
      'Approvato Da',
      'Mini Album',
      'Packaging Count',
      'Gruppi Foto Singole',
      'Indicazioni Stampa Foto Singole',
      'Fotografo Referral',
      'Subtotale EUR',
      'Sconto EUR',
      'IVA EUR',
      'Totale EUR',
      'Provvigione EUR',
      'Modifica Richiesta'
    ];
    const rows = ordersList.map((o: any) => [
      o.orderNumber,
      o.createdAt,
      o.status,
      o.priority || 'normal',
      Number(o.prioritySurchargeAmount || 0).toFixed(2),
      o.approvedForProduction ? 'SI' : 'NO',
      o.paymentStatus,
      o.paymentMethod,
      o.customer?.nomeCliente,
      o.customer?.email,
      o.customer?.telefono,
      o.customer?.citta,
      o.customer?.provincia,
      o.customer?.nomeEvento,
      o.customer?.dataEvento,
      o.album?.formato,
      o.album?.modello,
      o.album?.tipologiaCarta,
      o.album?.numeroInterni,
      o.layoutMode,
      o.layoutStatus || '',
      o.draftApproval?.approvedAt || '',
      o.draftApproval?.approvedByName || '',
      o.miniAlbum?.enabled ? `${o.miniAlbum.quantity}x ${o.miniAlbum.formato}` : 'NO',
      (o.packagings || []).length,
      (o.photoGroups || []).length,
      (o.photoGroups || [])
        .map((g: any, idx: number) => `G${idx + 1} (${g.formato} ${g.carta}): ${g.indicazioni || 'Nessuna'}`)
        .join(' | '),
      o.photographerStudioName || o.referralCode || '',
      Number(o.subtotal || 0).toFixed(2),
      Number(o.discountAmount || 0).toFixed(2),
      Number(o.taxAmount || 0).toFixed(2),
      Number(o.totalAmount || 0).toFixed(2),
      Number(o.manualCommissionAmount || 0).toFixed(2),
      o.modificationRequest?.status === 'pending' ? `IN ATTESA: ${o.modificationRequest.message}` : (o.modificationRequest?.status || 'none')
    ]);
    const csv = '\uFEFF' + [headers, ...rows].map(r => r.map(esc).join(',')).join('\r\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="BottegaLiber-Ordini-${new Date().toISOString().slice(0, 10)}.csv"`);
    res.send(csv);
  });

  app.get('/api/admin/audit-logs', requireAuth, requireApproved, requireAdmin, async (req: AuthedRequest, res: Response) => {
    if (isSupabaseConfigured() && req.supabaseUserClient) {
      const logs = await fetchAuditLogsFromPostgres(req.supabaseUserClient);
      res.json({ logs });
      return;
    }
    const db = readDb();
    res.json({ logs: db.adminAuditLogs || [] });
  });

  app.get('/api/admin/email-settings', requireAuth, requireApproved, requireAdmin, async (req: AuthedRequest, res: Response) => {
    const db = readDb();
    const pgSettings =
      isSupabaseConfigured() && req.supabaseUserClient
        ? await fetchEmailSettingsFromPostgres(req.supabaseUserClient)
        : null;
    const activeSettings = pgSettings || db.emailSettings;
    res.json({
      emailSettings: {
        ...activeSettings,
        apiKeyConfigured: Boolean(process.env.EMAIL_API_KEY)
      },
      dropboxConfigured: isDropboxConfigured()
    });
  });

  app.put('/api/admin/email-settings', requireAuth, requireApproved, requireAdmin, async (req: AuthedRequest, res: Response) => {
    const incoming = req.body?.emailSettings;
    if (!incoming || typeof incoming !== 'object') {
      res.status(400).json({ error: 'Impostazioni email non valide.' });
      return;
    }
    const db = readDb();
    const merged = {
      ...db.emailSettings,
      provider: incoming.provider || db.emailSettings.provider,
      fromEmail: incoming.fromEmail || db.emailSettings.fromEmail,
      fromName: incoming.fromName || db.emailSettings.fromName,
      templates: {
        ...db.emailSettings.templates,
        ...(incoming.templates || {})
      }
    };
    if (isSupabaseConfigured() && req.supabaseUserClient) {
      await req.supabaseUserClient.from('email_settings').upsert({
        id: 1,
        provider: merged.provider,
        from_email: merged.fromEmail,
        from_name: merged.fromName,
        templates: merged.templates
      });
      await req.supabaseUserClient.from('admin_audit_logs').insert({
        actor_user_id: req.authUser.id,
        actor_name: req.authUser.name,
        actor_email: req.authUser.email,
        entity_type: 'email_settings',
        summary: 'Aggiornati template email automatiche e configurazione provider'
      });
      res.json({
        ok: true,
        emailSettings: {
          ...merged,
          apiKeyConfigured: Boolean(process.env.EMAIL_API_KEY)
        }
      });
      return;
    }

    db.emailSettings = merged;
    appendAuditLog(db, req.authUser, 'email_settings', 'Aggiornati template email automatiche e configurazione provider');
    writeDb(db);
    res.json({
      ok: true,
      emailSettings: {
        ...db.emailSettings,
        apiKeyConfigured: Boolean(process.env.EMAIL_API_KEY)
      }
    });
  });

  app.get('/api/admin/email-logs', requireAuth, requireApproved, requireAdmin, async (req: AuthedRequest, res: Response) => {
    if (isSupabaseConfigured() && req.supabaseUserClient) {
      const logs = await fetchEmailLogsFromPostgres(req.supabaseUserClient);
      res.json({ logs });
      return;
    }
    const db = readDb();
    res.json({ logs: db.emailLogs || [] });
  });

  app.get('/api/admin/backups', requireAuth, requireApproved, requireAdmin, (_req: AuthedRequest, res: Response) => {
    const db = readDb();
    res.json({ backups: db.backups || [] });
  });

  app.post('/api/admin/backups/run', requireAuth, requireApproved, requireAdmin, async (_req: AuthedRequest, res: Response) => {
    try {
      const record = await createZipBackup('manual_zip');
      res.status(201).json({ ok: true, backup: record });
    } catch (e: any) {
      res.status(500).json({ error: String(e?.message || e) });
    }
  });

  app.get('/api/admin/system-settings', requireAuth, requireApproved, requireAdmin, async (req: AuthedRequest, res: Response) => {
    let settings: any = {
      taxRatePercent: 22,
      deferredPhotographerEnabled: true,
      unpaidOrderExpiryDays: 7,
      unpaidFilesRetentionPolicy: 'archive_then_delete_after_30d'
    };

    if (isSupabaseConfigured() && req.supabaseUserClient) {
      const { data: row } = await req.supabaseUserClient
        .from('pricing_rules')
        .select('tax_rate_percent, deferred_photographer_enabled, unpaid_order_expiry_days, unpaid_files_retention_policy')
        .eq('id', 1)
        .maybeSingle();
      if (row) {
        settings = {
          taxRatePercent: Number(row.tax_rate_percent ?? 22),
          deferredPhotographerEnabled: Boolean(row.deferred_photographer_enabled ?? true),
          unpaidOrderExpiryDays: Number(row.unpaid_order_expiry_days ?? 7),
          unpaidFilesRetentionPolicy:
            row.unpaid_files_retention_policy === 'delete_immediately_on_cancel'
              ? 'delete_immediately_on_cancel'
              : 'archive_then_delete_after_30d'
        };
      }
    } else {
      const db = readDb();
      if (db.pricingRules) {
        settings = {
          taxRatePercent: Number(db.pricingRules.taxRatePercent ?? 22),
          deferredPhotographerEnabled: Boolean(db.pricingRules.deferredPhotographerEnabled ?? true),
          unpaidOrderExpiryDays: Number(db.pricingRules.unpaidOrderExpiryDays ?? 7),
          unpaidFilesRetentionPolicy:
            db.pricingRules.unpaidFilesRetentionPolicy === 'delete_immediately_on_cancel'
              ? 'delete_immediately_on_cancel'
              : 'archive_then_delete_after_30d'
        };
      }
    }

    res.json({
      settings,
      integrations: {
        stripeConfigured: isStripeConfigured(),
        stripeWebhookConfigured: isStripeWebhookConfigured(),
        stripeTestMode: isStripeTestMode(),
        dropboxConfigured: isDropboxConfigured(),
        emailConfigured: Boolean(process.env.EMAIL_API_KEY),
        supabaseConfigured: isSupabaseConfigured()
      }
    });
  });

  app.put('/api/admin/system-settings', requireAuth, requireApproved, requireAdmin, async (req: AuthedRequest, res: Response) => {
    const body = req.body || {};
    const taxRatePercent = Math.max(0, Math.min(100, Number(body.taxRatePercent ?? 22)));
    const deferredPhotographerEnabled = Boolean(body.deferredPhotographerEnabled ?? true);
    const unpaidOrderExpiryDays = Math.max(1, Math.min(90, Math.round(Number(body.unpaidOrderExpiryDays ?? 7))));
    const unpaidFilesRetentionPolicy =
      body.unpaidFilesRetentionPolicy === 'delete_immediately_on_cancel'
        ? 'delete_immediately_on_cancel'
        : 'archive_then_delete_after_30d';

    if (!Number.isFinite(taxRatePercent) || !Number.isFinite(unpaidOrderExpiryDays)) {
      res.status(400).json({ error: 'Parametri numerici non validi.' });
      return;
    }

    const updatedSettings = {
      taxRatePercent,
      deferredPhotographerEnabled,
      unpaidOrderExpiryDays,
      unpaidFilesRetentionPolicy
    };

    if (isSupabaseConfigured() && req.supabaseUserClient) {
      await req.supabaseUserClient.from('pricing_rules').upsert({
        id: 1,
        tax_rate_percent: taxRatePercent,
        deferred_photographer_enabled: deferredPhotographerEnabled,
        unpaid_order_expiry_days: unpaidOrderExpiryDays,
        unpaid_files_retention_policy: unpaidFilesRetentionPolicy
      });
      await req.supabaseUserClient.from('admin_audit_logs').insert({
        actor_user_id: req.authUser.id,
        actor_name: req.authUser.name,
        actor_email: req.authUser.email,
        entity_type: 'pricing_rules',
        entity_id: 'system_settings',
        summary: `Aggiornate impostazioni sistema: IVA ${taxRatePercent}%, scadenza ordini non pagati ${unpaidOrderExpiryDays} giorni (${unpaidFilesRetentionPolicy}), differito ${deferredPhotographerEnabled ? 'ATTIVO' : 'DISATTIVO'}`
      });
    } else {
      const db = readDb();
      db.pricingRules = {
        ...(db.pricingRules || {}),
        taxRatePercent,
        deferredPhotographerEnabled,
        unpaidOrderExpiryDays,
        unpaidFilesRetentionPolicy
      };
      appendAuditLog(
        db,
        req.authUser,
        'pricing_rules',
        `Aggiornate impostazioni sistema: IVA ${taxRatePercent}%, scadenza ordini non pagati ${unpaidOrderExpiryDays} giorni (${unpaidFilesRetentionPolicy})`,
        'system_settings'
      );
      writeDb(db);
    }

    res.json({ ok: true, settings: updatedSettings });
  });

  app.post('/api/admin/orders/expire-unpaid', requireAuth, requireApproved, requireAdmin, async (_req: AuthedRequest, res: Response) => {
    const result = await runUnpaidOrderExpirationJob();
    res.json({ ok: true, ...result });
  });

  app.get('/api/admin/backups/:id/download', requireAuth, requireApproved, requireAdmin, (req: AuthedRequest, res: Response) => {
    const db = readDb();
    const bkp = (db.backups || []).find((b: any) => b.id === req.params.id);
    if (!bkp) {
      res.status(404).json({ error: 'Backup non trovato.' });
      return;
    }
    const filePath = resolveSafeChild(BACKUPS_DIR, bkp.fileName);
    if (!filePath || !fs.existsSync(filePath)) {
      res.status(404).json({ error: 'Archivio ZIP non presente su disco.' });
      return;
    }
    res.download(filePath, bkp.fileName);
  });

  const httpServer = http.createServer(app);
  let viteServer: { middlewares: any; close: () => Promise<void> } | null = null;

  // Vite Dev Middleware or Static Prod Serving
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const disableHmr = process.env.DISABLE_HMR === 'true';
    viteServer = await createViteServer({
      server: {
        middlewareMode: true,
        // Vite 8: explicitly disable or bind server.ws to httpServer so port 24678 is never opened
        hmr: disableHmr ? false : { server: httpServer },
        ws: disableHmr ? false : { server: httpServer }
      },
      appType: 'spa'
    });
    app.use(viteServer.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  let shuttingDown = false;
  const shutdown = async (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    clearInterval(backupTimer);
    clearInterval(cleanupTimer);
    clearInterval(expiryTimer);
    try {
      if (viteServer) {
        await viteServer.close();
      }
    } catch {
      // ignore Vite close errors on exit
    }
    httpServer.close(() => {
      console.log(`Bottega Liber server closed cleanly (${signal}).`);
      process.exit(0);
    });
    const forceTimer = setTimeout(() => process.exit(0), 1500);
    forceTimer.unref?.();
  };

  process.once('SIGINT', () => {
    void shutdown('SIGINT');
  });
  process.once('SIGTERM', () => {
    void shutdown('SIGTERM');
  });

  const listenWithRetry = (attempt = 0) => {
    const onError = (err: NodeJS.ErrnoException) => {
      httpServer.removeListener('error', onError);
      if (err.code === 'EADDRINUSE' && attempt < 4 && !shuttingDown) {
        const delayMs = 500 * (attempt + 1);
        console.warn(`Port ${PORT} busy (EADDRINUSE), retrying in ${delayMs}ms (attempt ${attempt + 1}/4)...`);
        setTimeout(() => listenWithRetry(attempt + 1), delayMs);
        return;
      }
      console.error('Bottega Liber HTTP server error:', err);
      process.exit(1);
    };

    httpServer.once('error', onError);
    httpServer.listen(PORT, '0.0.0.0', () => {
      httpServer.removeListener('error', onError);
      console.log(`Bottega Liber server listening on http://0.0.0.0:${PORT}`);
    });
  };

  listenWithRetry();
}

startServer().catch(err => {
  console.error('Failed to start Bottega Liber server:', err);
  process.exit(1);
});
