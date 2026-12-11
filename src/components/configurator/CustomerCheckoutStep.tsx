import React, { useState } from 'react';
import { CreditCard, Landmark, CheckCircle, ShieldCheck, Zap, Info } from 'lucide-react';
import {
  CustomerData,
  PaymentMethod,
  PhotographerProfile,
  OrderPriority,
  PricingRulesConfig,
  PriceListDefinition
} from '../../types';
import { findPhotographerByReferral } from '../../lib/store';

interface CustomerCheckoutStepProps {
  customer: CustomerData;
  onChangeCustomer: (updates: Partial<CustomerData>) => void;
  priority: OrderPriority;
  onChangePriority: (priority: OrderPriority) => void;
  pricingRules: PricingRulesConfig;
  priceListObj?: PriceListDefinition | null;
  isPhotographerPrice?: boolean;
  isAffiliatedClient?: boolean;
  paymentMethod: PaymentMethod;
  onChangePaymentMethod: (method: PaymentMethod) => void;
  referralCode: string;
  onChangeReferralCode: (code: string) => void;
  couponCode: string;
  onApplyCoupon: (code: string) => void;
  couponDiscountPercent: number;
  currentPhotographer?: PhotographerProfile | null;
  errors?: Record<string, string>;
}

const PRIORITY_OPTIONS: {
  id: OrderPriority;
  label: string;
  description: string;
}[] = [
  {
    id: 'normal',
    label: 'Normale',
    description: 'Lavorazione artigianale ordinaria secondo l’ordine di arrivo.'
  },
  {
    id: 'high',
    label: 'Alta',
    description: 'Precedenza superiore in coda rispetto agli ordini normali.'
  },
  {
    id: 'urgent',
    label: 'Urgente',
    description: 'Massima priorità di ingresso nei reparti di lavorazione.'
  }
];

