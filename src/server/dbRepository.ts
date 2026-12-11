import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  DynamicCatalogConfig,
  PricingRulesConfig,
  PriceListDefinition,
  OrderRecord,
  UserAccount,
  PhotographerProfile,
  CouponDefinition,
  MarketingLead,
  AdminAuditEntry,
  EmailSettingsConfig,
  EmailLogEntry
} from '../types/index.ts';
import { mapDbProfileToUserAccount } from './supabase.ts';

function stripItemPrefix(id: string): string {
  return id.replace(/^(fmt|blk|pap|mat|cust|mod|pkg|spf|lay|ext):/, '');
}

// ============================================================================
// 1. CATALOG RECONSTRUCTION (FROM RPC ITEMS OR RAW ADMIN TABLES)
// ============================================================================
export function buildDynamicCatalogFromDb(params: {
  items: any[];
  variants: any[];
  compatibility: any[];
  isAdmin?: boolean;
}): DynamicCatalogConfig {
  const { items, variants, compatibility, isAdmin = false } = params;

  const variantsByItem = new Map<string, any[]>();
  for (const v of variants || []) {
    const key = v.catalogItemId || v.catalog_item_id;
    if (!variantsByItem.has(key)) variantsByItem.set(key, []);
    variantsByItem.get(key)!.push(v);
  }

  const itemById = new Map<string, any>();
  for (const it of items || []) {
    itemById.set(it.id, it);
  }

  const compatByParent = new Map<string, Record<string, string[]>>();
  for (const rel of compatibility || []) {
    const parentId = rel.parentId || rel.parent_item_id;
    const allowedId = rel.allowedId || rel.allowed_item_id;
    const relationType = rel.relationType || rel.relation_type;
    const allowedItem = itemById.get(allowedId);
    const allowedName = allowedItem?.name || stripItemPrefix(allowedId);

    if (!compatByParent.has(parentId)) compatByParent.set(parentId, {});
    const bucket = compatByParent.get(parentId)!;
    if (!bucket[relationType]) bucket[relationType] = [];
    bucket[relationType].push(allowedName);
  }

  const formats: DynamicCatalogConfig['formats'] = [];
  const blockTypes: DynamicCatalogConfig['blockTypes'] = [];
  const papers: DynamicCatalogConfig['papers'] = [];
  const models: DynamicCatalogConfig['models'] = [];
  const materials: DynamicCatalogConfig['materials'] = [];
  const customizations: DynamicCatalogConfig['customizations'] = [];
  const packagingCatalog: DynamicCatalogConfig['packagingCatalog'] = [];
  const singlePhotoFormats: DynamicCatalogConfig['singlePhotoFormats'] = [];
  const layoutModes: DynamicCatalogConfig['layoutModes'] = [];
  const extras: DynamicCatalogConfig['extras'] = [];

  for (const it of items || []) {
    const attrs = it.attributes || {};
    const code = it.code || stripItemPrefix(it.id);
    const basePrice = isAdmin ? Number(it.base_price ?? 0) : Number(it.price ?? 0);
    const photoPrice = isAdmin ? Number(it.photographer_price ?? 0) : Number(it.price ?? 0);
    const active = it.active !== false;
    const imageUrl = it.imageUrl ?? it.image_url ?? undefined;
    const compatNotes = it.compatibilityNotes ?? it.compatibility_notes ?? undefined;

    switch (it.category) {
      case 'format':
        formats.push({
          id: code,
          label: it.name,
          orientation: attrs.orientation || 'quadrato',
          widthMm: Number(attrs.widthMm || 0),
          heightMm: Number(attrs.heightMm || 0),
          minDpi: Number(attrs.minDpi || 250),
          basePrice,
          photographerPrice: photoPrice,
          active,
          notes: it.notes || undefined,
          imageUrl,
          compatibilityNotes: compatNotes
        });
        break;
      case 'block_type':
        blockTypes.push({
          id: code as any,
          label: it.name,
          description: it.description || '',
          priceDelta: basePrice,
          active
        });
        break;
      case 'paper':
        papers.push({
          id: code,
          label: it.name,
          description: it.description || '',
          priceDelta: basePrice,
          photographerPriceDelta: photoPrice,
          active,
          notes: it.notes || undefined,
          imageUrl
        });
        break;
      case 'material': {
        const colorVars = (variantsByItem.get(it.id) || [])
          .filter(v => (v.type || v.variant_type) === 'color')
          .map(v => ({
            name: v.name || v.variant_name,
            hex: v.hex || v.hex_code || undefined,
            active: v.active !== false
          }));
        materials.push({
          id: stripItemPrefix(it.id),
          name: it.name,
          scope: attrs.scope || 'both',
          priceDelta: basePrice,
          colors: colorVars,
          active,
          notes: it.notes || undefined,
          imageUrl
        });
        break;
      }
      case 'customization':
        customizations.push({
          id: stripItemPrefix(it.id),
          name: it.name,
          description: it.description || undefined,
          priceDelta: basePrice,
          photographerPriceDelta: photoPrice,
          requiresText: Boolean(attrs.requiresText),
          requiresLogo: Boolean(attrs.requiresLogo),
          active,
          notes: it.notes || undefined
        });
        break;
      case 'model': {
        const rels = compatByParent.get(it.id) || {};
        models.push({
          id: code,
          name: it.name,
          description: it.description || '',
          basePriceDelta: basePrice,
          allowedMaterials: rels['model_material'] || [],
          allowedCustomizations: rels['model_customization'] || [],
          active,
          notes: it.notes || undefined,
          imageUrl
        });
        break;
      }
      case 'packaging': {
        const rels = compatByParent.get(it.id) || {};
        packagingCatalog.push({
          id: stripItemPrefix(it.id),
          modello: it.name,
          description: it.description || '',
          basePrice,
          photographerPrice: photoPrice,
          allowedMaterials: rels['packaging_material'] || [],
          active,
          notes: it.notes || undefined,
          imageUrl
        });
        break;
      }
      case 'single_photo_format':
        singlePhotoFormats.push({
          id: code,
          label: it.name,
          unitPrice: basePrice,
          photographerPrice: photoPrice,
          minWidthPx: Number(attrs.minWidthPx || 1200),
          minHeightPx: Number(attrs.minHeightPx || 1800),
          active,
          notes: it.notes || undefined
        });
        break;
      case 'layout_mode':
        if (code === 'ready_file' || code === 'bottega_liber') {
          layoutModes.push({
            id: code,
            title: it.name,
            subtitle: attrs.subtitle || '',
            description: it.description || '',
            fee: basePrice,
            photographerFee: photoPrice,
            active
          });
        }
        break;
      case 'extra': {
        const optVars = (variantsByItem.get(it.id) || []).map(v => v.name || v.variant_name);
        extras.push({
          id: code,
          name: it.name,
          category: attrs.extraCategory || 'extra',
          description: it.description || '',
          basePrice,
          photographerPrice: photoPrice,
          variants: optVars,
          imageUrl,
          notes: it.notes || undefined,
          compatibilityRules: compatNotes,
          active
        });
        break;
      }
    }
  }

  return {
    formats,
    blockTypes,
    papers,
    models,
    materials,
    customizations,
    packagingCatalog,
    singlePhotoFormats,
    layoutModes,
    extras
  };
}

