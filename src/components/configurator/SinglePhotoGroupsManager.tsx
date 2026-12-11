import React from 'react';
import { Plus, Trash2, Layers, AlertTriangle } from 'lucide-react';
import { SinglePhotoGroup, PaperType, DynamicCatalogConfig } from '../../types';
import { PACKAGING_COLOR_MAP } from '../../lib/catalogData';
import { getStoredDynamicCatalog } from '../../lib/catalogStore';
import { ChunkedFileUploader } from './ChunkedFileUploader';

interface SinglePhotoGroupsManagerProps {
  groups: SinglePhotoGroup[];
  onChange: (groups: SinglePhotoGroup[]) => void;
  isPhotographerPrice?: boolean;
  catalog?: DynamicCatalogConfig;
  errors?: Record<string, string>;
}

export const SinglePhotoGroupsManager: React.FC<SinglePhotoGroupsManagerProps> = ({
  groups,
  onChange,
  isPhotographerPrice = false,
  catalog,
  errors = {}
}) => {
  const activeCatalog = catalog || getStoredDynamicCatalog();

  const singlePhotoFormats = activeCatalog.singlePhotoFormats.filter(f => f.active !== false);
  const paperTypes = activeCatalog.papers.filter(p => p.active !== false);
  const packagings = activeCatalog.packagingCatalog.filter(p => p.active !== false);

  const getColorsForMaterial = (materialName: string): string[] => {
    const dynMat = activeCatalog.materials.find(m => m.name.toLowerCase() === materialName.toLowerCase());
    if (dynMat) {
      return dynMat.colors.filter(c => c.active !== false).map(c => c.name);
    }
    return PACKAGING_COLOR_MAP[materialName] || ['Naturale'];
  };

  const handleAddGroup = () => {
    const newIndex = groups.length + 1;
    const defaultFormat = singlePhotoFormats[0];
    if (!defaultFormat) return;

    const newGroup: SinglePhotoGroup = {
      id: `group-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      label: `Gruppo ${newIndex} - Stampe Fine Art`,
      formato: defaultFormat.id,
      carta: paperTypes[0]?.id || 'SuperiorMatte',
      quantity: 1,
      packagingModello: 'Nessuna',
      packagingMateriale: '',
      packagingColore: '',
      packagingQuantity: 1,
      indicazioni: '',
      files: [],
      unitPrice: isPhotographerPrice ? defaultFormat.photographerPrice : defaultFormat.unitPrice,
      totalPrice: 0
    };
    onChange([...groups, newGroup]);
  };

  const handleRemoveGroup = (groupId: string) => {
    onChange(groups.filter(g => g.id !== groupId));
  };

  const handleUpdateGroup = (groupId: string, updates: Partial<SinglePhotoGroup>) => {
    onChange(groups.map(g => (g.id === groupId ? { ...g, ...updates } : g)));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#e6ddd2] pb-3">
        <div>
          <h3 className="font-serif text-xl font-bold text-[#2b231e]">
            6. Gruppi di Foto Singole &amp; Stampe Artigianali
          </h3>
          <p className="text-xs sm:text-sm text-[#736356] mt-0.5">
            Opzionale: crea uno o più gruppi con formato, carta, confezione dedicata, scatti caricati e indicazioni di stampa obbligatorie.
          </p>
        </div>

        <button
          type="button"
          onClick={handleAddGroup}
          className="px-3.5 py-2 bg-[#2b231e] text-[#f7f2ea] hover:bg-[#42362f] rounded-md text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer self-start sm:self-auto"
        >
          <Plus className="w-4 h-4 text-[#d8b082]" />
          <span>Aggiungi Gruppo Foto</span>
        </button>
      </div>

      {groups.length === 0 ? (
        <div className="bg-white rounded-lg border border-dashed border-[#d8cec4] p-8 text-center space-y-3">
          <Layers className="w-10 h-10 text-[#b88a56] mx-auto opacity-70" />
          <h4 className="font-serif text-base font-bold text-[#2b231e]">
            Nessun gruppo di foto singole configurato
          </h4>
          <p className="text-xs text-[#78675a] max-w-md mx-auto">
            Vuoi ordinare stampe sfuse su carta fine art in abbinamento all&apos;album? Aggiungi un gruppo configurando formato, carta, confezione e file ad alta risoluzione.
          </p>
          <button
            type="button"
            onClick={handleAddGroup}
            className="mt-2 px-4 py-2 bg-[#b88a56] text-white hover:bg-[#a67a47] rounded-md text-xs font-semibold transition-colors cursor-pointer"
          >
            + Configura Primo Gruppo di Foto
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          {groups.map((group, groupIdx) => {
            const formatSpec = singlePhotoFormats.find(f => f.id === group.formato) || singlePhotoFormats[0];
            const unitCost = formatSpec ? (isPhotographerPrice ? formatSpec.photographerPrice : formatSpec.unitPrice) : 1;
            const photoCount = group.files.length > 0 ? group.files.length : 1;
            const copiesPerPhoto = group.quantity || 1;
            const totalPrints = group.files.length * copiesPerPhoto;
            const groupSubtotal = unitCost * photoCount * copiesPerPhoto;

            const pkgSpec = packagings.find(p => p.modello === group.packagingModello);
            const packagingMats = pkgSpec?.allowedMaterials?.length ? pkgSpec.allowedMaterials : ['Cotone'];
            const packagingCols = getColorsForMaterial(group.packagingMateriale);
            const hasDedPackaging = Boolean(group.packagingModello && group.packagingModello !== 'Nessuna');

            return (
              <div
                key={group.id}
                className="bg-white rounded-lg border border-[#dfd6cb] shadow-xs overflow-hidden"
              >
                <div className="bg-[#f7f2ea] px-4 py-3 border-b border-[#e8dfd5] flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2 flex-1 min-w-[200px]">
                    <span className="w-6 h-6 rounded-full bg-[#b88a56] text-white text-xs font-bold flex items-center justify-center shrink-0">
                      {groupIdx + 1}
                    </span>
                    <label htmlFor={`group-label-${group.id}`} className="sr-only">Etichetta Gruppo</label>
                    <input
                      id={`group-label-${group.id}`}
                      type="text"
                      value={group.label}
                      onChange={e => handleUpdateGroup(group.id, { label: e.target.value })}
                      placeholder="Nome gruppo (es. Ritratti Genitori)"
                      className="font-serif font-bold text-base text-[#2b231e] bg-transparent border-b border-transparent hover:border-[#b88a56] focus:border-[#b88a56] focus:outline-none px-1 py-0.5 w-full max-w-sm"
                    />
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-white border border-[#e0d4c6] text-[#6e5d50]">
                      {group.files.length} file · {totalPrints} stampe totali
                    </span>
                    <span className="text-xs font-bold text-[#945f2e] tabular-nums">
                      Stima Gruppo: €{groupSubtotal.toFixed(2)}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemoveGroup(group.id)}
                      className="p-1.5 text-red-600 hover:bg-red-50 rounded transition-colors cursor-pointer"
                      title="Elimina questo gruppo"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="p-4 sm:p-5 space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                    <div id={`field-photoGroup.${groupIdx}.formato`}>
                      <label htmlFor={`formato-${group.id}`} className="block text-xs font-semibold text-[#2b231e] mb-1">
                        Formato Foto *
                      </label>
                      <select
                        id={`formato-${group.id}`}
                        value={group.formato}
                        onChange={e => handleUpdateGroup(group.id, { formato: e.target.value })}
                        className="w-full px-2.5 py-1.5 bg-[#fbf9f6] border border-[#d8cec4] rounded text-xs text-[#2b231e]"
                      >
                        {singlePhotoFormats.map(f => (
                          <option key={f.id} value={f.id}>
                            {f.label} (€{isPhotographerPrice ? f.photographerPrice : f.unitPrice}/stampa)
                          </option>
                        ))}
                      </select>
                      {errors[`photoGroup.${groupIdx}.formato`] && (
                        <p className="text-[11px] text-rose-600 font-medium mt-1">{errors[`photoGroup.${groupIdx}.formato`]}</p>
                      )}
                    </div>

                    <div id={`field-photoGroup.${groupIdx}.carta`}>
                      <label htmlFor={`carta-${group.id}`} className="block text-xs font-semibold text-[#2b231e] mb-1">
                        Tipologia Carta *
                      </label>
                      <select
                        id={`carta-${group.id}`}
                        value={group.carta}
                        onChange={e => handleUpdateGroup(group.id, { carta: e.target.value as PaperType })}
                        className="w-full px-2.5 py-1.5 bg-[#fbf9f6] border border-[#d8cec4] rounded text-xs text-[#2b231e]"
                      >
                        {paperTypes.map(p => (
                          <option key={p.id} value={p.id}>
                            {p.label}
                          </option>
                        ))}
                      </select>
                      {errors[`photoGroup.${groupIdx}.carta`] && (
                        <p className="text-[11px] text-rose-600 font-medium mt-1">{errors[`photoGroup.${groupIdx}.carta`]}</p>
                      )}
                    </div>

                    <div id={`field-photoGroup.${groupIdx}.quantity`}>
                      <label htmlFor={`copie-${group.id}`} className="block text-xs font-semibold text-[#2b231e] mb-1">
                        Copie per Foto *
                      </label>
                      <input
                        id={`copie-${group.id}`}
                        type="number"
                        min="1"
                        max="50"
                        value={group.quantity}
                        onChange={e => handleUpdateGroup(group.id, { quantity: Math.max(1, parseInt(e.target.value, 10) || 1) })}
                        className="w-full px-2.5 py-1.5 bg-[#fbf9f6] border border-[#d8cec4] rounded text-xs text-[#2b231e] font-semibold"
                      />
                      {errors[`photoGroup.${groupIdx}.quantity`] && (
                        <p className="text-[11px] text-rose-600 font-medium mt-1">{errors[`photoGroup.${groupIdx}.quantity`]}</p>
                      )}
                    </div>

                    <div id={`field-photoGroup.${groupIdx}.packagingModello`}>
                      <label htmlFor={`packaging-${group.id}`} className="block text-xs font-semibold text-[#2b231e] mb-1">
                        Packaging Dedicato *
                      </label>
                      <select
                        id={`packaging-${group.id}`}
                        value={group.packagingModello || 'Nessuna'}
                        onChange={e => {
                          const newMod = e.target.value;
                          if (newMod === 'Nessuna') {
                            handleUpdateGroup(group.id, {
                              packagingModello: 'Nessuna',
                              packagingMateriale: '',
                              packagingColore: '',
                              packagingQuantity: 1
                            });
                          } else {
                            const spec = packagings.find(p => p.modello === newMod);
                            const mats = spec?.allowedMaterials?.length ? spec.allowedMaterials : ['Cotone'];
                            const cols = getColorsForMaterial(mats[0]);
                            handleUpdateGroup(group.id, {
                              packagingModello: newMod,
                              packagingMateriale: mats[0] || '',
                              packagingColore: cols[0] || '',
                              packagingQuantity: group.packagingQuantity || 1
                            });
                          }
                        }}
                        className="w-full px-2.5 py-1.5 bg-[#fbf9f6] border border-[#d8cec4] rounded text-xs text-[#2b231e]"
                      >
                        <option value="Nessuna">Nessuna (nessun packaging dedicato)</option>
                        {packagings.map(m => (
                          <option key={m.id} value={m.modello}>{m.modello}</option>
                        ))}
                      </select>
                      {errors[`photoGroup.${groupIdx}.packagingModello`] && (
                        <p className="text-[11px] text-rose-600 font-medium mt-1">{errors[`photoGroup.${groupIdx}.packagingModello`]}</p>
                      )}
                    </div>
                  </div>

                  {hasDedPackaging && (
                    <div className="bg-[#fbf9f6] p-3 rounded-md border border-[#eee7de] grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                      <div id={`field-photoGroup.${groupIdx}.packagingMateriale`}>
                        <label htmlFor={`pack-mat-${group.id}`} className="text-[11px] text-[#78675a] font-medium block mb-0.5">
                          Materiale Packaging *
                        </label>
                        <select
                          id={`pack-mat-${group.id}`}
                          value={group.packagingMateriale}
                          onChange={e => {
                            const newMat = e.target.value;
                            const cols = getColorsForMaterial(newMat);
                            handleUpdateGroup(group.id, {
                              packagingMateriale: newMat,
                              packagingColore: cols[0] || ''
                            });
                          }}
                          className="w-full px-2 py-1 bg-white border border-[#d8cec4] rounded text-xs"
                        >
                          {packagingMats.map(m => (
                            <option key={m} value={m}>{m}</option>
                          ))}
                        </select>
                        {errors[`photoGroup.${groupIdx}.packagingMateriale`] && (
                          <p className="text-[11px] text-rose-600 mt-0.5">{errors[`photoGroup.${groupIdx}.packagingMateriale`]}</p>
                        )}
                      </div>

                      <div id={`field-photoGroup.${groupIdx}.packagingColore`}>
                        <label htmlFor={`pack-col-${group.id}`} className="text-[11px] text-[#78675a] font-medium block mb-0.5">
                          Colore Packaging *
                        </label>
                        <select
                          id={`pack-col-${group.id}`}
                          value={group.packagingColore}
                          onChange={e => handleUpdateGroup(group.id, { packagingColore: e.target.value })}
                          className="w-full px-2 py-1 bg-white border border-[#d8cec4] rounded text-xs"
                        >
                          {packagingCols.map(c => (
                            <option key={c} value={c}>{c}</option>
                          ))}
                        </select>
                        {errors[`photoGroup.${groupIdx}.packagingColore`] && (
                          <p className="text-[11px] text-rose-600 mt-0.5">{errors[`photoGroup.${groupIdx}.packagingColore`]}</p>
                        )}
                      </div>

                      <div id={`field-photoGroup.${groupIdx}.packagingQuantity`}>
                        <label htmlFor={`pack-qty-${group.id}`} className="text-[11px] text-[#78675a] font-medium block mb-0.5">
                          Quantità Confezioni *
                        </label>
                        <input
                          id={`pack-qty-${group.id}`}
                          type="number"
                          min="1"
                          max="50"
                          value={group.packagingQuantity || 1}
                          onChange={e => handleUpdateGroup(group.id, { packagingQuantity: Math.max(1, parseInt(e.target.value, 10) || 1) })}
                          className="w-full px-2 py-1 bg-white border border-[#d8cec4] rounded text-xs"
                        />
                        {errors[`photoGroup.${groupIdx}.packagingQuantity`] && (
                          <p className="text-[11px] text-rose-600 mt-0.5">{errors[`photoGroup.${groupIdx}.packagingQuantity`]}</p>
                        )}
                      </div>
                    </div>
                  )}

                  <div className="pt-2 border-t border-[#f0e8df]">
                    <ChunkedFileUploader
                      files={group.files || []}
                      onChange={files => handleUpdateGroup(group.id, { files })}
                      scope="photo_group"
                      groupId={group.id}
                      minWidthPx={formatSpec?.minWidthPx}
                      minHeightPx={formatSpec?.minHeightPx}
                      minDpi={250}
                      title={`Scatti Caricati nel Gruppo (${group.files.length} file × ${copiesPerPhoto} copie = ${totalPrints} stampe) *`}
                      subtitle="Ogni gruppo richiede almeno 1 file fotografico. Nessuna compressione: upload a blocchi originali."
                      badgeText={group.files.length > 0 ? `${totalPrints} stampe` : 'Richiesto ≥ 1 file'}
                      elementId={`field-photoGroup.${groupIdx}.files`}
                      errorText={errors[`photoGroup.${groupIdx}.files`]}
                    />
                  </div>

                  <div id={`field-photoGroup.${groupIdx}.indicazioni`}>
                    <div className="flex items-center justify-between mb-1">
                      <label htmlFor={`indicazioni-${group.id}`} className="block text-xs font-semibold text-[#2b231e]">
                        Indicazioni di stampa * (obbligatorio — scrivi &quot;Nessuna&quot; se non ci sono note)
                      </label>
                      <button
                        type="button"
                        onClick={() => handleUpdateGroup(group.id, { indicazioni: 'Nessuna' })}
                        className="text-[11px] text-[#8c5a2b] hover:underline font-medium cursor-pointer"
                      >
                        Inserisci &quot;Nessuna&quot;
                      </button>
                    </div>
                    <input
                      id={`indicazioni-${group.id}`}
                      type="text"
                      value={group.indicazioni}
                      onChange={e => handleUpdateGroup(group.id, { indicazioni: e.target.value })}
                      placeholder='Es: Bordo bianco 5mm oppure "Nessuna"'
                      className={`w-full px-2.5 py-1.5 bg-[#fbf9f6] border rounded text-xs text-[#2b231e] ${
                        errors[`photoGroup.${groupIdx}.indicazioni`] ? 'border-rose-400 bg-rose-50/40' : 'border-[#d8cec4]'
                      }`}
                    />
                    {errors[`photoGroup.${groupIdx}.indicazioni`] && (
                      <p className="text-[11px] text-rose-600 font-medium mt-1 flex items-center gap-1">
                        <AlertTriangle className="w-3 h-3" />
                        <span>{errors[`photoGroup.${groupIdx}.indicazioni`]}</span>
                      </p>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
