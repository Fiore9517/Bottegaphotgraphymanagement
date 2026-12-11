export type UserRole = 'private_client' | 'photographer' | 'wedding_planner' | 'production_operator' | 'admin';

export type LayoutMode = 'ready_file' | 'bottega_liber';

export type OrderStatus =
  | 'draft'
  | 'awaiting_files'
  | 'awaiting_payment'
  | 'to_layout'
  | 'in_layout'
  | 'in_production'
  | 'ready'
  | 'shipped'
  | 'completed'
  | 'cancelled';

export type OrderPriority = 'normal' | 'high' | 'urgent';

export type LayoutWorkStatus = 'file_pronto' | 'da_impaginare' | 'bozza_inviata' | 'bozza_approvata';

export type PaymentMethod = 'stripe' | 'paypal' | 'bank_transfer' | 'deferred_photographer';
export type PaymentStatus =
  | 'pending'
  | 'awaiting_payment'
  | 'paid'
  | 'failed'
  | 'deferred_pending'
  | 'deferred_approved'
  | 'refunded';

export type AlbumFormatOrientation = 'quadrato' | 'verticale' | 'orizzontale';

export interface AlbumFormat {
  id: string;
  label: string;
  orientation: AlbumFormatOrientation;
  widthMm: number;
  heightMm: number;
  minDpi: number;
  basePrice: number;
  photographerPrice: number;
  active?: boolean;
  notes?: string;
  imageUrl?: string;
  compatibilityNotes?: string;
}

export type BlockType = 'Traditional' | 'Photobook';
export type PaperType = string;

export interface BlockTypeItem {
  id: BlockType;
  label: string;
  description: string;
  priceDelta: number;
  active: boolean;
}

export interface PaperTypeItem {
  id: string;
  label: string;
  description: string;
  priceDelta: number;
  photographerPriceDelta?: number;
  active: boolean;
  notes?: string;
  imageUrl?: string;
}

export interface ModelDefinition {
  id: string;
  name: string;
  description: string;
  basePriceDelta?: number;
  allowedMaterials: string[];
  allowedCustomizations: string[];
  active?: boolean;
  notes?: string;
  imageUrl?: string;
}

export interface MaterialColorVariant {
  name: string;
  hex?: string;
  active: boolean;
}

export interface MaterialDefinition {
  id: string;
  name: string;
  scope: 'album' | 'packaging' | 'both';
  priceDelta: number;
  colors: MaterialColorVariant[];
  active: boolean;
  notes?: string;
  imageUrl?: string;
}

export interface CustomizationDefinition {
  id: string;
  name: string;
  description?: string;
  priceDelta: number;
  photographerPriceDelta?: number;
  requiresText: boolean;
  requiresLogo?: boolean;
  active: boolean;
  notes?: string;
}

export interface PackagingCatalogItem {
  id: string;
  modello: string;
  description: string;
  basePrice: number;
  photographerPrice: number;
  allowedMaterials: string[];
  active: boolean;
  notes?: string;
  imageUrl?: string;
}

export interface SinglePhotoFormatItem {
  id: string;
  label: string;
  unitPrice: number;
  photographerPrice: number;
  minWidthPx: number;
  minHeightPx: number;
  active: boolean;
  notes?: string;
}

export interface LayoutModeCatalogItem {
  id: LayoutMode;
  title: string;
  subtitle: string;
  description: string;
  fee: number;
  photographerFee: number;
  active: boolean;
}

export type ExtraProductCategory =
  | 'album'
  | 'mini_album'
  | 'cover'
  | 'box'
  | 'packaging'
  | 'foto_singole'
  | 'personalizzazioni'
  | 'extra';

export interface CatalogExtraProduct {
  id: string;
  name: string;
  category: ExtraProductCategory;
  description: string;
  basePrice: number;
  photographerPrice: number;
  variants: string[];
  imageUrl?: string;
  notes?: string;
  compatibilityRules?: string;
  active: boolean;
}

export interface DynamicCatalogConfig {
  formats: AlbumFormat[];
  blockTypes: BlockTypeItem[];
  papers: PaperTypeItem[];
  models: ModelDefinition[];
  materials: MaterialDefinition[];
  customizations: CustomizationDefinition[];
  packagingCatalog: PackagingCatalogItem[];
  singlePhotoFormats: SinglePhotoFormatItem[];
  layoutModes: LayoutModeCatalogItem[];
  extras: CatalogExtraProduct[];
}

export interface QuantityTierRule {
  id: string;
  label: string;
  minQuantity: number;
  discountPercent: number;
  appliesTo: 'mini_album' | 'single_photos' | 'total_items';
  active: boolean;
}

export interface PricingSurchargeRule {
  id: string;
  name: string;
  type: 'percentage' | 'fixed';
  amount: number;
  appliesTo: 'all' | 'private_client' | 'photographer';
  active: boolean;
}

export interface PriorityPricingRule {
  type: 'fixed' | 'percentage';
  amount: number;
  byRole?: Partial<Record<'private_client' | 'photographer' | 'affiliated_client', number>>;
}

