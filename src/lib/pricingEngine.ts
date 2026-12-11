import type {
  AlbumConfig,
  MiniAlbumConfig,
  PackagingItem,
  SinglePhotoGroup,
  LayoutMode,
  OrderPriority,
  PhotographerProfile,
  ClientPriceList,
  DynamicCatalogConfig,
  PricingRulesConfig,
  PriceListDefinition,
  OrderExtraSelection
} from '../types/index.ts';

export interface PricingBreakdown {
  albumBasePrice: number;
  albumPaperDelta: number;
  albumModelDelta: number;
  albumCustomizationDelta: number;
  albumPagesExtra: number;
  albumTotal: number;

  miniAlbumUnitPrice: number;
  miniAlbumTotal: number;

  packagingsTotal: number;
  photoGroupsTotal: number;
  extrasTotal: number;

  layoutFee: number;
  prioritySurchargeAmount: number;
  surchargesTotal: number;
  subtotal: number;
  manualDiscountAmount: number;
  couponDiscountAmount: number;
  discountAmount: number;
  taxAmount: number;
  totalAmount: number;

  commissionAmount: number;
  isPhotographerPrice: boolean;
  appliedPriceList: ClientPriceList;
  appliedPriceListName?: string;
}

function isPriceListValidNow(pl?: PriceListDefinition | null): boolean {
  if (!pl || pl.status !== 'active') return false;
  const today = new Date().toISOString().slice(0, 10);
  if (pl.validFrom && today < pl.validFrom) return false;
  if (pl.validTo && today > pl.validTo) return false;
  return true;
}

function isProductIncludedInPriceList(pl: PriceListDefinition | null | undefined, productKey: string): boolean {
  if (!pl || !pl.includedProductIds || pl.includedProductIds.length === 0) return true;
  return pl.includedProductIds.includes(productKey);
}

export interface CalculateOrderPricingParams {
  album: AlbumConfig;
  miniAlbum: MiniAlbumConfig;
  packagings: PackagingItem[];
  photoGroups: SinglePhotoGroup[];
  selectedExtras?: OrderExtraSelection[];
  layoutMode: LayoutMode;
  priority?: OrderPriority;
  photographer?: PhotographerProfile | null;
  clientPriceList?: ClientPriceList;
  priceListObj?: PriceListDefinition | null;
  assignedDiscountPercent?: number;
  manualDiscountType?: 'percentage' | 'fixed';
  manualDiscountValue?: number;
  couponDiscountPercent?: number;
  couponDiscountType?: 'percentage' | 'fixed';
  couponDiscountValue?: number;
  catalog: DynamicCatalogConfig;
  pricingRules: PricingRulesConfig;
}