export function mapDbPricingRulesRow(row: any): PricingRulesConfig {
  return {
    includedPages: Number(row?.included_pages ?? row?.includedPages ?? 30),
    extraPagePricePublic: Number(row?.extra_page_price_public ?? row?.extraPagePricePublic ?? 4),
    extraPagePricePhotographer: Number(row?.extra_page_price_photographer ?? row?.extraPagePricePhotographer ?? 3),
    miniAlbumBasePricePublic: Number(row?.mini_album_base_price_public ?? row?.miniAlbumBasePricePublic ?? 80),
    miniAlbumBasePricePhotographer: Number(
      row?.mini_album_base_price_photographer ?? row?.miniAlbumBasePricePhotographer ?? 60
    ),
    miniAlbumPaperDeltaMultiplier: Number(
      row?.mini_album_paper_delta_multiplier ?? row?.miniAlbumPaperDeltaMultiplier ?? 0.5
    ),
    taxRatePercent: Number(row?.tax_rate_percent ?? row?.taxRatePercent ?? 22),
    quantityTiers: Array.isArray(row?.quantity_tiers ?? row?.quantityTiers)
      ? (row.quantity_tiers ?? row.quantityTiers)
      : [],
    surcharges: Array.isArray(row?.surcharges) ? row.surcharges : [],
    priorityPricingEnabled: Boolean(row?.priority_pricing_enabled ?? row?.priorityPricingEnabled),
    prioritySurcharges: row?.priority_surcharges ?? row?.prioritySurcharges ?? {
      normal: { type: 'fixed', amount: 0 },
      high: { type: 'fixed', amount: 0 },
      urgent: { type: 'fixed', amount: 0 }
    },
    deferredPhotographerEnabled:
      row?.deferred_photographer_enabled ?? row?.deferredPhotographerEnabled ?? true,
    unpaidOrderExpiryDays: Number(
      row?.unpaid_order_expiry_days ?? row?.unpaidOrderExpiryDays ?? 7
    ),
    unpaidFilesRetentionPolicy:
      (row?.unpaid_files_retention_policy ?? row?.unpaidFilesRetentionPolicy) === 'delete_immediately_on_cancel'
        ? 'delete_immediately_on_cancel'
        : 'archive_then_delete_after_30d'
  };
}

export function mapDbPriceListRow(pl: any, overrides: any[] = []): PriceListDefinition {
  const productOverrides: Record<string, number> = {};
  const layoutModeOverrides: Partial<Record<'ready_file' | 'bottega_liber', number>> = {};
  const priorityOverrides: Partial<Record<'normal' | 'high' | 'urgent', { type: 'fixed' | 'percentage'; amount: number }>> = {};

  for (const ov of overrides) {
    if (ov.target_scope === 'product') {
      productOverrides[ov.target_key] = Number(ov.override_value || 0);
    } else if (ov.target_scope === 'layout_mode' && (ov.target_key === 'ready_file' || ov.target_key === 'bottega_liber')) {
      layoutModeOverrides[ov.target_key as 'ready_file' | 'bottega_liber'] = Number(ov.override_value || 0);
    } else if (ov.target_scope === 'priority' && (ov.target_key === 'normal' || ov.target_key === 'high' || ov.target_key === 'urgent')) {
      priorityOverrides[ov.target_key as 'normal' | 'high' | 'urgent'] = {
        type: ov.override_type === 'percentage' ? 'percentage' : 'fixed',
        amount: Number(ov.override_value || 0)
      };
    }
  }

  return {
    id: pl.id,
    code: pl.code,
    name: pl.name,
    targetRole: pl.target_role || 'private_client',
    discountType: pl.discount_type === 'fixed' ? 'fixed' : 'percentage',
    discountValue: Number(pl.discount_value || 0),
    discountPercent: pl.discount_type === 'percentage' ? Number(pl.discount_value || 0) : 0,
    validFrom: pl.valid_from || undefined,
    validTo: pl.valid_to || undefined,
    includedProductIds: Array.isArray(pl.included_product_ids) ? pl.included_product_ids : [],
    productOverrides,
    layoutModeOverrides: Object.keys(layoutModeOverrides).length > 0 ? layoutModeOverrides : undefined,
    priorityOverrides: Object.keys(priorityOverrides).length > 0 ? priorityOverrides : undefined,
    status: pl.status === 'inactive' ? 'inactive' : 'active',
    description: pl.description || '',
    isDefault: Boolean(pl.is_default)
  };
}

// ============================================================================
// 2. READ CATALOG + PRICING CONTEXT (USER JWT / ADMIN)
// ============================================================================
export async function fetchConfiguredCatalogFromPostgres(
  userClient: SupabaseClient,
  role: string
): Promise<{
  catalog: DynamicCatalogConfig;
  pricingRules: PricingRulesConfig;
  assignedPriceList?: PriceListDefinition | null;
  priceLists?: PriceListDefinition[];
} | null> {
  if (role === 'admin') {
    const [{ data: items }, { data: variants }, { data: compat }, { data: rulesRow }, { data: pls }, { data: ovs }] =
      await Promise.all([
        userClient.from('catalog_items').select('*').order('sort_order', { ascending: true }),
        userClient.from('catalog_variants').select('*').order('sort_order', { ascending: true }),
        userClient.from('catalog_compatibility').select('*'),
        userClient.from('pricing_rules').select('*').eq('id', 1).maybeSingle(),
        userClient.from('price_lists').select('*').order('created_at', { ascending: true }),
        userClient.from('price_list_overrides').select('*')
      ]);

    const catalog = buildDynamicCatalogFromDb({
      items: items || [],
      variants: variants || [],
      compatibility: compat || [],
      isAdmin: true
    });
    const pricingRules = mapDbPricingRulesRow(rulesRow || {});
    const ovsByPl = new Map<string, any[]>();
    for (const ov of ovs || []) {
      if (!ovsByPl.has(ov.price_list_id)) ovsByPl.set(ov.price_list_id, []);
      ovsByPl.get(ov.price_list_id)!.push(ov);
    }
    const priceLists = (pls || []).map(pl => mapDbPriceListRow(pl, ovsByPl.get(pl.id) || []));
    return { catalog, pricingRules, priceLists };
  }

  const [{ data: rpcCat, error: catErr }, { data: ctxData, error: ctxErr }] = await Promise.all([
    userClient.rpc('get_configured_catalog_for_user'),
    userClient.rpc('get_my_pricing_context')
  ]);

  if (catErr || !rpcCat) return null;

  const catalog = buildDynamicCatalogFromDb({
    items: rpcCat.items || [],
    variants: rpcCat.variants || [],
    compatibility: rpcCat.compatibility || [],
    isAdmin: false
  });

  const pricingRules = mapDbPricingRulesRow(ctxErr || !ctxData?.pricingRules ? {} : ctxData.pricingRules);
  const assignedPriceList = ctxData?.assignedPriceList || null;

  return { catalog, pricingRules, assignedPriceList };
}

