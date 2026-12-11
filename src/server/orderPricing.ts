import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  OrderRecord,
  PhotographerProfile,
  UserAccount
} from '../types/index.ts';
import { calculateOrderPricingPure as calculateOrderPricing } from '../lib/pricingEngine.ts';
import { fetchConfiguredCatalogFromPostgres } from './dbRepository.ts';
import { getServiceSupabase } from './supabase.ts';

function mapPhotographerRow(row: any): PhotographerProfile {
  return {
    id: row.id,
    nomeStudio: row.nome_studio,
    titolare: row.titolare,
    email: row.email,
    telefono: row.telefono || '',
    referralCode: row.referral_code,
    scontoPercentuale: Number(row.sconto_percentuale || 0),
    provvigionePercentuale: Number(row.provvigione_percentuale || 0),
    statoApprovazione: row.stato_approvazione,
    pagamentoDifferitoAbilitato: Boolean(row.pagamento_differito_abilitato),
    assignedPriceListId: row.assigned_price_list_id || undefined,
    notes: row.notes || undefined
  };
}

export interface ServerPricingOutcome {
  ok: boolean;
  statusCode?: number;
  error?: string;
  order?: OrderRecord;
  resolvedPhotographerId?: string | null;
  unpaidExpiresAt?: string | null;
}

/**
 * Recalculates every subtotal, surcharge, price list discount, coupon discount, VAT,
 * total, and photographer commission exclusively on the server using PostgreSQL data.
 * Never trusts client-submitted financial figures.
 */
