import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import { createClient } from '@supabase/supabase-js';

dotenv.config();

interface LegacyDb {
  users?: any[];
  photographers?: any[];
  orders?: any[];
  priceLists?: any[];
  catalog?: {
    formats?: any[];
    blockTypes?: any[];
    papers?: any[];
    models?: any[];
    materials?: any[];
    customizations?: any[];
    packagingCatalog?: any[];
    singlePhotoFormats?: any[];
    layoutModes?: any[];
    extras?: any[];
  };
  pricingRules?: any;
  coupons?: any[];
  leads?: any[];
  uploads?: Record<string, any>;
  orderSequence?: number;
}

interface MigrationPlanReport {
  sourceFile: string;
  generatedAt: string;
  mode: 'dry_run' | 'execute';
  includedCatalogItems: number;
  includedVariants: number;
  includedCompatibilityRules: number;
  includedPriceLists: number;
  includedPriceListOverrides: number;
  includedCoupons: number;
  includedPricingRules: boolean;
  excludedCounts: {
    demoUsers: number;
    demoPhotographers: number;
    demoOrders: number;
    demoLeads: number;
    demoUploads: number;
  };
  breakdownByCategory: Record<string, number>;
  priceListSummaries: Array<{ code: string; name: string; targetRole: string; discountType: string; discountValue: number; overridesCount: number }>;
  couponSummaries: Array<{ code: string; discountType: string; value: number; status: string }>;
  notes: string[];
}

