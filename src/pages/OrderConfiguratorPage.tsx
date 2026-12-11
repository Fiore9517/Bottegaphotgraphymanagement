import React, { useState, useEffect, useMemo } from 'react';
import {
  AlbumConfig,
  MiniAlbumConfig,
  PackagingItem,
  SinglePhotoGroup,
  LayoutMode,
  CustomerData,
  PaymentMethod,
  OrderRecord,
  PhotographerProfile,
  UserAccount,
  ClientPriceList,
  OrderExtraSelection,
  OrderPriority,
  UploadRegistryEntry
} from '../types';
import { getCompatibleMiniAlbumFormat } from '../lib/catalogData';
import { getStoredDynamicCatalog, getStoredPricingRules } from '../lib/catalogStore';
import { calculateOrderPricing } from '../lib/pricing';
import {
  addOrder,
  getActiveReferralCode,
  findPhotographerByReferral,
  getStoredPriceLists,
  getStoredCoupons,
  sanitizeOrderForStorage
} from '../lib/store';
import { validateStep, validateFullOrder } from '../lib/validation';
import {
  createOrderOnServer,
  createStripeCheckoutSessionOnServer,
  validateCouponOnServer
} from '../lib/apiClient';
import { isDemoLoginEnabled } from '../lib/supabaseClient';
import { generateAndDownloadOrderPdf, generateOrderPdfBase64 } from '../lib/pdfGenerator';
import { FormatSelector } from '../components/configurator/FormatSelector';
import { ModelAndCoverConfig } from '../components/configurator/ModelAndCoverConfig';
import { MiniAlbumConfigSection } from '../components/configurator/MiniAlbumConfigSection';
import { PackagingManager } from '../components/configurator/PackagingManager';
import { LayoutModeSelector } from '../components/configurator/LayoutModeSelector';
import { SinglePhotoGroupsManager } from '../components/configurator/SinglePhotoGroupsManager';
import { CustomerCheckoutStep } from '../components/configurator/CustomerCheckoutStep';
import { OrderReviewStep } from '../components/configurator/OrderReviewStep';
import { PriceSummaryBar } from '../components/configurator/PriceSummaryBar';
import { CheckCircle2, CreditCard, Download, RefreshCw, Sparkles, Camera, Plus } from 'lucide-react';

interface OrderConfiguratorPageProps {
  currentUser?: UserAccount | null;
  currentPhotographer?: PhotographerProfile | null;
  hydrationTick?: number;
  onOrderCompleted?: (order: OrderRecord) => void;
}

