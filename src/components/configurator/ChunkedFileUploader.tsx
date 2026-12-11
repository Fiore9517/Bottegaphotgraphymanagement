import React, { useRef, useState } from 'react';
import {
  Upload,
  AlertTriangle,
  CheckCircle2,
  MoveUp,
  MoveDown,
  Trash2,
  FileText,
  Loader2,
  CloudCheck,
  HardDrive
} from 'lucide-react';
import { SinglePhotoFile } from '../../types';
import { cancelUploadOnServer, uploadFileInChunks } from '../../lib/apiClient';
import { isValidExtension } from '../../lib/validation';

interface ChunkedFileUploaderProps {
  files: SinglePhotoFile[];
  onChange: (files: SinglePhotoFile[]) => void;
  scope: 'album' | 'photo_group';
  groupId?: string;
  targetWidthMm?: number;
  targetHeightMm?: number;
  minWidthPx?: number;
  minHeightPx?: number;
  minDpi?: number;
  title: string;
  subtitle: string;
  errorText?: string;
  elementId?: string;
  badgeText?: string;
}

export const ChunkedFileUploader: React.FC<ChunkedFileUploaderProps> = ({
  files,
  onChange,
  scope,
  groupId,
  targetWidthMm,
  targetHeightMm,
  minWidthPx,
  minHeightPx,
  minDpi = 250,
  title,
  subtitle,
  errorText,
  elementId,
  badgeText
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const filesRef = useRef<SinglePhotoFile[]>(files);
  filesRef.current = files;

  const [progressMap, setProgressMap] = useState<Record<string, number>>({});
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);

  const commitFiles = (updater: (prev: SinglePhotoFile[]) => SinglePhotoFile[]) => {
    const next = updater(filesRef.current);
    filesRef.current = next;
    onChange(next);
  };

  const inspectImageDimensions = (
    file: File
  ): Promise<{ widthPx?: number; heightPx?: number; dpiCalculated?: number; qualityWarning: boolean; dataUrl?: string }> => {
    return new Promise(resolve => {
      if (!file.type.startsWith('image/') && !/\.(jpe?g|png)$/i.test(file.name)) {
        resolve({ qualityWarning: false });
        return;
      }
      const objectUrl = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const width = img.naturalWidth;
        const height = img.naturalHeight;
        let dpiCalculated: number | undefined;
        let qualityWarning = false;

        if (targetWidthMm && targetHeightMm && width > 0 && height > 0) {
          const inchesW = targetWidthMm / 25.4;
          const inchesH = targetHeightMm / 25.4;
          const dpiW = width / inchesW;
          const dpiH = height / inchesH;
          dpiCalculated = Math.round(Math.min(dpiW, dpiH));
          qualityWarning = dpiCalculated < minDpi;
        } else if (minWidthPx && minHeightPx) {
          qualityWarning = width < minWidthPx || height < minHeightPx;
          dpiCalculated = Math.round((Math.max(width, height) / 15) * 2.54);
        }

        let thumbDataUrl = '';
        try {
          const canvas = document.createElement('canvas');
          const maxDim = 80;
          const scale = Math.min(maxDim / width, maxDim / height, 1);
          canvas.width = Math.max(1, Math.round(width * scale));
          canvas.height = Math.max(1, Math.round(height * scale));
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            thumbDataUrl = canvas.toDataURL('image/jpeg', 0.6);
          }
        } catch {
          thumbDataUrl = '';
        }
        URL.revokeObjectURL(objectUrl);
        resolve({
          widthPx: width,
          heightPx: height,
          dpiCalculated,
          qualityWarning,
          dataUrl: thumbDataUrl || undefined
        });
      };
      img.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        resolve({ qualityWarning: false });
      };
      img.src = objectUrl;
    });
  };

  const handleSelectFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setUploadNotice(null);

    for (const file of Array.from(fileList)) {
      if (!isValidExtension(file.name)) {
        setUploadNotice(`File ignorato (${file.name}): estensione non ammessa. Usa JPG, PNG, TIFF, PDF o ZIP.`);
        continue;
      }

      const localId = `file-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const inspected = await inspectImageDimensions(file);

      const pendingItem: SinglePhotoFile = {
        id: localId,
        name: file.name,
        sizeBytes: file.size,
        expectedBytes: file.size,
        uploadedBytes: 0,
        integrityStatus: 'uploading',
        dataUrl: inspected.dataUrl,
        widthPx: inspected.widthPx,
        heightPx: inspected.heightPx,
        dpiCalculated: inspected.dpiCalculated,
        qualityWarning: inspected.qualityWarning,
        mimeType: file.type || 'application/octet-stream'
      };

      commitFiles(prev => [...prev, pendingItem]);
      setProgressMap(prev => ({ ...prev, [localId]: 0 }));

      const res = await uploadFileInChunks({
        file,
        scope,
        groupId,
        imageMetrics: {
          widthPx: inspected.widthPx,
          heightPx: inspected.heightPx,
          dpiCalculated: inspected.dpiCalculated,
          qualityWarning: inspected.qualityWarning
        },
        onUploadCreated: createdUploadId => {
          commitFiles(prev =>
            prev.map(item =>
              item.id === localId ? { ...item, uploadId: createdUploadId } : item
            )
          );
        },
        onProgress: (pct, uploadedBytes) => {
          setProgressMap(prev => ({ ...prev, [localId]: pct }));
          commitFiles(prev =>
            prev.map(item =>
              item.id === localId ? { ...item, uploadedBytes } : item
            )
          );
        }
      });

      commitFiles(prev =>
        prev.map(item => {
          if (item.id !== localId) return item;
          if (res.ok) {
            return {
              ...item,
              uploadId: res.uploadId,
              expectedBytes: res.expectedBytes || file.size,
              uploadedBytes: res.receivedBytes || file.size,
              integrityStatus: 'verified',
              dropboxPath: res.dropboxPath,
              dropboxUrl: res.dropboxUrl,
              localPath: res.localPath
            };
          }
          return {
            ...item,
            uploadId: res.uploadId,
            integrityStatus: 'failed'
          };
        })
      );

      if (!res.ok) {
        setUploadNotice(res.error || `Errore caricamento per ${file.name}`);
      } else {
        setProgressMap(prev => ({ ...prev, [localId]: 100 }));
      }
    }
  };

  const moveFile = (idx: number, dir: 'up' | 'down') => {
    const next = [...files];
    const target = dir === 'up' ? idx - 1 : idx + 1;
    if (target < 0 || target >= next.length) return;
    const tmp = next[idx];
    next[idx] = next[target];
    next[target] = tmp;
    onChange(next);
  };

  const removeFile = (id: string) => {
    const target = files.find(f => f.id === id);
    if (target?.uploadId) {
      void cancelUploadOnServer(target.uploadId);
    }
    onChange(files.filter(f => f.id !== id));
  };

  const lowResCount = files.filter(f => f.qualityWarning).length;

  return (
    <div id={elementId} className="space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <span className="text-xs font-semibold text-[#2b231e] block">{title}</span>
          <span className="text-[11px] text-[#78675a] block">{subtitle}</span>
        </div>
        {badgeText && (
          <span className="text-[11px] font-bold px-2.5 py-1 rounded bg-[#fbf6ee] border border-[#e5d5be] text-[#8c5a2b] self-start">
            {badgeText}
          </span>
        )}
      </div>

      <input
        ref={inputRef}
        type="file"
        multiple
        accept=".jpg,.jpeg,.png,.tif,.tiff,.pdf,.zip,image/jpeg,image/png,image/tiff,application/pdf,application/zip"
        onChange={e => {
          void handleSelectFiles(e.target.files);
          e.target.value = '';
        }}
        className="hidden"
      />

      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        className={`w-full p-5 border-2 border-dashed rounded-lg text-center cursor-pointer transition-all ${
          errorText
            ? 'border-rose-400 bg-rose-50/40 hover:border-rose-500'
            : 'border-[#d8cec4] hover:border-[#b88a56] bg-[#fbf9f6] hover:bg-[#f8f3ec]'
        }`}
      >
        <Upload className="w-6 h-6 text-[#b88a56] mx-auto mb-1.5" />
        <p className="text-xs font-semibold text-[#2b231e]">
          Clicca per selezionare e caricare file originali (senza compressione)
        </p>
        <p className="text-[11px] text-[#8c7b6d] mt-0.5">
          Caricamento diretto a blocchi binari nello spazio Bottega Liber / Dropbox · Formati ammessi: JPG, PNG, TIFF, PDF, ZIP (max 500 MB/file)
        </p>
      </button>

      {errorText && (
        <div className="p-2.5 bg-rose-50 border border-rose-200 rounded text-xs font-semibold text-rose-700 flex items-center gap-1.5">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorText}</span>
        </div>
      )}

      {uploadNotice && (
        <div className="p-2.5 bg-amber-50 border border-amber-200 rounded text-xs font-semibold text-amber-800 flex items-center gap-1.5">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{uploadNotice}</span>
        </div>
      )}

      {lowResCount > 0 && (
        <div className="p-2.5 bg-amber-50 border border-amber-300 rounded text-xs text-amber-900 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <span>
            <strong>Avviso risoluzione (non bloccante):</strong> {lowResCount} {lowResCount === 1 ? 'file ha' : 'file hanno'} una risoluzione inferiore a {minDpi} DPI per il formato scelto. Puoi comunque inviare l&apos;ordine o sostituire i file.
          </span>
        </div>
      )}

      {files.length > 0 && (
        <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
          {files.map((file, idx) => {
            const pct = file.integrityStatus === 'verified' ? 100 : (progressMap[file.id] ?? 0);
            return (
              <div
                key={file.id}
                className={`p-2.5 rounded-md border flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs ${
                  file.integrityStatus === 'failed'
                    ? 'bg-rose-50 border-rose-300'
                    : file.qualityWarning
                    ? 'bg-amber-50/70 border-amber-300'
                    : 'bg-[#faf8f5] border-[#dfd6cb]'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  {file.dataUrl ? (
                    <img
                      src={file.dataUrl}
                      alt={file.name}
                      className="w-9 h-9 object-cover rounded border border-[#d8cec4] shrink-0"
                    />
                  ) : (
                    <FileText className="w-8 h-8 text-[#8c7b6d] shrink-0" />
                  )}

                  <div className="min-w-0 flex-1">
                    <div className="font-medium text-[#2b231e] truncate">
                      #{idx + 1} · {file.name}
                    </div>
                    <div className="text-[10px] text-[#78675a] flex flex-wrap items-center gap-2 mt-0.5">
                      <span>{(file.sizeBytes / 1024 / 1024).toFixed(2)} MB</span>
                      {file.widthPx && file.heightPx && (
                        <span>· {file.widthPx}×{file.heightPx} px</span>
                      )}
                      {file.dpiCalculated && (
                        <span>· ~{file.dpiCalculated} DPI</span>
                      )}
                      {file.dropboxPath && (
                        <span className="text-blue-700 inline-flex items-center gap-0.5">
                          <HardDrive className="w-3 h-3" />
                          <span>Archiviato</span>
                        </span>
                      )}
                    </div>
                    {file.integrityStatus === 'uploading' && (
                      <div className="w-full h-1.5 bg-[#e8dfd5] rounded-full overflow-hidden mt-1.5">
                        <div
                          className="h-full bg-[#b88a56] transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                  {file.integrityStatus === 'uploading' && (
                    <span className="flex items-center gap-1 text-[11px] text-[#8c5a2b] font-semibold px-2 py-0.5 rounded bg-[#fbf6ee]">
                      <Loader2 className="w-3 h-3 animate-spin" />
                      <span>{pct}%</span>
                    </span>
                  )}
                  {file.integrityStatus === 'failed' && (
                    <span className="flex items-center gap-1 text-[11px] text-rose-700 font-semibold px-2 py-0.5 rounded bg-rose-100">
                      <AlertTriangle className="w-3 h-3" />
                      <span>Errore</span>
                    </span>
                  )}
                  {file.integrityStatus === 'verified' && (
                    <span className="flex items-center gap-1 text-[11px] text-emerald-700 font-medium px-2 py-0.5 rounded bg-emerald-50">
                      <CloudCheck className="w-3.5 h-3.5" />
                      <span>Integro 100%</span>
                    </span>
                  )}
                  {file.qualityWarning ? (
                    <span className="flex items-center gap-1 text-[11px] text-amber-700 font-medium px-2 py-0.5 rounded bg-amber-100">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      <span>Bassa ris.</span>
                    </span>
                  ) : file.dpiCalculated ? (
                    <span className="flex items-center gap-1 text-[11px] text-emerald-700 font-medium px-2 py-0.5 rounded bg-emerald-50">
                      <CheckCircle2 className="w-3 h-3" />
                      <span>DPI OK</span>
                    </span>
                  ) : null}

                  <div className="flex items-center gap-0.5 border-l border-[#dfd6cb] pl-1.5 ml-1">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveFile(idx, 'up')}
                      className="p-1 text-[#6e5d50] hover:text-[#2b231e] disabled:opacity-30 cursor-pointer"
                      title="Sposta prima"
                    >
                      <MoveUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === files.length - 1}
                      onClick={() => moveFile(idx, 'down')}
                      className="p-1 text-[#6e5d50] hover:text-[#2b231e] disabled:opacity-30 cursor-pointer"
                      title="Sposta dopo"
                    >
                      <MoveDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeFile(file.id)}
                      className="p-1 text-red-500 hover:text-red-700 ml-1 cursor-pointer"
                      title="Rimuovi file"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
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
