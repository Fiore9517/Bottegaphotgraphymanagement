import React, { useState } from 'react';
import {
  DollarSign,
  Tag,
  Calculator,
  Percent,
  Sparkles,
  Check,
  Plus,
  Trash2,
  Save,
  Zap
} from 'lucide-react';
import {
  DynamicCatalogConfig,
  PricingRulesConfig,
  QuantityTierRule,
  PricingSurchargeRule,
  LayoutMode,
  OrderPriority
} from '../../types';
import {
  getStoredDynamicCatalog,
  saveDynamicCatalog,
  getStoredPricingRules,
  savePricingRules
} from '../../lib/catalogStore';
import { calculateOrderPricing } from '../../lib/pricing';

interface AdminPricingTabProps {
  onPricingChanged?: () => void;
}

const DEFAULT_PRIORITY_SURCHARGES: PricingRulesConfig['prioritySurcharges'] = {
  normal: { type: 'fixed', amount: 0, byRole: {} },
  high: { type: 'fixed', amount: 0, byRole: {} },
  urgent: { type: 'fixed', amount: 0, byRole: {} }
};

export const AdminPricingTab: React.FC<AdminPricingTabProps> = ({ onPricingChanged }) => {
  const [catalog, setCatalog] = useState<DynamicCatalogConfig>(getStoredDynamicCatalog());
  const [rules, setRules] = useState<PricingRulesConfig>(() => {
    const stored = getStoredPricingRules();
    return {
      ...stored,
      priorityPricingEnabled: stored.priorityPricingEnabled ?? false,
      prioritySurcharges: {
        ...DEFAULT_PRIORITY_SURCHARGES,
        ...(stored.prioritySurcharges || {})
      }
    };
  });
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  // New tier / surcharge inputs
  const [newTierLabel, setNewTierLabel] = useState('');
  const [newTierMinQty, setNewTierMinQty] = useState(5);
  const [newTierDiscount, setNewTierDiscount] = useState(10);
  const [newTierApplies, setNewTierApplies] = useState<QuantityTierRule['appliesTo']>('single_photos');

  const [newSurName, setNewSurName] = useState('');
  const [newSurType, setNewSurType] = useState<'percentage' | 'fixed'>('fixed');
  const [newSurAmount, setNewSurAmount] = useState(25);
  const [newSurApplies, setNewSurApplies] = useState<PricingSurchargeRule['appliesTo']>('all');

  // Simulator states
  const [simFormat, setSimFormat] = useState(catalog.formats[2]?.id || catalog.formats[0]?.id || '30x30');
  const [simPaper, setSimPaper] = useState(catalog.papers[0]?.id || 'Fineart');
  const [simCust, setSimCust] = useState('Laser');
  const [simLayoutMode, setSimLayoutMode] = useState<LayoutMode>('ready_file');
  const [simPriority, setSimPriority] = useState<OrderPriority>('normal');
  const [simPages, setSimPages] = useState(30);
  const [simClientType, setSimClientType] = useState<'standard_public' | 'affiliated_client' | 'photographer_b2b'>('standard_public');

  const persistAll = (nextCatalog: DynamicCatalogConfig, nextRules: PricingRulesConfig, label: string) => {
    setCatalog(nextCatalog);
    setRules(nextRules);
    saveDynamicCatalog(nextCatalog);
    savePricingRules(nextRules);
    if (onPricingChanged) onPricingChanged();
    setSavedMsg(label);
    setTimeout(() => setSavedMsg(null), 3000);
  };

  const handleSaveRules = () => {
    persistAll(catalog, rules, 'Tutte le regole di prezzo e le priorità sono state salvate.');
  };

  const updatePriorityRule = (
    prio: OrderPriority,
    patch: Partial<PricingRulesConfig['prioritySurcharges'][OrderPriority]>
  ) => {
    const current = rules.prioritySurcharges?.[prio] || { type: 'fixed', amount: 0, byRole: {} };
    setRules({
      ...rules,
      prioritySurcharges: {
        ...rules.prioritySurcharges,
        [prio]: { ...current, ...patch }
      }
    });
  };

  const updatePriorityRoleOverride = (
    prio: OrderPriority,
    roleKey: 'private_client' | 'affiliated_client' | 'photographer',
    rawVal: string
  ) => {
    const current = rules.prioritySurcharges?.[prio] || { type: 'fixed', amount: 0, byRole: {} };
    const nextByRole = { ...(current.byRole || {}) };
    if (rawVal.trim() === '') {
      delete nextByRole[roleKey];
    } else {
      nextByRole[roleKey] = Math.max(0, parseFloat(rawVal) || 0);
    }
    updatePriorityRule(prio, { byRole: nextByRole });
  };

  const handleAddTier = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTierLabel.trim()) return;
    const tier: QuantityTierRule = {
      id: `tier-${Date.now()}`,
      label: newTierLabel.trim(),
      minQuantity: Math.max(1, newTierMinQty),
      discountPercent: Math.max(0, newTierDiscount),
      appliesTo: newTierApplies,
      active: true
    };
    const nextRules = { ...rules, quantityTiers: [...rules.quantityTiers, tier] };
    persistAll(catalog, nextRules, `Scaglione "${tier.label}" aggiunto.`);
    setNewTierLabel('');
  };

  const handleAddSurcharge = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSurName.trim()) return;
    const sur: PricingSurchargeRule = {
      id: `sur-${Date.now()}`,
      name: newSurName.trim(),
      type: newSurType,
      amount: newSurAmount,
      appliesTo: newSurApplies,
      active: true
    };
    const nextRules = { ...rules, surcharges: [...rules.surcharges, sur] };
    persistAll(catalog, nextRules, `Maggiorazione "${sur.name}" aggiunta.`);
    setNewSurName('');
  };

  const activeLayoutModes = catalog.layoutModes.filter(
    lm => lm.id === 'ready_file' || lm.id === 'bottega_liber'
  );

  // Run real pricing engine for live simulation
  const simulated = calculateOrderPricing({
    album: {
      formato: simFormat,
      tipologiaBlocco: 'Traditional',
      tipologiaCarta: simPaper,
      numeroInterni: simPages,
      personalizzazioneFodera: '',
      modello: catalog.models[0]?.id || 'Wood',
      materiale: 'Rustic',
      colore: 'Tortora',
      personalizzazioneCover: simCust,
      fontSelect: 'Mirrabella',
      indicazioniPersonalizzazione: '',
      printFiles: []
    },
    miniAlbum: {
      enabled: false,
      quantity: 0,
      formato: '20x20',
      tipologiaBlocco: 'Traditional',
      tipologiaCarta: simPaper,
      numeroInterni: 30,
      informazioniAggiuntive: '',
      abbinatoCover: true,
      modello: '',
      materiale: '',
      colore: '',
      personalizzazioneCover: '',
      fontSelect: '',
      indicazioniPersonalizzazione: '',
      pricePerUnit: 0
    },
    packagings: [],
    photoGroups: [],
    layoutMode: simLayoutMode,
    priority: simPriority,
    clientPriceList: simClientType,
    assignedDiscountPercent: simClientType === 'photographer_b2b' ? 25 : simClientType === 'affiliated_client' ? 10 : 0,
    photographer: simClientType === 'affiliated_client' || simClientType === 'photographer_b2b'
      ? {
          id: 'sim-p',
          nomeStudio: 'Studio Test',
          titolare: 'Test',
          email: 'test@test.it',
          telefono: '',
          referralCode: 'TEST',
          scontoPercentuale: 25,
          provvigionePercentuale: 15,
          statoApprovazione: 'approved',
          pagamentoDifferitoAbilitato: false
        }
      : null,
    catalog,
    pricingRules: rules
  });

  const priorityMeta: { key: OrderPriority; label: string; badge: string }[] = [
    { key: 'normal', label: 'Priorità Normale', badge: 'bg-stone-100 text-stone-800 border-stone-300' },
    { key: 'high', label: 'Priorità Alta', badge: 'bg-amber-50 text-amber-800 border-amber-300' },
    { key: 'urgent', label: 'Priorità Urgente', badge: 'bg-rose-50 text-rose-800 border-rose-300' }
  ];

  return (
    <div className="bg-white rounded-xl border border-[#dfd6cb] shadow-xs overflow-hidden space-y-6 p-6">
      {savedMsg && (
        <div className="p-3 bg-emerald-50 border border-emerald-300 text-emerald-900 rounded-lg text-xs font-semibold flex items-center gap-2">
          <Check className="w-4 h-4 text-emerald-600" />
          <span>{savedMsg}</span>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#e8dfd5] pb-4">
        <div>
          <h2 className="font-serif text-xl font-bold text-[#2b231e] flex items-center gap-2">
            <DollarSign className="w-5 h-5 text-[#b88a56]" />
            <span>Gestione Prezzi, Maggiorazioni, Scaglioni & Priorità</span>
          </h2>
          <p className="text-xs text-[#78675a] mt-0.5">
            Modifica manualmente qualsiasi tariffa: formati, carte, personalizzazioni, pagine extra, impaginazione (2 livelli), priorità e maggiorazioni.
          </p>
        </div>

        <button
          type="button"
          onClick={handleSaveRules}
          className="px-4 py-2 bg-[#b88a56] hover:bg-[#a67a47] text-white rounded-md text-xs font-semibold flex items-center gap-1.5 cursor-pointer shadow-xs"
        >
          <Save className="w-4 h-4" />
          <span>Salva Tutte le Regole Prezzi</span>
        </button>
      </div>

      {/* Core Global Parameters */}
      <div className="bg-[#fbf9f6] rounded-xl border border-[#e8dfd5] p-5 space-y-4">
        <h3 className="font-serif text-sm font-bold text-[#2b231e]">
          Parametri Globali Blocco, Mini Album & Aliquota IVA
        </h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 text-xs">
          <div>
            <label className="font-semibold text-[#2b231e] block mb-1">Pagine Incluse</label>
            <input
              type="number"
              min="10"
              max="100"
              value={rules.includedPages}
              onChange={e => setRules({ ...rules, includedPages: parseInt(e.target.value) || 30 })}
              className="w-full bg-white border border-[#d8cec4] rounded px-2.5 py-1.5 font-mono font-bold"
            />
          </div>
          <div>
            <label className="font-semibold text-[#2b231e] block mb-1">Pagina Extra (€)</label>
            <input
              type="number"
              step="0.5"
              value={rules.extraPagePricePublic}
              onChange={e => setRules({ ...rules, extraPagePricePublic: parseFloat(e.target.value) || 0 })}
              className="w-full bg-white border border-[#d8cec4] rounded px-2.5 py-1.5 font-mono font-bold"
            />
          </div>
          <div>
            <label className="font-semibold text-[#2b231e] block mb-1">Pag. Extra B2B (€)</label>
            <input
              type="number"
              step="0.5"
              value={rules.extraPagePricePhotographer}
              onChange={e => setRules({ ...rules, extraPagePricePhotographer: parseFloat(e.target.value) || 0 })}
              className="w-full bg-white border border-[#d8cec4] rounded px-2.5 py-1.5 font-mono font-bold text-emerald-700"
            />
          </div>
          <div>
            <label className="font-semibold text-[#2b231e] block mb-1">Mini Album Pub. (€)</label>
            <input
              type="number"
              step="1"
              value={rules.miniAlbumBasePricePublic}
              onChange={e => setRules({ ...rules, miniAlbumBasePricePublic: parseFloat(e.target.value) || 0 })}
              className="w-full bg-white border border-[#d8cec4] rounded px-2.5 py-1.5 font-mono font-bold"
            />
          </div>
          <div>
            <label className="font-semibold text-[#2b231e] block mb-1">Mini Album B2B (€)</label>
            <input
              type="number"
              step="1"
              value={rules.miniAlbumBasePricePhotographer}
              onChange={e => setRules({ ...rules, miniAlbumBasePricePhotographer: parseFloat(e.target.value) || 0 })}
              className="w-full bg-white border border-[#d8cec4] rounded px-2.5 py-1.5 font-mono font-bold text-emerald-700"
            />
          </div>
          <div>
            <label className="font-semibold text-[#2b231e] block mb-1">Moltipl. Carta Mini</label>
            <input
              type="number"
              step="0.1"
              min="0"
              max="2"
              value={rules.miniAlbumPaperDeltaMultiplier}
              onChange={e => setRules({ ...rules, miniAlbumPaperDeltaMultiplier: parseFloat(e.target.value) || 0.5 })}
              className="w-full bg-white border border-[#d8cec4] rounded px-2.5 py-1.5 font-mono font-bold"
            />
          </div>
          <div>
            <label className="font-semibold text-[#2b231e] block mb-1">Aliquota IVA (%)</label>
            <input
              type="number"
              min="0"
              max="30"
              value={rules.taxRatePercent}
              onChange={e => setRules({ ...rules, taxRatePercent: parseFloat(e.target.value) || 22 })}
              className="w-full bg-white border border-[#d8cec4] rounded px-2.5 py-1.5 font-mono font-bold"
            />
          </div>
        </div>
      </div>

      {/* Priority Pricing Future-Ready Toggle & Config */}
      <div className="bg-[#fbf9f6] rounded-xl border border-[#e8dfd5] p-5 space-y-4 text-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#eee7de] pb-3">
          <div>
            <h3 className="font-serif text-sm font-bold text-[#2b231e] flex items-center gap-1.5">
              <Zap className="w-4 h-4 text-[#b88a56]" />
              <span>Priorità di Lavorazione &amp; Supplementi Configurabili</span>
            </h3>
            <p className="text-[11px] text-[#78675a] mt-0.5">
              Con interruttore disattivato tutte le priorità costano €0 e il cliente non vede alcun sovrapprezzo. Il reparto produzione vede sempre solo la priorità (mai i costi).
            </p>
          </div>

          <label className="flex items-center gap-2.5 px-3.5 py-2 bg-white border border-[#d8cec4] rounded-lg cursor-pointer shrink-0">
            <input
              type="checkbox"
              checked={Boolean(rules.priorityPricingEnabled)}
              onChange={e => setRules({ ...rules, priorityPricingEnabled: e.target.checked })}
              className="w-4 h-4 accent-[#b88a56]"
            />
            <span className="font-bold text-[#2b231e]">
              Priorità a pagamento: {rules.priorityPricingEnabled ? 'ATTIVA' : 'DISATTIVATA (0 €)'}
            </span>
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {priorityMeta.map(pm => {
            const pRule = rules.prioritySurcharges?.[pm.key] || { type: 'fixed', amount: 0, byRole: {} };
            return (
              <div key={pm.key} className="bg-white rounded-lg border border-[#dfd6cb] p-3.5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className={`text-[11px] font-bold px-2 py-0.5 rounded border ${pm.badge}`}>{pm.label}</span>
                  <select
                    value={pRule.type}
                    onChange={e => updatePriorityRule(pm.key, { type: e.target.value as 'fixed' | 'percentage' })}
                    className="px-2 py-1 border border-[#d8cec4] rounded text-[11px] bg-[#fbf9f6]"
                  >
                    <option value="fixed">Importo fisso (€)</option>
                    <option value="percentage">Percentuale (%)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#2b231e] mb-1">
                    Supplemento Base ({pRule.type === 'percentage' ? '%' : '€'})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.5"
                    value={pRule.amount}
                    onChange={e => updatePriorityRule(pm.key, { amount: Math.max(0, parseFloat(e.target.value) || 0) })}
                    className="w-full px-2.5 py-1.5 border border-[#d8cec4] rounded font-mono font-bold"
                  />
                </div>

                <div className="pt-2 border-t border-[#eee7de] space-y-1.5">
                  <span className="block text-[10px] font-semibold uppercase text-[#8c7b6d]">
                    Tariffa dedicata per ruolo (opzionale)
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    <div>
                      <label className="text-[10px] text-[#78675a] block">Privati</label>
                      <input
                        type="number"
                        min="0"
                        step="0.5"
                        placeholder="-"
                        value={pRule.byRole?.private_client ?? ''}
                        onChange={e => updatePriorityRoleOverride(pm.key, 'private_client', e.target.value)}
                        className="w-full px-1.5 py-1 border border-[#d8cec4] rounded font-mono text-[11px]"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-[#78675a] block">Affiliati</label>
                      <input
                        type="number"
                        min="0"
                        step="0.5"
                        placeholder="-"
                        value={pRule.byRole?.affiliated_client ?? ''}
                        onChange={e => updatePriorityRoleOverride(pm.key, 'affiliated_client', e.target.value)}
                        className="w-full px-1.5 py-1 border border-[#d8cec4] rounded font-mono text-[11px]"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-emerald-800 block">Fotografi</label>
                      <input
                        type="number"
                        min="0"
                        step="0.5"
                        placeholder="-"
                        value={pRule.byRole?.photographer ?? ''}
                        onChange={e => updatePriorityRoleOverride(pm.key, 'photographer', e.target.value)}
                        className="w-full px-1.5 py-1 border border-[#d8cec4] rounded font-mono text-[11px] text-emerald-700"
                      />
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Inline Price Matrix Grids */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
        {/* Album Formats Prices */}
        <div className="border border-[#e8dfd5] rounded-xl p-4 space-y-3">
          <h3 className="font-serif font-bold text-sm text-[#2b231e] flex items-center gap-1.5">
            <Tag className="w-4 h-4 text-[#b88a56]" />
            <span>Prezzi Base per Formato Album</span>
          </h3>
          <div className="max-h-64 overflow-y-auto divide-y divide-[#eee7de] pr-1">
            {catalog.formats.map(f => (
              <div key={f.id} className="py-2 flex items-center justify-between gap-2">
                <span className="font-semibold text-[#2b231e]">{f.label}</span>
                <div className="flex items-center gap-2">
                  <label className="text-[10px] text-[#8c7b6d]">Pub:</label>
                  <input
                    type="number"
                    step="1"
                    value={f.basePrice}
                    onChange={e => {
                      const val = parseFloat(e.target.value) || 0;
                      setCatalog({
                        ...catalog,
                        formats: catalog.formats.map(x => (x.id === f.id ? { ...x, basePrice: val } : x))
                      });
                    }}
                    className="w-20 px-2 py-1 border border-[#d8cec4] rounded text-right font-mono font-bold"
                  />
                  <label className="text-[10px] text-emerald-800">B2B:</label>
                  <input
                    type="number"
                    step="1"
                    value={f.photographerPrice}
                    onChange={e => {
                      const val = parseFloat(e.target.value) || 0;
                      setCatalog({
                        ...catalog,
                        formats: catalog.formats.map(x => (x.id === f.id ? { ...x, photographerPrice: val } : x))
                      });
                    }}
                    className="w-20 px-2 py-1 border border-[#d8cec4] rounded text-right font-mono font-bold text-emerald-700"
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Layout Modes (2 levels) & Paper Deltas */}
        <div className="space-y-4">
          <div className="border border-[#e8dfd5] rounded-xl p-4 space-y-3">
            <h3 className="font-serif font-bold text-sm text-[#2b231e] flex items-center gap-1.5">
              <Percent className="w-4 h-4 text-[#b88a56]" />
              <span>Tariffe Modalità Impaginazione (2 Livelli)</span>
            </h3>
            <div className="space-y-2">
              {activeLayoutModes.map(lm => (
                <div key={lm.id} className="flex items-center justify-between gap-2 py-1 border-b border-[#eee7de] last:border-0">
                  <span className="font-semibold text-[#2b231e]">{lm.title}</span>
                  <div className="flex items-center gap-2">
                    <label className="text-[10px] text-[#8c7b6d]">Pub €:</label>
                    <input
                      type="number"
                      value={lm.fee}
                      onChange={e => {
                        const val = parseFloat(e.target.value) || 0;
                        setCatalog({
                          ...catalog,
                          layoutModes: catalog.layoutModes.map(x => (x.id === lm.id ? { ...x, fee: val } : x))
                        });
                      }}
                      className="w-18 px-2 py-1 border border-[#d8cec4] rounded text-right font-mono font-bold"
                    />
                    <label className="text-[10px] text-emerald-800">B2B €:</label>
                    <input
                      type="number"
                      value={lm.photographerFee}
                      onChange={e => {
                        const val = parseFloat(e.target.value) || 0;
                        setCatalog({
                          ...catalog,
                          layoutModes: catalog.layoutModes.map(x => (x.id === lm.id ? { ...x, photographerFee: val } : x))
                        });
                      }}
                      className="w-18 px-2 py-1 border border-[#d8cec4] rounded text-right font-mono font-bold text-emerald-700"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="border border-[#e8dfd5] rounded-xl p-4 space-y-3">
            <h3 className="font-serif font-bold text-sm text-[#2b231e] flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-[#b88a56]" />
              <span>Maggiorazioni Carte</span>
            </h3>
            <div className="max-h-40 overflow-y-auto divide-y divide-[#eee7de] pr-1">
              {catalog.papers.map(p => (
                <div key={p.id} className="py-1.5 flex items-center justify-between gap-2">
                  <span>Carta: <strong>{p.label}</strong></span>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      value={p.priceDelta}
                      onChange={e => {
                        const val = parseFloat(e.target.value) || 0;
                        setCatalog({
                          ...catalog,
                          papers: catalog.papers.map(x => (x.id === p.id ? { ...x, priceDelta: val } : x))
                        });
                      }}
                      className="w-18 px-2 py-1 border border-[#d8cec4] rounded text-right font-mono font-bold"
                    />
                    <input
                      type="number"
                      value={p.photographerPriceDelta ?? Math.round(p.priceDelta * 0.75)}
                      onChange={e => {
                        const val = parseFloat(e.target.value) || 0;
                        setCatalog({
                          ...catalog,
                          papers: catalog.papers.map(x => (x.id === p.id ? { ...x, photographerPriceDelta: val } : x))
                        });
                      }}
                      className="w-18 px-2 py-1 border border-[#d8cec4] rounded text-right font-mono font-bold text-emerald-700"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Quantity Tiers & Surcharges */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
        {/* Scaglioni Quantita */}
        <div className="border border-[#e8dfd5] rounded-xl p-4 space-y-3 bg-[#fbf9f6]">
          <h3 className="font-serif font-bold text-sm text-[#2b231e]">Scaglioni Quantità &amp; Sconti Volume</h3>
          <div className="space-y-2">
            {rules.quantityTiers.map(tier => (
              <div key={tier.id} className="bg-white p-2.5 rounded border border-[#dfd6cb] flex items-center justify-between gap-2">
                <div>
                  <div className="font-semibold text-[#2b231e]">{tier.label}</div>
                  <div className="text-[11px] text-[#78675a]">
                    Da {tier.minQuantity}+ pz ({tier.appliesTo}) · <strong>-{tier.discountPercent}%</strong>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const next = {
                        ...rules,
                        quantityTiers: rules.quantityTiers.map(t => (t.id === tier.id ? { ...t, active: !t.active } : t))
                      };
                      persistAll(catalog, next, 'Scaglione aggiornato.');
                    }}
                    className={`px-2 py-0.5 rounded text-[10px] font-semibold cursor-pointer ${
                      tier.active ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-gray-100 text-gray-500'
                    }`}
                  >
                    {tier.active ? 'Attivo' : 'Off'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const next = { ...rules, quantityTiers: rules.quantityTiers.filter(t => t.id !== tier.id) };
                      persistAll(catalog, next, 'Scaglione rimosso.');
                    }}
                    className="p-1 text-rose-700 hover:bg-rose-50 rounded cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <form onSubmit={handleAddTier} className="grid grid-cols-1 sm:grid-cols-4 gap-2 pt-2 border-t border-[#e8dfd5]">
            <input
              type="text"
              placeholder="Nome scaglione"
              value={newTierLabel}
              onChange={e => setNewTierLabel(e.target.value)}
              className="sm:col-span-2 px-2.5 py-1.5 bg-white border border-[#d8cec4] rounded"
            />
            <input
              type="number"
              min="1"
              placeholder="Min pz"
              value={newTierMinQty}
              onChange={e => setNewTierMinQty(parseInt(e.target.value) || 2)}
              className="px-2.5 py-1.5 bg-white border border-[#d8cec4] rounded"
            />
            <div className="flex gap-1">
              <input
                type="number"
                min="1"
                max="80"
                value={newTierDiscount}
                onChange={e => setNewTierDiscount(parseInt(e.target.value) || 0)}
                className="w-14 px-2 py-1.5 bg-white border border-[#d8cec4] rounded"
              />
              <button type="submit" className="px-2.5 py-1.5 bg-[#2b231e] text-white rounded font-semibold cursor-pointer">
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
            <select
              value={newTierApplies}
              onChange={e => setNewTierApplies(e.target.value as any)}
              className="sm:col-span-4 px-2.5 py-1.5 bg-white border border-[#d8cec4] rounded"
            >
              <option value="single_photos">Applica alle Stampe Foto Singole</option>
              <option value="mini_album">Applica ai Mini Album</option>
              <option value="total_items">Applica sul totale ordine</option>
            </select>
          </form>
        </div>

        {/* Surcharges / Maggiorazioni */}
        <div className="border border-[#e8dfd5] rounded-xl p-4 space-y-3 bg-[#fbf9f6]">
          <h3 className="font-serif font-bold text-sm text-[#2b231e]">Maggiorazioni &amp; Supplementi Automatici</h3>
          <div className="space-y-2">
            {rules.surcharges.map(sur => (
              <div key={sur.id} className="bg-white p-2.5 rounded border border-[#dfd6cb] flex items-center justify-between gap-2">
                <div>
                  <div className="font-semibold text-[#2b231e]">{sur.name}</div>
                  <div className="text-[11px] text-[#78675a]">
                    {sur.type === 'percentage' ? `+${sur.amount}%` : `+€${sur.amount.toFixed(2)}`} · Target: {sur.appliesTo}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const next = {
                        ...rules,
                        surcharges: rules.surcharges.map(s => (s.id === sur.id ? { ...s, active: !s.active } : s))
                      };
                      persistAll(catalog, next, 'Maggiorazione aggiornata.');
                    }}
                    className={`px-2 py-0.5 rounded text-[10px] font-semibold cursor-pointer ${
                      sur.active ? 'bg-amber-100 text-amber-900 border border-amber-300' : 'bg-gray-100 text-gray-500'
                    }`}
                  >
                    {sur.active ? 'Attiva' : 'Disattivata'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const next = { ...rules, surcharges: rules.surcharges.filter(s => s.id !== sur.id) };
                      persistAll(catalog, next, 'Maggiorazione rimossa.');
                    }}
                    className="p-1 text-rose-700 hover:bg-rose-50 rounded cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <form onSubmit={handleAddSurcharge} className="grid grid-cols-1 sm:grid-cols-4 gap-2 pt-2 border-t border-[#e8dfd5]">
            <input
              type="text"
              placeholder="Nome maggiorazione"
              value={newSurName}
              onChange={e => setNewSurName(e.target.value)}
              className="sm:col-span-2 px-2.5 py-1.5 bg-white border border-[#d8cec4] rounded"
            />
            <select
              value={newSurType}
              onChange={e => setNewSurType(e.target.value as any)}
              className="px-2 py-1.5 bg-white border border-[#d8cec4] rounded"
            >
              <option value="fixed">€ Fisso</option>
              <option value="percentage">% Percentuale</option>
            </select>
            <div className="flex gap-1">
              <input
                type="number"
                step="0.5"
                value={newSurAmount}
                onChange={e => setNewSurAmount(parseFloat(e.target.value) || 0)}
                className="w-16 px-2 py-1.5 bg-white border border-[#d8cec4] rounded"
              />
              <button type="submit" className="px-2.5 py-1.5 bg-[#2b231e] text-white rounded font-semibold cursor-pointer">
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
            <select
              value={newSurApplies}
              onChange={e => setNewSurApplies(e.target.value as any)}
              className="sm:col-span-4 px-2.5 py-1.5 bg-white border border-[#d8cec4] rounded"
            >
              <option value="all">Tutti i clienti</option>
              <option value="private_client">Solo Clienti Privati</option>
              <option value="photographer">Solo Fotografi B2B</option>
            </select>
          </form>
        </div>
      </div>

      {/* Live Pricing Simulator */}
      <div className="bg-[#fbf6ee] rounded-xl border border-[#e8dac9] p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-serif text-base font-bold text-[#2b231e] flex items-center gap-2">
            <Calculator className="w-4 h-4 text-[#b88a56]" />
            <span>Simulatore Prezzi Live (collegato alle regole attuali)</span>
          </h3>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-6 gap-3 text-xs">
          <div>
            <label className="font-semibold block mb-1">Formato</label>
            <select
              value={simFormat}
              onChange={e => setSimFormat(e.target.value)}
              className="w-full bg-white border border-[#d8cec4] rounded px-2.5 py-1.5"
            >
              {catalog.formats.map(f => (
                <option key={f.id} value={f.id}>{f.label} (€{f.basePrice})</option>
              ))}
            </select>
          </div>
          <div>
            <label className="font-semibold block mb-1">Carta</label>
            <select
              value={simPaper}
              onChange={e => setSimPaper(e.target.value)}
              className="w-full bg-white border border-[#d8cec4] rounded px-2.5 py-1.5"
            >
              {catalog.papers.map(p => (
                <option key={p.id} value={p.id}>{p.label} (+€{p.priceDelta})</option>
              ))}
            </select>
          </div>
          <div>
            <label className="font-semibold block mb-1">Personalizzazione</label>
            <select
              value={simCust}
              onChange={e => setSimCust(e.target.value)}
              className="w-full bg-white border border-[#d8cec4] rounded px-2.5 py-1.5"
            >
              {catalog.customizations.map(c => (
                <option key={c.id} value={c.name}>{c.name} (+€{c.priceDelta})</option>
              ))}
            </select>
          </div>
          <div>
            <label className="font-semibold block mb-1">Impaginazione</label>
            <select
              value={simLayoutMode}
              onChange={e => setSimLayoutMode(e.target.value as LayoutMode)}
              className="w-full bg-white border border-[#d8cec4] rounded px-2.5 py-1.5"
            >
              {activeLayoutModes.map(l => (
                <option key={l.id} value={l.id}>{l.title} (+€{l.fee})</option>
              ))}
            </select>
          </div>
          <div>
            <label className="font-semibold block mb-1">Priorità</label>
            <select
              value={simPriority}
              onChange={e => setSimPriority(e.target.value as OrderPriority)}
              className="w-full bg-white border border-[#d8cec4] rounded px-2.5 py-1.5"
            >
              <option value="normal">Normale</option>
              <option value="high">Alta</option>
              <option value="urgent">Urgente</option>
            </select>
          </div>
          <div>
            <label className="font-semibold block mb-1">Pagine / Profilo</label>
            <div className="flex gap-1.5">
              <input
                type="number"
                min="20"
                max="80"
                step="2"
                value={simPages}
                onChange={e => setSimPages(parseInt(e.target.value) || 30)}
                className="w-16 bg-white border border-[#d8cec4] rounded px-2 py-1.5"
              />
              <select
                value={simClientType}
                onChange={e => setSimClientType(e.target.value as any)}
                className="flex-1 bg-white border border-[#d8cec4] rounded px-2 py-1.5"
              >
                <option value="standard_public">Privato</option>
                <option value="affiliated_client">Affiliato</option>
                <option value="photographer_b2b">Fotografo B2B</option>
              </select>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-[#e8dac9] text-xs">
          <div className="bg-white p-3 rounded-lg border border-[#dfd6cb]">
            <span className="text-[10px] text-[#8c7b6d] uppercase font-bold block">Subtotale Listino</span>
            <strong className="font-serif text-lg text-[#2b231e]">€{simulated.subtotal.toFixed(2)}</strong>
            {simulated.prioritySurchargeAmount > 0 && (
              <span className="block text-[10px] font-semibold text-amber-800 mt-0.5">
                Include supplemento priorità: +€{simulated.prioritySurchargeAmount.toFixed(2)}
              </span>
            )}
          </div>
          <div className="bg-white p-3 rounded-lg border border-[#dfd6cb]">
            <span className="text-[10px] text-[#8c7b6d] uppercase font-bold block">Sconti Applicati</span>
            <strong className="font-serif text-lg text-emerald-700">-€{simulated.discountAmount.toFixed(2)}</strong>
          </div>
          <div className="bg-white p-3 rounded-lg border border-[#dfd6cb]">
            <span className="text-[10px] text-[#8c7b6d] uppercase font-bold block">Totale Finale (IVA {rules.taxRatePercent}%)</span>
            <strong className="font-serif text-lg text-[#2b231e]">€{simulated.totalAmount.toFixed(2)}</strong>
          </div>
          <div className="bg-white p-3 rounded-lg border border-amber-200">
            <span className="text-[10px] text-amber-800 uppercase font-bold block">Provvigione Referente</span>
            <strong className="font-serif text-lg text-amber-700">€{simulated.commissionAmount.toFixed(2)}</strong>
          </div>
        </div>
      </div>
    </div>
  );
};
