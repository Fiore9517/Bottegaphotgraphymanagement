import {
  DynamicCatalogConfig,
  PricingRulesConfig
} from '../types';
import {
  syncAdminCatalogToServer,
  syncAdminPricingRulesToServer
} from './apiClient';
import { isDemoLoginEnabled } from './supabaseClient';
import {
  ALBUM_FORMATS,
  BLOCK_TYPES,
  PAPER_TYPES,
  ALBUM_MODELS,
  MATERIALE_OPTIONS,
  MODELLO_MATERIALE_MAP,
  MODELLO_PERSONALIZZAZIONE_MAP,
  PACKAGING_MODELS,
  PACKAGING_MATERIAL_MAP,
  SINGLE_PHOTO_FORMATS,
  LAYOUT_MODES_INFO
} from './catalogData';

const LEGACY_CATALOG_STORAGE_KEYS = [
  'bottega_liber_dynamic_catalog_v1',
  'bottega_liber_dynamic_catalog_v2',
  'bottega_liber_pricing_rules_v1',
  'bottega_liber_pricing_rules_v2'
];

const DEFAULT_PACKAGING_PRICES: Record<string, { base: number; b2b: number; desc: string }> = {
  WOODSUITECASE: { base: 75, b2b: 56, desc: 'Valigetta artigianale in vero legno massello con chiusura in metallo.' },
  WOODBOX: { base: 55, b2b: 42, desc: 'Cofanetto rigido in legno naturale con coperchio personalizzabile.' },
  WOODLUX: { base: 65, b2b: 49, desc: 'Box in legno con rivestimento esterno in tela o velluto a scelta.' },
  PLEXIBOX: { base: 55, b2b: 42, desc: 'Custodia espositiva trasparente in plexiglass ad alto spessore.' },
  'PAPER BOX': { base: 30, b2b: 22, desc: 'Scatola rigida sartoriale rivestita in carta pregiata su misura.' },
  ESSENCE: { base: 45, b2b: 34, desc: 'Custodia morbida sagomata in vera pelle Pull-Up o Elegance.' },
  'COTTON BAG': { base: 25, b2b: 19, desc: 'Sacca protettiva in cotone organico naturale con coulisse.' }
};

const DEFAULT_CUSTOMIZATIONS: { name: string; priceDelta: number; requiresText: boolean; requiresLogo: boolean; description: string }[] = [
  { name: 'Nessuna', priceDelta: 0, requiresText: false, requiresLogo: false, description: 'Copertina pulita senza incisioni o applicazioni.' },
  { name: 'Clichè', priceDelta: 40, requiresText: true, requiresLogo: true, description: 'Stampa tradizionale a caldo con matrice in ottone.' },
  { name: 'Transfer Oro', priceDelta: 25, requiresText: true, requiresLogo: true, description: 'Stampa laminata in lamina oro lucido o satinato.' },
  { name: 'Transfer Argento', priceDelta: 25, requiresText: true, requiresLogo: true, description: 'Stampa laminata in lamina argento.' },
  { name: 'Logo Cliente', priceDelta: 20, requiresText: false, requiresLogo: true, description: 'Applicazione logo personale dello studio o degli sposi.' },
  { name: 'Laser', priceDelta: 15, requiresText: true, requiresLogo: false, description: 'Incisione laser di precisione su legno, pietra o pelle.' },
  { name: 'Plexi 6x6', priceDelta: 30, requiresText: false, requiresLogo: false, description: 'Inserto centrale fotografico protetto da plexiglass 6x6 cm.' },
  { name: 'Pumo (Azzurro)', priceDelta: 35, requiresText: false, requiresLogo: false, description: 'Pumo pugliese artigianale in ceramica smaltata azzurra.' },
  { name: 'Pumo (Bianco)', priceDelta: 35, requiresText: false, requiresLogo: false, description: 'Pumo pugliese artigianale in ceramica bianca.' },
  { name: 'Pumo (Giallo Ocra)', priceDelta: 35, requiresText: false, requiresLogo: false, description: 'Pumo pugliese artigianale in ceramica ocra.' },
  { name: 'Pumo (Verde Rosa)', priceDelta: 35, requiresText: false, requiresLogo: false, description: 'Pumo pugliese artigianale bicolore verde e rosa.' },
  { name: 'Cactus Verde', priceDelta: 35, requiresText: false, requiresLogo: false, description: 'Elemento decorativo in ceramica artigianale cactus verde.' },
  { name: 'Foto (7x21)', priceDelta: 30, requiresText: false, requiresLogo: false, description: 'Finestratura panoramica 7x21 cm incassata nella copertina.' },
  { name: 'Logo (8x8)', priceDelta: 25, requiresText: false, requiresLogo: true, description: 'Placca centrale quadrata 8x8 cm personalizzata.' },
  { name: 'Grafica', priceDelta: 20, requiresText: true, requiresLogo: true, description: 'Copertina interamente illustrata con grafica ad hoc.' }
];