// ============================================================================
// 3. ADMIN SYNC WRITES TO POSTGRESQL (CALLER MUST BE ADMIN UNDER RLS)
// ============================================================================
export async function saveAdminCatalogToPostgres(
  userClient: SupabaseClient,
  catalog: DynamicCatalogConfig,
  actor: UserAccount
): Promise<void> {
  const items: any[] = [];
  const variants: any[] = [];
  const compatibility: any[] = [];
  const itemIds = new Set<string>();

  const pushItem = (row: any) => {
    if (!itemIds.has(row.id)) {
      itemIds.add(row.id);
      items.push(row);
    }
  };

  (catalog.formats || []).forEach((f, idx) => {
    pushItem({
      id: `fmt:${f.id}`,
      category: 'format',
      code: String(f.id),
      name: f.label || f.id,
      description: '',
      base_price: Number(f.basePrice || 0),
      photographer_price: Number(f.photographerPrice || 0),
      active: f.active !== false,
      sort_order: idx,
      image_url: f.imageUrl || null,
      notes: f.notes || null,
      compatibility_notes: f.compatibilityNotes || null,
      attributes: {
        orientation: f.orientation || 'quadrato',
        widthMm: Number(f.widthMm || 0),
        heightMm: Number(f.heightMm || 0),
        minDpi: Number(f.minDpi || 250)
      }
    });
  });

  (catalog.blockTypes || []).forEach((b, idx) => {
    pushItem({
      id: `blk:${b.id}`,
      category: 'block_type',
      code: String(b.id),
      name: b.label || b.id,
      description: b.description || '',
      base_price: Number(b.priceDelta || 0),
      photographer_price: Number(b.priceDelta || 0),
      active: b.active !== false,
      sort_order: idx,
      attributes: {}
    });
  });

  (catalog.papers || []).forEach((p, idx) => {
    pushItem({
      id: `pap:${p.id}`,
      category: 'paper',
      code: String(p.id),
      name: p.label || p.id,
      description: p.description || '',
      base_price: Number(p.priceDelta || 0),
      photographer_price: Number(p.photographerPriceDelta ?? p.priceDelta ?? 0),
      active: p.active !== false,
      sort_order: idx,
      image_url: p.imageUrl || null,
      notes: p.notes || null,
      attributes: {}
    });
  });

  const materialNameToId = new Map<string, string>();
  (catalog.materials || []).forEach((m, idx) => {
    const id = `mat:${m.id || m.name}`;
    materialNameToId.set(String(m.name).toLowerCase(), id);
    pushItem({
      id,
      category: 'material',
      code: String(m.name),
      name: m.name,
      description: '',
      base_price: Number(m.priceDelta || 0),
      photographer_price: Number(m.priceDelta || 0),
      active: m.active !== false,
      sort_order: idx,
      image_url: m.imageUrl || null,
      notes: m.notes || null,
      attributes: { scope: m.scope || 'both' }
    });
    (m.colors || []).forEach((c, cIdx) => {
      variants.push({
        catalog_item_id: id,
        variant_name: c.name,
        variant_type: 'color',
        hex_code: c.hex || null,
        price_delta: 0,
        active: c.active !== false,
        sort_order: cIdx
      });
    });
  });

  const customNameToId = new Map<string, string>();
  (catalog.customizations || []).forEach((c, idx) => {
    const id = `cust:${c.id || c.name}`;
    customNameToId.set(String(c.name).toLowerCase(), id);
    pushItem({
      id,
      category: 'customization',
      code: String(c.name),
      name: c.name,
      description: c.description || '',
      base_price: Number(c.priceDelta || 0),
      photographer_price: Number(c.photographerPriceDelta ?? c.priceDelta ?? 0),
      active: c.active !== false,
      sort_order: idx,
      notes: c.notes || null,
      attributes: {
        requiresText: Boolean(c.requiresText),
        requiresLogo: Boolean(c.requiresLogo)
      }
    });
  });

  (catalog.models || []).forEach((m, idx) => {
    const modelId = `mod:${m.id}`;
    pushItem({
      id: modelId,
      category: 'model',
      code: String(m.id),
      name: m.name || m.id,
      description: m.description || '',
      base_price: Number(m.basePriceDelta || 0),
      photographer_price: Number(m.basePriceDelta || 0),
      active: m.active !== false,
      sort_order: idx,
      image_url: m.imageUrl || null,
      notes: m.notes || null,
      attributes: {}
    });
    (m.allowedMaterials || []).forEach(matName => {
      const targetId = materialNameToId.get(String(matName).toLowerCase());
      if (targetId) {
        compatibility.push({ parent_item_id: modelId, allowed_item_id: targetId, relation_type: 'model_material' });
      }
    });
    (m.allowedCustomizations || []).forEach(custName => {
      const targetId = customNameToId.get(String(custName).toLowerCase());
      if (targetId) {
        compatibility.push({ parent_item_id: modelId, allowed_item_id: targetId, relation_type: 'model_customization' });
      }
    });
  });

  (catalog.packagingCatalog || []).forEach((pkg, idx) => {
    const pkgId = `pkg:${pkg.id || pkg.modello}`;
    pushItem({
      id: pkgId,
      category: 'packaging',
      code: String(pkg.modello),
      name: pkg.modello,
      description: pkg.description || '',
      base_price: Number(pkg.basePrice || 0),
      photographer_price: Number(pkg.photographerPrice || 0),
      active: pkg.active !== false,
      sort_order: idx,
      image_url: pkg.imageUrl || null,
      notes: pkg.notes || null,
      attributes: {}
    });
    (pkg.allowedMaterials || []).forEach(matName => {
      const targetId = materialNameToId.get(String(matName).toLowerCase());
      if (targetId) {
        compatibility.push({ parent_item_id: pkgId, allowed_item_id: targetId, relation_type: 'packaging_material' });
      }
    });
  });

  (catalog.singlePhotoFormats || []).forEach((spf, idx) => {
    pushItem({
      id: `spf:${spf.id}`,
      category: 'single_photo_format',
      code: String(spf.id),
      name: spf.label || spf.id,
      description: '',
      base_price: Number(spf.unitPrice || 0),
      photographer_price: Number(spf.photographerPrice || 0),
      active: spf.active !== false,
      sort_order: idx,
      notes: spf.notes || null,
      attributes: {
        minWidthPx: Number(spf.minWidthPx || 1200),
        minHeightPx: Number(spf.minHeightPx || 1800)
      }
    });
  });

  (catalog.layoutModes || [])
    .filter(l => l.id === 'ready_file' || l.id === 'bottega_liber')
    .forEach((l, idx) => {
      pushItem({
        id: `lay:${l.id}`,
        category: 'layout_mode',
        code: String(l.id),
        name: l.title || l.id,
        description: l.description || '',
        base_price: Number(l.fee || 0),
        photographer_price: Number(l.photographerFee || 0),
        active: l.active !== false,
        sort_order: idx,
        attributes: { subtitle: l.subtitle || '' }
      });
    });

  (catalog.extras || []).forEach((ex, idx) => {
    const extraId = `ext:${ex.id}`;
    pushItem({
      id: extraId,
      category: 'extra',
      code: String(ex.id),
      name: ex.name,
      description: ex.description || '',
      base_price: Number(ex.basePrice || 0),
      photographer_price: Number(ex.photographerPrice || 0),
      active: ex.active !== false,
      sort_order: idx,
      image_url: ex.imageUrl || null,
      notes: ex.notes || null,
      compatibility_notes: ex.compatibilityRules || null,
      attributes: { extraCategory: ex.category || 'extra' }
    });
    (ex.variants || []).forEach((v, vIdx) => {
      variants.push({
        catalog_item_id: extraId,
        variant_name: v,
        variant_type: 'option',
        hex_code: null,
        price_delta: 0,
        active: true,
        sort_order: vIdx
      });
    });
  });

  if (items.length > 0) {
    await userClient.from('catalog_items').upsert(items, { onConflict: 'id' });
  }
  await userClient.from('catalog_variants').delete().neq('catalog_item_id', '__never__');
  if (variants.length > 0) {
    await userClient.from('catalog_variants').insert(variants);
  }
  await userClient.from('catalog_compatibility').delete().neq('parent_item_id', '__never__');
  if (compatibility.length > 0) {
    await userClient.from('catalog_compatibility').insert(compatibility);
  }

  await userClient.from('admin_audit_logs').insert({
    actor_user_id: actor.id,
    actor_name: actor.name,
    actor_email: actor.email,
    entity_type: 'catalog_products',
    summary: 'Aggiornamento catalogo prodotti / prezzi base / varianti su PostgreSQL'
  });
}