function buildMigrationBundle(db: LegacyDb) {
  const catalog = db.catalog || {};
  const items: any[] = [];
  const variants: any[] = [];
  const compatibility: any[] = [];
  const itemIds = new Set<string>();

  const pushItem = (item: any) => {
    if (!itemIds.has(item.id)) {
      itemIds.add(item.id);
      items.push(item);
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
    (m.colors || []).forEach((c: any, cIdx: number) => {
      variants.push({
        catalog_item_id: id,
        variant_name: typeof c === 'string' ? c : c.name,
        variant_type: 'color',
        hex_code: typeof c === 'object' ? c.hex || null : null,
        price_delta: 0,
        active: typeof c === 'object' ? c.active !== false : true,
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

    (m.allowedMaterials || []).forEach((matName: string) => {
      const targetId = materialNameToId.get(String(matName).toLowerCase());
      if (targetId) {
        compatibility.push({
          parent_item_id: modelId,
          allowed_item_id: targetId,
          relation_type: 'model_material'
        });
      }
    });

    (m.allowedCustomizations || []).forEach((custName: string) => {
      const targetId = customNameToId.get(String(custName).toLowerCase());
      if (targetId) {
        compatibility.push({
          parent_item_id: modelId,
          allowed_item_id: targetId,
          relation_type: 'model_customization'
        });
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

    (pkg.allowedMaterials || []).forEach((matName: string) => {
      const targetId = materialNameToId.get(String(matName).toLowerCase());
      if (targetId) {
        compatibility.push({
          parent_item_id: pkgId,
          allowed_item_id: targetId,
          relation_type: 'packaging_material'
        });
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
    .filter((l: any) => l.id === 'ready_file' || l.id === 'bottega_liber')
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
    (ex.variants || []).forEach((v: string, vIdx: number) => {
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

  const priceLists: any[] = [];
  const priceListOverrides: any[] = [];
  (db.priceLists || []).forEach(pl => {
    priceLists.push({
      legacy_id: pl.id,
      code: pl.code,
      name: pl.name,
      target_role: pl.targetRole || 'private_client',
      discount_type: pl.discountType || 'percentage',
      discount_value: Number(pl.discountValue ?? pl.discountPercent ?? 0),
      valid_from: pl.validFrom || null,
      valid_to: pl.validTo || null,
      included_product_ids: Array.isArray(pl.includedProductIds) ? pl.includedProductIds : [],
      status: pl.status === 'inactive' ? 'inactive' : 'active',
      is_default: Boolean(pl.isDefault),
      description: pl.description || ''
    });

    Object.entries(pl.productOverrides || {}).forEach(([k, v]) => {
      priceListOverrides.push({
        price_list_code: pl.code,
        target_scope: 'product',
        target_key: k,
        override_type: 'fixed',
        override_value: Number(v || 0)
      });
    });

    Object.entries(pl.layoutModeOverrides || {}).forEach(([k, v]) => {
      priceListOverrides.push({
        price_list_code: pl.code,
        target_scope: 'layout_mode',
        target_key: k,
        override_type: 'fixed',
        override_value: Number(v || 0)
      });
    });

    Object.entries(pl.priorityOverrides || {}).forEach(([k, v]: [string, any]) => {
      if (v && typeof v === 'object') {
        priceListOverrides.push({
          price_list_code: pl.code,
          target_scope: 'priority',
          target_key: k,
          override_type: v.type === 'percentage' ? 'percentage' : 'fixed',
          override_value: Number(v.amount || 0)
        });
      }
    });
  });

  const coupons = (db.coupons || []).map(c => ({
    code: String(c.code).trim().toUpperCase(),
    discount_type: c.discountType === 'fixed' ? 'fixed' : 'percentage',
    value: Number(c.value || 0),
    min_order_amount: Number(c.minOrderAmount || 0),
    valid_until: c.validUntil || null,
    usage_count: 0, // reset demo usage count for real launch
    max_usage_limit: c.maxUsageLimit ?? null,
    status: c.status === 'inactive' ? 'inactive' : 'active'
  }));

  const pricingRules = db.pricingRules
    ? {
        included_pages: Number(db.pricingRules.includedPages || 30),
        extra_page_price_public: Number(db.pricingRules.extraPagePricePublic || 4),
        extra_page_price_photographer: Number(db.pricingRules.extraPagePricePhotographer || 3),
        mini_album_base_price_public: Number(db.pricingRules.miniAlbumBasePricePublic || 80),
        mini_album_base_price_photographer: Number(db.pricingRules.miniAlbumBasePricePhotographer || 60),
        mini_album_paper_delta_multiplier: Number(db.pricingRules.miniAlbumPaperDeltaMultiplier || 0.5),
        tax_rate_percent: Number(db.pricingRules.taxRatePercent || 22),
        quantity_tiers: db.pricingRules.quantityTiers || [],
        surcharges: db.pricingRules.surcharges || [],
        priority_pricing_enabled: Boolean(db.pricingRules.priorityPricingEnabled),
        priority_surcharges: db.pricingRules.prioritySurcharges || {
          normal: { type: 'fixed', amount: 0 },
          high: { type: 'fixed', amount: 0 },
          urgent: { type: 'fixed', amount: 0 }
        },
        deferred_photographer_enabled: db.pricingRules.deferredPhotographerEnabled !== false,
        unpaid_order_expiry_days: 7,
        unpaid_files_retention_policy: 'archive_then_delete_after_30d'
      }
    : null;

  return {
    items,
    variants,
    compatibility,
    priceLists,
    priceListOverrides,
    coupons,
    pricingRules
  };
}

async function executeMigration(bundle: ReturnType<typeof buildMigrationBundle>) {
  const sbUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
  const sbKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();

  if (!sbUrl || !sbKey) {
    console.error(
      '\n[BLOCCATO] Impossibile eseguire --execute: imposta SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY nel file .env (dopo aver applicato le migrazioni SQL 001..005 su Supabase).'
    );
    process.exit(2);
  }

  const svc = createClient(sbUrl, sbKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
  });

  if (bundle.items.length > 0) {
    const { error } = await svc.from('catalog_items').upsert(bundle.items, { onConflict: 'id' });
    if (error) throw new Error(`catalog_items upsert error: ${error.message}`);
  }

  if (bundle.variants.length > 0) {
    const { error } = await svc
      .from('catalog_variants')
      .upsert(bundle.variants, { onConflict: 'catalog_item_id,variant_type,variant_name' });
    if (error) throw new Error(`catalog_variants upsert error: ${error.message}`);
  }

  if (bundle.compatibility.length > 0) {
    const { error } = await svc
      .from('catalog_compatibility')
      .upsert(bundle.compatibility, { onConflict: 'parent_item_id,allowed_item_id,relation_type' });
    if (error) throw new Error(`catalog_compatibility upsert error: ${error.message}`);
  }

  if (bundle.priceLists.length > 0) {
    const dbLists = bundle.priceLists.map(({ legacy_id: _legacy, ...rest }) => rest);
    const { error } = await svc.from('price_lists').upsert(dbLists, { onConflict: 'code' });
    if (error) throw new Error(`price_lists upsert error: ${error.message}`);

    if (bundle.priceListOverrides.length > 0) {
      const { data: savedLists, error: listFetchErr } = await svc
        .from('price_lists')
        .select('id, code');
      if (listFetchErr) throw new Error(`price_lists fetch error: ${listFetchErr.message}`);
      const idByCode = new Map((savedLists || []).map(row => [String(row.code), String(row.id)]));
      const overrideRows = bundle.priceListOverrides
        .map(ov => {
          const plId = idByCode.get(ov.price_list_code);
          if (!plId) return null;
          return {
            price_list_id: plId,
            target_scope: ov.target_scope,
            target_key: ov.target_key,
            override_type: ov.override_type,
            override_value: ov.override_value
          };
        })
        .filter((r): r is NonNullable<typeof r> => Boolean(r));

      if (overrideRows.length > 0) {
        const { error: ovErr } = await svc
          .from('price_list_overrides')
          .upsert(overrideRows, { onConflict: 'price_list_id,target_scope,target_key' });
        if (ovErr) throw new Error(`price_list_overrides upsert error: ${ovErr.message}`);
      }
    }
  }

  if (bundle.coupons.length > 0) {
    const { error } = await svc.from('coupons').upsert(bundle.coupons, { onConflict: 'code' });
    if (error) throw new Error(`coupons upsert error: ${error.message}`);
  }

  if (bundle.pricingRules) {
    const { error } = await svc
      .from('pricing_rules')
      .upsert({ id: 1, ...bundle.pricingRules }, { onConflict: 'id' });
    if (error) throw new Error(`pricing_rules upsert error: ${error.message}`);
  }

  await svc.from('admin_audit_logs').insert({
    actor_user_id: null,
    actor_name: 'Migrazione JSON -> PostgreSQL',
    actor_email: 'system@bottegaliber.it',
    entity_type: 'migration',
    summary: `Importati ${bundle.items.length} prodotti catalogo, ${bundle.variants.length} varianti, ${bundle.compatibility.length} regole compatibilità, ${bundle.priceLists.length} listini, ${bundle.coupons.length} coupon e regole prezzi da data/bottega-db.json (dati demo esclusi)`
  });

  console.log('\n[COMPLETATO] Migrazione selettiva eseguita con successo su Supabase PostgreSQL (dati demo esclusi).');
}

async function main() {
  const execute = process.argv.includes('--execute');
  const sourcePath = path.resolve(process.cwd(), 'data', 'bottega-db.json');

  if (!fs.existsSync(sourcePath)) {
    console.error(`File sorgente non trovato: ${sourcePath}`);
    process.exit(1);
  }

  const rawDb: LegacyDb = JSON.parse(fs.readFileSync(sourcePath, 'utf-8'));
  const bundle = buildMigrationBundle(rawDb);

  const breakdown: Record<string, number> = {};
  bundle.items.forEach(item => {
    breakdown[item.category] = (breakdown[item.category] || 0) + 1;
  });

  const report: MigrationPlanReport = {
    sourceFile: 'data/bottega-db.json',
    generatedAt: new Date().toISOString(),
    mode: execute ? 'execute' : 'dry_run',
    includedCatalogItems: bundle.items.length,
    includedVariants: bundle.variants.length,
    includedCompatibilityRules: bundle.compatibility.length,
    includedPriceLists: bundle.priceLists.length,
    includedPriceListOverrides: bundle.priceListOverrides.length,
    includedCoupons: bundle.coupons.length,
    includedPricingRules: Boolean(bundle.pricingRules),
    excludedCounts: {
      demoUsers: (rawDb.users || []).length,
      demoPhotographers: (rawDb.photographers || []).length,
      demoOrders: (rawDb.orders || []).length,
      demoLeads: (rawDb.leads || []).length,
      demoUploads: Object.keys(rawDb.uploads || {}).length
    },
    breakdownByCategory: breakdown,
    priceListSummaries: bundle.priceLists.map(pl => ({
      code: pl.code,
      name: pl.name,
      targetRole: pl.target_role,
      discountType: pl.discount_type,
      discountValue: pl.discount_value,
      overridesCount: bundle.priceListOverrides.filter(o => o.price_list_code === pl.code).length
    })),
    couponSummaries: bundle.coupons.map(c => ({
      code: c.code,
      discountType: c.discount_type,
      value: c.value,
      status: c.status
    })),
    notes: [
      'Utenti, fotografi, ordini, lead e upload di prova vengono ESCLUSI come richiesto.',
      'I contatori usage_count dei coupon vengono azzerati per l’avvio in produzione.',
      `Sequenza ordini nel JSON locale (${rawDb.orderSequence || 0}) NON importata di default: la sequenza PostgreSQL partirà da BL-${new Date().getFullYear()}-000001.`
    ]
  };

  console.log(JSON.stringify(report, null, 2));

  if (execute) {
    await executeMigration(bundle);
  }
}

main().catch(err => {
  console.error('Errore migrazione:', err);
  process.exit(1);
});
