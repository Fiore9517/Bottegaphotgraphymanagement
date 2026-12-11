import React from 'react';
import { Check, UploadCloud, Sparkles } from 'lucide-react';
import { LayoutMode, DynamicCatalogConfig, SinglePhotoFile, AlbumFormat } from '../../types';
import { getStoredDynamicCatalog } from '../../lib/catalogStore';
import { getMinPhotosForBottegaLiber } from '../../lib/validation';
import { ChunkedFileUploader } from './ChunkedFileUploader';

interface LayoutModeSelectorProps {
  layoutMode: LayoutMode;
  onSelectMode: (mode: LayoutMode) => void;
  printFiles: SinglePhotoFile[];
  onChangePrintFiles: (files: SinglePhotoFile[]) => void;
  numeroInterni: number;
  albumFormat?: AlbumFormat;
  isPhotographerPrice?: boolean;
  catalog?: DynamicCatalogConfig;
  errors?: Record<string, string>;
}

export const LayoutModeSelector: React.FC<LayoutModeSelectorProps> = ({
  layoutMode,
  onSelectMode,
  printFiles,
  onChangePrintFiles,
  numeroInterni,
  albumFormat,
  isPhotographerPrice = false,
  catalog,
  errors = {}
}) => {
  const activeCatalog = catalog || getStoredDynamicCatalog();
  const layoutModes = activeCatalog.layoutModes.filter(
    l => l.active !== false && (l.id === 'ready_file' || l.id === 'bottega_liber')
  );

  const minPhotosBottega = getMinPhotosForBottegaLiber(numeroInterni || 30);

  return (
    <div className="space-y-6">
      <div className="border-b border-[#e6ddd2] pb-3">
        <h3 className="font-serif text-xl font-bold text-[#2b231e]">
          5. Modalità di Impaginazione &amp; Caricamento File *
        </h3>
        <p className="text-xs sm:text-sm text-[#736356] mt-0.5">
          Scegli tra inviare il file già impaginato oppure affidare l&apos;impaginazione artigianale a Bottega Liber. I file vengono caricati senza compressione nello spazio Dropbox di Bottega Liber.
        </p>
      </div>

      <div id="field-layoutMode" className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {layoutModes.map(mode => {
          const isSelected = layoutMode === mode.id;
          const fee = isPhotographerPrice ? mode.photographerFee : mode.fee;

          return (
            <div
              key={mode.id}
              onClick={() => onSelectMode(mode.id)}
              className={`p-5 rounded-lg border cursor-pointer transition-all flex flex-col justify-between ${
                isSelected
                  ? 'border-[#b88a56] bg-[#fbf6ee] shadow-sm ring-1 ring-[#b88a56]'
                  : 'border-[#dfd6cb] bg-white hover:border-[#b88a56]/60 hover:bg-[#faf8f5]'
              }`}
            >
              <div>
                <div className="flex items-center justify-between mb-3">
                  <div
                    className={`p-2 rounded-md ${
                      isSelected ? 'bg-[#b88a56] text-white' : 'bg-[#f4eee7] text-[#945f2e]'
                    }`}
                  >
                    {mode.id === 'ready_file' ? (
                      <UploadCloud className="w-5 h-5" />
                    ) : (
                      <Sparkles className="w-5 h-5" />
                    )}
                  </div>

                  <span
                    className={`text-xs font-bold px-2 py-0.5 rounded ${
                      fee === 0
                        ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                        : 'bg-[#f4ede4] text-[#8c5a2b]'
                    }`}
                  >
                    {fee === 0 ? 'Incluso (Base)' : `+ €${fee}`}
                  </span>
                </div>

                <h4 className="font-serif text-base font-bold text-[#2b231e]">
                  {mode.title}
                </h4>

                <p className="text-xs font-medium text-[#b88a56] mt-1">
                  {mode.subtitle}
                </p>

                <p className="text-xs text-[#736356] mt-2.5 leading-relaxed">
                  {mode.description}
                </p>
              </div>

              <div className="mt-4 pt-3 border-t border-[#eee7de] flex items-center justify-between">
                <span className="text-[11px] text-[#8e7e72]">
                  {mode.id === 'ready_file'
                    ? 'Salta approvazione bozza · Va diretto in produzione'
                    : 'Stati: Da impaginare → Bozza inviata → Bozza approvata'}
                </span>

                <div
                  className={`w-5 h-5 rounded-full border flex items-center justify-center ${
                    isSelected ? 'border-[#b88a56] bg-[#b88a56] text-white' : 'border-[#d8cec4]'
                  }`}
                >
                  {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {layoutMode === 'bottega_liber' ? (
        <div className="bg-[#fbf6ee] border border-[#e5d5be] p-4 rounded-lg flex items-start gap-3 text-xs text-[#6e5d50]">
          <Sparkles className="w-4 h-4 text-[#b88a56] shrink-0 mt-0.5" />
          <div>
            <strong className="text-[#2b231e] font-semibold block mb-0.5">
              Impaginazione a cura di Bottega Liber · Minimo {minPhotosBottega} foto originali
            </strong>
            Per un album da {numeroInterni || 30} pagine ({Math.ceil((numeroInterni || 30) / 2)} aperture), carica almeno{' '}
            <strong>{minPhotosBottega} foto originali</strong>. Riceverai la bozza nell&apos;area clienti con pulsante dedicato per l&apos;approvazione prima della stampa.
          </div>
        </div>
      ) : (
        <div className="bg-[#f5efe7] border border-[#e8dfd5] p-4 rounded-lg flex items-start gap-3 text-xs text-[#6e5d50]">
          <UploadCloud className="w-4 h-4 text-[#b88a56] shrink-0 mt-0.5" />
          <div>
            <strong className="text-[#2b231e] font-semibold block mb-0.5">
              File già impaginato · Minimo 1 file obbligatorio
            </strong>
            Carica il PDF multipagina alta risoluzione, archivio ZIP oppure gli spread numerati (es. 01.jpg, 02.jpg). Gli stati di approvazione bozza vengono saltati.
          </div>
        </div>
      )}

      <div className="bg-white rounded-lg border border-[#dfd6cb] p-5">
        <ChunkedFileUploader
          elementId="field-album.printFiles"
          files={printFiles}
          onChange={onChangePrintFiles}
          scope="album"
          targetWidthMm={albumFormat?.widthMm}
          targetHeightMm={albumFormat?.heightMm}
          minDpi={albumFormat?.minDpi || 250}
          title={
            layoutMode === 'bottega_liber'
              ? `Carica le foto originali per l'impaginazione (${printFiles.length} / ${minPhotosBottega} minime) *`
              : `Carica il file impaginato pronto per la stampa (${printFiles.length} caricati) *`
          }
          subtitle={
            layoutMode === 'bottega_liber'
              ? `Richieste almeno ${minPhotosBottega} foto ad alta risoluzione per ${numeroInterni || 30} pagine.`
              : 'Carica almeno 1 file pronto (PDF, ZIP, TIFF, JPG o PNG).'
          }
          badgeText={
            layoutMode === 'bottega_liber'
              ? `${printFiles.length} / ${minPhotosBottega} min.`
              : `${printFiles.length} file`
          }
          errorText={errors['album.printFiles']}
        />
      </div>
    </div>
  );
};