export async function saveAdminPricingRulesToPostgres(
  userClient: SupabaseClient,
  rules: PricingRulesConfig,
  actor: UserAccount
): Promise<void> {
  const { data: prev } = await userClient.from('pricing_rules').select('*').eq('id', 1).maybeSingle();
  await userClient.from('pricing_rules').upsert({
    id: 1,
    included_pages: Number(rules.includedPages || 30),
    extra_page_price_public: Number(rules.extraPagePricePublic || 4),
    extra_page_price_photographer: Number(rules.extraPagePricePhotographer || 3),
    mini_album_base_price_public: Number(rules.miniAlbumBasePricePublic || 80),
    mini_album_base_price_photographer: Number(rules.miniAlbumBasePricePhotographer || 60),
    mini_album_paper_delta_multiplier: Number(rules.miniAlbumPaperDeltaMultiplier || 0.5),
    tax_rate_percent: Number(rules.taxRatePercent || 22),
    quantity_tiers: rules.quantityTiers || [],
    surcharges: rules.surcharges || [],
    priority_pricing_enabled: Boolean(rules.priorityPricingEnabled),
    priority_surcharges: rules.prioritySurcharges || {
      normal: { type: 'fixed', amount: 0 },
      high: { type: 'fixed', amount: 0 },
      urgent: { type: 'fixed', amount: 0 }
    },
    ...(rules.deferredPhotographerEnabled !== undefined
      ? { deferred_photographer_enabled: Boolean(rules.deferredPhotographerEnabled) }
      : {}),
    ...(rules.unpaidOrderExpiryDays !== undefined
      ? { unpaid_order_expiry_days: Math.max(1, Math.min(90, Number(rules.unpaidOrderExpiryDays || 7))) }
      : {}),
    ...(rules.unpaidFilesRetentionPolicy !== undefined
      ? {
          unpaid_files_retention_policy:
            rules.unpaidFilesRetentionPolicy === 'delete_immediately_on_cancel'
              ? 'delete_immediately_on_cancel'
              : 'archive_then_delete_after_30d'
        }
      : {})
  });

  await userClient.from('admin_audit_logs').insert({
    actor_user_id: actor.id,
    actor_name: actor.name,
    actor_email: actor.email,
    entity_type: 'pricing_rules',
    entity_id: 'global',
    summary: `Aggiornate regole listino & priorità (Priorità a pagamento: ${
      rules.priorityPricingEnabled ? 'ATTIVA' : 'DISATTIVA'
    })`,
    before_summary: prev ? `Priorità a pagamento: ${Boolean(prev.priority_pricing_enabled)}` : null,
    after_summary: `Priorità a pagamento: ${Boolean(rules.priorityPricingEnabled)}, IVA: ${rules.taxRatePercent}%`
  });
}

export async function saveAdminPriceListsToPostgres(
  userClient: SupabaseClient,
  lists: PriceListDefinition[],
  actor: UserAccount
): Promise<PriceListDefinition[]> {
  for (const pl of lists) {
    const payload: any = {
      code: pl.code,
      name: pl.name,
      target_role: pl.targetRole || 'private_client',
      discount_type: pl.discountType === 'fixed' ? 'fixed' : 'percentage',
      discount_value: Number(pl.discountValue ?? pl.discountPercent ?? 0),
      valid_from: pl.validFrom || null,
      valid_to: pl.validTo || null,
      included_product_ids: Array.isArray(pl.includedProductIds) ? pl.includedProductIds : [],
      status: pl.status === 'inactive' ? 'inactive' : 'active',
      is_default: Boolean(pl.isDefault),
      description: pl.description || ''
    };
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(pl.id || '');
    if (isUuid) payload.id = pl.id;

    const { data: savedPl } = await userClient
      .from('price_lists')
      .upsert(payload, { onConflict: 'code' })
      .select('*')
      .maybeSingle();

    if (savedPl?.id) {
      await userClient.from('price_list_overrides').delete().eq('price_list_id', savedPl.id);
      const ovRows: any[] = [];
      Object.entries(pl.productOverrides || {}).forEach(([k, v]) => {
        ovRows.push({
          price_list_id: savedPl.id,
          target_scope: 'product',
          target_key: k,
          override_type: 'fixed',
          override_value: Number(v || 0)
        });
      });
      Object.entries(pl.layoutModeOverrides || {}).forEach(([k, v]) => {
        ovRows.push({
          price_list_id: savedPl.id,
          target_scope: 'layout_mode',
          target_key: k,
          override_type: 'fixed',
          override_value: Number(v || 0)
        });
      });
      Object.entries(pl.priorityOverrides || {}).forEach(([k, v]) => {
        if (v && typeof v === 'object') {
          ovRows.push({
            price_list_id: savedPl.id,
            target_scope: 'priority',
            target_key: k,
            override_type: v.type === 'percentage' ? 'percentage' : 'fixed',
            override_value: Number(v.amount || 0)
          });
        }
      });
      if (ovRows.length > 0) {
        await userClient.from('price_list_overrides').insert(ovRows);
      }
    }
  }

  await userClient.from('admin_audit_logs').insert({
    actor_user_id: actor.id,
    actor_name: actor.name,
    actor_email: actor.email,
    entity_type: 'price_lists',
    summary: `Aggiornati ${lists.length} listini e sconti dedicati su PostgreSQL`
  });

  const { data: pls } = await userClient.from('price_lists').select('*').order('created_at', { ascending: true });
  const { data: ovs } = await userClient.from('price_list_overrides').select('*');
  const ovsByPl = new Map<string, any[]>();
  for (const ov of ovs || []) {
    if (!ovsByPl.has(ov.price_list_id)) ovsByPl.set(ov.price_list_id, []);
    ovsByPl.get(ov.price_list_id)!.push(ov);
  }
  return (pls || []).map(pl => mapDbPriceListRow(pl, ovsByPl.get(pl.id) || []));
}

