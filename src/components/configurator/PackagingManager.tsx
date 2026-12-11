import React from 'react';
import { Package, Plus, Trash2 } from 'lucide-react';
import { PackagingItem, DynamicCatalogConfig } from '../../types';
import { PACKAGING_COLOR_MAP } from '../../lib/catalogData';
import { getStoredDynamicCatalog } from '../../lib/catalogStore';

interface PackagingManagerProps {
  packagings: PackagingItem[];
  onChange: (packagings: PackagingItem[]) => void;
  isPhotographerPrice?: boolean;
  catalog?: DynamicCatalogConfig;
  errors?: Record<string, string>;
}

export const PackagingManager: React.FC<PackagingManagerProps> = ({
  packagings,
  onChange,
  isPhotographerPrice = false,
  catalog,
  errors = {}
}) => {
  const activeCatalog = catalog || getStoredDynamicCatalog();
  const activePackagings = activeCatalog.packagingCatalog.filter(p => p.active !== false);

  const getColorsForMaterial = (materialName: string): string[] => {
    const dynamicMat = activeCatalog.materials.find(m => m.name.toLowerCase() === materialName.toLowerCase());
    if (dynamicMat) {
      return dynamicMat.colors.filter(c => c.active !== false).map(c => c.name);
    }
    return PACKAGING_COLOR_MAP[materialName] || ['Naturale'];
  };

  const handleAddPackaging = () => {
    const first = activePackagings[0];
    if (!first) return;
    const defaultMats = first.allowedMaterials.length ? first.allowedMaterials : ['Carta'];
    const defaultCols = getColorsForMaterial(defaultMats[0]);
    const unit = isPhotographerPrice ? first.photographerPrice : first.basePrice;

    const newItem: PackagingItem = {
      id: `pkg-${Date.now()}`,
      modello: first.modello,
      materiale: defaultMats[0],
      colore: defaultCols[0] || 'Basic',
      quantity: 1,
      info: '',
      pricePerUnit: unit
    };

    onChange([...packagings, newItem]);
  };

  const handleRemove = (id: string) => {
    onChange(packagings.filter(p => p.id !== id));
  };

  const handleUpdate = (id: string, updates: Partial<PackagingItem>) => {
    onChange(
      packagings.map(p => (p.id === id ? { ...p, ...updates } : p))
    );
  };

  return (
    <div className="bg-white rounded-lg border border-[#dfd6cb] p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#f0e8df] pb-3">
        <div className="flex items-center gap-2.5">
          <Package className="w-5 h-5 text-[#b88a56]" />
          <div>
            <h3 className="font-serif text-lg font-bold text-[#2b231e]">
              Cofanetti &amp; Scatole di Confezionamento (Packaging)
            </h3>
            <p className="text-xs text-[#78675a]">
              Scatole in legno naturale, valigette rivestite in tessuto, plexibox e buste in cotone organico.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleAddPackaging}
          className="px-3 py-1.5 bg-[#f5efe7] text-[#8c5a2b] hover:bg-[#ebdccb] border border-[#d8cec4] rounded text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer self-start sm:self-auto"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Aggiungi Cofanetto</span>
        </button>
      </div>

      {packagings.length === 0 ? (
        <div className="text-center py-4 text-xs text-[#8c7b6d] bg-[#fbf9f6] rounded border border-dashed border-[#d8cec4]">
          Nessuna confezione aggiuntiva selezionata (l&apos;album viene fornito in imballo di protezione standard).
        </div>
      ) : (
        <div className="space-y-3">
          {packagings.map((pkg, idx) => {
            const catItem = activePackagings.find(p => p.modello === pkg.modello) || activePackagings[0];
            const availableMats = catItem?.allowedMaterials?.length ? catItem.allowedMaterials : ['Carta'];
            const availableCols = getColorsForMaterial(pkg.materiale);
            const infoErr = errors[`packaging.${idx}.info`];

            return (
              <div
                key={pkg.id}
                className="bg-[#fbf9f6] p-4 rounded-lg border border-[#dfd6cb] space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#2b231e]">
                    Confezione #{idx + 1}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleRemove(pkg.id)}
                    className="text-xs text-red-600 hover:text-red-800 flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Rimuovi</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
                  <div id={`field-packaging.${idx}.modello`}>
                    <label htmlFor={`modello-packaging-${pkg.id}`} className="block text-[#78675a] font-medium mb-1">Modello Scatola *</label>
                    <select
                      id={`modello-packaging-${pkg.id}`}
                      value={pkg.modello}
                      onChange={e => {
                        const newMod = e.target.value;
                        const modSpec = activePackagings.find(p => p.modello === newMod);
                        const mats = modSpec?.allowedMaterials?.length ? modSpec.allowedMaterials : ['Carta'];
                        const cols = getColorsForMaterial(mats[0]);
                        const unit = modSpec ? (isPhotographerPrice ? modSpec.photographerPrice : modSpec.basePrice) : 45;
                        handleUpdate(pkg.id, {
                          modello: newMod,
                          materiale: mats[0],
                          colore: cols[0] || 'Basic',
                          pricePerUnit: unit
                        });
                      }}
                      className="w-full px-2.5 py-1.5 bg-white border border-[#d8cec4] rounded text-xs text-[#2b231e]"
                    >
                      {activePackagings.map(m => (
                        <option key={m.id} value={m.modello}>
                          {m.modello} (€{isPhotographerPrice ? m.photographerPrice : m.basePrice})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div id={`field-packaging.${idx}.materiale`}>
                    <label htmlFor={`materiale-packaging-${pkg.id}`} className="block text-[#78675a] font-medium mb-1">Materiale *</label>
                    <select
                      id={`materiale-packaging-${pkg.id}`}
                      value={pkg.materiale}
                      onChange={e => {
                        const newMat = e.target.value;
                        const cols = getColorsForMaterial(newMat);
                        handleUpdate(pkg.id, {
                          materiale: newMat,
                          colore: cols[0] || 'Basic'
                        });
                      }}
                      className="w-full px-2.5 py-1.5 bg-white border border-[#d8cec4] rounded text-xs text-[#2b231e]"
                    >
                      {availableMats.map(m => (
                        <option key={m} value={m}>{m}</option>
                      ))}
                    </select>
                  </div>

                  <div id={`field-packaging.${idx}.colore`}>
                    <label htmlFor={`colore-packaging-${pkg.id}`} className="block text-[#78675a] font-medium mb-1">Colore *</label>
                    <select
                      id={`colore-packaging-${pkg.id}`}
                      value={pkg.colore}
                      onChange={e => handleUpdate(pkg.id, { colore: e.target.value })}
                      className="w-full px-2.5 py-1.5 bg-white border border-[#d8cec4] rounded text-xs text-[#2b231e]"
                    >
                      {availableCols.map(c => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </div>

                  <div id={`field-packaging.${idx}.quantity`}>
                    <label htmlFor={`quantita-packaging-${pkg.id}`} className="block text-[#78675a] font-medium mb-1">Quantità *</label>
                    <input
                      id={`quantita-packaging-${pkg.id}`}
                      type="number"
                      min="1"
                      max="20"
                      value={pkg.quantity}
                      onChange={e => handleUpdate(pkg.id, { quantity: Math.max(1, parseInt(e.target.value) || 1) })}
                      className="w-full px-2.5 py-1.5 bg-white border border-[#d8cec4] rounded text-xs text-[#2b231e] font-semibold"
                    />
                  </div>
                </div>

                <div id={`field-packaging.${idx}.info`}>
                  <div className="flex items-center justify-between mb-0.5">
                    <label htmlFor={`note-packaging-${pkg.id}`} className="block text-[11px] font-medium text-[#2b231e]">
                      Indicazioni o note incisione cofanetto * (oppure &quot;Nessuna&quot;)
                    </label>
                    <button
                      type="button"
                      onClick={() => handleUpdate(pkg.id, { info: 'Nessuna' })}
                      className="text-[11px] font-semibold text-[#8c5a2b] hover:underline cursor-pointer"
                    >
                      Inserisci &quot;Nessuna&quot;
                    </button>
                  </div>
                  <input
                    id={`note-packaging-${pkg.id}`}
                    type="text"
                    value={pkg.info}
                    onChange={e => handleUpdate(pkg.id, { info: e.target.value })}
                    placeholder='Es: Incisione coperchio come copertina album (oppure "Nessuna")'
                    className={`w-full px-2.5 py-1.5 bg-white border rounded text-xs text-[#2b231e] ${
                      infoErr ? 'border-rose-400' : 'border-[#d8cec4]'
                    }`}
                  />
                  {infoErr && <p className="text-[11px] text-rose-700 font-semibold mt-1">{infoErr}</p>}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