export const INITIAL_DYNAMIC_CATALOG: DynamicCatalogConfig = {
  formats: ALBUM_FORMATS.map(f => ({ ...f, active: true })),
  blockTypes: BLOCK_TYPES.map(b => ({
    ...b,
    priceDelta: 0,
    active: true
  })),
  papers: PAPER_TYPES.map(p => ({
    ...p,
    photographerPriceDelta: Math.round(p.priceDelta * 0.75),
    active: true
  })),
  models: ALBUM_MODELS.map(m => ({
    id: m.id,
    name: m.name,
    description: m.description,
    basePriceDelta: 0,
    allowedMaterials: [...(MODELLO_MATERIALE_MAP[m.id] || [])],
    allowedCustomizations: [...(MODELLO_PERSONALIZZAZIONE_MAP[m.id] || ['Nessuna'])],
    active: true
  })),
  materials: Object.entries(MATERIALE_OPTIONS).map(([name, colors]) => ({
    id: `mat-${name.toLowerCase().replace(/\s+/g, '-')}`,
    name,
    scope: 'both' as const,
    priceDelta: 0,
    colors: colors.map(c => ({ name: c, active: true })),
    active: true
  })),
  customizations: DEFAULT_CUSTOMIZATIONS.map(c => ({
    id: `cust-${c.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
    name: c.name,
    description: c.description,
    priceDelta: c.priceDelta,
    photographerPriceDelta: Math.round(c.priceDelta * 0.75),
    requiresText: c.requiresText,
    requiresLogo: c.requiresLogo,
    active: true
  })),
  packagingCatalog: PACKAGING_MODELS.map(modello => {
    const pricing = DEFAULT_PACKAGING_PRICES[modello] || {
      base: 45,
      b2b: 34,
      desc: 'Confezione artigianale su misura.'
    };
    return {
      id: `pkg-${modello.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      modello,
      description: pricing.desc,
      basePrice: pricing.base,
      photographerPrice: pricing.b2b,
      allowedMaterials: [...(PACKAGING_MATERIAL_MAP[modello] || ['Carta'])],
      active: true
    };
  }),
  singlePhotoFormats: SINGLE_PHOTO_FORMATS.map(s => ({
    ...s,
    active: true
  })),
  layoutModes: LAYOUT_MODES_INFO.map(l => ({
    id: l.id,
    title: l.title,
    subtitle: l.subtitle,
    description: l.description,
    fee: l.fee,
    photographerFee: Math.round(l.fee * 0.75),
    active: true
  })),
  extras: [
    {
      id: 'extra-usb-legno',
      name: 'Chiavetta USB Legno + Incisione',
      category: 'extra',
      description: 'Chiavetta USB 3.0 32GB in legno di noce con cofanetto inciso coordinato.',
      basePrice: 28,
      photographerPrice: 20,
      variants: ['Noce', 'Acero', 'Bianco Lino'],
      compatibilityRules: 'Abbinabile a tutti i box Woodbox, Woodlux e Woodsuitcase',
      active: true
    },
    {
      id: 'extra-velina-oro',
      name: 'Velina Protettiva Intestata',
      category: 'personalizzazioni',
      description: 'Prima pagina in carta velina traslucida con nomi degli sposi e data evento.',
      basePrice: 15,
      photographerPrice: 11,
      variants: ['Nero Opaco', 'Oro Caldo', 'Argento'],
      compatibilityRules: 'Compatibile con rilegatura Traditional e Photobook',
      active: true
    }
  ]
};

export const INITIAL_PRICING_RULES: PricingRulesConfig = {
  includedPages: 30,
  extraPagePricePublic: 2.5,
  extraPagePricePhotographer: 2.0,
  miniAlbumBasePricePublic: 65,
  miniAlbumBasePricePhotographer: 48,
  miniAlbumPaperDeltaMultiplier: 0.5,
  taxRatePercent: 22,
  quantityTiers: [
    {
      id: 'tier-mini-2',
      label: 'Coppia Mini Album Genitori (2+ pz)',
      minQuantity: 2,
      discountPercent: 0,
      appliesTo: 'mini_album',
      active: true
    },
    {
      id: 'tier-mini-4',
      label: 'Set Famiglia Mini Album (4+ pz)',
      minQuantity: 4,
      discountPercent: 10,
      appliesTo: 'mini_album',
      active: true
    },
    {
      id: 'tier-stampe-20',
      label: 'Volume Stampe Singole (20+ stampe)',
      minQuantity: 20,
      discountPercent: 10,
      appliesTo: 'single_photos',
      active: true
    }
  ],
  surcharges: [],
  priorityPricingEnabled: false,
  prioritySurcharges: {
    normal: {
      type: 'fixed',
      amount: 0,
      byRole: { private_client: 0, photographer: 0, affiliated_client: 0 }
    },
    high: {
      type: 'fixed',
      amount: 0,
      byRole: { private_client: 0, photographer: 0, affiliated_client: 0 }
    },
    urgent: {
      type: 'fixed',
      amount: 0,
      byRole: { private_client: 0, photographer: 0, affiliated_client: 0 }
    }
  }
};

function createUnpricedStructuralCatalog(): DynamicCatalogConfig {
  return {
    formats: INITIAL_DYNAMIC_CATALOG.formats.map(f => ({ ...f, basePrice: 0, photographerPrice: 0 })),
    blockTypes: INITIAL_DYNAMIC_CATALOG.blockTypes.map(b => ({ ...b, priceDelta: 0 })),
    papers: INITIAL_DYNAMIC_CATALOG.papers.map(p => ({ ...p, priceDelta: 0, photographerPriceDelta: 0 })),
    models: INITIAL_DYNAMIC_CATALOG.models.map(m => ({ ...m, basePriceDelta: 0 })),
    materials: INITIAL_DYNAMIC_CATALOG.materials.map(m => ({ ...m, priceDelta: 0 })),
    customizations: INITIAL_DYNAMIC_CATALOG.customizations.map(c => ({ ...c, priceDelta: 0, photographerPriceDelta: 0 })),
    packagingCatalog: INITIAL_DYNAMIC_CATALOG.packagingCatalog.map(p => ({ ...p, basePrice: 0, photographerPrice: 0 })),
    singlePhotoFormats: INITIAL_DYNAMIC_CATALOG.singlePhotoFormats.map(s => ({ ...s, unitPrice: 0, photographerPrice: 0 })),
    layoutModes: INITIAL_DYNAMIC_CATALOG.layoutModes.map(l => ({ ...l, fee: 0, photographerFee: 0 })),
    extras: INITIAL_DYNAMIC_CATALOG.extras.map(e => ({ ...e, basePrice: 0, photographerPrice: 0 }))
  };
}

function createUnpricedRules(): PricingRulesConfig {
  return {
    includedPages: 30,
    extraPagePricePublic: 0,
    extraPagePricePhotographer: 0,
    miniAlbumBasePricePublic: 0,
    miniAlbumBasePricePhotographer: 0,
    miniAlbumPaperDeltaMultiplier: 0,
    taxRatePercent: 22,
    quantityTiers: [],
    surcharges: [],
    priorityPricingEnabled: false,
    prioritySurcharges: {
      normal: { type: 'fixed', amount: 0 },
      high: { type: 'fixed', amount: 0 },
      urgent: { type: 'fixed', amount: 0 }
    }
  };
}

export function purgeLegacyCatalogStorage(): void {
  if (typeof window === 'undefined') return;
  try {
    for (const key of LEGACY_CATALOG_STORAGE_KEYS) {
      window.localStorage.removeItem(key);
    }
  } catch {
    // ignore storage access issues
  }
}

purgeLegacyCatalogStorage();

let inMemoryCatalog: DynamicCatalogConfig = isDemoLoginEnabled()
  ? INITIAL_DYNAMIC_CATALOG
  : createUnpricedStructuralCatalog();

let inMemoryPricingRules: PricingRulesConfig = isDemoLoginEnabled()
  ? INITIAL_PRICING_RULES
  : createUnpricedRules();

function sanitizeDynamicCatalog(parsed: any): DynamicCatalogConfig {
  const mergedLayoutModes = (parsed?.layoutModes || INITIAL_DYNAMIC_CATALOG.layoutModes)
    .filter((l: any) => l && (l.id === 'ready_file' || l.id === 'bottega_liber'));
  const finalLayoutModes =
    mergedLayoutModes.length > 0 ? mergedLayoutModes : INITIAL_DYNAMIC_CATALOG.layoutModes;

  return {
    ...INITIAL_DYNAMIC_CATALOG,
    ...parsed,
    layoutModes: finalLayoutModes
  };
}

export function hydrateCatalogFromServer(
  catalog?: DynamicCatalogConfig | null,
  pricingRules?: PricingRulesConfig | null
): void {
  if (catalog) {
    inMemoryCatalog = sanitizeDynamicCatalog(catalog);
  }
  if (pricingRules) {
    inMemoryPricingRules = {
      ...INITIAL_PRICING_RULES,
      ...pricingRules,
      priorityPricingEnabled: Boolean(pricingRules.priorityPricingEnabled),
      prioritySurcharges: {
        ...INITIAL_PRICING_RULES.prioritySurcharges,
        ...(pricingRules.prioritySurcharges || {})
      }
    };
  }
}

export function clearCatalogCache(): void {
  purgeLegacyCatalogStorage();
  inMemoryCatalog = isDemoLoginEnabled()
    ? INITIAL_DYNAMIC_CATALOG
    : createUnpricedStructuralCatalog();
  inMemoryPricingRules = isDemoLoginEnabled()
    ? INITIAL_PRICING_RULES
    : createUnpricedRules();
}

export function getStoredDynamicCatalog(): DynamicCatalogConfig {
  return inMemoryCatalog;
}

export function saveDynamicCatalog(catalog: DynamicCatalogConfig): void {
  inMemoryCatalog = sanitizeDynamicCatalog(catalog);
  void syncAdminCatalogToServer(inMemoryCatalog);
}

export function getStoredPricingRules(): PricingRulesConfig {
  return inMemoryPricingRules;
}

export function savePricingRules(rules: PricingRulesConfig): void {
  inMemoryPricingRules = {
    ...INITIAL_PRICING_RULES,
    ...rules,
    priorityPricingEnabled: Boolean(rules.priorityPricingEnabled),
    prioritySurcharges: {
      ...INITIAL_PRICING_RULES.prioritySurcharges,
      ...(rules.prioritySurcharges || {})
    }
  };
  void syncAdminPricingRulesToServer(inMemoryPricingRules);
}