// ============================================================================
// 4. ORDER HYDRATION & CREATION (RLS-ENFORCED UNDER USER JWT)
// ============================================================================
export function assembleOrderRecord(
  row: any,
  items: any[] = [],
  packagings: any[] = [],
  photoGroups: any[] = [],
  notes: any[] = [],
  uploads: any[] = [],
  photographerMap?: Map<string, any>,
  userMap?: Map<string, any>
): OrderRecord {
  const mainItem = items.find(i => i.item_type === 'main_album');
  const miniItem = items.find(i => i.item_type === 'mini_album');
  const extraItems = items.filter(i => i.item_type === 'extra');

  const custSnap = row.customer_snapshot || {};
  const shipSnap = row.shipping_snapshot || {};
  const fiscSnap = row.fiscal_snapshot || {};

  const photo = row.photographer_id ? photographerMap?.get(row.photographer_id) : undefined;
  const approver = row.draft_approved_by ? userMap?.get(row.draft_approved_by) : undefined;
  const prodApprover = row.approved_for_production_by ? userMap?.get(row.approved_for_production_by) : undefined;

  return {
    id: row.id,
    orderNumber: row.order_number,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    status: row.status,
    priority: row.priority || 'normal',
    prioritySurchargeAmount: Number(row.priority_surcharge_amount || 0),
    customer: {
      nomeCliente: custSnap.nomeCliente || '',
      email: custSnap.email || '',
      telefono: custSnap.telefono || '',
      indirizzo: shipSnap.indirizzo || '',
      citta: shipSnap.citta || '',
      cap: shipSnap.cap || '',
      provincia: shipSnap.provincia || '',
      noteSpedizione: shipSnap.noteSpedizione || undefined,
      codiceFiscale: fiscSnap.codiceFiscale || '',
      partitaIva: fiscSnap.partitaIva || undefined,
      codiceSdi: fiscSnap.codiceSdi || undefined,
      pec: fiscSnap.pec || undefined,
      richiestaFattura: Boolean(fiscSnap.richiestaFattura),
      nomeEvento: custSnap.nomeEvento || '',
      dataEvento: custSnap.dataEvento || ''
    },
    layoutMode: row.layout_mode,
    layoutStatus: row.layout_status,
    needsManualLayout: Boolean(row.needs_manual_layout),
    dropboxUrl: row.dropbox_folder_url || undefined,
    draftApproval: row.draft_approved_at
      ? {
          approvedAt: row.draft_approved_at,
          approvedByUserId: row.draft_approved_by || '',
          approvedByName: approver?.name || 'Cliente'
        }
      : undefined,
    modificationRequest: row.modification_request || { status: 'none', message: '', requestedAt: '', requestedBy: '' },
    uploadRegistry: (uploads || []).map(u => ({
      uploadId: u.id,
      scope: u.scope,
      groupId: u.photo_group_id || undefined,
      fileName: u.file_name,
      expectedBytes: Number(u.expected_bytes || 0),
      receivedBytes: Number(u.received_bytes || 0),
      integrityStatus:
        u.upload_status === 'failed'
          ? 'failed'
          : u.upload_status === 'uploading'
          ? 'uploading'
          : 'verified',
      dropboxPath: u.dropbox_path || undefined,
      dropboxUrl: u.dropbox_url || undefined,
      dropboxStatus:
        u.upload_status === 'dropbox_synced'
          ? 'synced'
          : u.upload_status === 'failed'
          ? 'error'
          : 'local_staging',
      uploadedAt: u.completed_at || u.created_at
    })),
    album: (() => {
      const baseAlbum = mainItem?.config_snapshot || {
        formato: '',
        tipologiaBlocco: 'Traditional',
        tipologiaCarta: '',
        numeroInterni: 30,
        personalizzazioneFodera: '',
        modello: '',
        materiale: '',
        colore: '',
        personalizzazioneCover: 'Nessuna',
        fontSelect: '',
        indicazioniPersonalizzazione: '',
        printFiles: []
      };
      if (Array.isArray(baseAlbum.printFiles) && Array.isArray(uploads) && uploads.length > 0) {
        const upById = new Map((uploads || []).map((u: any) => [u.id, u]));
        return {
          ...baseAlbum,
          printFiles: baseAlbum.printFiles.map((f: any) => {
            const matched = f.uploadId ? upById.get(f.uploadId) : undefined;
            return matched
              ? {
                  ...f,
                  dropboxPath: matched.dropbox_path || f.dropboxPath,
                  dropboxUrl: matched.dropbox_url || f.dropboxUrl,
                  integrityStatus: matched.upload_status === 'failed' ? 'failed' : 'verified'
                }
              : f;
          })
        };
      }
      return baseAlbum;
    })(),
    miniAlbum: miniItem
      ? {
          ...(miniItem.config_snapshot || {}),
          enabled: true,
          quantity: miniItem.quantity || 1,
          pricePerUnit: Number(miniItem.unit_price || 0)
        }
      : {
          enabled: false,
          quantity: 0,
          formato: '',
          tipologiaBlocco: 'Traditional',
          tipologiaCarta: '',
          numeroInterni: 30,
          informazioniAggiuntive: '',
          abbinatoCover: true,
          modello: '',
          materiale: '',
          colore: '',
          personalizzazioneCover: 'Nessuna',
          fontSelect: '',
          indicazioniPersonalizzazione: '',
          pricePerUnit: 0
        },
    packagings: (packagings || []).map(p => ({
      id: p.id,
      modello: p.modello,
      materiale: p.materiale,
      colore: p.colore,
      quantity: p.quantity,
      info: p.info || '',
      pricePerUnit: Number(p.price_per_unit || 0)
    })),
    photoGroups: (photoGroups || []).map(g => ({
      id: g.id,
      label: g.label,
      formato: g.formato,
      carta: g.carta,
      quantity: g.quantity,
      packagingModello: g.packaging_modello || 'Nessuna',
      packagingMateriale: g.packaging_materiale || '',
      packagingColore: g.packaging_colore || '',
      packagingQuantity: g.packaging_quantity || 0,
      indicazioni: g.indicazioni || 'Nessuna',
      files: (uploads || [])
        .filter(u => u.photo_group_id === g.id)
        .map(u => ({
          id: u.id,
          uploadId: u.id,
          name: u.file_name,
          sizeBytes: Number(u.expected_bytes || 0),
          expectedBytes: Number(u.expected_bytes || 0),
          uploadedBytes: Number(u.received_bytes || 0),
          integrityStatus: u.upload_status === 'failed' ? 'failed' : 'verified',
          dropboxPath: u.dropbox_path || undefined,
          dropboxUrl: u.dropbox_url || undefined
        })),
      unitPrice: Number(g.unit_price || 0),
      totalPrice: Number(g.total_price || 0)
    })),
    selectedExtras:
      extraItems.length > 0
        ? extraItems.map(e => ({
            id: stripItemPrefix(e.catalog_item_id || e.id),
            name: e.label,
            quantity: e.quantity,
            unitPrice: Number(e.unit_price || 0)
          }))
        : undefined,
    referralCode: row.referral_code || undefined,
    photographerId: row.photographer_id || undefined,
    photographerStudioName: photo?.nome_studio || undefined,
    utmSource: row.referral_code ? 'photographer_referral' : 'direct',
    couponCode: row.coupon_code || undefined,
    discountAmount: Number(row.discount_amount || 0),
    subtotal: Number(row.subtotal || 0),
    taxAmount: Number(row.tax_amount || 0),
    totalAmount: Number(row.total_amount || 0),
    manualCommissionPercentSnapshot:
      row.manual_commission_percent !== null && row.manual_commission_percent !== undefined
        ? Number(row.manual_commission_percent)
        : undefined,
    manualCommissionAmount:
      row.manual_commission_amount !== null && row.manual_commission_amount !== undefined
        ? Number(row.manual_commission_amount)
        : undefined,
    paymentMethod: row.payment_method,
    paymentStatus: row.payment_status,
    paidAt: row.paid_at || undefined,
    unpaidExpiresAt: row.unpaid_expires_at || undefined,
    cancelledAt: row.cancelled_at || undefined,
    cancellationReason: row.cancellation_reason || undefined,
    approvedForProduction: Boolean(row.approved_for_production),
    approvedForProductionAt: row.approved_for_production_at || undefined,
    approvedForProductionBy: prodApprover?.name || undefined,
    idempotencyKey: row.idempotency_key || undefined,
    termsAcceptedAt: row.terms_accepted_at || undefined,
    noteInterne: (notes || []).map(n => n.note_text),
    pdfGenerated: Boolean(row.pdf_generated)
  };
}

