import React, { useState } from 'react';
import { Users, Search, Download, Edit3, Eye, X, Check } from 'lucide-react';
import { UserAccount, OrderRecord } from '../../types';
import {
  getAllClients,
  getStoredPriceLists,
  updateClientAccountByAdmin
} from '../../lib/store';
import { generateAndDownloadOrderPdf } from '../../lib/pdfGenerator';

interface AdminClientsTabProps {
  orders: OrderRecord[];
  onDataChanged?: () => void;
}

export const AdminClientsTab: React.FC<AdminClientsTabProps> = ({ orders, onDataChanged }) => {
  const [clients, setClients] = useState<UserAccount[]>(getAllClients());
  const priceLists = getStoredPriceLists();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'approved' | 'pending' | 'suspended'>('all');
  const [editing, setEditing] = useState<UserAccount | null>(null);
  const [inspectClient, setInspectClient] = useState<UserAccount | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const refresh = (msg?: string) => {
    setClients(getAllClients());
    if (onDataChanged) onDataChanged();
    if (msg) {
      setToast(msg);
      setTimeout(() => setToast(null), 3500);
    }
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    const discType = editing.manualDiscountType || 'percentage';
    const discVal = editing.manualDiscountValue ?? editing.assignedDiscountPercent ?? 0;

    updateClientAccountByAdmin(editing.id, {
      ...editing,
      manualDiscountType: discType,
      manualDiscountValue: discVal,
      assignedDiscountPercent: discType === 'percentage' ? discVal : 0,
      approvalDate: editing.approvalStatus === 'approved' ? (editing.approvalDate || new Date().toISOString()) : editing.approvalDate
    });
    setEditing(null);
    refresh(`Profilo cliente "${editing.name}" aggiornato.`);
  };

  const handleExportCsv = () => {
    const headers = ['Nome', 'Email', 'Telefono', 'Referral', 'Listino', 'Sconto', 'Stato', 'Data Iscrizione'];
    const rows = clients.map(c => [
      `"${c.name}"`,
      c.email,
      c.phone || '',
      c.affiliatedPhotographerCode || '-',
      c.priceList,
      c.manualDiscountType === 'fixed' ? `EUR ${c.manualDiscountValue || 0}` : `${c.manualDiscountValue ?? c.assignedDiscountPercent ?? 0}%`,
      c.approvalStatus,
      new Date(c.createdAt).toLocaleDateString('it-IT')
    ]);
    const csv = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const link = document.createElement('a');
    link.href = encodeURI(csv);
    link.download = `BottegaLiber-Clienti-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const filtered = clients.filter(c => {
    const matchesSearch =
      c.name.toLowerCase().includes(search.toLowerCase()) ||
      c.email.toLowerCase().includes(search.toLowerCase()) ||
      (c.affiliatedPhotographerCode && c.affiliatedPhotographerCode.toLowerCase().includes(search.toLowerCase()));
    const matchesStatus = statusFilter === 'all' || c.approvalStatus === statusFilter;
    return matchesSearch && matchesStatus;
  });

  return (
    <div className="space-y-4">
      {toast && (
        <div className="p-3 bg-emerald-50 border border-emerald-300 text-emerald-900 rounded-lg text-xs font-semibold flex items-center gap-2">
          <Check className="w-4 h-4 text-emerald-600" />
          <span>{toast}</span>
        </div>
      )}

      <div className="bg-white rounded-xl border border-[#dfd6cb] shadow-xs overflow-hidden space-y-4">
        <div className="p-5 border-b border-[#e8dfd5] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-serif text-lg font-bold text-[#2b231e] flex items-center gap-2">
              <Users className="w-5 h-5 text-[#b88a56]" />
              <span>Gestione Clienti, Approvazioni, Listini & Sconti Manuali</span>
            </h3>
            <p className="text-xs text-[#78675a]">
              Approva o sospendi clienti, assegna listini dedicati e imposta sconti manuali in % o in €.
            </p>
          </div>
          <button
            type="button"
            onClick={handleExportCsv}
            className="px-3 py-1.5 bg-white border border-[#d8cec4] hover:bg-[#fbf9f6] rounded text-xs font-semibold flex items-center gap-1.5 cursor-pointer self-start"
          >
            <Download className="w-3.5 h-3.5 text-[#8c5a2b]" />
            <span>Esporta CSV</span>
          </button>
        </div>

        <div className="px-5 flex flex-col sm:flex-row gap-3 text-xs">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#8c7b6d] absolute left-3 top-2" />
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Cerca per nome, email o codice referral..."
              className="w-full pl-9 pr-3 py-1.5 bg-[#fbf9f6] border border-[#d8cec4] rounded"
            />
          </div>
          <select
            value={statusFilter}
            onChange={e => setStatusFilter(e.target.value as any)}
            className="px-3 py-1.5 bg-[#fbf9f6] border border-[#d8cec4] rounded"
          >
            <option value="all">Tutti gli stati</option>
            <option value="approved">Approvati</option>
            <option value="pending">In attesa</option>
            <option value="suspended">Sospesi</option>
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#f7f2ea] border-y border-[#e8dfd5] text-[#78675a] uppercase font-semibold">
              <tr>
                <th className="py-3 px-4">Cliente</th>
                <th className="py-3 px-4">Fotografo Referente</th>
                <th className="py-3 px-4">Listino Assegnato</th>
                <th className="py-3 px-4">Sconto Manuale</th>
                <th className="py-3 px-4">Stato</th>
                <th className="py-3 px-4">Ordini</th>
                <th className="py-3 px-4 text-right">Azioni</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#eee7de]">
              {filtered.map(client => {
                const cOrders = orders.filter(o => o.customer.email.toLowerCase() === client.email.toLowerCase());
                const cSpent = cOrders.reduce((s, o) => s + o.totalAmount, 0);
                const plist = priceLists.find(
                  pl => pl.id === client.assignedPriceListId || pl.code === client.priceList
                );
                const discDisplay =
                  client.manualDiscountType === 'fixed'
                    ? `-€${(client.manualDiscountValue || 0).toFixed(2)}`
                    : `-${client.manualDiscountValue ?? client.assignedDiscountPercent ?? 0}%`;

                return (
                  <tr key={client.id} className="hover:bg-[#faf8f5]">
                    <td className="py-3.5 px-4">
                      <div className="font-bold text-[#2b231e]">{client.name}</div>
                      <div className="text-[11px] text-[#78675a]">{client.email}</div>
                    </td>
                    <td className="py-3.5 px-4">
                      {client.affiliatedPhotographerCode ? (
                        <span className="font-mono font-bold text-[#945f2e] bg-[#fbf6ee] px-2 py-0.5 rounded border border-[#e8dac9]">
                          {client.affiliatedPhotographerCode}
                        </span>
                      ) : (
                        <span className="text-[#a69687]">Diretto</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-[#2b231e] font-medium">
                      {plist ? plist.name : client.priceList}
                    </td>
                    <td className="py-3.5 px-4 font-bold text-emerald-700">{discDisplay}</td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-semibold border ${
                          client.approvalStatus === 'approved'
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : client.approvalStatus === 'pending'
                            ? 'bg-amber-50 text-amber-800 border-amber-200'
                            : 'bg-rose-50 text-rose-800 border-rose-200'
                        }`}
                      >
                        {client.approvalStatus}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 font-semibold text-[#2b231e]">
                      {cOrders.length} · <span className="text-[#945f2e]">€{cSpent.toFixed(2)}</span>
                    </td>
                    <td className="py-3.5 px-4 text-right space-x-1">
                      <button
                        type="button"
                        onClick={() => setInspectClient(client)}
                        className="p-1.5 text-[#8c5a2b] hover:bg-[#f5efe7] rounded cursor-pointer"
                        title="Vedi ordini e PDF cliente"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditing({ ...client })}
                        className="p-1.5 text-[#2b231e] hover:bg-[#f5efe7] rounded cursor-pointer"
                        title="Modifica stato, listino e sconto"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Edit Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveEdit}
            className="bg-white rounded-xl border border-[#dfd6cb] max-w-lg w-full p-6 space-y-4 shadow-xl text-xs"
          >
            <div className="flex items-center justify-between border-b border-[#eee7de] pb-3">
              <h3 className="font-serif text-lg font-bold text-[#2b231e]">
                Modifica Profilo: {editing.name}
              </h3>
              <button type="button" onClick={() => setEditing(null)} className="p-1 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="font-semibold block mb-1">Stato Approvazione</label>
                <select
                  value={editing.approvalStatus}
                  onChange={e => setEditing({ ...editing, approvalStatus: e.target.value as any })}
                  className="w-full px-3 py-1.5 border border-[#d8cec4] rounded"
                >
                  <option value="approved">Approvato</option>
                  <option value="pending">In attesa</option>
                  <option value="suspended">Sospeso</option>
                </select>
              </div>
              <div>
                <label className="font-semibold block mb-1">Listino Dedicato</label>
                <select
                  value={editing.assignedPriceListId || ''}
                  onChange={e => {
                    const pl = priceLists.find(p => p.id === e.target.value);
                    setEditing({
                      ...editing,
                      assignedPriceListId: e.target.value,
                      priceList: pl ? pl.code : editing.priceList
                    });
                  }}
                  className="w-full px-3 py-1.5 border border-[#d8cec4] rounded"
                >
                  <option value="">Seleziona listino...</option>
                  {priceLists.map(pl => (
                    <option key={pl.id} value={pl.id}>{pl.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="font-semibold block mb-1">Tipo Sconto Manuale</label>
                <select
                  value={editing.manualDiscountType || 'percentage'}
                  onChange={e => setEditing({ ...editing, manualDiscountType: e.target.value as any })}
                  className="w-full px-3 py-1.5 border border-[#d8cec4] rounded"
                >
                  <option value="percentage">Percentuale (%)</option>
                  <option value="fixed">Importo Fisso (€)</option>
                </select>
              </div>
              <div>
                <label className="font-semibold block mb-1">Valore Sconto Manuale</label>
                <input
                  type="number"
                  min="0"
                  step="0.5"
                  value={editing.manualDiscountValue ?? editing.assignedDiscountPercent ?? 0}
                  onChange={e => setEditing({ ...editing, manualDiscountValue: parseFloat(e.target.value) || 0 })}
                  className="w-full px-3 py-1.5 border border-[#d8cec4] rounded font-bold text-emerald-700"
                />
              </div>
              <div className="col-span-2">
                <label className="font-semibold block mb-1">Note Amministrative</label>
                <input
                  type="text"
                  value={editing.notes || ''}
                  onChange={e => setEditing({ ...editing, notes: e.target.value })}
                  className="w-full px-3 py-1.5 border border-[#d8cec4] rounded"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditing(null)} className="px-4 py-1.5 border border-[#d8cec4] rounded cursor-pointer">
                Annulla
              </button>
              <button type="submit" className="px-4 py-1.5 bg-[#b88a56] text-white rounded font-semibold cursor-pointer">
                Salva Cliente
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Inspect Client Orders Modal */}
      {inspectClient && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-[#dfd6cb] max-w-xl w-full p-6 space-y-4 shadow-xl text-xs">
            <div className="flex items-center justify-between border-b border-[#eee7de] pb-3">
              <div>
                <span className="text-[10px] uppercase font-bold text-[#8c7b6d]">Storico Ordini & PDF</span>
                <h3 className="font-serif text-lg font-bold text-[#2b231e]">{inspectClient.name}</h3>
              </div>
              <button type="button" onClick={() => setInspectClient(null)} className="p-1 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            {(() => {
              const cOrders = orders.filter(
                o => o.customer.email.toLowerCase() === inspectClient.email.toLowerCase()
              );
              return cOrders.length === 0 ? (
                <p className="text-[#8c7b6d] py-4 text-center">Nessun ordine registrato per questo cliente.</p>
              ) : (
                <div className="divide-y divide-[#eee7de] border border-[#e8dfd5] rounded-lg max-h-80 overflow-y-auto">
                  {cOrders.map(o => (
                    <div key={o.id} className="p-3 flex items-center justify-between">
                      <div>
                        <div className="font-mono font-bold text-[#2b231e]">{o.orderNumber}</div>
                        <div className="text-[11px] text-[#78675a]">
                          {new Date(o.createdAt).toLocaleDateString('it-IT')} · {o.album.formato} ({o.album.modello}) · {o.status}
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <strong className="text-[#2b231e]">€{o.totalAmount.toFixed(2)}</strong>
                        <button
                          type="button"
                          onClick={() => generateAndDownloadOrderPdf(o)}
                          className="px-2.5 py-1 bg-[#fbf6ee] border border-[#e8dac9] text-[#8c5a2b] rounded font-semibold flex items-center gap-1 cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>PDF</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              );
            })()}
          </div>
        </div>
      )}
    </div>
  );
};
