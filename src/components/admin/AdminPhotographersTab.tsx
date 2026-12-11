import React, { useState } from 'react';
import {
  Camera,
  Plus,
  Edit3,
  Download,
  Search,
  Eye,
  X,
  Check,
  Users,
  ShoppingBag
} from 'lucide-react';
import { PhotographerProfile, OrderRecord, PriceListDefinition } from '../../types';
import {
  getStoredPhotographers,
  getStoredPriceLists,
  getStoredUsers,
  createPhotographerManually,
  updatePhotographerByAdmin
} from '../../lib/store';
import { generateAndDownloadOrderPdf } from '../../lib/pdfGenerator';

interface AdminPhotographersTabProps {
  orders: OrderRecord[];
  onDataChanged?: () => void;
}

export const AdminPhotographersTab: React.FC<AdminPhotographersTabProps> = ({
  orders,
  onDataChanged
}) => {
  const [photographers, setPhotographers] = useState<PhotographerProfile[]>(getStoredPhotographers());
  const priceLists = getStoredPriceLists();
  const users = getStoredUsers();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'approved' | 'pending' | 'suspended'>('all');
  const [toast, setToast] = useState<string | null>(null);

  // Create Modal
  const [showCreate, setShowCreate] = useState(false);
  const [newForm, setNewForm] = useState({
    nomeStudio: '',
    titolare: '',
    email: '',
    telefono: '',
    referralCode: '',
    scontoPercentuale: 25,
    provvigionePercentuale: 15,
    pagamentoDifferitoAbilitato: false,
    assignedPriceListId: 'plist-b2b-base'
  });

  // Edit Modal
  const [editing, setEditing] = useState<PhotographerProfile | null>(null);

  // Inspect Orders & Clients Drawer
  const [inspectPhoto, setInspectPhoto] = useState<PhotographerProfile | null>(null);

  const refresh = (msg?: string) => {
    setPhotographers(getStoredPhotographers());
    if (onDataChanged) onDataChanged();
    if (msg) {
      setToast(msg);
      setTimeout(() => setToast(null), 3500);
    }
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newForm.nomeStudio.trim() || !newForm.email.trim()) return;
    createPhotographerManually({
      ...newForm,
      referralCode: newForm.referralCode || `FOTO${Math.floor(100 + Math.random() * 900)}`,
      statoApprovazione: 'approved'
    });
    setShowCreate(false);
    setNewForm({
      nomeStudio: '',
      titolare: '',
      email: '',
      telefono: '',
      referralCode: '',
      scontoPercentuale: 25,
      provvigionePercentuale: 15,
      pagamentoDifferitoAbilitato: false,
      assignedPriceListId: 'plist-b2b-base'
    });
    refresh('Nuovo studio fotografico creato e attivato.');
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    updatePhotographerByAdmin(editing.id, editing);
    setEditing(null);
    refresh(`Condizioni aggiornate per "${editing.nomeStudio}".`);
  };

  const handleExportCsv = () => {
    const headers = ['Studio', 'Titolare', 'Email', 'Referral', 'Sconto %', 'Provvigione %', 'Differito', 'Stato'];
    const rows = photographers.map(p => [
      `"${p.nomeStudio}"`,
      `"${p.titolare}"`,
      p.email,
      p.referralCode,
      p.scontoPercentuale,
      p.provvigionePercentuale,
      p.pagamentoDifferitoAbilitato ? 'SI' : 'NO',
      p.statoApprovazione
    ]);
    const csv = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const link = document.createElement('a');
    link.href = encodeURI(csv);
    link.download = `BottegaLiber-Fotografi-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const filtered = photographers.filter(p => {
    const matchesSearch =
      p.nomeStudio.toLowerCase().includes(search.toLowerCase()) ||
      p.titolare.toLowerCase().includes(search.toLowerCase()) ||
      p.email.toLowerCase().includes(search.toLowerCase()) ||
      p.referralCode.toLowerCase().includes(search.toLowerCase());
    const matchesStatus = statusFilter === 'all' || p.statoApprovazione === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const getPhotoStats = (p: PhotographerProfile) => {
    const pOrders = orders.filter(
      o => o.photographerId === p.id || (o.referralCode && o.referralCode.toUpperCase() === p.referralCode.toUpperCase())
    );
    const revenue = pOrders.reduce((sum, o) => sum + o.totalAmount, 0);
    const commission = pOrders.reduce(
      (sum, o) => sum + (o.manualCommissionAmount ?? (o.totalAmount * p.provvigionePercentuale) / 100),
      0
    );
    const affiliatedClients = users.filter(
      u => u.role === 'private_client' && u.affiliatedPhotographerCode?.toUpperCase() === p.referralCode.toUpperCase()
    );
    return { pOrders, revenue, commission, affiliatedClients };
  };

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
              <Camera className="w-5 h-5 text-[#b88a56]" />
              <span>Gestione Rete Fotografi Affiliati</span>
            </h3>
            <p className="text-xs text-[#78675a]">
              Imposta manualmente listino dedicato, sconto B2B %, provvigione % e stato di ogni studio.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExportCsv}
              className="px-3 py-1.5 bg-white border border-[#d8cec4] hover:bg-[#fbf9f6] rounded text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-[#8c5a2b]" />
              <span>Esporta CSV</span>
            </button>
            <button
              type="button"
              onClick={() => setShowCreate(true)}
              className="px-3.5 py-1.5 bg-[#b88a56] hover:bg-[#a67a47] text-white rounded text-xs font-semibold flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Nuovo Fotografo</span>
            </button>
          </div>
        </div>

        <div className="px-5 flex flex-col sm:flex-row gap-3 text-xs">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#8c7b6d] absolute left-3 top-2" />
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Cerca per studio, titolare, email o codice referral..."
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
                <th className="py-3 px-4">Studio / Titolare</th>
                <th className="py-3 px-4">Referral</th>
                <th className="py-3 px-4">Listino Assegnato</th>
                <th className="py-3 px-4">Sconto B2B</th>
                <th className="py-3 px-4">Provvigione Manuale</th>
                <th className="py-3 px-4">Ordini & Fatturato</th>
                <th className="py-3 px-4">Stato</th>
                <th className="py-3 px-4 text-right">Azioni</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#eee7de]">
              {filtered.map(photo => {
                const stats = getPhotoStats(photo);
                const plist = priceLists.find(pl => pl.id === photo.assignedPriceListId);
                return (
                  <tr key={photo.id} className="hover:bg-[#faf8f5]">
                    <td className="py-3.5 px-4">
                      <div className="font-bold text-[#2b231e]">{photo.nomeStudio}</div>
                      <div className="text-[11px] text-[#78675a]">
                        {photo.titolare} · {photo.email}
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="font-mono font-bold bg-[#f5efe7] px-2 py-0.5 rounded border border-[#dfd6cb]">
                        {photo.referralCode}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-[#6e5d50]">
                      {plist ? plist.name : 'Listino Fotografi Base'}
                    </td>
                    <td className="py-3.5 px-4 font-bold text-[#2b231e]">{photo.scontoPercentuale}%</td>
                    <td className="py-3.5 px-4 font-bold text-emerald-700">{photo.provvigionePercentuale}%</td>
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-[#2b231e]">
                        {stats.pOrders.length} ordini · €{stats.revenue.toFixed(2)}
                      </div>
                      <div className="text-[10px] text-emerald-700">
                        {stats.affiliatedClients.length} clienti · Provv: €{stats.commission.toFixed(2)}
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-semibold border ${
                          photo.statoApprovazione === 'approved'
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : photo.statoApprovazione === 'pending'
                            ? 'bg-amber-50 text-amber-800 border-amber-200'
                            : 'bg-rose-50 text-rose-800 border-rose-200'
                        }`}
                      >
                        {photo.statoApprovazione}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right space-x-1">
                      <button
                        type="button"
                        onClick={() => setInspectPhoto(photo)}
                        className="p-1.5 text-[#8c5a2b] hover:bg-[#f5efe7] rounded cursor-pointer"
                        title="Vedi ordini e clienti affiliati"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditing({ ...photo })}
                        className="p-1.5 text-[#2b231e] hover:bg-[#f5efe7] rounded cursor-pointer"
                        title="Modifica sconto, provvigione e listino"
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

      {/* Create Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleCreate}
            className="bg-white rounded-xl border border-[#dfd6cb] max-w-lg w-full p-6 space-y-4 shadow-xl text-xs"
          >
            <div className="flex items-center justify-between border-b border-[#eee7de] pb-3">
              <h3 className="font-serif text-lg font-bold text-[#2b231e]">Nuovo Studio Fotografico B2B</h3>
              <button type="button" onClick={() => setShowCreate(false)} className="p-1 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="font-semibold block mb-1">Nome Studio</label>
                <input
                  type="text"
                  required
                  value={newForm.nomeStudio}
                  onChange={e => setNewForm({ ...newForm, nomeStudio: e.target.value })}
                  className="w-full px-3 py-1.5 border border-[#d8cec4] rounded"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Titolare</label>
                <input
                  type="text"
                  required
                  value={newForm.titolare}
                  onChange={e => setNewForm({ ...newForm, titolare: e.target.value })}
                  className="w-full px-3 py-1.5 border border-[#d8cec4] rounded"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Email</label>
                <input
                  type="email"
                  required
                  value={newForm.email}
                  onChange={e => setNewForm({ ...newForm, email: e.target.value })}
                  className="w-full px-3 py-1.5 border border-[#d8cec4] rounded"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Telefono</label>
                <input
                  type="text"
                  value={newForm.telefono}
                  onChange={e => setNewForm({ ...newForm, telefono: e.target.value })}
                  className="w-full px-3 py-1.5 border border-[#d8cec4] rounded"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Codice Referral</label>
                <input
                  type="text"
                  placeholder="es. STUDIO26"
                  value={newForm.referralCode}
                  onChange={e => setNewForm({ ...newForm, referralCode: e.target.value.toUpperCase() })}
                  className="w-full px-3 py-1.5 border border-[#d8cec4] rounded font-mono uppercase"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Listino Dedicato</label>
                <select
                  value={newForm.assignedPriceListId}
                  onChange={e => setNewForm({ ...newForm, assignedPriceListId: e.target.value })}
                  className="w-full px-3 py-1.5 border border-[#d8cec4] rounded"
                >
                  {priceLists.map(pl => (
                    <option key={pl.id} value={pl.id}>{pl.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="font-semibold block mb-1">Sconto B2B Manuale (%)</label>
                <input
                  type="number"
                  min="0"
                  max="70"
                  value={newForm.scontoPercentuale}
                  onChange={e => setNewForm({ ...newForm, scontoPercentuale: parseFloat(e.target.value) || 0 })}
                  className="w-full px-3 py-1.5 border border-[#d8cec4] rounded font-bold"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Provvigione Manuale (%)</label>
                <input
                  type="number"
                  min="0"
                  max="50"
                  value={newForm.provvigionePercentuale}
                  onChange={e => setNewForm({ ...newForm, provvigionePercentuale: parseFloat(e.target.value) || 0 })}
                  className="w-full px-3 py-1.5 border border-[#d8cec4] rounded font-bold text-emerald-700"
                />
              </div>
            </div>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={newForm.pagamentoDifferitoAbilitato}
                onChange={e => setNewForm({ ...newForm, pagamentoDifferitoAbilitato: e.target.checked })}
                className="accent-[#b88a56]"
              />
              <span>Abilita pagamento differito a 30 giorni</span>
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowCreate(false)} className="px-4 py-1.5 border border-[#d8cec4] rounded cursor-pointer">Annulla</button>
              <button type="submit" className="px-4 py-1.5 bg-[#b88a56] text-white rounded font-semibold cursor-pointer">Crea & Attiva Studio</button>
            </div>
          </form>
        </div>
      )}

      {/* Edit Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveEdit}
            className="bg-white rounded-xl border border-[#dfd6cb] max-w-lg w-full p-6 space-y-4 shadow-xl text-xs"
          >
            <div className="flex items-center justify-between border-b border-[#eee7de] pb-3">
              <h3 className="font-serif text-lg font-bold text-[#2b231e]">
                Condizioni Studio: {editing.nomeStudio}
              </h3>
              <button type="button" onClick={() => setEditing(null)} className="p-1 cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="font-semibold block mb-1">Nome Studio</label>
                <input
                  type="text"
                  value={editing.nomeStudio}
                  onChange={e => setEditing({ ...editing, nomeStudio: e.target.value })}
                  className="w-full px-3 py-1.5 border border-[#d8cec4] rounded"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Codice Referral</label>
                <input
                  type="text"
                  value={editing.referralCode}
                  onChange={e => setEditing({ ...editing, referralCode: e.target.value.toUpperCase() })}
                  className="w-full px-3 py-1.5 border border-[#d8cec4] rounded font-mono"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Listino Dedicato</label>
                <select
                  value={editing.assignedPriceListId || ''}
                  onChange={e => setEditing({ ...editing, assignedPriceListId: e.target.value })}
                  className="w-full px-3 py-1.5 border border-[#d8cec4] rounded"
                >
                  <option value="">Default B2B</option>
                  {priceLists.map(pl => (
                    <option key={pl.id} value={pl.id}>{pl.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="font-semibold block mb-1">Stato Approvazione</label>
                <select
                  value={editing.statoApprovazione}
                  onChange={e => setEditing({ ...editing, statoApprovazione: e.target.value as any })}
                  className="w-full px-3 py-1.5 border border-[#d8cec4] rounded"
                >
                  <option value="approved">Approvato</option>
                  <option value="pending">In attesa</option>
                  <option value="suspended">Sospeso</option>
                </select>
              </div>
              <div>
                <label className="font-semibold block mb-1">Sconto B2B Manuale (%)</label>
                <input
                  type="number"
                  min="0"
                  max="80"
                  step="0.5"
                  value={editing.scontoPercentuale}
                  onChange={e => setEditing({ ...editing, scontoPercentuale: parseFloat(e.target.value) || 0 })}
                  className="w-full px-3 py-1.5 border border-[#d8cec4] rounded font-bold"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Provvigione Manuale (%)</label>
                <input
                  type="number"
                  min="0"
                  max="60"
                  step="0.5"
                  value={editing.provvigionePercentuale}
                  onChange={e => setEditing({ ...editing, provvigionePercentuale: parseFloat(e.target.value) || 0 })}
                  className="w-full px-3 py-1.5 border border-[#d8cec4] rounded font-bold text-emerald-700"
                />
              </div>
            </div>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={editing.pagamentoDifferitoAbilitato}
                onChange={e => setEditing({ ...editing, pagamentoDifferitoAbilitato: e.target.checked })}
                className="accent-[#b88a56]"
              />
              <span>Abilita pagamento differito (30gg)</span>
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditing(null)} className="px-4 py-1.5 border border-[#d8cec4] rounded cursor-pointer">Annulla</button>
              <button type="submit" className="px-4 py-1.5 bg-[#b88a56] text-white rounded font-semibold cursor-pointer">Salva Modifiche</button>
            </div>
          </form>
        </div>
      )}

      {/* Inspect Drawer */}
      {inspectPhoto && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-end">
          <div className="w-full max-w-xl h-full bg-white shadow-2xl overflow-y-auto p-6 space-y-5 text-xs">
            <div className="flex items-center justify-between border-b border-[#dfd6cb] pb-3">
              <div>
                <span className="text-[10px] uppercase font-bold text-[#8c7b6d]">Dettaglio Studio</span>
                <h3 className="font-serif text-xl font-bold text-[#2b231e]">{inspectPhoto.nomeStudio}</h3>
              </div>
              <button type="button" onClick={() => setInspectPhoto(null)} className="p-1.5 hover:bg-[#f5efe7] rounded cursor-pointer">
                ✕ Chiudi
              </button>
            </div>
            {(() => {
              const stats = getPhotoStats(inspectPhoto);
              return (
                <>
                  <div className="grid grid-cols-3 gap-3">
                    <div className="bg-[#fbf9f6] p-3 rounded border border-[#e8dfd5]">
                      <span className="text-[10px] text-[#8c7b6d] block">Ordini Generati</span>
                      <strong className="text-base font-bold">{stats.pOrders.length}</strong>
                    </div>
                    <div className="bg-[#fbf9f6] p-3 rounded border border-[#e8dfd5]">
                      <span className="text-[10px] text-[#8c7b6d] block">Fatturato</span>
                      <strong className="text-base font-bold">€{stats.revenue.toFixed(2)}</strong>
                    </div>
                    <div className="bg-emerald-50 p-3 rounded border border-emerald-200">
                      <span className="text-[10px] text-emerald-800 block">Provvigioni</span>
                      <strong className="text-base font-bold text-emerald-800">€{stats.commission.toFixed(2)}</strong>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <h4 className="font-bold text-[#2b231e] flex items-center gap-1.5">
                      <Users className="w-4 h-4 text-[#b88a56]" />
                      <span>Clienti Affiliati ({stats.affiliatedClients.length})</span>
                    </h4>
                    {stats.affiliatedClients.length === 0 ? (
                      <p className="text-[#8c7b6d]">Nessun cliente associato con codice {inspectPhoto.referralCode}.</p>
                    ) : (
                      <div className="divide-y divide-[#eee7de] border border-[#e8dfd5] rounded-lg">
                        {stats.affiliatedClients.map(c => (
                          <div key={c.id} className="p-2.5 flex justify-between">
                            <div>
                              <div className="font-semibold">{c.name}</div>
                              <div className="text-[10px] text-[#8c7b6d]">{c.email}</div>
                            </div>
                            <span className="text-[10px] bg-[#fbf6ee] px-2 py-0.5 rounded self-center">{c.approvalStatus}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="space-y-2">
                    <h4 className="font-bold text-[#2b231e] flex items-center gap-1.5">
                      <ShoppingBag className="w-4 h-4 text-[#b88a56]" />
                      <span>Ordini Associati ({stats.pOrders.length})</span>
                    </h4>
                    <div className="divide-y divide-[#eee7de] border border-[#e8dfd5] rounded-lg">
                      {stats.pOrders.map(o => (
                        <div key={o.id} className="p-2.5 flex items-center justify-between">
                          <div>
                            <div className="font-mono font-bold">{o.orderNumber}</div>
                            <div className="text-[10px] text-[#78675a]">{o.customer.nomeCliente} · {o.album.formato}</div>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="font-bold">€{o.totalAmount.toFixed(2)}</span>
                            <button
                              type="button"
                              onClick={() => generateAndDownloadOrderPdf(o)}
                              className="p-1 text-[#b88a56] hover:bg-[#f5efe7] rounded cursor-pointer"
                            >
                              <Download className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}
    </div>
  );
};