export async function fetchOrdersForUserFromPostgres(
  userClient: SupabaseClient,
  user: UserAccount
): Promise<OrderRecord[]> {
  if (user.role === 'production_operator') {
    const { data: rows, error } = await userClient.rpc('get_production_orders');
    if (error || !Array.isArray(rows)) return [];
    const results = await Promise.all(
      rows.map(async (r: any) => {
        const { data: details } = await userClient.rpc('get_production_order_details', {
          p_order_id: r.order_id
        });
        const items = details?.items || [];
        const mainItem = items.find((i: any) => i.itemType === 'main_album');
        const miniItem = items.find((i: any) => i.itemType === 'mini_album');
        const extraItems = items.filter((i: any) => i.itemType === 'extra');
        const ship = r.shipping_address || {};
        return {
          id: r.order_id,
          orderNumber: r.order_number,
          createdAt: r.created_at,
          updatedAt: r.updated_at,
          status: r.status,
          priority: r.priority || 'normal',
          prioritySurchargeAmount: 0,
          layoutMode: r.layout_mode,
          layoutStatus: r.layout_status,
          dropboxUrl: r.dropbox_folder_url || undefined,
          needsManualLayout: r.layout_mode === 'bottega_liber',
          approvedForProduction: true,
          modificationRequest: r.modification_request || { status: 'none', message: '', requestedAt: '', requestedBy: '' },
          noteInterne: (details?.internalNotes || []).map((n: any) => `${n.authorName}: ${n.noteText}`),
          album: mainItem?.config || {
            formato: '',
            tipologiaBlocco: 'Traditional',
            tipologiaCarta: '',
            numeroInterni: 30,
            personalizzazioneFodera: '',
            modello: '',
            materiale: '',
            colore: '',
            personalizzazioneCover: 'Nessuna',
            fontSelect: '',
            indicazioniPersonalizzazione: '',
            printFiles: []
          },
          miniAlbum: miniItem
            ? { ...(miniItem.config || {}), enabled: true, quantity: miniItem.quantity || 1, pricePerUnit: 0 }
            : { enabled: false, quantity: 0 } as any,
          packagings: (details?.packagings || []).map((p: any, idx: number) => ({
            id: `pkg-${idx}`,
            modello: p.modello,
            materiale: p.materiale,
            colore: p.colore,
            quantity: p.quantity,
            info: p.info || '',
            pricePerUnit: 0
          })),
          photoGroups: (details?.photoGroups || []).map((g: any) => ({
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
            files: [],
            unitPrice: 0,
            totalPrice: 0
          })),
          selectedExtras: extraItems.map((e: any, idx: number) => ({
            id: `extra-${idx}`,
            name: e.label,
            quantity: e.quantity,
            unitPrice: 0
          })),
          uploadRegistry: (details?.uploads || []).map((u: any) => ({
            uploadId: u.id,
            scope: u.scope,
            groupId: u.photoGroupId || undefined,
            fileName: u.fileName,
            expectedBytes: Number(u.expectedBytes || 0),
            receivedBytes: Number(u.expectedBytes || 0),
            integrityStatus: 'verified' as const,
            dropboxPath: u.dropboxUrl || undefined,
            dropboxUrl: u.dropboxUrl || undefined,
            uploadedAt: r.created_at
          })),
          customer: {
            nomeCliente: r.customer_name || '',
            email: '',
            telefono: '',
            indirizzo: ship.indirizzo || '',
            citta: ship.citta || '',
            cap: ship.cap || '',
            provincia: ship.provincia || '',
            codiceFiscale: '',
            richiestaFattura: false,
            nomeEvento: r.event_name || '',
            dataEvento: r.event_date || '',
            noteSpedizione: ship.noteSpedizione || undefined
          },
          utmSource: '',
          discountAmount: 0,
          subtotal: 0,
          taxAmount: 0,
          totalAmount: 0,
          paymentMethod: 'stripe',
          paymentStatus: 'paid',
          pdfGenerated: true
        } as OrderRecord;
      })
    );
    return results;
  }

  // Own orders (Admin sees all; Client sees own; Photographer sees orders they created)
  const { data: orderRows, error } = await userClient
    .from('orders')
    .select('*')
    .order('created_at', { ascending: false });

  if (error || !Array.isArray(orderRows)) return [];

  const orderIds = orderRows.map(o => o.id);
  let items: any[] = [];
  let packagings: any[] = [];
  let photoGroups: any[] = [];
  let notes: any[] = [];
  let uploads: any[] = [];
  let photographerMap: Map<string, any> | undefined;
  let userMap: Map<string, any> | undefined;

  if (orderIds.length > 0) {
    const [itRes, pkRes, pgRes, upRes] = await Promise.all([
      userClient.from('order_items').select('*').in('order_id', orderIds),
      userClient.from('order_packagings').select('*').in('order_id', orderIds),
      userClient.from('order_single_photo_groups').select('*').in('order_id', orderIds),
      userClient.from('order_uploads').select('*').in('order_id', orderIds)
    ]);
    items = itRes.data || [];
    packagings = pkRes.data || [];
    photoGroups = pgRes.data || [];
    uploads = upRes.data || [];

    if (user.role === 'admin') {
      const [notesRes, photosRes, usersRes] = await Promise.all([
        userClient.from('order_internal_notes').select('*').in('order_id', orderIds),
        userClient.from('photographers').select('id, nome_studio'),
        userClient.from('user_profiles').select('id, name')
      ]);
      notes = notesRes.data || [];
      photographerMap = new Map((photosRes.data || []).map((p: any) => [p.id, p]));
      userMap = new Map((usersRes.data || []).map((u: any) => [u.id, u]));
    }
  }

  const hydratedOrders = orderRows.map(row => {
    const assembled = assembleOrderRecord(
      row,
      items.filter(i => i.order_id === row.id),
      packagings.filter(p => p.order_id === row.id),
      photoGroups.filter(g => g.order_id === row.id),
      notes.filter(n => n.order_id === row.id),
      uploads.filter(u => u.order_id === row.id),
      photographerMap,
      userMap
    );
    if (user.role === 'private_client') {
      delete assembled.manualCommissionAmount;
      delete assembled.manualCommissionPercentSnapshot;
      delete assembled.noteInterne;
    }
    return assembled;
  });

  // Photographer also receives masked referral orders placed directly by private clients
  if (user.role === 'photographer') {
    const { data: refRows } = await userClient.rpc('get_photographer_referral_orders');
    if (Array.isArray(refRows)) {
      for (const rr of refRows) {
        if (hydratedOrders.some(o => o.id === rr.order_id)) continue;
        hydratedOrders.push({
          id: rr.order_id,
          orderNumber: rr.order_number,
          createdAt: rr.created_at,
          updatedAt: rr.created_at,
          status: rr.status,
          priority: 'normal',
          customer: {
            nomeCliente: 'Cliente Privato (Referral)',
            email: '',
            telefono: '',
            indirizzo: '',
            citta: '',
            cap: '',
            provincia: '',
            codiceFiscale: '',
            richiestaFattura: false,
            nomeEvento: 'Ordine Referral',
            dataEvento: ''
          },
          layoutMode: 'ready_file',
          layoutStatus: 'file_pronto',
          album: {} as any,
          miniAlbum: { enabled: false, quantity: 0 } as any,
          packagings: [],
          photoGroups: [],
          referralCode: user.affiliatedPhotographerCode,
          photographerId: user.photographerProfileId,
          utmSource: 'photographer_referral',
          discountAmount: 0,
          subtotal: Number(rr.subtotal || 0),
          taxAmount: 0,
          totalAmount: Number(rr.total_amount || 0),
          manualCommissionPercentSnapshot:
            rr.manual_commission_percent !== null ? Number(rr.manual_commission_percent) : undefined,
          manualCommissionAmount:
            rr.manual_commission_amount !== null ? Number(rr.manual_commission_amount) : undefined,
          paymentMethod: 'stripe',
          paymentStatus: rr.payment_status,
          pdfGenerated: false,
          needsManualLayout: false
        });
      }
      hydratedOrders.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
    }
  }

  return hydratedOrders;
}

