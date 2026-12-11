import React from 'react';
import { BookOpen } from 'lucide-react';
import { MiniAlbumConfig, AlbumConfig, DynamicCatalogConfig, PricingRulesConfig } from '../../types';
import { FONTS_CATALOG, getCompatibleMiniAlbumFormat } from '../../lib/catalogData';
import { getStoredDynamicCatalog, getStoredPricingRules } from '../../lib/catalogStore';

interface MiniAlbumConfigSectionProps {
  miniAlbum: MiniAlbumConfig;
  mainAlbum: AlbumConfig;
  onChange: (updated: Partial<MiniAlbumConfig>) => void;
  isPhotographerPrice?: boolean;
  catalog?: DynamicCatalogConfig;
  pricingRules?: PricingRulesConfig;
  errors?: Record<string, string>;
}

export const MiniAlbumConfigSection: React.FC<MiniAlbumConfigSectionProps> = ({
  miniAlbum,
  mainAlbum,
  onChange,
  isPhotographerPrice = false,
  catalog,
  pricingRules,
  errors = {}
}) => {
  const activeCatalog = catalog || getStoredDynamicCatalog();
  const activeRules = pricingRules || getStoredPricingRules();
  const models = activeCatalog.models.filter(m => m.active !== false);
  const materials = activeCatalog.materials.filter(m => m.active !== false);
  const blockTypes = activeCatalog.blockTypes.filter(b => b.active !== false);
  const paperTypes = activeCatalog.papers.filter(p => p.active !== false);
  const customizations = activeCatalog.customizations.filter(c => c.active !== false);

  const suggestedFormat = getCompatibleMiniAlbumFormat(mainAlbum.formato);

  const handleToggle = (enabled: boolean) => {
    onChange({
      enabled,
      quantity: enabled ? (miniAlbum.quantity > 0 ? miniAlbum.quantity : 2) : 0,
      formato: suggestedFormat,
      tipologiaBlocco: mainAlbum.tipologiaBlocco,
      tipologiaCarta: mainAlbum.tipologiaCarta,
      numeroInterni: mainAlbum.numeroInterni || activeRules.includedPages || 30,
      informazioniAggiuntive: miniAlbum.informazioniAggiuntive || '',
      abbinatoCover: true,
      modello: mainAlbum.modello,
      materiale: mainAlbum.materiale,
      colore: mainAlbum.colore,
      personalizzazioneCover: mainAlbum.personalizzazioneCover || 'Nessuna',
      fontSelect: mainAlbum.fontSelect || 'Mirrabella',
      indicazioniPersonalizzazione: mainAlbum.indicazioniPersonalizzazione || ''
    });
  };

  const handleAbbinatoToggle = (abbinato: boolean) => {
    if (abbinato) {
      onChange({
        abbinatoCover: true,
        modello: mainAlbum.modello,
        materiale: mainAlbum.materiale,
        colore: mainAlbum.colore,
        personalizzazioneCover: mainAlbum.personalizzazioneCover,
        fontSelect: mainAlbum.fontSelect,
        indicazioniPersonalizzazione: mainAlbum.indicazioniPersonalizzazione
      });
    } else {
      onChange({
        abbinatoCover: false,
        modello: miniAlbum.modello || mainAlbum.modello,
        materiale: miniAlbum.materiale || mainAlbum.materiale,
        colore: miniAlbum.colore || mainAlbum.colore,
        personalizzazioneCover: miniAlbum.personalizzazioneCover || 'Nessuna',
        fontSelect: miniAlbum.fontSelect || 'Mirrabella'
      });
    }
  };

  const currentModelObj = models.find(m => m.id === (miniAlbum.modello || mainAlbum.modello)) || models[0];
  const allowedMatNames = currentModelObj?.allowedMaterials || materials.map(m => m.name);
  const availableMaterials = materials.filter(m => allowedMatNames.includes(m.name));
  const currentMatObj = availableMaterials.find(m => m.name === (miniAlbum.materiale || mainAlbum.materiale)) || availableMaterials[0];
  const availableColors = currentMatObj ? currentMatObj.colors.filter(c => c.active !== false).map(c => c.name) : [];

  const unitPrice = isPhotographerPrice
    ? activeRules.miniAlbumBasePricePhotographer
    : activeRules.miniAlbumBasePricePublic;

  return (
    <div className="bg-white rounded-lg border border-[#dfd6cb] p-5 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#f0e8df] pb-3">
        <div className="flex items-center gap-2.5">
          <BookOpen className="w-5 h-5 text-[#b88a56]" />
          <div>
            <h3 className="font-serif text-lg font-bold text-[#2b231e]">
              Mini Album Coordinati (Opzionali)
            </h3>
            <p className="text-xs text-[#78675a]">
              Se attivati, tutti i campi tecnici e le note di lavorazione diventano obbligatori.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <label className="text-xs font-semibold text-[#2b231e]">
            Includere Mini Album?
          </label>
          <div className="inline-flex rounded-md border border-[#d8cec4] p-0.5 bg-[#fbf9f6]">
            <button
              type="button"
              onClick={() => handleToggle(false)}
              className={`px-3 py-1 text-xs font-medium rounded cursor-pointer ${
                !miniAlbum.enabled
                  ? 'bg-[#2b231e] text-white shadow-xs'
                  : 'text-[#6e5d50] hover:text-[#2b231e]'
              }`}
            >
              No
            </button>
            <button
              type="button"
              onClick={() => handleToggle(true)}
              className={`px-3 py-1 text-xs font-medium rounded cursor-pointer ${
                miniAlbum.enabled
                  ? 'bg-[#b88a56] text-white shadow-xs'
                  : 'text-[#6e5d50] hover:text-[#2b231e]'
              }`}
            >
              Sì (+da €{unitPrice}/pz)
            </button>
          </div>
        </div>
      </div>

      {miniAlbum.enabled && (
        <div className="space-y-4 pt-1">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div id="field-miniAlbum.quantity">
              <label htmlFor="quantita-mini-album" className="block text-xs font-semibold text-[#2b231e] mb-1">
                Quantità Copie *
              </label>
              <input
                id="quantita-mini-album"
                type="number"
                min="1"
                max="20"
                value={miniAlbum.quantity}
                onChange={e => onChange({ quantity: Math.max(1, parseInt(e.target.value) || 1) })}
                className="w-full px-3 py-2 bg-[#fbf9f6] border border-[#d8cec4] rounded-md text-xs font-semibold text-[#2b231e]"
              />
              {errors['miniAlbum.quantity'] && (
                <p className="text-[11px] text-rose-700 font-semibold mt-1">{errors['miniAlbum.quantity']}</p>
              )}
            </div>

            <div id="field-miniAlbum.formato">
              <label htmlFor="formato-mini-album-select" className="block text-xs font-semibold text-[#2b231e] mb-1">
                Formato Mini Album *
              </label>
              <select
                id="formato-mini-album-select"
                value={miniAlbum.formato || suggestedFormat}
                onChange={e => onChange({ formato: e.target.value })}
                className="w-full px-3 py-2 bg-[#fbf9f6] border border-[#d8cec4] rounded-md text-xs text-[#2b231e]"
              >
                <option value="20x20">20x20 cm (Quadrato)</option>
                <option value="20x15">20x15 cm (Orizzontale)</option>
                <option value="15x20">15x20 cm (Verticale)</option>
              </select>
            </div>

            <div id="field-miniAlbum.tipologiaBlocco">
              <label htmlFor="blocco-mini-album-select" className="block text-xs font-semibold text-[#2b231e] mb-1">
                Tipologia Blocco *
              </label>
              <select
                id="blocco-mini-album-select"
                value={miniAlbum.tipologiaBlocco}
                onChange={e => onChange({ tipologiaBlocco: e.target.value as any })}
                className="w-full px-3 py-2 bg-[#fbf9f6] border border-[#d8cec4] rounded-md text-xs text-[#2b231e]"
              >
                {blockTypes.map(b => (
                  <option key={b.id} value={b.id}>{b.label}</option>
                ))}
              </select>
            </div>

            <div id="field-miniAlbum.tipologiaCarta">
              <label htmlFor="carta-mini-album-select" className="block text-xs font-semibold text-[#2b231e] mb-1">
                Carta Mini Album *
              </label>
              <select
                id="carta-mini-album-select"
                value={miniAlbum.tipologiaCarta}
                onChange={e => onChange({ tipologiaCarta: e.target.value })}
                className="w-full px-3 py-2 bg-[#fbf9f6] border border-[#d8cec4] rounded-md text-xs text-[#2b231e]"
              >
                {paperTypes.map(p => (
                  <option key={p.id} value={p.id}>{p.label}</option>
                ))}
              </select>
            </div>
          </div>

          <div id="field-miniAlbum.numeroInterni" className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="pagine-mini-album-select" className="block text-xs font-semibold text-[#2b231e] mb-1">
                Numero Pagine Mini Album *
              </label>
              <select
                id="pagine-mini-album-select"
                value={miniAlbum.numeroInterni || mainAlbum.numeroInterni || 30}
                onChange={e => onChange({ numeroInterni: parseInt(e.target.value) || 30 })}
                className="w-full px-3 py-2 bg-[#fbf9f6] border border-[#d8cec4] rounded-md text-xs text-[#2b231e]"
              >
                {[20, 24, 30, 36, 40, 50, 60, 70, 80].map(n => (
                  <option key={n} value={n}>{n} pagine</option>
                ))}
              </select>
            </div>
          </div>

          <div className="bg-[#fbf9f6] p-4 rounded-lg border border-[#e8dfd5] space-y-3">
            <label className="flex items-center gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={miniAlbum.abbinatoCover}
                onChange={e => handleAbbinatoToggle(e.target.checked)}
                className="w-4 h-4 rounded text-[#b88a56] accent-[#b88a56]"
              />
              <span className="text-sm font-semibold text-[#2b231e]">
                Abbinare fedelmente la copertina all&apos;album principale
              </span>
            </label>
            <p className="text-xs text-[#78675a] ml-6.5">
              Copertina album principale: <strong>{mainAlbum.modello}</strong> · <strong>{mainAlbum.materiale}</strong> ({mainAlbum.colore})
            </p>

            {!miniAlbum.abbinatoCover && (
              <div className="pt-3 border-t border-[#eee7de] space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div id="field-miniAlbum.modello">
                    <label htmlFor="modello-mini-album-select" className="block text-xs font-medium text-[#2b231e] mb-1">Modello Mini *</label>
                    <select
                      id="modello-mini-album-select"
                      value={miniAlbum.modello || ''}
                      onChange={e => {
                        const mod = models.find(m => m.id === e.target.value);
                        const mats = mod?.allowedMaterials || [];
                        const nextMat = mats[0] || '';
                        const matObj = materials.find(m => m.name === nextMat);
                        const cols = matObj?.colors.filter(c => c.active !== false).map(c => c.name) || [];
                        onChange({ modello: e.target.value, materiale: nextMat, colore: cols[0] || '' });
                      }}
                      className="w-full px-2.5 py-1.5 bg-white border border-[#d8cec4] rounded text-xs text-[#2b231e]"
                    >
                      {models.map(m => (
                        <option key={m.id} value={m.id}>{m.name}</option>
                      ))}
                    </select>
                  </div>

                  <div id="field-miniAlbum.materiale">
                    <label htmlFor="materiale-mini-album-select" className="block text-xs font-medium text-[#2b231e] mb-1">Materiale Mini *</label>
                    <select
                      id="materiale-mini-album-select"
                      value={miniAlbum.materiale || ''}
                      onChange={e => {
                        const matObj = materials.find(m => m.name === e.target.value);
                        const cols = matObj?.colors.filter(c => c.active !== false).map(c => c.name) || [];
                        onChange({ materiale: e.target.value, colore: cols[0] || '' });
                      }}
                      className="w-full px-2.5 py-1.5 bg-white border border-[#d8cec4] rounded text-xs text-[#2b231e]"
                    >
                      {availableMaterials.map(mat => (
                        <option key={mat.id} value={mat.name}>{mat.name}</option>
                      ))}
                    </select>
                  </div>

                  <div id="field-miniAlbum.colore">
                    <label htmlFor="colore-mini-album-select" className="block text-xs font-medium text-[#2b231e] mb-1">Colore Mini *</label>
                    <select
                      id="colore-mini-album-select"
                      value={miniAlbum.colore || ''}
                      onChange={e => onChange({ colore: e.target.value })}
                      className="w-full px-2.5 py-1.5 bg-white border border-[#d8cec4] rounded text-xs text-[#2b231e]"
                    >
                      {availableColors.map(col => (
                        <option key={col} value={col}>{col}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div id="field-miniAlbum.personalizzazioneCover">
                    <label htmlFor="pers-mini-album-select" className="block text-xs font-medium text-[#2b231e] mb-1">Personalizzazione Mini *</label>
                    <select
                      id="pers-mini-album-select"
                      value={miniAlbum.personalizzazioneCover || 'Nessuna'}
                      onChange={e => onChange({ personalizzazioneCover: e.target.value })}
                      className="w-full px-2.5 py-1.5 bg-white border border-[#d8cec4] rounded text-xs text-[#2b231e]"
                    >
                      {customizations.map(c => (
                        <option key={c.id} value={c.name}>{c.name}</option>
                      ))}
                    </select>
                  </div>

                  {miniAlbum.personalizzazioneCover && miniAlbum.personalizzazioneCover !== 'Nessuna' && (
                    <div id="field-miniAlbum.fontSelect">
                      <label htmlFor="font-mini-album-select" className="block text-xs font-medium text-[#2b231e] mb-1">Font Mini *</label>
                      <select
                        id="font-mini-album-select"
                        value={miniAlbum.fontSelect || ''}
                        onChange={e => onChange({ fontSelect: e.target.value })}
                        className="w-full px-2.5 py-1.5 bg-white border border-[#d8cec4] rounded text-xs text-[#2b231e]"
                      >
                        <option value="">Seleziona font...</option>
                        {FONTS_CATALOG.map(f => (
                          <option key={f.id} value={f.id}>{f.label}</option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                {miniAlbum.personalizzazioneCover && miniAlbum.personalizzazioneCover !== 'Nessuna' && (
                  <div id="field-miniAlbum.indicazioniPersonalizzazione">
                    <label htmlFor="testo-mini-album" className="block text-xs font-medium text-[#2b231e] mb-1">
                      Testo Personalizzazione Mini Album *
                    </label>
                    <input
                      id="testo-mini-album"
                      type="text"
                      value={miniAlbum.indicazioniPersonalizzazione || ''}
                      onChange={e => onChange({ indicazioniPersonalizzazione: e.target.value })}
                      placeholder="Es: Genitori Sposa"
                      className="w-full px-2.5 py-1.5 bg-white border border-[#d8cec4] rounded text-xs text-[#2b231e]"
                    />
                    {errors['miniAlbum.indicazioniPersonalizzazione'] && (
                      <p className="text-[11px] text-rose-700 font-semibold mt-1">{errors['miniAlbum.indicazioniPersonalizzazione']}</p>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          <div id="field-miniAlbum.informazioniAggiuntive">
            <div className="flex items-center justify-between mb-1">
              <label htmlFor="note-mini-album" className="block text-xs font-medium text-[#2b231e]">
                Indicazioni o Note per i Mini Album * (obbligatorio, oppure &quot;Nessuna&quot;)
              </label>
              <button
                type="button"
                onClick={() => onChange({ informazioniAggiuntive: 'Nessuna' })}
                className="text-[11px] font-semibold text-[#8c5a2b] hover:underline cursor-pointer"
              >
                Inserisci &quot;Nessuna&quot;
              </button>
            </div>
            <input
              id="note-mini-album"
              type="text"
              value={miniAlbum.informazioniAggiuntive}
              onChange={e => onChange({ informazioniAggiuntive: e.target.value })}
              placeholder='Es: Una copia per genitori sposa e una per genitori sposo (oppure "Nessuna")'
              className={`w-full px-3 py-2 bg-[#fbf9f6] border rounded-md text-xs text-[#2b231e] ${
                errors['miniAlbum.informazioniAggiuntive'] ? 'border-rose-400' : 'border-[#d8cec4]'
              }`}
            />
            {errors['miniAlbum.informazioniAggiuntive'] && (
              <p className="text-xs text-rose-700 font-semibold mt-1">{errors['miniAlbum.informazioniAggiuntive']}</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