export const CustomerCheckoutStep: React.FC<CustomerCheckoutStepProps> = ({
  customer,
  onChangeCustomer,
  priority,
  onChangePriority,
  pricingRules,
  priceListObj,
  isPhotographerPrice = false,
  isAffiliatedClient = false,
  paymentMethod,
  onChangePaymentMethod,
  referralCode,
  onChangeReferralCode,
  couponCode,
  onApplyCoupon,
  couponDiscountPercent,
  currentPhotographer,
  errors = {}
}) => {
  const [couponInput, setCouponInput] = useState(couponCode);
  const [referralFeedback, setReferralFeedback] = useState<string | null>(null);

  const handleReferralChange = (val: string) => {
    const code = val.toUpperCase().trim();
    onChangeReferralCode(code);
    if (code) {
      const found = findPhotographerByReferral(code);
      if (found) {
        setReferralFeedback(`Fotografo verificato: ${found.nomeStudio} (${found.titolare})`);
      } else {
        setReferralFeedback('Codice fotografo non trovato o in attesa di approvazione');
      }
    } else {
      setReferralFeedback(null);
    }
  };

  const handleApplyCoupon = (e: React.FormEvent) => {
    e.preventDefault();
    onApplyCoupon(couponInput.trim().toUpperCase());
  };

  const getPriorityBadgeText = (prioId: OrderPriority): string | null => {
    if (!pricingRules.priorityPricingEnabled) return null;
    const listOverride = priceListObj?.status === 'active' ? priceListObj.priorityOverrides?.[prioId] : undefined;
    if (listOverride && listOverride.amount > 0) {
      return listOverride.type === 'percentage'
        ? `+${listOverride.amount}%`
        : `+€${listOverride.amount.toFixed(2)}`;
    }
    const rule = pricingRules.prioritySurcharges?.[prioId];
    if (!rule) return null;
    const roleKey = isPhotographerPrice
      ? 'photographer'
      : isAffiliatedClient
      ? 'affiliated_client'
      : 'private_client';
    const amt = typeof rule.byRole?.[roleKey] === 'number' ? rule.byRole[roleKey]! : rule.amount;
    if (amt <= 0) return null;
    return rule.type === 'percentage' ? `+${amt}%` : `+€${amt.toFixed(2)}`;
  };

  const errClass = (key: string) =>
    errors[key] ? 'border-rose-400 bg-rose-50/40' : 'border-[#d8cec4] bg-[#fbf9f6]';

  return (
    <div className="space-y-8">
      <div className="border-b border-[#e6ddd2] pb-3">
        <h3 className="font-serif text-xl font-bold text-[#2b231e]">
          7. Priorità, Dati Spedizione &amp; Pagamento
        </h3>
        <p className="text-xs sm:text-sm text-[#736356] mt-0.5">
          Tutti i campi contrassegnati con asterisco (*) sono obbligatori. Al passo successivo potrai rivedere il riepilogo finale prima dell&apos;invio.
        </p>
      </div>

      {/* Priorità di lavorazione */}
      <div id="field-priority" className="bg-white p-5 rounded-lg border border-[#dfd6cb] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#f0e8df] pb-3">
          <div className="flex items-center gap-2">
            <Zap className="w-4 h-4 text-[#b88a56]" />
            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[#7a4e25]">
                Priorità di Lavorazione *
              </h4>
            </div>
          </div>
          <p className="text-[11px] text-[#78675a] flex items-center gap-1.5 bg-[#fbf6ee] px-3 py-1.5 rounded border border-[#e6d7c3]">
            <Info className="w-3.5 h-3.5 text-[#b88a56] shrink-0" />
            <span>La priorità indica la precedenza di lavorazione e non garantisce una data di consegna.</span>
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {PRIORITY_OPTIONS.map(opt => {
            const isSelected = priority === opt.id;
            const badge = getPriorityBadgeText(opt.id);
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChangePriority(opt.id)}
                className={`p-3.5 rounded-lg border text-left transition-all cursor-pointer ${
                  isSelected
                    ? 'border-[#b88a56] bg-[#fbf6ee] ring-1 ring-[#b88a56]'
                    : 'border-[#dfd6cb] bg-[#fbf9f6] hover:border-[#b88a56]/60'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#2b231e]">{opt.label}</span>
                  {badge && (
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-[#2b231e] text-[#d8b082]">
                      {badge}
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-[#78675a] mt-1.5">{opt.description}</p>
              </button>
            );
          })}
        </div>
        {errors['priority'] && (
          <p className="text-[11px] text-rose-600 font-medium">{errors['priority']}</p>
        )}
      </div>

      {/* Referral & Promo Section */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white p-4 rounded-lg border border-[#dfd6cb] space-y-2">
          <label htmlFor="codice-referral-input" className="block text-xs font-semibold uppercase tracking-wider text-[#945f2e]">
            Codice Referral Fotografo Affiliato
          </label>
          <div className="flex gap-2">
            <input
              id="codice-referral-input"
              type="text"
              value={referralCode}
              onChange={e => handleReferralChange(e.target.value)}
              placeholder="Es. LUCE26, ROSSI26"
              className="flex-1 px-3 py-1.5 bg-[#fbf9f6] border border-[#d8cec4] rounded text-xs text-[#2b231e] uppercase font-semibold"
            />
          </div>
          {referralFeedback && (
            <p className={`text-[11px] ${referralFeedback.includes('verificato') ? 'text-emerald-700 font-medium' : 'text-amber-700'}`}>
              {referralFeedback}
            </p>
          )}
          <p className="text-[10px] text-[#8c7b6d]">
            Se il tuo fotografo ti ha fornito un codice personalizzato, inseriscilo qui per associare l&apos;ordine.
          </p>
        </div>

        <div className="bg-white p-4 rounded-lg border border-[#dfd6cb] space-y-2">
          <label htmlFor="codice-promo-input" className="block text-xs font-semibold uppercase tracking-wider text-[#945f2e]">
            Codice Coupon Promozionale
          </label>
          <form onSubmit={handleApplyCoupon} className="flex gap-2">
            <input
              id="codice-promo-input"
              type="text"
              value={couponInput}
              onChange={e => setCouponInput(e.target.value)}
              placeholder="Es. BENVENUTO10"
              className="flex-1 px-3 py-1.5 bg-[#fbf9f6] border border-[#d8cec4] rounded text-xs text-[#2b231e] uppercase font-semibold"
            />
            <button
              type="submit"
              className="px-3 py-1.5 bg-[#2b231e] text-[#f7f2ea] text-xs font-semibold rounded hover:bg-[#4a3b30] cursor-pointer"
            >
              Applica
            </button>
          </form>
          {couponDiscountPercent > 0 && (
            <p className="text-[11px] text-emerald-700 font-medium flex items-center gap-1">
              <CheckCircle className="w-3.5 h-3.5" />
              <span>Coupon attivo: {couponDiscountPercent}% di sconto applicato!</span>
            </p>
          )}
        </div>
      </div>

      {/* Dati Cliente e Indirizzo */}
      <div className="bg-white p-5 rounded-lg border border-[#dfd6cb] space-y-4">
        <h4 className="text-xs font-semibold uppercase tracking-wider text-[#7a4e25] border-b border-[#f0e8df] pb-2">
          Dati dell&apos;Ordinante, Evento &amp; Spedizione *
        </h4>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div id="field-customer.nomeCliente">
            <label htmlFor="nome-cliente" className="block text-xs font-medium text-[#2b231e] mb-1">
              Nome &amp; Cognome / Intestazione *
            </label>
            <input
              id="nome-cliente"
              type="text"
              required
              value={customer.nomeCliente}
              onChange={e => onChangeCustomer({ nomeCliente: e.target.value })}
              placeholder="Es. Marco & Sara Rossi"
              className={`w-full px-3 py-2 border rounded text-xs text-[#2b231e] ${errClass('customer.nomeCliente')}`}
            />
            {errors['customer.nomeCliente'] && (
              <p className="text-[11px] text-rose-600 mt-1">{errors['customer.nomeCliente']}</p>
            )}
          </div>

          <div id="field-customer.email">
            <label htmlFor="email-cliente" className="block text-xs font-medium text-[#2b231e] mb-1">
              Indirizzo Email *
            </label>
            <input
              id="email-cliente"
              type="email"
              required
              value={customer.email}
              onChange={e => onChangeCustomer({ email: e.target.value })}
              placeholder="nome@dominio.it"
              className={`w-full px-3 py-2 border rounded text-xs text-[#2b231e] ${errClass('customer.email')}`}
            />
            {errors['customer.email'] && (
              <p className="text-[11px] text-rose-600 mt-1">{errors['customer.email']}</p>
            )}
          </div>

          <div id="field-customer.telefono">
            <label htmlFor="telefono-cliente" className="block text-xs font-medium text-[#2b231e] mb-1">
              Telefono / WhatsApp *
            </label>
            <input
              id="telefono-cliente"
              type="tel"
              required
              value={customer.telefono}
              onChange={e => onChangeCustomer({ telefono: e.target.value })}
              placeholder="+39 333 1234567"
              className={`w-full px-3 py-2 border rounded text-xs text-[#2b231e] ${errClass('customer.telefono')}`}
            />
            {errors['customer.telefono'] && (
              <p className="text-[11px] text-rose-600 mt-1">{errors['customer.telefono']}</p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <div id="field-customer.indirizzo" className="sm:col-span-2">
            <label htmlFor="indirizzo-cliente" className="block text-xs font-medium text-[#2b231e] mb-1">
              Indirizzo Completo (Via / Piazza e N. Civico) *
            </label>
            <input
              id="indirizzo-cliente"
              type="text"
              required
              value={customer.indirizzo}
              onChange={e => onChangeCustomer({ indirizzo: e.target.value })}
              placeholder="Es. Via Dante Alighieri 14"
              className={`w-full px-3 py-2 border rounded text-xs text-[#2b231e] ${errClass('customer.indirizzo')}`}
            />
            {errors['customer.indirizzo'] && (
              <p className="text-[11px] text-rose-600 mt-1">{errors['customer.indirizzo']}</p>
            )}
          </div>

          <div id="field-customer.citta">
            <label htmlFor="citta-cliente" className="block text-xs font-medium text-[#2b231e] mb-1">
              Città *
            </label>
            <input
              id="citta-cliente"
              type="text"
              required
              value={customer.citta}
              onChange={e => onChangeCustomer({ citta: e.target.value })}
              placeholder="Es. Verona"
              className={`w-full px-3 py-2 border rounded text-xs text-[#2b231e] ${errClass('customer.citta')}`}
            />
            {errors['customer.citta'] && (
              <p className="text-[11px] text-rose-600 mt-1">{errors['customer.citta']}</p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div id="field-customer.cap">
              <label htmlFor="cap-cliente" className="block text-xs font-medium text-[#2b231e] mb-1">CAP *</label>
              <input
                id="cap-cliente"
                type="text"
                required
                maxLength={5}
                value={customer.cap}
                onChange={e => onChangeCustomer({ cap: e.target.value.replace(/\D/g, '') })}
                placeholder="37100"
                className={`w-full px-2 py-2 border rounded text-xs text-[#2b231e] ${errClass('customer.cap')}`}
              />
              {errors['customer.cap'] && (
                <p className="text-[11px] text-rose-600 mt-1">{errors['customer.cap']}</p>
              )}
            </div>
            <div id="field-customer.provincia">
              <label htmlFor="provincia-cliente" className="block text-xs font-medium text-[#2b231e] mb-1">Prov. *</label>
              <input
                id="provincia-cliente"
                type="text"
                required
                maxLength={2}
                value={customer.provincia}
                onChange={e => onChangeCustomer({ provincia: e.target.value.toUpperCase() })}
                placeholder="VR"
                className={`w-full px-2 py-2 border rounded text-xs text-[#2b231e] uppercase ${errClass('customer.provincia')}`}
              />
              {errors['customer.provincia'] && (
                <p className="text-[11px] text-rose-600 mt-1">{errors['customer.provincia']}</p>
              )}
            </div>
          </div>
        </div>

        <div className="pt-3 border-t border-[#f0e8df] space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div id="field-customer.codiceFiscale">
              <label htmlFor="codice-fiscale-cliente" className="block text-xs font-medium text-[#2b231e] mb-1">
                Codice Fiscale * (16 caratteri)
              </label>
              <input
                id="codice-fiscale-cliente"
                type="text"
                required
                maxLength={16}
                value={customer.codiceFiscale}
                onChange={e => onChangeCustomer({ codiceFiscale: e.target.value.toUpperCase().trim() })}
                placeholder="RSSMRA85M01H501Z"
                className={`w-full px-3 py-2 border rounded text-xs text-[#2b231e] uppercase ${errClass('customer.codiceFiscale')}`}
              />
              {errors['customer.codiceFiscale'] && (
                <p className="text-[11px] text-rose-600 mt-1">{errors['customer.codiceFiscale']}</p>
              )}
            </div>

            <div className="flex items-center pt-5">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={customer.richiestaFattura}
                  onChange={e => onChangeCustomer({ richiestaFattura: e.target.checked })}
                  className="rounded text-[#b88a56] accent-[#b88a56]"
                />
                <span className="text-xs font-semibold text-[#2b231e]">
                  Richiedo Fattura Elettronica (Azienda / P.IVA)
                </span>
              </label>
            </div>
          </div>

          {customer.richiestaFattura && (
            <div className="p-3 bg-[#fbf9f6] rounded border border-[#e8dfd5] grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div id="field-customer.partitaIva">
                <label htmlFor="partita-iva-cliente" className="block text-xs font-medium text-[#2b231e] mb-1">
                  Partita IVA * (11 cifre)
                </label>
                <input
                  id="partita-iva-cliente"
                  type="text"
                  maxLength={11}
                  value={customer.partitaIva || ''}
                  onChange={e => onChangeCustomer({ partitaIva: e.target.value.replace(/\D/g, '') })}
                  placeholder="12345678901"
                  className={`w-full px-2.5 py-1.5 border rounded text-xs ${errors['customer.partitaIva'] ? 'border-rose-400 bg-rose-50/40' : 'bg-white border-[#d8cec4]'}`}
                />
                {errors['customer.partitaIva'] && (
                  <p className="text-[11px] text-rose-600 mt-1">{errors['customer.partitaIva']}</p>
                )}
              </div>

              <div id="field-customer.codiceSdi">
                <label htmlFor="codice-sdi-cliente" className="block text-xs font-medium text-[#2b231e] mb-1">
                  Codice Destinatario SDI *
                </label>
                <input
                  id="codice-sdi-cliente"
                  type="text"
                  maxLength={7}
                  value={customer.codiceSdi || ''}
                  onChange={e => onChangeCustomer({ codiceSdi: e.target.value.toUpperCase().trim() })}
                  placeholder="M5UXCR1 o 0000000"
                  className={`w-full px-2.5 py-1.5 border rounded text-xs uppercase ${errors['customer.codiceSdi'] ? 'border-rose-400 bg-rose-50/40' : 'bg-white border-[#d8cec4]'}`}
                />
                {errors['customer.codiceSdi'] && (
                  <p className="text-[11px] text-rose-600 mt-1">{errors['customer.codiceSdi']}</p>
                )}
              </div>

              <div id="field-customer.pec">
                <label htmlFor="pec-cliente" className="block text-xs font-medium text-[#2b231e] mb-1">
                  Indirizzo PEC (in alternativa a SDI)
                </label>
                <input
                  id="pec-cliente"
                  type="email"
                  value={customer.pec || ''}
                  onChange={e => onChangeCustomer({ pec: e.target.value })}
                  placeholder="azienda@pec.it"
                  className="w-full px-2.5 py-1.5 bg-white border border-[#d8cec4] rounded text-xs"
                />
              </div>
            </div>
          )}
        </div>

        <div className="pt-3 border-t border-[#f0e8df] grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div id="field-customer.nomeEvento">
            <label htmlFor="nome-evento-cliente" className="block text-xs font-medium text-[#2b231e] mb-1">
              Nome Evento / Servizio *
            </label>
            <input
              id="nome-evento-cliente"
              type="text"
              required
              value={customer.nomeEvento}
              onChange={e => onChangeCustomer({ nomeEvento: e.target.value })}
              placeholder="Es. Matrimonio Luca & Silvia"
              className={`w-full px-3 py-2 border rounded text-xs text-[#2b231e] ${errClass('customer.nomeEvento')}`}
            />
            {errors['customer.nomeEvento'] && (
              <p className="text-[11px] text-rose-600 mt-1">{errors['customer.nomeEvento']}</p>
            )}
          </div>

          <div id="field-customer.dataEvento">
            <label htmlFor="data-evento-cliente" className="block text-xs font-medium text-[#2b231e] mb-1">
              Data Evento *
            </label>
            <input
              id="data-evento-cliente"
              type="date"
              required
              value={customer.dataEvento}
              onChange={e => onChangeCustomer({ dataEvento: e.target.value })}
              className={`w-full px-3 py-2 border rounded text-xs text-[#2b231e] ${errClass('customer.dataEvento')}`}
            />
            {errors['customer.dataEvento'] && (
              <p className="text-[11px] text-rose-600 mt-1">{errors['customer.dataEvento']}</p>
            )}
          </div>
        </div>
      </div>

      {/* Metodo di Pagamento */}
      <div className="bg-white p-5 rounded-lg border border-[#dfd6cb] space-y-4">
        <h4 className="text-xs font-semibold uppercase tracking-wider text-[#7a4e25]">
          Metodo di Pagamento *
        </h4>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label
            className={`p-3.5 rounded-lg border cursor-pointer transition-all flex flex-col justify-between ${
              paymentMethod === 'stripe'
                ? 'border-[#b88a56] bg-[#fbf6ee] ring-1 ring-[#b88a56]'
                : 'border-[#dfd6cb] hover:border-[#b88a56]/50'
            }`}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-[#b88a56]" />
                <span className="text-xs font-bold text-[#2b231e]">Carta Online (Stripe)</span>
              </div>
              <input
                type="radio"
                name="paymentMethod"
                value="stripe"
                checked={paymentMethod === 'stripe'}
                onChange={() => onChangePaymentMethod('stripe')}
                className="accent-[#b88a56]"
              />
            </div>
            <p className="text-[11px] text-[#78675a] mt-2">
              Carta di credito, debito, Apple Pay e Google Pay protetti.
            </p>
          </label>

          <label
            className={`p-3.5 rounded-lg border cursor-pointer transition-all flex flex-col justify-between ${
              paymentMethod === 'paypal'
                ? 'border-[#b88a56] bg-[#fbf6ee] ring-1 ring-[#b88a56]'
                : 'border-[#dfd6cb] hover:border-[#b88a56]/50'
            }`}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="font-bold text-xs text-[#003087]">PayPal</span>
              </div>
              <input
                type="radio"
                name="paymentMethod"
                value="paypal"
                checked={paymentMethod === 'paypal'}
                onChange={() => onChangePaymentMethod('paypal')}
                className="accent-[#b88a56]"
              />
            </div>
            <p className="text-[11px] text-[#78675a] mt-2">
              Paga rapidamente tramite conto PayPal o in 3 rate.
            </p>
          </label>

          <label
            className={`p-3.5 rounded-lg border cursor-pointer transition-all flex flex-col justify-between ${
              paymentMethod === 'bank_transfer'
                ? 'border-[#b88a56] bg-[#fbf6ee] ring-1 ring-[#b88a56]'
                : 'border-[#dfd6cb] hover:border-[#b88a56]/50'
            }`}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Landmark className="w-4 h-4 text-[#8c5a2b]" />
                <span className="text-xs font-bold text-[#2b231e]">Bonifico Bancario</span>
              </div>
              <input
                type="radio"
                name="paymentMethod"
                value="bank_transfer"
                checked={paymentMethod === 'bank_transfer'}
                onChange={() => onChangePaymentMethod('bank_transfer')}
                className="accent-[#b88a56]"
              />
            </div>
            <p className="text-[11px] text-[#78675a] mt-2">
              IBAN fornito nella conferma. Lavorazione avviata dopo verifica accredito e sblocco Bottega Liber.
            </p>
          </label>
        </div>

        {currentPhotographer?.pagamentoDifferitoAbilitato &&
          pricingRules.deferredPhotographerEnabled !== false && (
          <div className="pt-2">
            <label
              className={`p-3 rounded-lg border cursor-pointer transition-all flex items-center justify-between ${
                paymentMethod === 'deferred_photographer'
                  ? 'border-emerald-600 bg-emerald-50/60 ring-1 ring-emerald-600'
                  : 'border-[#dfd6cb] bg-white'
              }`}
            >
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-700" />
                <div>
                  <span className="text-xs font-bold text-[#2b231e]">
                    Pagamento Differito a 30 Giorni (Accordo Riservato Fotografo)
                  </span>
                  <p className="text-[11px] text-[#6e5d50]">
                    In quanto studio accreditato, l&apos;ordine viene inviato con fattura di fine mese (previo sblocco Bottega Liber).
                  </p>
                </div>
              </div>
              <input
                type="radio"
                name="paymentMethod"
                value="deferred_photographer"
                checked={paymentMethod === 'deferred_photographer'}
                onChange={() => onChangePaymentMethod('deferred_photographer')}
                className="accent-emerald-700"
              />
            </label>
          </div>
        )}
      </div>
    </div>
  );
};
