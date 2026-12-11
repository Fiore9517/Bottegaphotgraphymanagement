import React, { useState } from 'react';
import { Send, Tag, ShoppingBag, Plus, CheckCircle2, MessageCircle, Mail, AlertCircle, Copy, Check } from 'lucide-react';
import { getStoredMarketingLeads, saveMarketingLeads, getStoredCoupons, saveCoupons } from '../../lib/store';
import { MarketingLead, CouponDefinition } from '../../types';

export const AdminMarketingTab: React.FC = () => {
  const [leads, setLeads] = useState<MarketingLead[]>(getStoredMarketingLeads());
  const [coupons, setCoupons] = useState<CouponDefinition[]>(getStoredCoupons());

  // New coupon form
  const [newCode, setNewCode] = useState('');
  const [newDiscountType, setNewDiscountType] = useState<'percentage' | 'fixed'>('percentage');
  const [newValue, setNewValue] = useState(10);
  const [newMinSpend, setNewMinSpend] = useState(150);
  const [newValidDate, setNewValidDate] = useState('2026-12-31');
  const [couponSuccessMsg, setCouponSuccessMsg] = useState('');

  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const handleCreateCoupon = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCode.trim()) return;

    const newCoupon: CouponDefinition = {
      id: `coup-${Date.now()}`,
      code: newCode.trim().toUpperCase(),
      discountType: newDiscountType,
      value: newValue,
      minOrderAmount: newMinSpend,
      validUntil: newValidDate,
      usageCount: 0,
      maxUsageLimit: 50,
      status: 'active'
    };

    const updated = [...coupons, newCoupon];
    setCoupons(updated);
    saveCoupons(updated);
    setNewCode('');
    setCouponSuccessMsg(`Coupon ${newCoupon.code} creato con successo!`);
    setTimeout(() => setCouponSuccessMsg(''), 2500);
  };

  const handleCopyCode = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  return (
    <div className="bg-white rounded-xl border border-[#dfd6cb] shadow-xs overflow-hidden space-y-6 p-6">
      {/* Header */}
      <div className="border-b border-[#e8dfd5] pb-4">
        <h2 className="font-serif text-xl font-bold text-[#2b231e] flex items-center gap-2">
          <Send className="w-5 h-5 text-[#b88a56]" />
          <span>Marketing, Recupero Lead & Gestione Coupon</span>
        </h2>
        <p className="text-xs text-[#78675a] mt-0.5">
          Recupera i carrelli abbandonati dei clienti privati e gestisci codici promozionali per campagne e fiere.
        </p>
      </div>

      {/* Grid: 2 columns for Leads and Coupons */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        
        {/* Left Column: Abandoned Carts & Leads */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-serif text-base font-bold text-[#2b231e] flex items-center gap-1.5">
              <ShoppingBag className="w-4 h-4 text-[#b88a56]" />
              <span>Carrelli Abbandonati & Lead ({leads.length})</span>
            </h3>
            <span className="text-[11px] text-[#8c7b6d]">
              Aggiornato in tempo reale
            </span>
          </div>

          <div className="space-y-3">
            {leads.map(lead => {
              const whatsappText = encodeURIComponent(
                `Ciao ${lead.name}! Abbiamo notato che stavi configurando il tuo album artigianale Bottega Liber (${lead.albumDraftPreview || 'progetto album'}). Desideri assistenza dal nostro laboratorio per completare l'ordine?`
              );
              const whatsappUrl = `https://wa.me/${lead.phone?.replace(/[^0-9]/g, '')}?text=${whatsappText}`;

              return (
                <div key={lead.id} className="border border-[#e8dfd5] rounded-xl p-4 bg-[#fbf9f6] space-y-2">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="font-bold text-sm text-[#2b231e]">{lead.name}</span>
                      <div className="text-[11px] text-[#78675a]">{lead.email} · {lead.phone}</div>
                    </div>

                    <span className={`text-[10px] font-semibold px-2 py-0.5 rounded ${
                      lead.cartStatus === 'recovered'
                        ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                        : lead.cartStatus === 'abandoned'
                        ? 'bg-rose-50 text-rose-800 border border-rose-200'
                        : 'bg-amber-50 text-amber-800 border border-amber-200'
                    }`}>
                      {lead.cartStatus === 'recovered' ? 'Recuperato' : lead.cartStatus === 'abandoned' ? 'Carrello Abbandonato' : 'Bozza Attiva'}
                    </span>
                  </div>

                  <div className="bg-white p-2.5 rounded border border-[#dfd6cb] text-xs space-y-1">
                    <div className="font-medium text-[#2b231e]">{lead.albumDraftPreview}</div>
                    {lead.referralCode && (
                      <div className="text-[11px] text-emerald-700 font-medium">
                        Fotografo Referente: <strong>{lead.referralCode}</strong>
                      </div>
                    )}
                    {lead.notes && (
                      <div className="text-[11px] text-[#8c7b6d] italic">{lead.notes}</div>
                    )}
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-2 pt-1">
                    {lead.phone && (
                      <a
                        href={whatsappUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-1 bg-[#25D366] text-white hover:bg-[#20b858] rounded text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>Ricontatta su WhatsApp</span>
                      </a>
                    )}

                    <a
                      href={`mailto:${lead.email}?subject=Il tuo album artigianale Bottega Liber`}
                      className="px-3 py-1 bg-white hover:bg-[#f5efe7] text-[#6e5d50] border border-[#d8cec4] rounded text-xs font-medium flex items-center gap-1.5 transition-colors"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      <span>Invia Email</span>
                    </a>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right Column: Promotional Coupons */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-serif text-base font-bold text-[#2b231e] flex items-center gap-1.5">
              <Tag className="w-4 h-4 text-[#b88a56]" />
              <span>Coupon & Codici Promozionali</span>
            </h3>
            <span className="text-[11px] text-[#8c7b6d]">
              {coupons.length} coupon attivi
            </span>
          </div>

          {/* Create Coupon Form */}
          <form onSubmit={handleCreateCoupon} className="p-4 bg-[#fbf6ee] rounded-xl border border-[#e8dac9] space-y-3 text-xs">
            <span className="font-semibold text-[#2b231e] block">Crea Nuovo Codice Promozionale</span>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[11px] text-[#78675a] block mb-0.5">Codice Coupon</label>
                <input
                  type="text"
                  placeholder="Es. ESTATE26"
                  value={newCode}
                  onChange={e => setNewCode(e.target.value.toUpperCase())}
                  className="w-full bg-white border border-[#d8cec4] rounded px-2.5 py-1.5 font-mono uppercase text-[#2b231e]"
                />
              </div>

              <div>
                <label className="text-[11px] text-[#78675a] block mb-0.5">Tipo Sconto</label>
                <select
                  value={newDiscountType}
                  onChange={e => setNewDiscountType(e.target.value as any)}
                  className="w-full bg-white border border-[#d8cec4] rounded px-2.5 py-1.5 text-[#2b231e]"
                >
                  <option value="percentage">Percentuale (%)</option>
                  <option value="fixed">Importo Fisso (€)</option>
                </select>
              </div>

              <div>
                <label className="text-[11px] text-[#78675a] block mb-0.5">Valore Sconto</label>
                <input
                  type="number"
                  min="1"
                  max="100"
                  value={newValue}
                  onChange={e => setNewValue(parseInt(e.target.value) || 0)}
                  className="w-full bg-white border border-[#d8cec4] rounded px-2.5 py-1.5 font-mono text-[#2b231e]"
                />
              </div>

              <div>
                <label className="text-[11px] text-[#78675a] block mb-0.5">Spesa Minima (€)</label>
                <input
                  type="number"
                  min="0"
                  step="10"
                  value={newMinSpend}
                  onChange={e => setNewMinSpend(parseInt(e.target.value) || 0)}
                  className="w-full bg-white border border-[#d8cec4] rounded px-2.5 py-1.5 font-mono text-[#2b231e]"
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-1">
              {couponSuccessMsg && (
                <span className="text-emerald-700 font-medium text-[11px]">{couponSuccessMsg}</span>
              )}
              <button
                type="submit"
                className="ml-auto px-3.5 py-1.5 bg-[#b88a56] hover:bg-[#a67a47] text-white rounded text-xs font-semibold cursor-pointer"
              >
                + Aggiungi Coupon
              </button>
            </div>
          </form>

          {/* Active Coupons List */}
          <div className="space-y-2">
            {coupons.map(coup => (
              <div key={coup.id} className="p-3 bg-white rounded-lg border border-[#dfd6cb] flex items-center justify-between text-xs">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold bg-[#f5efe7] px-2 py-0.5 rounded border border-[#dfd6cb] text-[#2b231e]">
                      {coup.code}
                    </span>
                    <span className="font-bold text-[#b88a56]">
                      {coup.discountType === 'percentage' ? `-${coup.value}%` : `-€${coup.value}`}
                    </span>
                  </div>
                  <div className="text-[11px] text-[#78675a] mt-0.5">
                    Spesa min. €{coup.minOrderAmount} · Scade il {new Date(coup.validUntil).toLocaleDateString('it-IT')} · Usato {coup.usageCount} volte
                  </div>
                </div>

                <button
                  onClick={() => handleCopyCode(coup.code)}
                  className="p-1.5 text-[#6e5d50] hover:text-[#2b231e] rounded hover:bg-[#f5efe7] cursor-pointer"
                  title="Copia codice"
                >
                  {copiedCode === coup.code ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                </button>
              </div>
            ))}
          </div>
        </div>

      </div>
    </div>
  );
};