export interface PricingRulesConfig {
  includedPages: number;
  extraPagePricePublic: number;
  extraPagePricePhotographer: number;
  miniAlbumBasePricePublic: number;
  miniAlbumBasePricePhotographer: number;
  miniAlbumPaperDeltaMultiplier: number;
  taxRatePercent: number;
  quantityTiers: QuantityTierRule[];
  surcharges: PricingSurchargeRule[];
  priorityPricingEnabled: boolean;
  prioritySurcharges: Record<OrderPriority, PriorityPricingRule>;
  deferredPhotographerEnabled?: boolean;
  unpaidOrderExpiryDays?: number;
  unpaidFilesRetentionPolicy?: 'delete_immediately_on_cancel' | 'archive_then_delete_after_30d';
}

export interface PackagingItem {
  id: string;
  modello: string;
  materiale: string;
  colore: string;
  quantity: number;
  info: string;
  pricePerUnit: number;
}

export interface SinglePhotoFile {
  id: string;
  name: string;
  sizeBytes: number;
  dataUrl?: string;
  widthPx?: number;
  heightPx?: number;
  dpiCalculated?: number;
  qualityWarning?: boolean;
  uploadId?: string;
  expectedBytes?: number;
  uploadedBytes?: number;
  integrityStatus?: 'pending' | 'uploading' | 'verified' | 'failed';
  dropboxPath?: string;
  dropboxUrl?: string;
  localPath?: string;
  mimeType?: string;
  extension?: string;
}

export interface UploadRegistryEntry {
  uploadId: string;
  scope: 'album' | 'photo_group';
  groupId?: string;
  fileName: string;
  expectedBytes: number;
  receivedBytes: number;
  integrityStatus: 'pending' | 'uploading' | 'verified' | 'failed';
  dropboxPath?: string;
  dropboxUrl?: string;
  dropboxStatus?: 'synced' | 'local_staging' | 'error';
  localPath?: string;
  uploadedAt: string;
}

export interface SinglePhotoGroup {
  id: string;
  label: string;
  formato: string;
  carta: PaperType;
  quantity: number;
  packagingModello: string;
  packagingMateriale: string;
  packagingColore: string;
  packagingQuantity: number;
  indicazioni: string;
  files: SinglePhotoFile[];
  unitPrice: number;
  totalPrice: number;
}

export interface MiniAlbumConfig {
  enabled: boolean;
  quantity: number;
  formato: string;
  tipologiaBlocco: BlockType;
  tipologiaCarta: PaperType;
  numeroInterni: number;
  informazioniAggiuntive: string;
  abbinatoCover: boolean;
  modello: string;
  materiale: string;
  colore: string;
  personalizzazioneCover: string;
  fontSelect: string;
  indicazioniPersonalizzazione: string;
  pricePerUnit: number;
}

export interface AlbumConfig {
  formato: string;
  tipologiaBlocco: BlockType;
  tipologiaCarta: PaperType;
  numeroInterni: number;
  personalizzazioneFodera: string;
  modello: string;
  materiale: string;
  colore: string;
  personalizzazioneCover: string;
  simboloPersonalizzazione?: string;
  colorePersonalizzazione?: string;
  fontSelect: string;
  indicazioniPersonalizzazione: string;
  printFiles: SinglePhotoFile[];
}

export interface CustomerData {
  nomeCliente: string;
  email: string;
  telefono: string;
  indirizzo: string;
  citta: string;
  cap: string;
  provincia: string;
  codiceFiscale: string;
  partitaIva?: string;
  codiceSdi?: string;
  pec?: string;
  richiestaFattura: boolean;
  nomeEvento: string;
  dataEvento: string;
  noteSpedizione?: string;
}

export interface PhotographerProfile {
  id: string;
  nomeStudio: string;
  titolare: string;
  email: string;
  telefono: string;
  referralCode: string;
  scontoPercentuale: number;
  provvigionePercentuale: number;
  statoApprovazione: 'approved' | 'pending' | 'rejected' | 'suspended';
  pagamentoDifferitoAbilitato: boolean;
  assignedPriceListId?: string;
  notes?: string;
}

export type ClientPriceList = 'standard_public' | 'affiliated_client' | 'photographer_b2b' | string;

export interface UserAccount {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  phone?: string;
  photographerProfileId?: string;
  affiliatedPhotographerCode?: string;
  affiliatedPhotographerStudio?: string;
  priceList: ClientPriceList;
  approvalStatus: 'approved' | 'pending' | 'rejected' | 'suspended';
  rejectionReason?: string;
  assignedDiscountPercent?: number;
  manualDiscountType?: 'percentage' | 'fixed';
  manualDiscountValue?: number;
  assignedPriceListId?: string;
  approvalDate?: string;
  createdAt: string;
  notes?: string;
  shippingAddress?: {
    indirizzo: string;
    citta: string;
    cap: string;
    provincia: string;
    codiceFiscale: string;
    partitaIva?: string;
    codiceSdi?: string;
  };
}

