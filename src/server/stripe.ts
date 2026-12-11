import Stripe from 'stripe';
import type { OrderRecord } from '../types/index.ts';

let cachedStripe: Stripe | null = null;
let cachedKey = '';

function getStripeEnv() {
  const secretKey = (process.env.STRIPE_SECRET_KEY || '').trim();
  const webhookSecret = (process.env.STRIPE_WEBHOOK_SECRET || '').trim();
  const appUrl = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
  return { secretKey, webhookSecret, appUrl };
}

export function isStripeConfigured(): boolean {
  return Boolean(getStripeEnv().secretKey);
}

export function isStripeWebhookConfigured(): boolean {
  const { secretKey, webhookSecret } = getStripeEnv();
  return Boolean(secretKey && webhookSecret);
}

export function isStripeTestMode(): boolean {
  const { secretKey } = getStripeEnv();
  return !secretKey || secretKey.startsWith('sk_test_');
}

function getStripeClient(): Stripe | null {
  const { secretKey } = getStripeEnv();
  if (!secretKey) return null;
  if (!cachedStripe || cachedKey !== secretKey) {
    cachedStripe = new Stripe(secretKey);
    cachedKey = secretKey;
  }
  return cachedStripe;
}

export function resolveSafeAppBaseUrl(requestOrigin?: string): string {
  const { appUrl } = getStripeEnv();
  if (appUrl && /^https?:\/\//i.test(appUrl) && !appUrl.includes('MY_APP_URL')) {
    return appUrl;
  }
  if (requestOrigin && /^https?:\/\//i.test(requestOrigin)) {
    return requestOrigin.replace(/\/+$/, '');
  }
  return 'http://localhost:3000';
}

export async function createStripeCheckoutSession(params: {
  order: OrderRecord;
  baseUrl: string;
}): Promise<{ ok: boolean; sessionId?: string; checkoutUrl?: string; error?: string }> {
  const stripe = getStripeClient();
  if (!stripe) {
    return { ok: false, error: 'STRIPE_SECRET_KEY non configurata.' };
  }

  const { order, baseUrl } = params;
  const amountCents = Math.round(Number(order.totalAmount || 0) * 100);
  if (!Number.isFinite(amountCents) || amountCents <= 0) {
    return { ok: false, error: 'Importo ordine non valido per Stripe Checkout.' };
  }

  const descriptionParts = [
    `Album ${order.album?.formato || ''} ${order.album?.modello || ''}`.trim(),
    order.miniAlbum?.enabled ? `+ ${order.miniAlbum.quantity} Mini Album` : '',
    order.priority && order.priority !== 'normal' ? `Priorità ${order.priority}` : '',
    order.discountAmount > 0 ? `Sconto applicato -€${order.discountAmount.toFixed(2)}` : ''
  ].filter(Boolean);

  try {
    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      customer_email: order.customer?.email || undefined,
      client_reference_id: order.id,
      metadata: {
        order_id: order.id,
        order_number: order.orderNumber
      },
      payment_intent_data: {
        metadata: {
          order_id: order.id,
          order_number: order.orderNumber
        }
      },
      line_items: [
        {
          price_data: {
            currency: 'eur',
            unit_amount: amountCents,
            product_data: {
              name: `Ordine Bottega Liber ${order.orderNumber}`,
              description: descriptionParts.join(' · ').slice(0, 450) || 'Album artigianale Bottega Liber'
            }
          },
          quantity: 1
        }
      ],
      success_url: `${baseUrl}/?stripe_status=success&order_id=${encodeURIComponent(order.id)}&order_number=${encodeURIComponent(order.orderNumber)}&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${baseUrl}/?stripe_status=cancel&order_id=${encodeURIComponent(order.id)}&order_number=${encodeURIComponent(order.orderNumber)}`
    });

    if (!session.url) {
      return { ok: false, error: 'URL sessione Stripe Checkout non restituito.' };
    }

    return {
      ok: true,
      sessionId: session.id,
      checkoutUrl: session.url
    };
  } catch (err: any) {
    return {
      ok: false,
      error: String(err?.message || err || 'Errore creazione sessione Stripe Checkout.')
    };
  }
}

export function constructVerifiedStripeEvent(
  rawBody: Buffer,
  signatureHeader: string | undefined
): { ok: boolean; event?: Stripe.Event; error?: string } {
  const stripe = getStripeClient();
  const { webhookSecret } = getStripeEnv();
  if (!stripe || !webhookSecret) {
    return { ok: false, error: 'Stripe webhook secret non configurato.' };
  }
  if (!signatureHeader) {
    return { ok: false, error: 'Header Stripe-Signature mancante.' };
  }
  try {
    const event = stripe.webhooks.constructEvent(rawBody, signatureHeader, webhookSecret);
    return { ok: true, event };
  } catch (err: any) {
    return { ok: false, error: `Firma webhook Stripe non valida: ${String(err?.message || err)}` };
  }
}
