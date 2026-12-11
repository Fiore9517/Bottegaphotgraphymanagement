import React from 'react';
import { Check, Info } from 'lucide-react';
import { getStoredDynamicCatalog } from '../../lib/catalogStore';
import { AlbumFormat, AlbumFormatOrientation, PriceListDefinition } from '../../types';

interface FormatSelectorProps {
  selectedFormatId: string;
  onSelectFormat: (formatId: string) => void;
  isPhotographerPrice?: boolean;
  formats?: AlbumFormat[];
  discountPercent?: number;
  priceListObj?: PriceListDefinition | null;
}

export const FormatSelector: React.FC<FormatSelectorProps> = ({
  selectedFormatId,
  onSelectFormat,
  isPhotographerPrice = false,
  formats,
  discountPercent = 0,
  priceListObj
}) => {
  const catalogFormats = (formats || getStoredDynamicCatalog().formats).filter(f => f.active !== false);

  const categories: { orientation: AlbumFormatOrientation; label: string; description: string }[] = [
    { orientation: 'quadrato', label: 'Formati Quadrati', description: 'Ideali per matrimoni, cerimonie e ritrattistica classica a doppia pagina' },
    { orientation: 'verticale', label: 'Formati Verticali', description: 'Perfetti per ritratti a figura intera, moda, newborn ed eventi intimi' },
    { orientation: 'orizzontale', label: 'Formati Orizzontali', description: 'Massima valorizzazione di panorami, reportage ampi e composizioni cinematografiche' }
  ];

  const computeFormatPrice = (format: AlbumFormat) => {
    const override = priceListObj?.productOverrides?.[`format:${format.id}`];
    if (typeof override === 'number') return override;
    if (isPhotographerPrice) {
      return discountPercent > 0 && discountPercent !== 25
        ? Math.round(format.basePrice * (1 - discountPercent / 100))
        : format.photographerPrice;
    }
    if (discountPercent > 0) {
      return Math.round(format.basePrice * (1 - discountPercent / 100));
    }
    return format.basePrice;
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-[#e6ddd2] pb-3">
        <h3 className="font-serif text-xl font-bold text-[#2b231e]">
          1. Scegli il Formato dell&apos;Album
        </h3>
        <p className="text-xs sm:text-sm text-[#736356] mt-0.5">
          Tutti i formati sono realizzati artigianalmente a mano con tolleranza millimetrica e apertura a 180°.
        </p>
      </div>

      {categories.map(cat => {
        const formatsInCat = catalogFormats.filter(f => f.orientation === cat.orientation);
        if (formatsInCat.length === 0) return null;

        return (
          <div key={cat.orientation} className="space-y-2.5">
            <div className="flex items-baseline justify-between">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[#945f2e]">
                {cat.label}
              </h4>
              <span className="text-[11px] text-[#857467]">
                {formatsInCat.length} opzioni
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {formatsInCat.map(format => {
                const isSelected = selectedFormatId === format.id;
                const price = computeFormatPrice(format);

                return (
                  <button
                    key={format.id}
                    type="button"
                    onClick={() => onSelectFormat(format.id)}
                    className={`relative p-3.5 rounded-lg text-left transition-all cursor-pointer border flex flex-col justify-between ${
                      isSelected
                        ? 'border-[#b88a56] bg-[#fbf6ee] shadow-sm ring-1 ring-[#b88a56]'
                        : 'border-[#dfd6cb] bg-white hover:border-[#b88a56]/60 hover:bg-[#faf8f5]'
                    }`}
                  >
                    {isSelected && (
                      <div className="absolute top-2.5 right-2.5 w-5 h-5 bg-[#b88a56] text-white rounded-full flex items-center justify-center">
                        <Check className="w-3 h-3 stroke-[3]" />
                      </div>
                    )}

                    <div>
                      <div className="h-10 flex items-center justify-start mb-2 opacity-80">
                        <div
                          className={`border border-[#8f7c6e] bg-[#f2ece4] ${
                            cat.orientation === 'quadrato'
                              ? 'w-9 h-9'
                              : cat.orientation === 'verticale'
                              ? 'w-7 h-10'
                              : 'w-11 h-7'
                          }`}
                        />
                      </div>

                      <div className="font-serif text-base font-bold text-[#2b231e]">
                        {format.label}
                      </div>

                      <div className="text-[11px] text-[#78675a] mt-0.5">
                        {format.widthMm} × {format.heightMm} mm
                      </div>
                    </div>

                    <div className="mt-3 pt-2 border-t border-[#eee7de] flex items-baseline justify-between">
                      <span className="text-xs font-medium text-[#2b231e] tabular-nums">
                        da €{price}
                      </span>
                      <span className="text-[10px] text-[#8e7e72]">
                        {format.minDpi} DPI
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}

      <div className="bg-[#f5efe7] rounded-lg p-3 text-xs text-[#6e5d50] flex items-start gap-2 border border-[#e8dfd5]">
        <Info className="w-4 h-4 text-[#b88a56] shrink-0 mt-0.5" />
        <span>
          <strong>Nota di produzione:</strong> La selezione del formato imposterà automaticamente il formato coordinato per i Mini Album genitori (es. 30x30 → 20x20, 30x20 orizzontale → 20x15).
        </span>
      </div>
    </div>
  );
};