export interface OrderExtraSelection {
  id: string;
  name: string;
  quantity: number;
  unitPrice: number;
}

export interface DraftApprovalInfo {
  approvedAt: string;
  approvedByUserId: string;
  approvedByName: string;
}

export interface ModificationRequestInfo {
  status: 'none' | 'pending' | 'resolved';
  message: string;
  requestedAt: string;
  requestedBy: string;
  resolvedAt?: string;
  resolvedBy?: string;
}

export interface OrderRecord {
  id: string;
  orderNumber: string;
  createdAt: string;
  updatedAt: string;
  status: OrderStatus;
  priority: OrderPriority;
  prioritySurchargeAmount?: number;
  customer: CustomerData;
  layoutMode: LayoutMode;
  layoutStatus?: LayoutWorkStatus;
  draftApproval?: DraftApprovalInfo;
  modificationRequest?: ModificationRequestInfo;
  dropboxUrl?: string;
  uploadRegistry?: UploadRegistryEntry[];
  album: AlbumConfig;
  miniAlbum: MiniAlbumConfig;
  packagings: PackagingItem[];
  photoGroups: SinglePhotoGroup[];
  selectedExtras?: OrderExtraSelection[];
  referralCode?: string;
  photographerId?: string;
  photographerStudioName?: string;
  utmSource: string;
  couponCode?: string;
  discountAmount: number;
  subtotal: number;
  taxAmount: number;
  totalAmount: number;
  manualCommissionPercentSnapshot?: number;
  manualCommissionAmount?: number;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  paidAt?: string;
  unpaidExpiresAt?: string;
  cancelledAt?: string;
  cancellationReason?: string;
  approvedForProduction?: boolean;
  approvedForProductionAt?: string;
  approvedForProductionBy?: string;
  idempotencyKey?: string;
  termsAcceptedAt?: string;
  noteInterne?: string[];
  pdfGenerated: boolean;
  needsManualLayout: boolean;
  appliedPriceList?: ClientPriceList;
}

export interface PriceListDefinition {
  id: string;
  code: string;
  name: string;
  targetRole: UserRole | 'wedding_planner' | 'promo' | 'special_client' | 'all';
  discountType: 'percentage' | 'fixed';
  discountValue: number;
  discountPercent: number;
  validFrom?: string;
  validTo?: string;
  includedProductIds: string[];
  productOverrides: Record<string, number>;
  layoutModeOverrides?: Partial<Record<LayoutMode, number>>;
  priorityOverrides?: Partial<Record<OrderPriority, { type: 'fixed' | 'percentage'; amount: number }>>;
  status: 'active' | 'inactive';
  description: string;
  isDefault?: boolean;
}

export interface AdminAuditEntry {
  id: string;
  timestamp: string;
  actorUserId: string;
  actorName: string;
  actorEmail: string;
  entityType: 'pricing_rules' | 'price_lists' | 'catalog_products' | 'photographer' | 'client' | 'order_priority' | 'email_settings';
  entityId?: string;
  summary: string;
  beforeSummary?: string;
  afterSummary?: string;
}

export type EmailTemplateKey = 'order_confirmation' | 'draft_ready' | 'order_shipped';

export interface EmailTemplateConfig {
  key: EmailTemplateKey;
  label: string;
  subject: string;
  body: string;
  enabled: boolean;
}

export interface EmailSettingsConfig {
  provider: 'resend' | 'sendgrid' | 'log_only';
  fromEmail: string;
  fromName: string;
  apiKeyConfigured?: boolean;
  templates: Record<EmailTemplateKey, EmailTemplateConfig>;
}

export interface EmailLogEntry {
  id: string;
  timestamp: string;
  to: string;
  templateKey: EmailTemplateKey;
  subject: string;
  orderNumber?: string;
  hasPdfAttachment: boolean;
  status: 'sent' | 'logged_no_key' | 'error';
  provider: string;
  detail?: string;
}

export interface BackupRecord {
  id: string;
  fileName: string;
  createdAt: string;
  sizeBytes: number;
  kind: 'daily_auto' | 'manual_zip';
  ordersCount: number;
  filesCount: number;
}

export interface MarketingLead {
  id: string;
  email: string;
  name: string;
  phone?: string;
  createdAt: string;
  lastActiveAt: string;
  cartStatus: 'abandoned' | 'recovered' | 'active_draft';
  albumDraftPreview?: string;
  referralCode?: string;
  notes?: string;
}

export interface CouponDefinition {
  id: string;
  code: string;
  discountType: 'percentage' | 'fixed';
  value: number;
  minOrderAmount: number;
  validUntil: string;
  usageCount: number;
  maxUsageLimit?: number;
  status: 'active' | 'expired' | 'disabled';
}

export interface AdminProductItem {
  id: string;
  category: 'album' | 'mini_album' | 'packaging' | 'prints';
  name: string;
  basePrice: number;
  photographerPrice: number;
  status: 'active' | 'draft' | 'archived';
  description: string;
  availableFormats?: string[];
  allowedModels?: string[];
}