export async function createOrderInPostgres(
  userClient: SupabaseClient,
  user: UserAccount,
  orderPayload: OrderRecord
): Promise<{ order?: OrderRecord; deduplicated?: boolean; error?: string }> {
  const idemKey = typeof orderPayload.idempotencyKey === 'string' ? orderPayload.idempotencyKey.trim() : null;
  if (idemKey) {
    const { data: existing } = await userClient
      .from('orders')
      .select('*')
      .eq('idempotency_key', idemKey)
      .maybeSingle();
    if (existing) {
      return { order: assembleOrderRecord(existing), deduplicated: true };
    }
  }

  const c = orderPayload.customer;
  const paymentStatus =
    orderPayload.paymentMethod === 'deferred_photographer' ? 'deferred_pending' : 'awaiting_payment';

  const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const albumUploadIds = (orderPayload.album?.printFiles || [])
    .map(f => f.uploadId)
    .filter((id): id is string => typeof id === 'string' && UUID_RE.test(id));
  const groupUploadIdsAll = (orderPayload.photoGroups || []).flatMap(g =>
    (g.files || [])
      .map(f => f.uploadId)
      .filter((id): id is string => typeof id === 'string' && UUID_RE.test(id))
  );
  const allUploadIds = Array.from(new Set([...albumUploadIds, ...groupUploadIdsAll]));

  let resolvedDropboxFolderUrl: string | null = orderPayload.dropboxUrl || null;
  if (!resolvedDropboxFolderUrl && allUploadIds.length > 0) {
    const { data: preUploads } = await userClient
      .from('order_uploads')
      .select('id, dropbox_url')
      .in('id', allUploadIds);
    const firstUrl = (preUploads || []).find((u: any) => typeof u.dropbox_url === 'string' && u.dropbox_url)?.dropbox_url;
    if (firstUrl) {
      resolvedDropboxFolderUrl = firstUrl;
    }
  }

  const insertOrder: any = {
    idempotency_key: idemKey,
    user_id: user.id,
    photographer_id: orderPayload.photographerId || null,
    referral_code: orderPayload.referralCode ? orderPayload.referralCode.trim().toUpperCase() : null,
    status:
      paymentStatus === 'awaiting_payment'
        ? 'awaiting_payment'
        : orderPayload.layoutMode === 'bottega_liber'
        ? 'to_layout'
        : 'awaiting_payment',
    priority: orderPayload.priority || 'normal',
    priority_surcharge_amount: Number(orderPayload.prioritySurchargeAmount || 0),
    approved_for_production: false,
    layout_mode: orderPayload.layoutMode,
    layout_status: orderPayload.layoutMode === 'ready_file' ? 'file_pronto' : 'da_impaginare',
    needs_manual_layout: orderPayload.layoutMode === 'bottega_liber',
    dropbox_folder_url: resolvedDropboxFolderUrl,
    customer_snapshot: {
      nomeCliente: c.nomeCliente,
      email: user.role === 'private_client' ? user.email : c.email,
      telefono: c.telefono,
      nomeEvento: c.nomeEvento,
      dataEvento: c.dataEvento
    },
    shipping_snapshot: {
      indirizzo: c.indirizzo,
      citta: c.citta,
      cap: c.cap,
      provincia: c.provincia,
      noteSpedizione: c.noteSpedizione || null
    },
    fiscal_snapshot: {
      codiceFiscale: c.codiceFiscale,
      partitaIva: c.partitaIva || null,
      codiceSdi: c.codiceSdi || null,
      pec: c.pec || null,
      richiestaFattura: Boolean(c.richiestaFattura)
    },
    applied_price_list_id: user.assignedPriceListId || null,
    coupon_code: orderPayload.couponCode || null,
    subtotal: Number(orderPayload.subtotal || 0),
    discount_amount: Number(orderPayload.discountAmount || 0),
    tax_amount: Number(orderPayload.taxAmount || 0),
    total_amount: Number(orderPayload.totalAmount || 0),
    manual_commission_percent: orderPayload.manualCommissionPercentSnapshot ?? null,
    manual_commission_amount: orderPayload.manualCommissionAmount ?? null,
    payment_method: orderPayload.paymentMethod || 'stripe',
    payment_status: paymentStatus,
    unpaid_expires_at: orderPayload.unpaidExpiresAt || null,
    terms_accepted_at: orderPayload.termsAcceptedAt || new Date().toISOString(),
    pdf_generated: true
  };

  const { data: insertedOrder, error: insErr } = await userClient
    .from('orders')
    .insert(insertOrder)
    .select('*')
    .single();

  if (insErr || !insertedOrder) {
    return { error: insErr?.message || 'Errore salvataggio ordine su database.' };
  }

  // Insert child items (main_album, optional mini_album, optional extras)
  const itemRows: any[] = [
    {
      order_id: insertedOrder.id,
      item_type: 'main_album',
      label: `Album ${orderPayload.album.formato} · ${orderPayload.album.modello}`,
      quantity: 1,
      config_snapshot: orderPayload.album,
      unit_price: Number(orderPayload.subtotal || 0),
      total_price: Number(orderPayload.subtotal || 0)
    }
  ];

  if (orderPayload.miniAlbum?.enabled && orderPayload.miniAlbum.quantity > 0) {
    itemRows.push({
      order_id: insertedOrder.id,
      item_type: 'mini_album',
      label: `Mini Album ${orderPayload.miniAlbum.formato}`,
      quantity: Number(orderPayload.miniAlbum.quantity),
      config_snapshot: orderPayload.miniAlbum,
      unit_price: Number(orderPayload.miniAlbum.pricePerUnit || 0),
      total_price: Number(orderPayload.miniAlbum.pricePerUnit || 0) * Number(orderPayload.miniAlbum.quantity)
    });
  }

  for (const ex of orderPayload.selectedExtras || []) {
    itemRows.push({
      order_id: insertedOrder.id,
      item_type: 'extra',
      label: ex.name,
      quantity: Number(ex.quantity || 1),
      config_snapshot: ex,
      unit_price: Number(ex.unitPrice || 0),
      total_price: Number(ex.unitPrice || 0) * Number(ex.quantity || 1)
    });
  }

  await userClient.from('order_items').insert(itemRows);

  if (Array.isArray(orderPayload.packagings) && orderPayload.packagings.length > 0) {
    await userClient.from('order_packagings').insert(
      orderPayload.packagings.map(p => ({
        order_id: insertedOrder.id,
        modello: p.modello,
        materiale: p.materiale,
        colore: p.colore,
        quantity: Number(p.quantity || 1),
        info: p.info || '',
        price_per_unit: Number(p.pricePerUnit || 0)
      }))
    );
  }

  let insertedGroups: Array<{ id: string }> = [];
  if (Array.isArray(orderPayload.photoGroups) && orderPayload.photoGroups.length > 0) {
    const { data: pgRows } = await userClient
      .from('order_single_photo_groups')
      .insert(
        orderPayload.photoGroups.map(g => ({
          order_id: insertedOrder.id,
          label: g.label || 'Stampe Singole',
          formato: g.formato,
          carta: g.carta,
          quantity: Number(g.quantity || 1),
          packaging_modello: g.packagingModello || 'Nessuna',
          packaging_materiale: g.packagingMateriale || '',
          packaging_colore: g.packagingColore || '',
          packaging_quantity: Number(g.packagingQuantity || 0),
          indicazioni: g.indicazioni || 'Nessuna',
          unit_price: Number(g.unitPrice || 0),
          total_price: Number(g.totalPrice || 0)
        }))
      )
      .select('id');
    insertedGroups = pgRows || [];
  }

  // Link album & photo_group uploads to this persisted order (user JWT RLS enforces ownership)
  if (albumUploadIds.length > 0) {
    await userClient
      .from('order_uploads')
      .update({
        order_id: insertedOrder.id,
        scope: 'album',
        photo_group_id: null
      })
      .in('id', albumUploadIds)
      .eq('owner_user_id', user.id)
      .is('order_id', null);
  }

  if (Array.isArray(orderPayload.photoGroups) && insertedGroups.length > 0) {
    for (let idx = 0; idx < orderPayload.photoGroups.length; idx++) {
      const groupIdDb = insertedGroups[idx]?.id;
      if (!groupIdDb) continue;
      const gUploadIds = (orderPayload.photoGroups[idx].files || [])
        .map(f => f.uploadId)
        .filter((id): id is string => typeof id === 'string' && UUID_RE.test(id));
      if (gUploadIds.length > 0) {
        await userClient
          .from('order_uploads')
          .update({
            order_id: insertedOrder.id,
            scope: 'photo_group',
            photo_group_id: groupIdDb
          })
          .in('id', gUploadIds)
          .eq('owner_user_id', user.id)
          .is('order_id', null);
      }
    }
  }

  // Re-fetch hydrated order via RLS
  const [itRes, pkRes, pgRes, upRes] = await Promise.all([
    userClient.from('order_items').select('*').eq('order_id', insertedOrder.id),
    userClient.from('order_packagings').select('*').eq('order_id', insertedOrder.id),
    userClient.from('order_single_photo_groups').select('*').eq('order_id', insertedOrder.id),
    userClient.from('order_uploads').select('*').eq('order_id', insertedOrder.id)
  ]);

  return {
    order: assembleOrderRecord(
      insertedOrder,
      itRes.data || [],
      pkRes.data || [],
      pgRes.data || [],
      [],
      upRes.data || []
    )
  };
}