export async function recalculateOrderPricingInPostgres(
  userClient: SupabaseClient,
  user: UserAccount,
  orderPayload: OrderRecord
): Promise<ServerPricingOutcome> {
  const configured = await fetchConfiguredCatalogFromPostgres(
    userClient,
    user.role
  );
  if (!configured) {
    return {
      ok: false,
      statusCode: 503,
      error: 'Catalogo e listini non ancora configurati su PostgreSQL.'
    };
  }
  const { catalog, pricingRules, assignedPriceList } = configured;

  // 1. Resolve photographer (either B2B user themselves, or referral studio for private client)
  let photographer: PhotographerProfile | null = null;
  if (user.role === 'photographer') {
    const { data: ownPhoto } = await userClient
      .from('photographers')
      .select('*')
      .eq('user_id', user.id)
      .maybeSingle();
    if (ownPhoto) {
      photographer = mapPhotographerRow(ownPhoto);
    }
  } else {
    const refCode = (
      user.affiliatedPhotographerCode ||
      orderPayload.referralCode ||
      ''
    )
      .trim()
      .toUpperCase();
    if (refCode) {
      const svc = getServiceSupabase();
      if (svc) {
        const { data: refPhoto } = await svc
          .from('photographers')
          .select('*')
          .ilike('referral_code', refCode)
          .eq('stato_approvazione', 'approved')
          .maybeSingle();
        if (refPhoto) {
          photographer = mapPhotographerRow(refPhoto);
        }
      }
    }
  }

  // 2. Validate deferred payment eligibility strictly on the server
  if (orderPayload.paymentMethod === 'deferred_photographer') {
    if (pricingRules.deferredPhotographerEnabled === false) {
      return {
        ok: false,
        statusCode: 403,
        error: 'Il pagamento differito è attualmente disabilitato dalle impostazioni Bottega Liber.'
      };
    }
    if (user.role !== 'photographer' || !photographer?.pagamentoDifferitoAbilitato) {
      return {
        ok: false,
        statusCode: 403,
        error: 'Il pagamento differito a 30 giorni non è abilitato per il tuo account.'
      };
    }
  }

  const clientPriceList =
    user.role === 'photographer'
      ? 'photographer_b2b'
      : photographer || user.priceList === 'affiliated_client'
      ? 'affiliated_client'
      : 'standard_public';

  const baseParams = {
    album: orderPayload.album,
    miniAlbum: orderPayload.miniAlbum,
    packagings: orderPayload.packagings || [],
    photoGroups: orderPayload.photoGroups || [],
    selectedExtras: orderPayload.selectedExtras || [],
    layoutMode: orderPayload.layoutMode,
    priority: orderPayload.priority || 'normal',
    photographer,
    clientPriceList: clientPriceList as any,
    priceListObj: assignedPriceList || undefined,
    assignedDiscountPercent:
      user.role === 'photographer'
        ? photographer?.scontoPercentuale
        : user.assignedDiscountPercent,
    manualDiscountType: user.manualDiscountType,
    manualDiscountValue: user.manualDiscountValue,
    catalog,
    pricingRules
  };

  // Pre-coupon calculation so we know order minimum threshold
  const preCouponBreakdown = calculateOrderPricing(baseParams);

  // 3. Validate coupon code authoritatively in PostgreSQL
  let couponType: 'percentage' | 'fixed' = 'percentage';
  let couponValue = 0;
  let validCouponCode: string | undefined;

  const rawCoupon = typeof orderPayload.couponCode === 'string' ? orderPayload.couponCode.trim().toUpperCase() : '';
  if (rawCoupon) {
    const { data: couponRes, error: couponErr } = await userClient.rpc('validate_coupon_code', {
      p_code: rawCoupon,
      p_order_amount: preCouponBreakdown.subtotal
    });
    if (couponErr || !couponRes?.valid) {
      return {
        ok: false,
        statusCode: 400,
        error: couponRes?.error || couponErr?.message || `Codice coupon "${rawCoupon}" non valido.`
      };
    }
    validCouponCode = String(couponRes.code || rawCoupon);
    couponType = couponRes.discountType === 'fixed' ? 'fixed' : 'percentage';
    couponValue = Number(couponRes.value || 0);
  }

  // 4. Final authoritative pricing breakdown
  const finalPricing = calculateOrderPricing({
    ...baseParams,
    couponDiscountPercent: couponType === 'percentage' ? couponValue : 0,
    couponDiscountType: couponType,
    couponDiscountValue: couponType === 'fixed' ? couponValue : 0
  });

  const expiryDays = Math.max(1, Math.min(90, Number(pricingRules.unpaidOrderExpiryDays ?? 7)));
  const isExpirableOnlinePayment =
    orderPayload.paymentMethod === 'stripe' || orderPayload.paymentMethod === 'paypal';
  const unpaidExpiresAt = isExpirableOnlinePayment
    ? new Date(Date.now() + expiryDays * 24 * 60 * 60 * 1000).toISOString()
    : null;

  const updatedOrder: OrderRecord = {
    ...orderPayload,
    couponCode: validCouponCode,
    referralCode: photographer?.referralCode || orderPayload.referralCode || undefined,
    photographerId: photographer?.id || undefined,
    photographerStudioName: photographer?.nomeStudio || undefined,
    appliedPriceList: finalPricing.appliedPriceList,
    prioritySurchargeAmount: finalPricing.prioritySurchargeAmount,
    subtotal: finalPricing.subtotal,
    discountAmount: finalPricing.discountAmount,
    taxAmount: finalPricing.taxAmount,
    totalAmount: finalPricing.totalAmount,
    manualCommissionPercentSnapshot:
      user.role === 'private_client' && photographer
        ? photographer.provvigionePercentuale
        : undefined,
    manualCommissionAmount:
      user.role === 'private_client' && photographer
        ? finalPricing.commissionAmount
        : 0,
    miniAlbum: orderPayload.miniAlbum?.enabled
      ? {
          ...orderPayload.miniAlbum,
          pricePerUnit: finalPricing.miniAlbumUnitPrice
        }
      : orderPayload.miniAlbum,
    unpaidExpiresAt: unpaidExpiresAt || undefined
  };

  return {
    ok: true,
    order: updatedOrder,
    resolvedPhotographerId: photographer?.id || null,
    unpaidExpiresAt
  };
}
