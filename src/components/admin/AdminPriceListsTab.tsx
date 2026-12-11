import React, { useState } from 'react';
import {
  FileText,
  Plus,
  Edit3,
  Copy,
  Power,
  Check,
  X,
  Calendar,
  Tag
} from 'lucide-react';
import { PriceListDefinition, LayoutMode, OrderPriority } from '../../types';
import { getStoredPriceLists, savePriceLists } from '../../lib/store';
import { getStoredDynamicCatalog } from '../../lib/catalogStore';

interface AdminPriceListsTabProps {
  onDataChanged?: () => void;
}

export const AdminPriceListsTab: React.FC<AdminPriceListsTabProps> = ({ onDataChanged }) => {
  const [priceLists, setPriceLists] = useState<PriceListDefinition[]>(getStoredPriceLists());
  const [catalog] = useState(getStoredDynamicCatalog());
  const [editing, setEditing] = useState<PriceListDefinition | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [overrideKey, setOverrideKey] = useState('');
  const [overrideVal, setOverrideVal] = useState('');

  const persist = (next: PriceListDefinition[], msg: string) => {
    setPriceLists(next);
    savePriceLists(next);
    if (onDataChanged) onDataChanged();
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  };

  const openNew = () => {
    setIsNew(true);
    setOverrideKey('');
    setOverrideVal('');
    setEditing({
      id: `plist-${Date.now()}`,
      code: '',
      name: '',
      targetRole: 'private_client',
      discountType: 'percentage',
      discountValue: 10,
      discountPercent: 10,
      validFrom: '',
      validTo: '',
      includedProductIds: [],
      productOverrides: {},
      layoutModeOverrides: {},
      priorityOverrides: {},
      status: 'active',
      description: '',
      isDefault: false
    });
  };

  const handleDuplicate = (pl: PriceListDefinition) => {
    const clone: PriceListDefinition = {
      ...pl,
      id: `plist-${Date.now()}`,
      code: `${pl.code}_copy`,
      name: `${pl.name} (Copia)`,
      isDefault: false
    };
    persist([...priceLists, clone], `Listino "${pl.name}" duplicato.`);
  };

  const handleToggleStatus = (id: string) => {
    const next = priceLists.map(pl =>
      pl.id === id
        ? { ...pl, status: (pl.status === 'active' ? 'inactive' : 'active') as 'active' | 'inactive' }
        : pl
    );
    persist(next, 'Stato listino aggiornato.');
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing || !editing.name.trim()) return;
    const cleanCode = (editing.code || editing.name).trim().toLowerCase().replace(/[^a-z0-9_]+/g, '_');
    const finalItem: PriceListDefinition = {
      ...editing,
      code: cleanCode,
      discountPercent: editing.discountType === 'percentage' ? editing.discountValue : 0
    };
    const next = isNew
      ? [...priceLists, finalItem]
      : priceLists.map(pl => (pl.id === finalItem.id ? finalItem : pl));
    persist(next, `Listino "${finalItem.name}" salvato con successo.`);
    setEditing(null);
  };

  const productSelectionOptions = [
    ...catalog.formats.map(f => ({ key: `format:${f.id}`, label: `Formato ${f.label}` })),
    ...catalog.packagingCatalog.map(p => ({ key: `packaging:${p.modello}`, label: `Box ${p.modello}` })),
    ...catalog.singlePhotoFormats.map(s => ({ key: `single:${s.id}`, label: `Stampa ${s.label}` }))
  ];

  const targetRoleLabels: Record<string, string> = {
    private_client: 'Privati',
    photographer: 'Fotografi B2B',
    wedding_planner: 'Wedding Planner',
    promo: 'Promo Stagionale',
    special_client: 'Clienti Speciali',
    all: 'Tutti i Ruoli'
  };

  return (
    <div className="space-y-6">
      {toast && (
        <div className="p-3 bg-emerald-50 border border-emerald-300 text-emerald-900 rounded-lg text-xs font-semibold flex items-center gap-2">
          <Check className="w-4 h-4 text-emerald-600" />
          <span>{toast}</span>
        </div>
      )}

      {/* Header */}
      <div className="bg-white rounded-xl border border-[#dfd6cb] p-6 shadow-xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#e8dfd5] pb-4">
          <div>
            <h2 className="font-serif text-xl font-bold text-[#2b231e] flex items-center gap-2">
              <FileText className="w-5 h-5 text-[#b88a56]" />
              <span>Gestione Listini Dedicati, Validità & Override Prezzi</span>
            </h2>
            <p className="text-xs text-[#78675a] mt-0.5">
              Crea listini per Privati, Fotografi, Wedding Planner, Promo o Clienti Speciali con sconti %/€ e prezzi dedicati per prodotto.
            </p>
          </div>
          <button
            type="button"
            onClick={openNew}
            className="px-4 py-2 bg-[#b88a56] hover:bg-[#a67a47] text-white rounded-md text-xs font-semibold flex items-center gap-1.5 cursor-pointer shadow-xs"
          >
            <Plus className="w-4 h-4" />
            <span>Nuovo Listino</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {priceLists.map(pl => {
            const isActive = pl.status === 'active';
            const overrideCount = Object.keys(pl.productOverrides || {}).length;
            return (
              <div
                key={pl.id}
                className={`border border-[#e8dfd5] rounded-xl p-4 bg-[#fbf9f6] flex flex-col justify-between space-y-3 ${
                  !isActive ? 'opacity-60' : ''
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-wider bg-[#f0e8df] text-[#8c5a2b] px-2 py-0.5 rounded">
                        {targetRoleLabels[pl.targetRole] || pl.targetRole}
                      </span>
                      <h3 className="font-serif text-base font-bold text-[#2b231e] mt-1">{pl.name}</h3>
                      <div className="text-[10px] font-mono text-[#8c7b6d]">{pl.code}</div>
                    </div>
                    <span
                      className={`text-[10px] font-semibold px-2 py-0.5 rounded border ${
                        isActive ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-gray-100 text-gray-600'
                      }`}
                    >
                      {isActive ? 'Attivo' : 'Disattivato'}
                    </span>
                  </div>

                  <p className="text-xs text-[#78675a]">{pl.description}</p>

                  <div className="flex flex-wrap gap-2 text-xs pt-1">
                    <span className="bg-white px-2.5 py-1 rounded border border-[#dfd6cb] font-bold text-[#2b231e]">
                      Sconto: {pl.discountType === 'fixed' ? `-€${pl.discountValue}` : `-${pl.discountValue}%`}
                    </span>
                    {overrideCount > 0 && (
                      <span className="bg-amber-50 px-2.5 py-1 rounded border border-amber-200 font-semibold text-amber-900">
                        {overrideCount} prezzi dedicati
                      </span>
                    )}
                    {pl.layoutModeOverrides && Object.keys(pl.layoutModeOverrides).length > 0 && (
                      <span className="bg-purple-50 px-2.5 py-1 rounded border border-purple-200 font-semibold text-purple-900">
                        Tariffe impag. dedicate
                      </span>
                    )}
                    {pl.priorityOverrides && Object.keys(pl.priorityOverrides).length > 0 && (
                      <span className="bg-blue-50 px-2.5 py-1 rounded border border-blue-200 font-semibold text-blue-900">
                        Priorità listino
                      </span>
                    )}
                  </div>

                  {(pl.validFrom || pl.validTo) && (
                    <div className="text-[11px] text-[#78675a] flex items-center gap-1">
                      <Calendar className="w-3 h-3 text-[#b88a56]" />
                      <span>
                        Validità: {pl.validFrom || 'sempre'} → {pl.validTo || 'illimitata'}
                      </span>
                    </div>
                  )}
                </div>

                <div className="pt-2 border-t border-[#e8dfd5] flex items-center justify-between text-xs">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setIsNew(false);
                        setOverrideKey('');
                        setOverrideVal('');
                        setEditing({
                          ...pl,
                          productOverrides: { ...(pl.productOverrides || {}) },
                          layoutModeOverrides: { ...(pl.layoutModeOverrides || {}) },
                          priorityOverrides: { ...(pl.priorityOverrides || {}) },
                          includedProductIds: [...(pl.includedProductIds || [])]
                        });
                      }}
                      className="px-2.5 py-1 bg-white border border-[#d8cec4] hover:bg-[#f5efe7] rounded font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <Edit3 className="w-3 h-3" />
                      <span>Modifica</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDuplicate(pl)}
                      className="p-1.5 bg-white border border-[#d8cec4] hover:bg-[#f5efe7] rounded cursor-pointer"
                      title="Duplica listino"
                    >
                      <Copy className="w-3.5 h-3.5 text-[#78675a]" />
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggleStatus(pl.id)}
                    className="p-1.5 hover:bg-white rounded cursor-pointer"
                    title={isActive ? 'Disattiva' : 'Attiva'}
                  >
                    <Power className={`w-4 h-4 ${isActive ? 'text-emerald-700' : 'text-gray-400'}`} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Modal Editor */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSave}
            className="bg-white rounded-xl border border-[#dfd6cb] max-w-2xl w-full max-h-[92vh] overflow-y-auto p-6 space-y-4 shadow-xl text-xs"
          >
            <div className="flex items-center justify-between border-b border-[#eee7de] pb-3">
              <h3 className="font-serif text-lg font-bold text-[#2b231e]">
                {isNew ? 'Crea Nuovo Listino' : `Modifica Listino: ${editing.name}`}
              </h3>
              <button type="button" onClick={() => setEditing(null)} className="p-1 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="font-semibold block mb-1">Nome Listino</label>
                <input
                  type="text"
                  required
                  value={editing.name}
                  onChange={e => setEditing({ ...editing, name: e.target.value })}
                  className="w-full px-3 py-1.5 border border-[#d8cec4] rounded"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Codice Interno</label>
                <input
                  type="text"
                  required
                  value={editing.code}
                  onChange={e => setEditing({ ...editing, code: e.target.value })}
                  placeholder="es. vip_wedding_2026"
                  className="w-full px-3 py-1.5 border border-[#d8cec4] rounded font-mono"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Categoria Target</label>
                <select
                  value={editing.targetRole}
                  onChange={e => setEditing({ ...editing, targetRole: e.target.value as any })}
                  className="w-full px-3 py-1.5 border border-[#d8cec4] rounded"
                >
                  <option value="private_client">Privati</option>
                  <option value="photographer">Fotografi</option>
                  <option value="wedding_planner">Wedding Planner</option>
                  <option value="promo">Promo</option>
                  <option value="special_client">Clienti Speciali</option>
                  <option value="all">Tutti</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-semibold block mb-1">Tipo Sconto</label>
                  <select
                    value={editing.discountType}
                    onChange={e => setEditing({ ...editing, discountType: e.target.value as any })}
                    className="w-full px-2 py-1.5 border border-[#d8cec4] rounded"
                  >
                    <option value="percentage">Percentuale (%)</option>
                    <option value="fixed">Importo Fisso (€)</option>
                  </select>
                </div>
                <div>
                  <label className="font-semibold block mb-1">Valore Sconto</label>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    value={editing.discountValue}
                    onChange={e => setEditing({ ...editing, discountValue: parseFloat(e.target.value) || 0 })}
                    className="w-full px-2.5 py-1.5 border border-[#d8cec4] rounded font-bold"
                  />
                </div>
              </div>
              <div>
                <label className="font-semibold block mb-1">Valido Dal</label>
                <input
                  type="date"
                  value={editing.validFrom || ''}
                  onChange={e => setEditing({ ...editing, validFrom: e.target.value })}
                  className="w-full px-3 py-1.5 border border-[#d8cec4] rounded"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Valido Fino Al</label>
                <input
                  type="date"
                  value={editing.validTo || ''}
                  onChange={e => setEditing({ ...editing, validTo: e.target.value })}
                  className="w-full px-3 py-1.5 border border-[#d8cec4] rounded"
                />
              </div>
            </div>

            <div>
              <label className="font-semibold block mb-1">Descrizione</label>
              <input
                type="text"
                value={editing.description}
                onChange={e => setEditing({ ...editing, description: e.target.value })}
                className="w-full px-3 py-1.5 border border-[#d8cec4] rounded"
              />
            </div>

            {/* Product Override Editor */}
            <div className="bg-[#fbf9f6] p-3.5 rounded-lg border border-[#e8dfd5] space-y-2">
              <label className="font-bold text-[#2b231e] block">Prezzi Dedicati per Prodotto Specifico (Override €)</label>
              <div className="flex gap-2">
                <select
                  value={overrideKey}
                  onChange={e => setOverrideKey(e.target.value)}
                  className="flex-1 px-2.5 py-1.5 bg-white border border-[#d8cec4] rounded"
                >
                  <option value="">Seleziona prodotto/formato...</option>
                  {productSelectionOptions.map(opt => (
                    <option key={opt.key} value={opt.key}>{opt.label}</option>
                  ))}
                </select>
                <input
                  type="number"
                  step="0.5"
                  placeholder="€"
                  value={overrideVal}
                  onChange={e => setOverrideVal(e.target.value)}
                  className="w-24 px-2.5 py-1.5 bg-white border border-[#d8cec4] rounded"
                />
                <button
                  type="button"
                  onClick={() => {
                    const num = parseFloat(overrideVal);
                    if (!overrideKey || Number.isNaN(num)) return;
                    setEditing({
                      ...editing,
                      productOverrides: { ...(editing.productOverrides || {}), [overrideKey]: num }
                    });
                    setOverrideKey('');
                    setOverrideVal('');
                  }}
                  className="px-3 py-1.5 bg-[#2b231e] text-white rounded font-semibold cursor-pointer"
                >
                  Applica
                </button>
              </div>
              {Object.keys(editing.productOverrides || {}).length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {Object.entries(editing.productOverrides).map(([k, v]) => (
                    <span key={k} className="inline-flex items-center gap-1.5 bg-white px-2.5 py-1 rounded border border-[#dfd6cb]">
                      <span className="font-mono">{k}</span>: <strong>€{v.toFixed(2)}</strong>
                      <button
                        type="button"
                        onClick={() => {
                          const copy = { ...editing.productOverrides };
                          delete copy[k];
                          setEditing({ ...editing, productOverrides: copy });
                        }}
                        className="text-rose-700 cursor-pointer"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Layout Modes & Priority Overrides */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="bg-[#fbf9f6] p-3.5 rounded-lg border border-[#e8dfd5] space-y-2">
                <label className="font-bold text-[#2b231e] block">Tariffe Impaginazione Dedicate (€)</label>
                {(['ready_file', 'bottega_liber'] as LayoutMode[]).map(mode => (
                  <div key={mode} className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-[#6e5d50]">
                      {mode === 'ready_file' ? 'File già impaginato' : 'A cura di Bottega Liber'}
                    </span>
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      placeholder="Default"
                      value={editing.layoutModeOverrides?.[mode] ?? ''}
                      onChange={e => {
                        const raw = e.target.value.trim();
                        const next = { ...(editing.layoutModeOverrides || {}) };
                        if (raw === '') {
                          delete next[mode];
                        } else {
                          next[mode] = Math.max(0, parseFloat(raw) || 0);
                        }
                        setEditing({ ...editing, layoutModeOverrides: next });
                      }}
                      className="w-24 px-2 py-1 bg-white border border-[#d8cec4] rounded text-right font-mono"
                    />
                  </div>
                ))}
              </div>

              <div className="bg-[#fbf9f6] p-3.5 rounded-lg border border-[#e8dfd5] space-y-2">
                <label className="font-bold text-[#2b231e] block">Supplementi Priorità Listino (se attivi)</label>
                {(['normal', 'high', 'urgent'] as OrderPriority[]).map(prio => {
                  const cur = editing.priorityOverrides?.[prio];
                  return (
                    <div key={prio} className="flex items-center justify-between gap-1.5">
                      <span className="text-[11px] text-[#6e5d50] capitalize">
                        {prio === 'urgent' ? 'Urgente' : prio === 'high' ? 'Alta' : 'Normale'}
                      </span>
                      <div className="flex items-center gap-1">
                        <select
                          value={cur?.type || 'fixed'}
                          onChange={e => {
                            const next = { ...(editing.priorityOverrides || {}) };
                            next[prio] = { type: e.target.value as 'fixed' | 'percentage', amount: cur?.amount ?? 0 };
                            setEditing({ ...editing, priorityOverrides: next });
                          }}
                          className="px-1.5 py-1 bg-white border border-[#d8cec4] rounded text-[11px]"
                        >
                          <option value="fixed">€</option>
                          <option value="percentage">%</option>
                        </select>
                        <input
                          type="number"
                          step="0.5"
                          min="0"
                          placeholder="-"
                          value={cur?.amount ?? ''}
                          onChange={e => {
                            const raw = e.target.value.trim();
                            const next = { ...(editing.priorityOverrides || {}) };
                            if (raw === '') {
                              delete next[prio];
                            } else {
                              next[prio] = { type: cur?.type || 'fixed', amount: Math.max(0, parseFloat(raw) || 0) };
                            }
                            setEditing({ ...editing, priorityOverrides: next });
                          }}
                          className="w-16 px-2 py-1 bg-white border border-[#d8cec4] rounded text-right font-mono"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditing(null)} className="px-4 py-1.5 border border-[#d8cec4] rounded cursor-pointer">
                Annulla
              </button>
              <button type="submit" className="px-4 py-1.5 bg-[#b88a56] text-white rounded font-semibold cursor-pointer">
                Salva Listino
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
