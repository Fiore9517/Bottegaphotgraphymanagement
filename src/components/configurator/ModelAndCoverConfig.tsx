import React from 'react';
import { FONTS_CATALOG } from '../../lib/catalogData';
import { getStoredDynamicCatalog, getStoredPricingRules } from '../../lib/catalogStore';
import { AlbumConfig, DynamicCatalogConfig, PricingRulesConfig } from '../../types';

const SYMBOL_OPTIONS = [
  'Testo / Nomi',
  'Monogramma / Iniziali',
  'Logo Studio',
  'Pumo Pugliese',
  'Cactus',
  'Cuore / Fedi',
  'Motivo Floreale',
  'Incisione Grafica'
];

const CUSTOMIZATION_COLORS = [
  'Oro',
  'Argento',
  'Bianco',
  'Nero',
  'Legno naturale / A secco',
  'Azzurro',
  'Verde',
  'Giallo Ocra',
  'Bronzo / Rame'
];

interface ModelAndCoverConfigProps {
  album: AlbumConfig;
  onChange: (updated: Partial<AlbumConfig>) => void;
  catalog?: DynamicCatalogConfig;
  pricingRules?: PricingRulesConfig;
  isPhotographerPrice?: boolean;
  errors?: Record<string, string>;
}

export const ModelAndCoverConfig: React.FC<ModelAndCoverConfigProps> = ({
  album,
  onChange,
  catalog,
  pricingRules,
  isPhotographerPrice = false,
  errors = {}
}) => {
  const activeCatalog = catalog || getStoredDynamicCatalog();
  const activeRules = pricingRules || getStoredPricingRules();

  const blockTypes = activeCatalog.blockTypes.filter(b => b.active !== false);
  const paperTypes = activeCatalog.papers.filter(p => p.active !== false);
  const models = activeCatalog.models.filter(m => m.active !== false);
  const activeMaterials = activeCatalog.materials.filter(m => m.active !== false);
  const activeCustomizations = activeCatalog.customizations.filter(c => c.active !== false);

  const selectedModel = models.find(m => m.id === album.modello || m.name === album.modello) || models[0];
  const allowedMatNames = selectedModel?.allowedMaterials?.length
    ? selectedModel.allowedMaterials
    : activeMaterials.map(m => m.name);

  const availableMaterials = activeMaterials.filter(m => allowedMatNames.includes(m.name));
  const currentMaterialObj = availableMaterials.find(m => m.name === album.materiale) || availableMaterials[0];
  const availableColors = currentMaterialObj
    ? currentMaterialObj.colors.filter(c => c.active !== false).map(c => c.name)
    : [];

  const allowedCustNames = selectedModel?.allowedCustomizations?.length
    ? selectedModel.allowedCustomizations
    : activeCustomizations.map(c => c.name);
  const availableCustomizations = activeCustomizations.filter(c => allowedCustNames.includes(c.name));

  const handleModelChange = (newModelId: string) => {
    const newModObj = models.find(m => m.id === newModelId || m.name === newModelId);
    const validMats = (newModObj?.allowedMaterials || []).filter(matName =>
      activeMaterials.some(m => m.name === matName)
    );
    const validCusts = (newModObj?.allowedCustomizations || ['Nessuna']).filter(cName =>
      activeCustomizations.some(c => c.name === cName)
    );

    const newMaterial = validMats.includes(album.materiale) ? album.materiale : validMats[0] || activeMaterials[0]?.name || '';
    const matObj = activeMaterials.find(m => m.name === newMaterial);
    const validColors = matObj ? matObj.colors.filter(c => c.active !== false).map(c => c.name) : [];
    const newColor = validColors.includes(album.colore) ? album.colore : validColors[0] || '';
    const newCustomization = validCusts.includes(album.personalizzazioneCover)
      ? album.personalizzazioneCover
      : validCusts[0] || 'Nessuna';

    onChange({
      modello: newModObj?.id || newModelId,
      materiale: newMaterial,
      colore: newColor,
      personalizzazioneCover: newCustomization
    });
  };

  const handleMaterialChange = (newMaterial: string) => {
    const matObj = activeMaterials.find(m => m.name === newMaterial);
    const validColors = matObj ? matObj.colors.filter(c => c.active !== false).map(c => c.name) : [];
    const newColor = validColors.includes(album.colore) ? album.colore : validColors[0] || '';
    onChange({
      materiale: newMaterial,
      colore: newColor
    });
  };

  const getFontClass = (fontName: string) => {
    switch (fontName) {
      case 'Mirrabella': return 'font-mirrabella';
      case 'Lato': return 'font-lato';
      case 'Baskerville': return 'font-baskerville';
      case 'BohemeFloral': return 'font-bohemefloral';
      case 'Showcase': return 'font-showcase';
      case 'Endless': return 'font-endless';
      default: return 'font-serif';
    }
  };

  const extraPageRate = isPhotographerPrice
    ? activeRules.extraPagePricePhotographer
    : activeRules.extraPagePricePublic;

  const hasPers = album.personalizzazioneCover && album.personalizzazioneCover !== 'Nessuna';

  return (
    <div className="space-y-8">
      {/* 1. TIPOLOGIA BLOCCO & CARTA */}
      <div className="space-y-4">
        <div className="border-b border-[#e6ddd2] pb-2">
          <h3 className="font-serif text-lg font-bold text-[#2b231e]">
            2. Tipologia Blocco &amp; Carta Fotografica *
          </h3>
          <p className="text-xs text-[#736356]">
            Scelta della rilegatura interna e della superficie tattile di stampa. Tutti i campi contrassegnati con * sono obbligatori.
          </p>
        </div>

        {/* Tipologia Blocco */}
        <div id="field-album.tipologiaBlocco">
          <label className="block text-xs font-semibold uppercase tracking-wider text-[#7a4e25] mb-2">
            Tipologia Blocco Rilegatura *
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {blockTypes.map(block => (
              <label
                key={block.id}
                className={`p-3.5 rounded-lg border cursor-pointer transition-all flex flex-col justify-between ${
                  album.tipologiaBlocco === block.id
                    ? 'border-[#b88a56] bg-[#fbf6ee] ring-1 ring-[#b88a56]'
                    : 'border-[#dfd6cb] bg-white hover:border-[#b88a56]/50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="tipologiaBlocco"
                      value={block.id}
                      checked={album.tipologiaBlocco === block.id}
                      onChange={() => onChange({ tipologiaBlocco: block.id })}
                      className="accent-[#b88a56]"
                    />
                    <span className="font-semibold text-sm text-[#2b231e]">{block.label}</span>
                  </div>
                  {block.priceDelta > 0 && (
                    <span className="text-[11px] font-semibold text-[#945f2e]">+€{block.priceDelta}</span>
                  )}
                </div>
                <p className="text-xs text-[#736356] mt-2 ml-5">
                  {block.description}
                </p>
              </label>
            ))}
          </div>
          {errors['album.tipologiaBlocco'] && (
            <p className="text-xs text-rose-700 font-semibold mt-1">{errors['album.tipologiaBlocco']}</p>
          )}
        </div>

        {/* Tipologia Carta */}
        <div id="field-album.tipologiaCarta">
          <label className="block text-xs font-semibold uppercase tracking-wider text-[#7a4e25] mb-2">
            Tipologia di Carta *
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {paperTypes.map(paper => {
              const delta = isPhotographerPrice
                ? (paper.photographerPriceDelta ?? paper.priceDelta)
                : paper.priceDelta;
              return (
                <label
                  key={paper.id}
                  className={`p-3.5 rounded-lg border cursor-pointer transition-all flex flex-col justify-between ${
                    album.tipologiaCarta === paper.id
                      ? 'border-[#b88a56] bg-[#fbf6ee] ring-1 ring-[#b88a56]'
                      : 'border-[#dfd6cb] bg-white hover:border-[#b88a56]/50'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-sm text-[#2b231e]">{paper.label}</span>
                      <input
                        type="radio"
                        name="tipologiaCarta"
                        value={paper.id}
                        checked={album.tipologiaCarta === paper.id}
                        onChange={() => onChange({ tipologiaCarta: paper.id })}
                        className="accent-[#b88a56]"
                      />
                    </div>
                    <p className="text-xs text-[#736356] mt-1.5">
                      {paper.description}
                    </p>
                  </div>
                  <div className="mt-3 pt-1.5 border-t border-[#eee7de] text-right">
                    <span className="text-xs font-medium text-[#945f2e]">
                      {delta === 0 ? 'Incluso nel prezzo' : `+ €${delta}`}
                    </span>
                  </div>
                </label>
              );
            })}
          </div>
          {errors['album.tipologiaCarta'] && (
            <p className="text-xs text-rose-700 font-semibold mt-1">{errors['album.tipologiaCarta']}</p>
          )}
        </div>

        {/* Numero Pagine / Spreads */}
        <div id="field-album.numeroInterni" className="bg-white p-4 rounded-lg border border-[#dfd6cb] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <label htmlFor="numero-interni-select" className="text-sm font-semibold text-[#2b231e] block">
              Numero Interni / Pagine Totali *
            </label>
            <p className="text-xs text-[#736356]">
              Lo standard bottega include {activeRules.includedPages} pagine ({activeRules.includedPages / 2} aperture doppie). Pagine extra: +€{extraPageRate.toFixed(2)} ciascuna.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <select
              id="numero-interni-select"
              value={album.numeroInterni || activeRules.includedPages}
              onChange={e => onChange({ numeroInterni: parseInt(e.target.value) || activeRules.includedPages })}
              className="px-3 py-1.5 bg-[#fbf9f6] border border-[#d8cec4] rounded-md text-sm text-[#2b231e] font-semibold focus:outline-none focus:ring-1 focus:ring-[#b88a56]"
            >
              {[20, 24, 30, 36, 40, 50, 60, 70, 80].map(n => (
                <option key={n} value={n}>
                  {n} pagine ({n / 2} aperture)
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* 2. MODELLO COPERTINA */}
      <div id="field-album.modello" className="space-y-4">
        <div className="border-b border-[#e6ddd2] pb-2">
          <h3 className="font-serif text-lg font-bold text-[#2b231e]">
            3. Modello di Copertina *
          </h3>
          <p className="text-xs text-[#736356]">
            Ogni modello è compatibile con tessuti, pelli e finiture dedicate.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
          {models.map(model => {
            const isSelected = album.modello === model.id || album.modello === model.name;
            return (
              <button
                key={model.id}
                type="button"
                onClick={() => handleModelChange(model.id)}
                className={`p-3 rounded-lg text-left border transition-all cursor-pointer flex flex-col justify-between ${
                  isSelected
                    ? 'border-[#b88a56] bg-[#fbf6ee] ring-1 ring-[#b88a56]'
                    : 'border-[#dfd6cb] bg-white hover:border-[#b88a56]/50'
                }`}
              >
                <div>
                  <div className="font-serif text-base font-bold text-[#2b231e]">
                    {model.name}
                  </div>
                  <div className="text-[11px] text-[#78675a] mt-1 line-clamp-2">
                    {model.description}
                  </div>
                </div>
                {(model.basePriceDelta || 0) > 0 && (
                  <div className="text-[11px] font-semibold text-[#945f2e] mt-2">
                    +€{model.basePriceDelta}
                  </div>
                )}
              </button>
            );
          })}
        </div>
        {errors['album.modello'] && (
          <p className="text-xs text-rose-700 font-semibold">{errors['album.modello']}</p>
        )}
      </div>

      {/* 3. MATERIALE E COLORE */}
      <div className="bg-white p-5 rounded-lg border border-[#dfd6cb] space-y-5">
        <h4 className="text-xs font-semibold uppercase tracking-wider text-[#945f2e]">
          Materiali &amp; Colori per il Modello {selectedModel?.name || album.modello}
        </h4>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div id="field-album.materiale">
            <label htmlFor="materiale-album" className="block text-xs font-medium text-[#2b231e] mb-1">
              Materiale Copertina *
            </label>
            <select
              id="materiale-album"
              value={album.materiale}
              onChange={e => handleMaterialChange(e.target.value)}
              className="w-full px-3 py-2 bg-[#fbf9f6] border border-[#d8cec4] rounded-md text-sm text-[#2b231e] focus:outline-none focus:ring-1 focus:ring-[#b88a56]"
            >
              {availableMaterials.map(mat => (
                <option key={mat.id} value={mat.name}>
                  {mat.name} {mat.priceDelta > 0 ? `(+€${mat.priceDelta})` : ''}
                </option>
              ))}
            </select>
            {errors['album.materiale'] && (
              <p className="text-xs text-rose-700 font-semibold mt-1">{errors['album.materiale']}</p>
            )}
          </div>

          <div id="field-album.colore">
            <label htmlFor="colore-album" className="block text-xs font-medium text-[#2b231e] mb-1">
              Tonalità / Colore *
            </label>
            <select
              id="colore-album"
              value={album.colore}
              onChange={e => onChange({ colore: e.target.value })}
              className="w-full px-3 py-2 bg-[#fbf9f6] border border-[#d8cec4] rounded-md text-sm text-[#2b231e] focus:outline-none focus:ring-1 focus:ring-[#b88a56]"
            >
              {availableColors.map(col => (
                <option key={col} value={col}>
                  {col}
                </option>
              ))}
            </select>
            {errors['album.colore'] && (
              <p className="text-xs text-rose-700 font-semibold mt-1">{errors['album.colore']}</p>
            )}
          </div>
        </div>

        {/* 4. PERSONALIZZAZIONE COVER & FONT */}
        <div className="pt-4 border-t border-[#f0e8df] space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div id="field-album.personalizzazioneCover">
              <label htmlFor="personalizzazione-cover" className="block text-xs font-medium text-[#2b231e] mb-1">
                Tecnica di Personalizzazione Cover *
              </label>
              <select
                id="personalizzazione-cover"
                value={album.personalizzazioneCover}
                onChange={e => {
                  const val = e.target.value;
                  onChange({
                    personalizzazioneCover: val,
                    simboloPersonalizzazione: val === 'Nessuna' ? '' : (album.simboloPersonalizzazione || SYMBOL_OPTIONS[0]),
                    colorePersonalizzazione: val === 'Nessuna' ? '' : (album.colorePersonalizzazione || CUSTOMIZATION_COLORS[0]),
                    fontSelect: album.fontSelect || FONTS_CATALOG[0]?.id || 'Mirrabella'
                  });
                }}
                className="w-full px-3 py-2 bg-[#fbf9f6] border border-[#d8cec4] rounded-md text-sm text-[#2b231e] focus:outline-none focus:ring-1 focus:ring-[#b88a56]"
              >
                {availableCustomizations.map(cust => {
                  const fee = isPhotographerPrice
                    ? (cust.photographerPriceDelta ?? cust.priceDelta)
                    : cust.priceDelta;
                  return (
                    <option key={cust.id} value={cust.name}>
                      {cust.name} {fee > 0 ? `(+€${fee})` : '(Inclusa)'}
                    </option>
                  );
                })}
              </select>
              {errors['album.personalizzazioneCover'] && (
                <p className="text-xs text-rose-700 font-semibold mt-1">{errors['album.personalizzazioneCover']}</p>
              )}
            </div>

            {hasPers && (
              <div id="field-album.fontSelect">
                <label htmlFor="font-select" className="block text-xs font-medium text-[#2b231e] mb-1">
                  Carattere Tipografico (Font) *
                </label>
                <select
                  id="font-select"
                  value={album.fontSelect}
                  onChange={e => onChange({ fontSelect: e.target.value })}
                  className="w-full px-3 py-2 bg-[#fbf9f6] border border-[#d8cec4] rounded-md text-sm text-[#2b231e] focus:outline-none focus:ring-1 focus:ring-[#b88a56]"
                >
                  <option value="">Seleziona font...</option>
                  {FONTS_CATALOG.map(f => (
                    <option key={f.id} value={f.id}>
                      {f.label}
                    </option>
                  ))}
                </select>
                {errors['album.fontSelect'] && (
                  <p className="text-xs text-rose-700 font-semibold mt-1">{errors['album.fontSelect']}</p>
                )}
              </div>
            )}
          </div>

          {hasPers && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div id="field-album.simboloPersonalizzazione">
                  <label htmlFor="simbolo-personalizzazione" className="block text-xs font-medium text-[#2b231e] mb-1">
                    Simbolo / Applicazione *
                  </label>
                  <select
                    id="simbolo-personalizzazione"
                    value={album.simboloPersonalizzazione || ''}
                    onChange={e => onChange({ simboloPersonalizzazione: e.target.value })}
                    className="w-full px-3 py-2 bg-[#fbf9f6] border border-[#d8cec4] rounded-md text-sm text-[#2b231e] focus:outline-none focus:ring-1 focus:ring-[#b88a56]"
                  >
                    <option value="">Seleziona simbolo / applicazione...</option>
                    {SYMBOL_OPTIONS.map(s => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                  {errors['album.simboloPersonalizzazione'] && (
                    <p className="text-xs text-rose-700 font-semibold mt-1">{errors['album.simboloPersonalizzazione']}</p>
                  )}
                </div>

                <div id="field-album.colorePersonalizzazione">
                  <label htmlFor="colore-personalizzazione" className="block text-xs font-medium text-[#2b231e] mb-1">
                    Colore / Finitura Personalizzazione *
                  </label>
                  <select
                    id="colore-personalizzazione"
                    value={album.colorePersonalizzazione || ''}
                    onChange={e => onChange({ colorePersonalizzazione: e.target.value })}
                    className="w-full px-3 py-2 bg-[#fbf9f6] border border-[#d8cec4] rounded-md text-sm text-[#2b231e] focus:outline-none focus:ring-1 focus:ring-[#b88a56]"
                  >
                    <option value="">Seleziona colore...</option>
                    {CUSTOMIZATION_COLORS.map(c => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                  {errors['album.colorePersonalizzazione'] && (
                    <p className="text-xs text-rose-700 font-semibold mt-1">{errors['album.colorePersonalizzazione']}</p>
                  )}
                </div>
              </div>

              <div id="field-album.indicazioniPersonalizzazione">
                <div className="flex items-center justify-between mb-1">
                  <label htmlFor="testo-personalizzazione" className="text-xs font-medium text-[#2b231e]">
                    Testo / Indicazioni Personalizzazione Cover *
                  </label>
                  <span className="text-[11px] text-[#b88a56] font-medium">
                    Anteprima stile font: {album.fontSelect || '-'}
                  </span>
                </div>
                <textarea
                  id="testo-personalizzazione"
                  rows={2}
                  value={album.indicazioniPersonalizzazione}
                  onChange={e => onChange({ indicazioniPersonalizzazione: e.target.value })}
                  placeholder="Es: Giulia & Alessandro - 12 Settembre 2026"
                  className={`w-full p-3 bg-[#fbf9f6] border rounded-md text-base text-[#2b231e] focus:outline-none focus:ring-1 focus:ring-[#b88a56] ${
                    errors['album.indicazioniPersonalizzazione'] ? 'border-rose-400' : 'border-[#d8cec4]'
                  } ${getFontClass(album.fontSelect)}`}
                />
                {errors['album.indicazioniPersonalizzazione'] && (
                  <p className="text-xs text-rose-700 font-semibold mt-1">{errors['album.indicazioniPersonalizzazione']}</p>
                )}
              </div>
            </>
          )}

          <div>
            <label htmlFor="personalizzazione-fodera" className="block text-xs font-medium text-[#2b231e] mb-1">
              Personalizzazione Fodera Interna (Opzionale)
            </label>
            <input
              id="personalizzazione-fodera"
              type="text"
              value={album.personalizzazioneFodera}
              onChange={e => onChange({ personalizzazioneFodera: e.target.value })}
              placeholder="Es: Iniziali dorate G&A sul risguardo o dedica privata"
              className="w-full px-3 py-2 bg-[#fbf9f6] border border-[#d8cec4] rounded-md text-sm text-[#2b231e] focus:outline-none focus:ring-1 focus:ring-[#b88a56]"
            />
          </div>
        </div>
      </div>
    </div>
  );
};