export function calculateOrderPricingPure(params: CalculateOrderPricingParams): PricingBreakdown {
  const {
    album,
    miniAlbum,
    packagings,
    photoGroups,
    selectedExtras = [],
    layoutMode,
    priority = 'normal',
    photographer,
    clientPriceList = 'standard_public',
    priceListObj,
    assignedDiscountPercent,
    manualDiscountType = 'percentage',
    manualDiscountValue,
    couponDiscountPercent = 0,
    couponDiscountType = 'percentage',
    couponDiscountValue = 0,
    catalog,
    pricingRules
  } = params;

  const isPhotographerPrice =
    clientPriceList === 'photographer_b2b' ||
    Boolean(photographer && photographer.statoApprovazione === 'approved' && !params.clientPriceList?.startsWith('affiliated'));

  const isAffiliatedClient = clientPriceList === 'affiliated_client';
  const activePriceList = isPriceListValidNow(priceListObj) ? priceListObj! : null;

  const listDiscountPct = activePriceList
    ? (activePriceList.discountType === 'percentage' ? activePriceList.discountValue : 0)
    : (isPhotographerPrice
        ? (photographer?.scontoPercentuale ?? assignedDiscountPercent ?? 25)
        : (typeof assignedDiscountPercent === 'number' ? assignedDiscountPercent : (isAffiliatedClient ? 10 : 0)));

  const listFixedDiscount = activePriceList && activePriceList.discountType === 'fixed'
    ? activePriceList.discountValue
    : 0;

  const applyPctDiscount = (baseAmount: number, productKey?: string): number => {
    if (activePriceList && productKey && typeof activePriceList.productOverrides?.[productKey] === 'number') {
      return activePriceList.productOverrides[productKey];
    }
    if (productKey && !isProductIncludedInPriceList(activePriceList, productKey)) {
      return baseAmount;
    }
    if (listDiscountPct > 0) {
      return Math.round(baseAmount * (1 - listDiscountPct / 100));
    }
    return baseAmount;
  };

  // 1. Album Base Price
  const activeFormats = catalog.formats.filter(f => f.active !== false);
  const formatObj = activeFormats.find(f => f.id === album.formato) || catalog.formats[0];
  const formatOverrideKey = `format:${formatObj.id}`;
  let albumBasePrice = formatObj.basePrice;

  if (activePriceList && typeof activePriceList.productOverrides?.[formatOverrideKey] === 'number') {
    albumBasePrice = activePriceList.productOverrides[formatOverrideKey];
  } else if (isPhotographerPrice) {
    albumBasePrice = listDiscountPct === 25 && !activePriceList
      ? formatObj.photographerPrice
      : applyPctDiscount(formatObj.basePrice, formatOverrideKey);
  } else {
    albumBasePrice = applyPctDiscount(formatObj.basePrice, formatOverrideKey);
  }

  // Paper delta
  const paperObj = catalog.papers.find(p => p.id === album.tipologiaCarta) || catalog.papers[0];
  const albumPaperDelta = isPhotographerPrice
    ? (paperObj.photographerPriceDelta ?? Math.round(paperObj.priceDelta * (1 - listDiscountPct / 100)))
    : Math.round(paperObj.priceDelta * (1 - (listDiscountPct > 0 ? listDiscountPct : 0) / 100));

  // Model & Material & Block & Customization deltas
  const modelObj = catalog.models.find(m => m.id === album.modello || m.name === album.modello);
  const materialObj = catalog.materials.find(m => m.name === album.materiale);
  const blockObj = catalog.blockTypes.find(b => b.id === album.tipologiaBlocco);
  const customObj = catalog.customizations.find(c => c.name === album.personalizzazioneCover);

  const albumModelDelta =
    (modelObj?.basePriceDelta || 0) +
    (materialObj?.priceDelta || 0) +
    (blockObj?.priceDelta || 0);

  const albumCustomizationDelta = customObj
    ? (isPhotographerPrice
        ? (customObj.photographerPriceDelta ?? Math.round(customObj.priceDelta * (1 - listDiscountPct / 100)))
        : customObj.priceDelta)
    : 0;

  // Extra pages
  const includedPages = pricingRules.includedPages || 30;
  const extraPages = Math.max(0, (album.numeroInterni || includedPages) - includedPages);
  const extraPageRate = isPhotographerPrice
    ? (pricingRules.extraPagePricePhotographer ?? 2.0)
    : (pricingRules.extraPagePricePublic ?? 2.5);
  const albumPagesExtra = +(extraPages * extraPageRate).toFixed(2);

  const albumTotal = +(
    albumBasePrice +
    albumPaperDelta +
    albumModelDelta +
    albumCustomizationDelta +
    albumPagesExtra
  ).toFixed(2);

  // 2. Mini Album
  let miniAlbumTotal = 0;
  let miniAlbumUnitPrice = 0;
  if (miniAlbum.enabled && miniAlbum.quantity > 0) {
    let miniBase = isPhotographerPrice
      ? (pricingRules.miniAlbumBasePricePhotographer ?? 48)
      : (pricingRules.miniAlbumBasePricePublic ?? 65);

    if (!isPhotographerPrice && listDiscountPct > 0) {
      miniBase = Math.round(miniBase * (1 - listDiscountPct / 100));
    }
    const miniPaperObj = catalog.papers.find(p => p.id === miniAlbum.tipologiaCarta) || catalog.papers[0];
    const mult = pricingRules.miniAlbumPaperDeltaMultiplier ?? 0.5;
    miniAlbumUnitPrice = miniBase + Math.round(miniPaperObj.priceDelta * mult);

    const miniTier = (pricingRules.quantityTiers || [])
      .filter(t => t.active && t.appliesTo === 'mini_album' && miniAlbum.quantity >= t.minQuantity)
      .sort((a, b) => b.minQuantity - a.minQuantity)[0];

    let rawMiniTotal = miniAlbumUnitPrice * miniAlbum.quantity;
    if (miniTier && miniTier.discountPercent > 0) {
      rawMiniTotal = Math.round(rawMiniTotal * (1 - miniTier.discountPercent / 100));
    }
    miniAlbumTotal = rawMiniTotal;
  }

  // 3. Packagings
  const packagingsTotal = packagings.reduce((sum, p) => {
    const pkgCatalog = catalog.packagingCatalog.find(item => item.modello === p.modello);
    const baseUnit = pkgCatalog?.basePrice ?? 45;
    const photoUnit = pkgCatalog?.photographerPrice ?? Math.round(baseUnit * 0.75);
    const pkgKey = `packaging:${p.modello}`;

    let unit = baseUnit;
    if (activePriceList && typeof activePriceList.productOverrides?.[pkgKey] === 'number') {
      unit = activePriceList.productOverrides[pkgKey];
    } else if (isPhotographerPrice) {
      unit = listDiscountPct === 25 && !activePriceList ? photoUnit : applyPctDiscount(baseUnit, pkgKey);
    } else {
      unit = applyPctDiscount(baseUnit, pkgKey);
    }
    return sum + unit * (p.quantity || 1);
  }, 0);

  // 4. Single Photo Groups
  const totalSinglePrintsCount = photoGroups.reduce((acc, g) => {
    const filesCount = g.files.length > 0 ? g.files.length : 1;
    return acc + filesCount * (g.quantity || 1);
  }, 0);

  const singlePhotoTier = (pricingRules.quantityTiers || [])
    .filter(t => t.active && t.appliesTo === 'single_photos' && totalSinglePrintsCount >= t.minQuantity)
    .sort((a, b) => b.minQuantity - a.minQuantity)[0];

  const photoGroupsTotal = +photoGroups.reduce((sum, group) => {
    const formatSpec = catalog.singlePhotoFormats.find(f => f.id === group.formato) || catalog.singlePhotoFormats[0];
    const singleKey = `single:${formatSpec.id}`;
    let printUnit = isPhotographerPrice ? formatSpec.photographerPrice : formatSpec.unitPrice;
    if (activePriceList && typeof activePriceList.productOverrides?.[singleKey] === 'number') {
      printUnit = activePriceList.productOverrides[singleKey];
    }

    const paperAddon =
      group.carta === 'Fineart' ? 0.8 : group.carta === 'SuperiorMatte' ? 0.3 : 0;

    const photosCount = group.files.length > 0 ? group.files.length : 1;
    const copiesPerPhoto = group.quantity || 1;
    let printsCost = (printUnit + paperAddon) * photosCount * copiesPerPhoto;
    if (singlePhotoTier && singlePhotoTier.discountPercent > 0) {
      printsCost = printsCost * (1 - singlePhotoTier.discountPercent / 100);
    }

    let groupPackCost = 0;
    if (group.packagingModello && group.packagingModello !== 'Nessuna') {
      const pkgCatalog = catalog.packagingCatalog.find(item => item.modello === group.packagingModello);
      let packUnit = pkgCatalog ? Math.round(pkgCatalog.basePrice * 0.6) : 25;
      if (isPhotographerPrice) packUnit = Math.round(packUnit * 0.75);
      groupPackCost = packUnit * (group.packagingQuantity || 1);
    }

    return sum + printsCost + groupPackCost;
  }, 0).toFixed(2);

  // 5. Extras
  const extrasTotal = +selectedExtras.reduce((sum, ex) => {
    const catalogExtra = catalog.extras.find(item => item.id === ex.id);
    const unit = catalogExtra
      ? (isPhotographerPrice ? catalogExtra.photographerPrice : applyPctDiscount(catalogExtra.basePrice))
      : ex.unitPrice;
    return sum + unit * (ex.quantity || 1);
  }, 0).toFixed(2);

  // 6. Layout Fee (2-tier only: ready_file & bottega_liber)
  const layoutObj = catalog.layoutModes.find(l => l.id === layoutMode) || catalog.layoutModes[0];
  let layoutFee = 0;
  if (activePriceList && typeof activePriceList.layoutModeOverrides?.[layoutMode] === 'number') {
    layoutFee = activePriceList.layoutModeOverrides[layoutMode]!;
  } else if (layoutObj) {
    layoutFee = isPhotographerPrice
      ? (layoutObj.photographerFee ?? Math.round(layoutObj.fee * 0.75))
      : layoutObj.fee;
    if (!isPhotographerPrice && listDiscountPct > 0 && layoutFee > 0) {
      layoutFee = Math.round(layoutFee * (1 - listDiscountPct / 100));
    }
  }

  const baseRawSubtotal = +(
    albumTotal +
    miniAlbumTotal +
    packagingsTotal +
    photoGroupsTotal +
    extrasTotal +
    layoutFee
  ).toFixed(2);

  // 7. Priority surcharge (ONLY when global toggle priorityPricingEnabled is true)
  let prioritySurchargeAmount = 0;
  if (pricingRules.priorityPricingEnabled) {
    const listOverride = activePriceList?.priorityOverrides?.[priority];
    if (listOverride && listOverride.amount > 0) {
      prioritySurchargeAmount =
        listOverride.type === 'percentage'
          ? +(baseRawSubtotal * (listOverride.amount / 100)).toFixed(2)
          : +listOverride.amount.toFixed(2);
    } else {
      const rule = pricingRules.prioritySurcharges?.[priority];
      if (rule) {
        const roleKey = isPhotographerPrice
          ? 'photographer'
          : isAffiliatedClient
          ? 'affiliated_client'
          : 'private_client';
        const roleAmount = rule.byRole?.[roleKey];
        const effectiveAmount = typeof roleAmount === 'number' ? roleAmount : rule.amount;
        if (effectiveAmount > 0) {
          prioritySurchargeAmount =
            rule.type === 'percentage'
              ? +(baseRawSubtotal * (effectiveAmount / 100)).toFixed(2)
              : +effectiveAmount.toFixed(2);
        }
      }
    }
  }

  // 8. Additional manual Surcharges
  const otherSurcharges = +(pricingRules.surcharges || [])
    .filter(
      s =>
        s.active &&
        (s.appliesTo === 'all' ||
          (s.appliesTo === 'photographer' && isPhotographerPrice) ||
          (s.appliesTo === 'private_client' && !isPhotographerPrice))
    )
    .reduce((sum, s) => {
      if (s.type === 'fixed') return sum + s.amount;
      return sum + (baseRawSubtotal * s.amount) / 100;
    }, 0)
    .toFixed(2);

  const surchargesTotal = +(otherSurcharges + prioritySurchargeAmount).toFixed(2);
  const rawSubtotal = +(baseRawSubtotal + surchargesTotal).toFixed(2);

  // 9. Manual client/price-list fixed discounts
  let manualDiscountAmount = listFixedDiscount;
  if (manualDiscountValue && manualDiscountValue > 0 && manualDiscountType === 'fixed') {
    manualDiscountAmount += manualDiscountValue;
  } else if (
    manualDiscountValue &&
    manualDiscountValue > 0 &&
    manualDiscountType === 'percentage' &&
    typeof assignedDiscountPercent === 'number' &&
    assignedDiscountPercent > listDiscountPct
  ) {
    const extraPct = assignedDiscountPercent - listDiscountPct;
    manualDiscountAmount += Math.round((rawSubtotal * extraPct) / 100);
  }

  // 10. Coupon discount
  let couponDiscountAmount = 0;
  if (couponDiscountType === 'fixed' && couponDiscountValue > 0) {
    couponDiscountAmount = couponDiscountValue;
  } else if (couponDiscountPercent > 0) {
    couponDiscountAmount = Math.round((rawSubtotal * couponDiscountPercent) / 100);
  }

  const discountAmount = +Math.min(rawSubtotal, manualDiscountAmount + couponDiscountAmount).toFixed(2);
  const subtotalAfterDiscount = +Math.max(0, rawSubtotal - discountAmount).toFixed(2);

  const taxRate = (pricingRules.taxRatePercent ?? 22) / 100;
  const taxAmount = +(subtotalAfterDiscount * taxRate / (1 + taxRate)).toFixed(2);
  const totalAmount = +subtotalAfterDiscount.toFixed(2);

  // 11. Commission calculation
  let commissionAmount = 0;
  if (!isPhotographerPrice && photographer && photographer.statoApprovazione === 'approved') {
    const commRate = (photographer.provvigionePercentuale || 0) / 100;
    commissionAmount = +(subtotalAfterDiscount * commRate).toFixed(2);
  }

  return {
    albumBasePrice,
    albumPaperDelta,
    albumModelDelta,
    albumCustomizationDelta,
    albumPagesExtra,
    albumTotal,
    miniAlbumUnitPrice,
    miniAlbumTotal,
    packagingsTotal,
    photoGroupsTotal,
    extrasTotal,
    layoutFee,
    prioritySurchargeAmount,
    surchargesTotal,
    subtotal: rawSubtotal,
    manualDiscountAmount,
    couponDiscountAmount,
    discountAmount,
    taxAmount,
    totalAmount,
    commissionAmount,
    isPhotographerPrice,
    appliedPriceList: isPhotographerPrice
      ? 'photographer_b2b'
      : isAffiliatedClient
      ? 'affiliated_client'
      : clientPriceList,
    appliedPriceListName: activePriceList?.name
  };
}
