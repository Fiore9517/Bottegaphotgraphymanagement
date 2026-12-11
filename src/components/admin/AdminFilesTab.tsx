import React, { useMemo, useState } from 'react';
import {
  Download,
  CheckCircle2,
  AlertTriangle,
  Image as ImageIcon,
  HardDrive,
  ShieldCheck,
  Search,
  Cloud
} from 'lucide-react';
import { getStoredOrders } from '../../lib/store';
import { downloadUploadedFileFromServer } from '../../lib/apiClient';
import { OrderRecord, SinglePhotoFile, UploadRegistryEntry } from '../../types';

interface AdminFilesTabProps {
  orders?: OrderRecord[];
}

interface RealOrderFileRow {
  key: string;
  file: SinglePhotoFile;
  destination: string;
  registry?: UploadRegistryEntry;
}

function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const AdminFilesTab: React.FC<AdminFilesTabProps> = ({ orders: propOrders }) => {
  const orders = propOrders || getStoredOrders();
  const [selectedOrderId, setSelectedOrderId] = useState<string>(orders[0]?.id || '');
  const [searchTerm, setSearchTerm] = useState('');
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const filteredOrders = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return orders;
    return orders.filter(
      o =>
        o.orderNumber.toLowerCase().includes(q) ||
        o.customer.nomeCliente.toLowerCase().includes(q)
    );
  }, [orders, searchTerm]);

  const selectedOrder =
    filteredOrders.find(o => o.id === selectedOrderId) ||
    orders.find(o => o.id === selectedOrderId) ||
    filteredOrders[0] ||
    orders[0];

  const allFileRows: RealOrderFileRow[] = useMemo(() => {
    if (!selectedOrder) return [];
    const registryMap = new Map<string, UploadRegistryEntry>();
    (selectedOrder.uploadRegistry || []).forEach(r => registryMap.set(r.uploadId, r));

    const rows: RealOrderFileRow[] = [];

    (selectedOrder.album?.printFiles || []).forEach((f, idx) => {
      rows.push({
        key: `album-${f.id || idx}`,
        file: f,
        destination: `Album Principale (${selectedOrder.album.formato})`,
        registry: f.uploadId ? registryMap.get(f.uploadId) : undefined
      });
    });

    (selectedOrder.photoGroups || []).forEach((g, gIdx) => {
      (g.files || []).forEach((f, fIdx) => {
        rows.push({
          key: `group-${g.id || gIdx}-${f.id || fIdx}`,
          file: f,
          destination: `Foto Singole · Gruppo ${gIdx + 1} (${g.formato} · ${g.quantity} copie/foto)`,
          registry: f.uploadId ? registryMap.get(f.uploadId) : undefined
        });
      });
    });

    return rows;
  }, [selectedOrder]);

  const handleDownloadSingle = async (row: RealOrderFileRow) => {
    if (!row.file.uploadId) return;
    setDownloadingId(row.file.uploadId);
    try {
      await downloadUploadedFileFromServer(row.file.uploadId, row.file.name);
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <div className="bg-white rounded-xl border border-[#dfd6cb] shadow-xs overflow-hidden space-y-6 p-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#e8dfd5] pb-4">
        <div>
          <h2 className="font-serif text-xl font-bold text-[#2b231e] flex items-center gap-2">
            <HardDrive className="w-5 h-5 text-[#b88a56]" />
            <span>Archivio File Originali &amp; Controllo Qualità (Zero Compressione)</span>
          </h2>
          <p className="text-xs text-[#78675a] mt-0.5">
            Upload a blocchi senza compressione client, verifica integrità byte-for-byte, controllo soglia 250 DPI e sincronizzazione Dropbox Bottega Liber.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-[11px] font-semibold px-2.5 py-1 bg-emerald-50 text-emerald-800 rounded border border-emerald-200 flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>File Originali Non Compressi</span>
          </span>
        </div>
      </div>

      {/* Order Selector + Search */}
      <div className="bg-[#fbf9f6] p-4 rounded-xl border border-[#e8dfd5] flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#8c7b6d] absolute left-2.5 top-2" />
            <input
              type="text"
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              placeholder="Filtra ordine o cliente..."
              className="pl-8 pr-3 py-1.5 bg-white border border-[#d8cec4] rounded text-xs"
            />
          </div>

          <select
            value={selectedOrder?.id || ''}
            onChange={e => setSelectedOrderId(e.target.value)}
            className="bg-white border border-[#d8cec4] rounded px-3 py-1.5 font-mono text-xs text-[#2b231e] max-w-full"
          >
            {filteredOrders.map(o => (
              <option key={o.id} value={o.id}>
                {o.orderNumber} — {o.customer.nomeCliente} ({o.album.formato} · {o.album.modello})
              </option>
            ))}
          </select>
        </div>

        {selectedOrder && (
          <div className="text-[11px] text-[#78675a]">
            Impaginazione:{' '}
            <strong>
              {selectedOrder.layoutMode === 'ready_file'
                ? 'File già impaginato'
                : 'A cura di Bottega Liber'}
            </strong>
          </div>
        )}
      </div>

      {/* Files Table */}
      {selectedOrder ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-serif text-base font-bold text-[#2b231e]">
              File Reali Caricati per l&apos;Ordine {selectedOrder.orderNumber} ({allFileRows.length})
            </h3>
            {selectedOrder.dropboxUrl && (
              <a
                href={selectedOrder.dropboxUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1.5 bg-[#2b231e] hover:bg-[#42362f] text-white rounded text-xs font-semibold flex items-center gap-1.5"
              >
                <Cloud className="w-3.5 h-3.5 text-[#d8b082]" />
                <span>Apri Cartella Dropbox</span>
              </a>
            )}
          </div>

          {allFileRows.length === 0 ? (
            <div className="border border-[#e8dfd5] rounded-xl p-8 text-center text-xs text-[#78675a] bg-[#fbf9f6]">
              Nessun file caricato su questo ordine.
            </div>
          ) : (
            <div className="border border-[#e8dfd5] rounded-xl overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#f7f2ea] text-[#78675a] uppercase font-semibold">
                  <tr>
                    <th className="py-2.5 px-3">Nome File</th>
                    <th className="py-2.5 px-3">Destinazione</th>
                    <th className="py-2.5 px-3">Dimensione</th>
                    <th className="py-2.5 px-3">Risoluzione / DPI</th>
                    <th className="py-2.5 px-3">Integrità &amp; Dropbox</th>
                    <th className="py-2.5 px-3 text-right">Download</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eee7de]">
                  {allFileRows.map(row => {
                    const f = row.file;
                    const dpi = f.dpiCalculated;
                    const isLowDpi = Boolean(f.qualityWarning || (typeof dpi === 'number' && dpi < 250));
                    const dropboxPath = row.registry?.dropboxPath || f.dropboxPath;
                    const dropboxUrl = row.registry?.dropboxUrl || f.dropboxUrl;
                    const dropboxSynced = row.registry?.dropboxStatus === 'synced' || Boolean(dropboxUrl);

                    return (
                      <tr key={row.key} className="hover:bg-[#faf8f5]">
                        <td className="py-3 px-3 font-mono font-medium text-[#2b231e]">
                          <div className="flex items-center gap-2">
                            <ImageIcon className="w-4 h-4 text-[#8c5a2b] shrink-0" />
                            <span className="break-all">{f.name}</span>
                          </div>
                        </td>
                        <td className="py-3 px-3 text-[#6e5d50]">{row.destination}</td>
                        <td className="py-3 px-3 font-mono text-[#78675a]">
                          {formatBytes(row.registry?.receivedBytes || f.sizeBytes)}
                        </td>
                        <td className="py-3 px-3 font-mono">
                          <div className="text-[#2b231e]">
                            {f.widthPx && f.heightPx ? `${f.widthPx}×${f.heightPx}px` : '—'}
                            {typeof dpi === 'number' ? ` · ${dpi} DPI` : ''}
                          </div>
                          {isLowDpi ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-sans font-semibold text-amber-800 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200 mt-0.5">
                              <AlertTriangle className="w-3 h-3" /> Sotto 250 DPI
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[10px] font-sans font-semibold text-emerald-800 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200 mt-0.5">
                              <CheckCircle2 className="w-3 h-3" /> Qualità OK
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3 space-y-1">
                          <span
                            className={`inline-block text-[10px] font-semibold px-2 py-0.5 rounded border ${
                              f.integrityStatus === 'failed'
                                ? 'bg-rose-50 text-rose-800 border-rose-200'
                                : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            }`}
                          >
                            {f.integrityStatus === 'failed' ? 'Errore integrità' : 'Integrità verificata'}
                          </span>
                          <div className="text-[10px] text-[#78675a]">
                            {dropboxSynced ? (
                              dropboxUrl && /^https:\/\//i.test(dropboxUrl) ? (
                                <a
                                  href={dropboxUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-blue-700 hover:underline"
                                >
                                  Dropbox: {dropboxPath || 'apri file'}
                                </a>
                              ) : (
                                `Dropbox: ${dropboxPath || 'sincronizzato'}`
                              )
                            ) : (
                              'Area temporanea server'
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-right">
                          {f.uploadId ? (
                            <button
                              type="button"
                              disabled={downloadingId === f.uploadId}
                              onClick={() => void handleDownloadSingle(row)}
                              className="px-2.5 py-1 bg-[#fbf6ee] hover:bg-[#f0e4d7] border border-[#d8cec4] text-[#8c5a2b] rounded text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>{downloadingId === f.uploadId ? '...' : 'Scarica'}</span>
                            </button>
                          ) : (
                            <span className="text-[10px] text-[#8c7b6d] italic">Solo metadati seed</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <div className="p-8 text-center text-xs text-[#8c7b6d]">Nessun ordine disponibile.</div>
      )}
    </div>
  );
};