// ============================================================================
// 5. ADMIN WORKSPACE (USERS, PHOTOGRAPHERS, COUPONS, LEADS, AUDIT, EMAIL)
// ============================================================================
export async function fetchAdminWorkspaceFromPostgres(userClient: SupabaseClient): Promise<{
  users: UserAccount[];
  photographers: PhotographerProfile[];
  priceLists: PriceListDefinition[];
  coupons: CouponDefinition[];
  leads: MarketingLead[];
}> {
  const [usersRes, photosRes, plsRes, ovsRes, coupsRes, leadsRes] = await Promise.all([
    userClient.from('user_profiles').select('*').order('created_at', { ascending: false }),
    userClient.from('photographers').select('*').order('created_at', { ascending: false }),
    userClient.from('price_lists').select('*').order('created_at', { ascending: true }),
    userClient.from('price_list_overrides').select('*'),
    userClient.from('coupons').select('*').order('created_at', { ascending: false }),
    userClient.from('leads').select('*').order('last_active_at', { ascending: false })
  ]);

  const photoRows = photosRes.data || [];
  const photoByUserId = new Map<string, any>();
  for (const p of photoRows) {
    if (p.user_id) photoByUserId.set(p.user_id, p);
  }

  const users: UserAccount[] = (usersRes.data || []).map(row =>
    mapDbProfileToUserAccount(row, photoByUserId.get(row.id))
  );

  const photographers: PhotographerProfile[] = photoRows.map((p: any) => ({
    id: p.id,
    nomeStudio: p.nome_studio,
    titolare: p.titolare,
    email: p.email,
    telefono: p.telefono || '',
    referralCode: p.referral_code,
    scontoPercentuale: Number(p.sconto_percentuale || 0),
    provvigionePercentuale: Number(p.provvigione_percentuale || 0),
    statoApprovazione: p.stato_approvazione,
    pagamentoDifferitoAbilitato: Boolean(p.pagamento_differito_abilitato),
    assignedPriceListId: p.assigned_price_list_id || undefined,
    notes: p.notes || undefined
  }));

  const ovsByPl = new Map<string, any[]>();
  for (const ov of ovsRes.data || []) {
    if (!ovsByPl.has(ov.price_list_id)) ovsByPl.set(ov.price_list_id, []);
    ovsByPl.get(ov.price_list_id)!.push(ov);
  }
  const priceLists: PriceListDefinition[] = (plsRes.data || []).map(pl =>
    mapDbPriceListRow(pl, ovsByPl.get(pl.id) || [])
  );

  const coupons: CouponDefinition[] = (coupsRes.data || []).map((c: any) => ({
    id: c.id,
    code: c.code,
    discountType: c.discount_type === 'fixed' ? 'fixed' : 'percentage',
    value: Number(c.value || 0),
    minOrderAmount: Number(c.min_order_amount || 0),
    validUntil: c.valid_until || '',
    usageCount: Number(c.usage_count || 0),
    maxUsageLimit: c.max_usage_limit ?? undefined,
    status: c.status === 'inactive' ? 'disabled' : 'active'
  }));

  const leads: MarketingLead[] = (leadsRes.data || []).map((l: any) => ({
    id: l.id,
    email: l.email,
    name: l.name,
    phone: l.phone || undefined,
    createdAt: l.created_at,
    lastActiveAt: l.last_active_at,
    cartStatus: l.cart_status,
    albumDraftPreview: l.album_draft_preview || undefined,
    referralCode: l.referral_code || undefined,
    notes: l.notes || undefined
  }));

  return { users, photographers, priceLists, coupons, leads };
}

export async function fetchAuditLogsFromPostgres(userClient: SupabaseClient): Promise<AdminAuditEntry[]> {
  const { data } = await userClient
    .from('admin_audit_logs')
    .select('*')
    .order('timestamp', { ascending: false })
    .limit(500);
  return (data || []).map((row: any) => ({
    id: row.id,
    timestamp: row.timestamp,
    actorUserId: row.actor_user_id || '',
    actorName: row.actor_name,
    actorEmail: row.actor_email,
    entityType: row.entity_type,
    entityId: row.entity_id || undefined,
    summary: row.summary,
    beforeSummary: row.before_summary || undefined,
    afterSummary: row.after_summary || undefined
  }));
}

export async function fetchEmailSettingsFromPostgres(userClient: SupabaseClient): Promise<EmailSettingsConfig | null> {
  const { data } = await userClient.from('email_settings').select('*').eq('id', 1).maybeSingle();
  if (!data) return null;
  return {
    provider: data.provider || 'resend',
    fromEmail: data.from_email || 'ordini@bottegaliber.it',
    fromName: data.from_name || 'Bottega Liber Atelier',
    templates: data.templates || {}
  };
}

export async function fetchEmailLogsFromPostgres(userClient: SupabaseClient): Promise<EmailLogEntry[]> {
  const { data } = await userClient
    .from('email_logs')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(500);
  return (data || []).map((row: any) => ({
    id: row.id,
    timestamp: row.created_at,
    to: row.recipient,
    templateKey: row.template_key,
    subject: row.subject,
    orderNumber: row.order_number || undefined,
    hasPdfAttachment: Boolean(row.has_pdf_attachment),
    status: row.status,
    provider: row.provider,
    detail: row.detail || undefined
  }));
}