const generateIdempotencyKey = () =>
  `idem-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

export const OrderConfiguratorPage: React.FC<OrderConfiguratorPageProps> = ({
  currentUser,
  currentPhotographer,
  hydrationTick,
  onOrderCompleted
}) => {
  const [catalog, setCatalog] = useState(() => getStoredDynamicCatalog());
  const [pricingRules, setPricingRules] = useState(() => getStoredPricingRules());
  const [priceLists, setPriceLists] = useState(() => getStoredPriceLists());

  useEffect(() => {
    setCatalog(getStoredDynamicCatalog());
    setPricingRules(getStoredPricingRules());
    setPriceLists(getStoredPriceLists());
  }, [hydrationTick]);

  const activeFormats = catalog.formats.filter(f => f.active !== false);
  const defaultFormat = activeFormats.find(f => f.id === '30x30') || activeFormats[0] || catalog.formats[0];

  const [currentStep, setCurrentStep] = useState(1);
  const totalSteps = 8;

  const [album, setAlbum] = useState<AlbumConfig>({
    formato: defaultFormat.id,
    tipologiaBlocco: 'Traditional',
    tipologiaCarta: catalog.papers.find(p => p.active !== false && p.id === 'Fineart')?.id || catalog.papers[0]?.id || 'Fineart',
    numeroInterni: pricingRules.includedPages || 30,
    personalizzazioneFodera: '',
    modello: 'Wood',
    materiale: 'Rustic',
    colore: 'Tortora',
    personalizzazioneCover: 'Laser',
    simboloPersonalizzazione: 'Testo / Nomi',
    colorePersonalizzazione: 'Legno naturale / A secco',
    fontSelect: 'Mirrabella',
    indicazioniPersonalizzazione: '',
    printFiles: []
  });

  const [miniAlbum, setMiniAlbum] = useState<MiniAlbumConfig>({
    enabled: false,
    quantity: 0,
    formato: getCompatibleMiniAlbumFormat(defaultFormat.id),
    tipologiaBlocco: 'Traditional',
    tipologiaCarta: 'Fineart',
    numeroInterni: pricingRules.includedPages || 30,
    informazioniAggiuntive: '',
    abbinatoCover: true,
    modello: 'Wood',
    materiale: 'Rustic',
    colore: 'Tortora',
    personalizzazioneCover: 'Laser',
    fontSelect: 'Mirrabella',
    indicazioniPersonalizzazione: '',
    pricePerUnit: pricingRules.miniAlbumBasePricePublic || 65
  });

  const [packagings, setPackagings] = useState<PackagingItem[]>([]);
  const [photoGroups, setPhotoGroups] = useState<SinglePhotoGroup[]>([]);
  const [selectedExtras, setSelectedExtras] = useState<OrderExtraSelection[]>([]);
  const [layoutMode, setLayoutMode] = useState<LayoutMode>('ready_file');
  const [priority, setPriority] = useState<OrderPriority>('normal');

  const [referralCode, setReferralCode] = useState<string>('');
  const [couponCode, setCouponCode] = useState<string>('');
  const [couponDiscount, setCouponDiscount] = useState<number>(0);
  const [couponDiscountType, setCouponDiscountType] = useState<'percentage' | 'fixed'>('percentage');
  const [couponDiscountValue, setCouponDiscountValue] = useState<number>(0);
  const [couponError, setCouponError] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('stripe');

  const [customer, setCustomer] = useState<CustomerData>({
    nomeCliente: '',
    email: '',
    telefono: '',
    indirizzo: '',
    citta: '',
    cap: '',
    provincia: '',
    codiceFiscale: '',
    partitaIva: '',
    codiceSdi: '',
    pec: '',
    richiestaFattura: false,
    nomeEvento: '',
    dataEvento: ''
  });

  const [verifiedData, setVerifiedData] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState<string>(() => generateIdempotencyKey());

  const [errorsByField, setErrorsByField] = useState<Record<string, string>>({});
  const [validationError, setValidationError] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [confirmedOrder, setConfirmedOrder] = useState<OrderRecord | null>(null);
  const [stripeRedirectNotice, setStripeRedirectNotice] = useState<string>('');
  const [stripeRedirecting, setStripeRedirecting] = useState(false);

  useEffect(() => {
    const activeRef = getActiveReferralCode();
    if (activeRef) {
      setReferralCode(activeRef);
    } else if (currentUser?.affiliatedPhotographerCode) {
      setReferralCode(currentUser.affiliatedPhotographerCode);
    }
  }, [currentUser]);

  useEffect(() => {
    if (currentUser) {
      setCustomer(prev => ({
        ...prev,
        nomeCliente: prev.nomeCliente || currentUser.name,
        email: prev.email || currentUser.email,
        telefono: prev.telefono || currentUser.phone || '',
        indirizzo: prev.indirizzo || currentUser.shippingAddress?.indirizzo || '',
        citta: prev.citta || currentUser.shippingAddress?.citta || '',
        cap: prev.cap || currentUser.shippingAddress?.cap || '',
        provincia: prev.provincia || currentUser.shippingAddress?.provincia || '',
        codiceFiscale: prev.codiceFiscale || currentUser.shippingAddress?.codiceFiscale || '',
        partitaIva: prev.partitaIva || currentUser.shippingAddress?.partitaIva || '',
        codiceSdi: prev.codiceSdi || currentUser.shippingAddress?.codiceSdi || ''
      }));
    }
  }, [currentUser]);

  const handleFormatChange = (newFormatId: string) => {
    setAlbum(prev => ({ ...prev, formato: newFormatId }));
    const compatibleMini = getCompatibleMiniAlbumFormat(newFormatId);
    setMiniAlbum(prev => ({ ...prev, formato: compatibleMini }));
  };

  const handleApplyCoupon = async (code: string) => {
    setCouponError('');
    setCouponCode(code);
    const trimmed = code.trim().toUpperCase();
    if (!trimmed) {
      setCouponDiscount(0);
      setCouponDiscountValue(0);
      return;
    }

    const res = await validateCouponOnServer(trimmed, pricing.subtotal);
    if (res.valid && res.discountType && typeof res.value === 'number') {
      setCouponCode(res.code || trimmed);
      setCouponDiscountType(res.discountType);
      setCouponDiscountValue(res.value);
      setCouponDiscount(res.discountType === 'percentage' ? res.value : 0);
      return;
    }

    if (isDemoLoginEnabled() && res.error === 'Sessione non attiva.') {
      const coupons = getStoredCoupons();
      const matched = coupons.find(c => c.code.toUpperCase() === trimmed && c.status === 'active');
      if (matched) {
        setCouponDiscountType(matched.discountType);
        setCouponDiscountValue(matched.value);
        setCouponDiscount(matched.discountType === 'percentage' ? matched.value : 0);
        return;
      }
    }

    setCouponDiscount(0);
    setCouponDiscountValue(0);
    setCouponError(res.error || 'Codice coupon non valido o scaduto.');
  };

  const referralPhotographer = referralCode ? findPhotographerByReferral(referralCode) : null;
  const activePhotographerForPricing = currentPhotographer || referralPhotographer;

  let effectivePriceList: ClientPriceList = currentUser?.priceList || 'standard_public';
  if (currentUser?.role === 'photographer' || currentPhotographer) {
    effectivePriceList = 'photographer_b2b';
  } else if (currentUser?.priceList === 'affiliated_client' || (referralCode && effectivePriceList === 'standard_public')) {
    effectivePriceList = 'affiliated_client';
  }

  const assignedPriceListId =
    currentUser?.role === 'photographer'
      ? currentPhotographer?.assignedPriceListId || currentUser?.assignedPriceListId
      : currentUser?.assignedPriceListId;

  const assignedPriceListObj =
    priceLists.find(pl => pl.id === assignedPriceListId || pl.code === effectivePriceList) || null;

  const activeCustomDiscount =
    currentUser?.role === 'photographer'
      ? currentPhotographer?.scontoPercentuale ?? currentUser?.assignedDiscountPercent ?? 25
      : currentUser?.assignedDiscountPercent ?? (effectivePriceList === 'affiliated_client' ? 10 : 0);

  const pricing = calculateOrderPricing({
    album,
    miniAlbum,
    packagings,
    photoGroups,
    selectedExtras,
    layoutMode,
    priority,
    photographer: activePhotographerForPricing,
    clientPriceList: effectivePriceList,
    priceListObj: assignedPriceListObj,
    assignedDiscountPercent: activeCustomDiscount,
    manualDiscountType: currentUser?.manualDiscountType || 'percentage',
    manualDiscountValue: currentUser?.manualDiscountValue,
    couponDiscountPercent: couponDiscount,
    couponDiscountType,
    couponDiscountValue,
    catalog,
    pricingRules
  });

  const activeExtras = catalog.extras.filter(e => e.active !== false);
  const selectedFormatObj = activeFormats.find(f => f.id === album.formato) || defaultFormat;

  const toggleExtraSelection = (extraId: string) => {
    const spec = activeExtras.find(e => e.id === extraId);
    if (!spec) return;
    setSelectedExtras(prev => {
      const exists = prev.find(item => item.id === extraId);
      if (exists) return prev.filter(item => item.id !== extraId);
      const unit = pricing.isPhotographerPrice ? spec.photographerPrice : spec.basePrice;
      return [...prev, { id: spec.id, name: spec.name, quantity: 1, unitPrice: unit }];
    });
  };

  const fullValidation = useMemo(
    () =>
      validateFullOrder({
        album,
        miniAlbum,
        packagings,
        layoutMode,
        photoGroups,
        customer,
        priority,
        verifiedData,
        termsAccepted
      }),
    [album, miniAlbum, packagings, layoutMode, photoGroups, customer, priority, verifiedData, termsAccepted]
  );

  const step1To7Validation = useMemo(
    () =>
      validateFullOrder({
        album,
        miniAlbum,
        packagings,
        layoutMode,
        photoGroups,
        customer,
        priority
      }),
    [album, miniAlbum, packagings, layoutMode, photoGroups, customer, priority]
  );

  const scrollToElement = (elementId?: string) => {
    if (!elementId) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setTimeout(() => {
      const el = document.getElementById(elementId);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      } else {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    }, 60);
  };

  const stepTitles = [
    'Formato Album',
    'Modello & Carta',
    'Mini Album',
    'Packaging & Extra',
    'Impaginazione & File',
    'Foto Singole',
    'Dati & Priorità',
    'Controlla Ordine'
  ];

  const handleNext = () => {
    setValidationError('');
    setErrorsByField({});

    if (currentStep < totalSteps) {
      const check = validateStep(currentStep, {
        album,
        miniAlbum,
        packagings,
        layoutMode,
        photoGroups,
        customer,
        priority
      });
      if (!check.valid) {
        setErrorsByField(check.errorsByField);
        setValidationError(check.message);
        scrollToElement(check.firstErrorElementId);
        return;
      }
      setCurrentStep(prev => prev + 1);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      void handleConfirmOrder();
    }
  };

  const handlePrev = () => {
    setValidationError('');
    setErrorsByField({});
    if (currentStep > 1) {
      setCurrentStep(prev => prev - 1);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleConfirmOrder = async () => {
    if (isSubmitting) return;

    const fullCheck = validateFullOrder({
      album,
      miniAlbum,
      packagings,
      layoutMode,
      photoGroups,
      customer,
      priority,
      verifiedData,
      termsAccepted
    });

    if (!fullCheck.valid) {
      setErrorsByField(fullCheck.errorsByField);
      setValidationError(fullCheck.message);
      if (fullCheck.firstErrorStep && fullCheck.firstErrorStep !== currentStep) {
        setCurrentStep(fullCheck.firstErrorStep);
      }
      scrollToElement(fullCheck.firstErrorElementId);
      return;
    }

    setIsSubmitting(true);
    setValidationError('');

    const now = new Date();
    const fallbackOrderNumber = `BL-${now.getFullYear()}-${String(Math.floor(100000 + Math.random() * 900000))}`;

    const uploadRegistry: UploadRegistryEntry[] = [
      ...(album.printFiles || []).map(f => ({
        uploadId: f.uploadId || f.id,
        scope: 'album' as const,
        fileName: f.name,
        expectedBytes: f.expectedBytes || f.sizeBytes,
        receivedBytes: f.uploadedBytes || f.sizeBytes,
        integrityStatus: f.integrityStatus || ('verified' as const),
        dropboxPath: f.dropboxPath,
        dropboxUrl: f.dropboxUrl,
        dropboxStatus: f.dropboxUrl ? ('synced' as const) : ('local_staging' as const),
        localPath: f.localPath,
        uploadedAt: now.toISOString()
      })),
      ...photoGroups.flatMap(g =>
        (g.files || []).map(f => ({
          uploadId: f.uploadId || f.id,
          scope: 'photo_group' as const,
          groupId: g.id,
          fileName: f.name,
          expectedBytes: f.expectedBytes || f.sizeBytes,
          receivedBytes: f.uploadedBytes || f.sizeBytes,
          integrityStatus: f.integrityStatus || ('verified' as const),
          dropboxPath: f.dropboxPath,
          dropboxUrl: f.dropboxUrl,
          dropboxStatus: f.dropboxUrl ? ('synced' as const) : ('local_staging' as const),
          localPath: f.localPath,
          uploadedAt: now.toISOString()
        }))
      )
    ];

    const draftOrder: OrderRecord = {
      id: `ord-${Date.now()}`,
      orderNumber: fallbackOrderNumber,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
      status: layoutMode === 'bottega_liber' ? 'to_layout' : 'awaiting_payment',
      priority,
      prioritySurchargeAmount: pricing.prioritySurchargeAmount > 0 ? pricing.prioritySurchargeAmount : undefined,
      customer,
      layoutMode,
      layoutStatus: layoutMode === 'ready_file' ? 'file_pronto' : 'da_impaginare',
      uploadRegistry,
      album,
      miniAlbum,
      packagings,
      photoGroups,
      selectedExtras: selectedExtras.length > 0 ? selectedExtras : undefined,
      referralCode: referralCode || undefined,
      photographerId: activePhotographerForPricing?.id,
      photographerStudioName: activePhotographerForPricing?.nomeStudio,
      utmSource: referralCode ? 'photographer_referral' : 'direct',
      couponCode: couponCode || undefined,
      discountAmount: pricing.discountAmount,
      subtotal: pricing.subtotal,
      taxAmount: pricing.taxAmount,
      totalAmount: pricing.totalAmount,
      manualCommissionPercentSnapshot: activePhotographerForPricing?.provvigionePercentuale,
      manualCommissionAmount: pricing.commissionAmount,
      paymentMethod,
      paymentStatus: paymentMethod === 'deferred_photographer' ? 'deferred_pending' : 'awaiting_payment',
      approvedForProduction: false,
      idempotencyKey,
      termsAcceptedAt: now.toISOString(),
      noteInterne: [],
      pdfGenerated: true,
      needsManualLayout: layoutMode === 'bottega_liber',
      appliedPriceList: effectivePriceList
    };

    let pdfBase64 = '';
    try {
      pdfBase64 = generateOrderPdfBase64(draftOrder);
    } catch (e) {
      console.warn('Could not prebuild PDF base64', e);
    }

    let finalOrder: OrderRecord = draftOrder;
    const serverRes = await createOrderOnServer(sanitizeOrderForStorage(draftOrder), pdfBase64);
    if (serverRes.ok && serverRes.order) {
      finalOrder = serverRes.order;
    } else if (serverRes.error && !serverRes.error.includes('Sessione server non attiva')) {
      setIsSubmitting(false);
      setValidationError(serverRes.error);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    try {
      addOrder(finalOrder);
    } catch (storageErr) {
      console.warn('Could not save order to local storage', storageErr);
    }

    try {
      generateAndDownloadOrderPdf(finalOrder);
    } catch (e) {
      console.error('Error generating PDF', e);
    }

    if (finalOrder.paymentMethod === 'stripe') {
      const checkoutRes = await createStripeCheckoutSessionOnServer(finalOrder.id);
      if (checkoutRes.ok && checkoutRes.checkoutUrl && /^https:\/\//i.test(checkoutRes.checkoutUrl)) {
        setIsSubmitting(false);
        window.location.assign(checkoutRes.checkoutUrl);
        return;
      }
      if (checkoutRes.error) {
        setStripeRedirectNotice(
          checkoutRes.code === 'STRIPE_NOT_CONFIGURED'
            ? 'Ordine salvato in attesa di pagamento. Il checkout Stripe sarà attivabile appena configurate le chiavi API.'
            : checkoutRes.error
        );
      }
    }

    setConfirmedOrder(finalOrder);
    setIsSubmitting(false);

    if (onOrderCompleted) {
      onOrderCompleted(finalOrder);
    }
  };

  const handlePayConfirmedWithStripe = async () => {
    if (!confirmedOrder) return;
    setStripeRedirecting(true);
    setStripeRedirectNotice('');
    const checkoutRes = await createStripeCheckoutSessionOnServer(confirmedOrder.id);
    setStripeRedirecting(false);
    if (checkoutRes.ok && checkoutRes.checkoutUrl && /^https:\/\//i.test(checkoutRes.checkoutUrl)) {
      window.location.assign(checkoutRes.checkoutUrl);
      return;
    }
    setStripeRedirectNotice(checkoutRes.error || 'Impossibile avviare Stripe Checkout.');
  };

  if (confirmedOrder) {
    return (
      <div className="max-w-3xl mx-auto py-12 px-4 sm:px-6">
        <div className="bg-white rounded-xl border border-[#dfd6cb] p-6 sm:p-10 text-center space-y-6 shadow-sm">
          <div className="w-16 h-16 bg-emerald-50 text-emerald-700 rounded-full flex items-center justify-center mx-auto border border-emerald-200">
            <CheckCircle2 className="w-8 h-8" />
          </div>

          <div className="space-y-2">
            <h2 className="font-serif text-3xl font-bold text-[#2b231e]">
              Ordine Ricevuto con Successo!
            </h2>
            <p className="text-sm font-semibold text-[#b88a56]">
              Numero Ordine: {confirmedOrder.orderNumber}
            </p>
            <p className="text-xs text-[#78675a] max-w-md mx-auto">
              Il riepilogo in formato <strong>PDF A4 ufficiale</strong> è stato scaricato sul tuo dispositivo ed è disponibile nella tua area ordini. L&apos;ordine verrà avviato in produzione previa verifica pagamento e sblocco da parte di Bottega Liber.
            </p>
          </div>

          {stripeRedirectNotice && (
            <div className="max-w-md mx-auto p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-xs font-medium">
              {stripeRedirectNotice}
            </div>
          )}

          <div className="bg-[#fbf9f6] p-4 rounded-lg border border-[#eee7de] text-left text-xs space-y-2 max-w-md mx-auto">
            <div className="flex justify-between">
              <span className="text-[#8c7b6d]">Intestatario:</span>
              <span className="font-semibold text-[#2b231e]">{confirmedOrder.customer.nomeCliente}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#8c7b6d]">Formato Album:</span>
              <span className="font-semibold text-[#2b231e]">{confirmedOrder.album.formato} - {confirmedOrder.album.modello}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#8c7b6d]">Priorità Lavorazione:</span>
              <span className="font-semibold text-[#2b231e]">
                {confirmedOrder.priority === 'urgent' ? 'Urgente' : confirmedOrder.priority === 'high' ? 'Alta' : 'Normale'}
              </span>
            </div>
            {confirmedOrder.prioritySurchargeAmount && confirmedOrder.prioritySurchargeAmount > 0 && (
              <div className="flex justify-between">
                <span className="text-[#8c7b6d]">Supplemento Priorità:</span>
                <span className="font-semibold text-[#2b231e]">€{confirmedOrder.prioritySurchargeAmount.toFixed(2)}</span>
              </div>
            )}
            <div className="flex justify-between border-t border-[#eee7de] pt-2 text-sm font-bold text-[#2b231e]">
              <span>Totale Ordine:</span>
              <span className="tabular-nums">€{confirmedOrder.totalAmount.toFixed(2)}</span>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            {confirmedOrder.paymentMethod === 'stripe' &&
              confirmedOrder.paymentStatus !== 'paid' &&
              confirmedOrder.status !== 'cancelled' && (
                <button
                  type="button"
                  disabled={stripeRedirecting}
                  onClick={() => void handlePayConfirmedWithStripe()}
                  className="w-full sm:w-auto px-5 py-2.5 bg-[#2b231e] hover:bg-[#42362f] text-white rounded-md text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors shadow-xs disabled:opacity-50"
                >
                  <CreditCard className="w-4 h-4 text-[#d8b082]" />
                  <span>{stripeRedirecting ? 'Reindirizzamento...' : 'Paga ora con Stripe'}</span>
                </button>
              )}

            <button
              onClick={() => generateAndDownloadOrderPdf(confirmedOrder)}
              className="w-full sm:w-auto px-5 py-2.5 bg-[#b88a56] hover:bg-[#a67a47] text-white rounded-md text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors shadow-xs"
            >
              <Download className="w-4 h-4" />
              <span>Scarica di Nuovo il PDF</span>
            </button>

            <button
              onClick={() => {
                setConfirmedOrder(null);
                setStripeRedirectNotice('');
                setVerifiedData(false);
                setTermsAccepted(false);
                setIdempotencyKey(generateIdempotencyKey());
                setCurrentStep(1);
              }}
              className="w-full sm:w-auto px-5 py-2.5 bg-[#f5efe7] hover:bg-[#ebdccb] text-[#2b231e] border border-[#d8cec4] rounded-md text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Crea un Altro Ordine</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const showCommission = currentUser?.role === 'photographer' || currentUser?.role === 'admin';

  return (
    <div className="max-w-5xl mx-auto py-8 px-4 sm:px-6 space-y-8">
      <div className="text-center space-y-1.5">
        <h1 className="font-serif text-3xl sm:text-4xl font-bold text-[#2b231e] tracking-tight">
          Configura il Tuo Album Artigianale
        </h1>
        <p className="text-xs sm:text-sm text-[#78675a] max-w-xl mx-auto">
          Cura ogni dettaglio del tuo album: formato, carte fine art, legature, cofanetti e stampe sfuse su misura.
        </p>

        <div className="pt-2 flex justify-center">
          {effectivePriceList === 'photographer_b2b' ? (
            <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-[#2b231e] text-[#d8b082] rounded-full text-xs font-semibold border border-[#b88a56]/40 shadow-xs">
              <Camera className="w-3.5 h-3.5" />
              <span>{assignedPriceListObj?.name || 'Listino B2B Riservato'} (-{activeCustomDiscount}%)</span>
            </div>
          ) : effectivePriceList === 'affiliated_client' || activeCustomDiscount > 0 ? (
            <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-50 text-emerald-800 rounded-full text-xs font-semibold border border-emerald-300 shadow-xs">
              <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
              <span>{assignedPriceListObj?.name || 'Listino Personalizzato Bottega Liber'} (-{activeCustomDiscount}%)</span>
              {referralPhotographer && (
                <span className="text-emerald-950 font-medium">· Studio: {referralPhotographer.nomeStudio}</span>
              )}
            </div>
          ) : (
            <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-[#f5efe7] text-[#78675a] rounded-full text-xs font-medium border border-[#dfd6cb]">
              <span>{assignedPriceListObj?.name || 'Listino Riservato Assegnato da Bottega Liber'}</span>
            </div>
          )}
        </div>
      </div>

      {/* Step Indicator */}
      <div className="bg-white p-3 rounded-lg border border-[#dfd6cb] shadow-xs">
        <div className="flex items-center justify-between overflow-x-auto pb-1 gap-2">
          {stepTitles.map((title, idx) => {
            const stepNum = idx + 1;
            const isCurrent = currentStep === stepNum;
            const isCompleted = currentStep > stepNum;

            return (
              <button
                key={title}
                type="button"
                onClick={() => {
                  setValidationError('');
                  setErrorsByField({});
                  setCurrentStep(stepNum);
                }}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  isCurrent
                    ? 'bg-[#b88a56] text-white shadow-xs'
                    : isCompleted
                    ? 'text-[#2b231e] bg-[#fbf9f6] hover:bg-[#f2ece4]'
                    : 'text-[#8c7b6d] hover:text-[#2b231e]'
                }`}
              >
                <span
                  className={`w-4 h-4 rounded-full text-[10px] flex items-center justify-center font-bold ${
                    isCurrent ? 'bg-white text-[#b88a56]' : 'bg-[#e8dfd5] text-[#2b231e]'
                  }`}
                >
                  {stepNum}
                </span>
                <span className="hidden sm:inline">{title}</span>
              </button>
            );
          })}
        </div>
      </div>

      {validationError && (
        <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-lg text-xs font-semibold">
          {validationError}
        </div>
      )}

      {couponError && (
        <div className="p-3 bg-amber-50 border border-amber-200 text-amber-800 rounded-lg text-xs font-semibold">
          {couponError}
        </div>
      )}

      <div className="bg-[#faf8f5] rounded-xl space-y-6">
        {currentStep === 1 && (
          <div id="field-album.formato">
            <FormatSelector
              selectedFormatId={album.formato}
              onSelectFormat={handleFormatChange}
              isPhotographerPrice={pricing.isPhotographerPrice}
              formats={catalog.formats}
              discountPercent={activeCustomDiscount}
              priceListObj={assignedPriceListObj}
            />
          </div>
        )}

        {currentStep === 2 && (
          <ModelAndCoverConfig
            album={album}
            onChange={updates => setAlbum(prev => ({ ...prev, ...updates }))}
            catalog={catalog}
            pricingRules={pricingRules}
            isPhotographerPrice={pricing.isPhotographerPrice}
            errors={errorsByField}
          />
        )}

        {currentStep === 3 && (
          <MiniAlbumConfigSection
            miniAlbum={miniAlbum}
            mainAlbum={album}
            onChange={updates => setMiniAlbum(prev => ({ ...prev, ...updates }))}
            isPhotographerPrice={pricing.isPhotographerPrice}
            catalog={catalog}
            pricingRules={pricingRules}
            errors={errorsByField}
          />
        )}

        {currentStep === 4 && (
          <>
            <PackagingManager
              packagings={packagings}
              onChange={setPackagings}
              isPhotographerPrice={pricing.isPhotographerPrice}
              catalog={catalog}
              errors={errorsByField}
            />

            {activeExtras.length > 0 && (
              <div className="bg-white rounded-lg border border-[#dfd6cb] p-5 space-y-3">
                <h4 className="font-serif text-base font-bold text-[#2b231e] flex items-center gap-2">
                  <Plus className="w-4 h-4 text-[#b88a56]" />
                  <span>Accessori &amp; Lavorazioni Extra Disponibili</span>
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  {activeExtras.map(extra => {
                    const isChecked = selectedExtras.some(s => s.id === extra.id);
                    const price = pricing.isPhotographerPrice ? extra.photographerPrice : extra.basePrice;
                    return (
                      <label
                        key={extra.id}
                        className={`p-3.5 rounded-lg border cursor-pointer flex items-start justify-between gap-3 transition-all ${
                          isChecked
                            ? 'border-[#b88a56] bg-[#fbf6ee] ring-1 ring-[#b88a56]'
                            : 'border-[#dfd6cb] bg-[#fbf9f6] hover:border-[#b88a56]/60'
                        }`}
                      >
                        <div className="flex items-start gap-2.5">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleExtraSelection(extra.id)}
                            className="mt-0.5 accent-[#b88a56]"
                          />
                          <div>
                            <div className="font-semibold text-[#2b231e]">{extra.name}</div>
                            <div className="text-[11px] text-[#78675a] mt-0.5">{extra.description}</div>
                          </div>
                        </div>
                        <span className="font-bold text-[#945f2e] whitespace-nowrap">+€{price.toFixed(2)}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}
          </>
        )}

        {currentStep === 5 && (
          <LayoutModeSelector
            layoutMode={layoutMode}
            onSelectMode={setLayoutMode}
            printFiles={album.printFiles || []}
            onChangePrintFiles={files => setAlbum(prev => ({ ...prev, printFiles: files }))}
            numeroInterni={album.numeroInterni || 30}
            albumFormat={selectedFormatObj}
            isPhotographerPrice={pricing.isPhotographerPrice}
            catalog={catalog}
            errors={errorsByField}
          />
        )}

        {currentStep === 6 && (
          <SinglePhotoGroupsManager
            groups={photoGroups}
            onChange={setPhotoGroups}
            isPhotographerPrice={pricing.isPhotographerPrice}
            catalog={catalog}
            errors={errorsByField}
          />
        )}

        {currentStep === 7 && (
          <CustomerCheckoutStep
            customer={customer}
            onChangeCustomer={updates => setCustomer(prev => ({ ...prev, ...updates }))}
            priority={priority}
            onChangePriority={setPriority}
            pricingRules={pricingRules}
            priceListObj={assignedPriceListObj}
            isPhotographerPrice={pricing.isPhotographerPrice}
            isAffiliatedClient={effectivePriceList === 'affiliated_client'}
            paymentMethod={paymentMethod}
            onChangePaymentMethod={setPaymentMethod}
            referralCode={referralCode}
            onChangeReferralCode={setReferralCode}
            couponCode={couponCode}
            onApplyCoupon={handleApplyCoupon}
            couponDiscountPercent={couponDiscount}
            currentPhotographer={currentPhotographer}
            errors={errorsByField}
          />
        )}

        {currentStep === 8 && (
          <OrderReviewStep
            album={album}
            miniAlbum={miniAlbum}
            packagings={packagings}
            photoGroups={photoGroups}
            selectedExtras={selectedExtras}
            layoutMode={layoutMode}
            customer={customer}
            priority={priority}
            paymentMethod={paymentMethod}
            pricing={pricing}
            catalog={catalog}
            verifiedData={verifiedData}
            onChangeVerifiedData={setVerifiedData}
            termsAccepted={termsAccepted}
            onChangeTermsAccepted={setTermsAccepted}
            errors={errorsByField}
            firstIncompleteStep={!step1To7Validation.valid ? step1To7Validation.firstErrorStep : undefined}
            firstIncompleteMessage={!step1To7Validation.valid ? step1To7Validation.message : undefined}
            onJumpToStep={step => {
              setErrorsByField(step1To7Validation.errorsByField);
              setValidationError(step1To7Validation.message);
              setCurrentStep(step);
              scrollToElement(step1To7Validation.firstErrorElementId);
            }}
          />
        )}
      </div>

      <PriceSummaryBar
        pricing={pricing}
        currentStep={currentStep}
        totalSteps={totalSteps}
        onNextStep={handleNext}
        onPrevStep={handlePrev}
        isSubmitting={isSubmitting}
        canSubmit={fullValidation.valid}
        showCommission={showCommission}
      />
    </div>
  );
};
