import React, { useState, useEffect } from 'react';
import {
  Camera,
  Copy,
  Check,
  Share2,
  Package,
  PlusCircle,
  UserCheck,
  Send,
  Download,
  CheckCircle2,
  Edit3,
  AlertCircle,
  X
} from 'lucide-react';
import { PhotographerProfile, OrderRecord } from '../../types';
import {
  getStoredOrders,
  hydrateOrdersFromServer,
  getAffiliatedClientsForPhotographer,
  getStoredPriceLists,
  inferOrderLayoutStatus,
  getLayoutStatusLabel
} from '../../lib/store';
import { getStoredDynamicCatalog } from '../../lib/catalogStore';
import {
  fetchMyOrdersFromServer,
  approveOrderDraftOnServer,
  requestOrderModificationOnServer
} from '../../lib/apiClient';
import { generateAndDownloadOrderPdf } from '../../lib/pdfGenerator';

interface PhotographerDashboardProps {
  currentPhotographer: PhotographerProfile;
  hydrationTick?: number;
  onStartNewOrderForClient: () => void;
}

export const PhotographerDashboard: React.FC<PhotographerDashboardProps> = ({
  currentPhotographer,
  hydrationTick,
  onStartNewOrderForClient
}) => {
  const [copiedLink, setCopiedLink] = useState(false);
  const [selectedSubTab, setSelectedSubTab] = useState<'orders' | 'affiliations' | 'pricelist'>('orders');
  const [allOrders, setAllOrders] = useState<OrderRecord[]>(() => getStoredOrders());
  const [notice, setNotice] = useState<string | null>(null);
  const [modOrder, setModOrder] = useState<OrderRecord | null>(null);
  const [modMsg, setModMsg] = useState('');

  useEffect(() => {
    setAllOrders(getStoredOrders());
    void fetchMyOrdersFromServer().then(serverOrders => {
      if (serverOrders) {
        hydrateOrdersFromServer(serverOrders);
        setAllOrders(serverOrders);
      }
    });
  }, [currentPhotographer.id, hydrationTick]);

  const dynamicCatalog = getStoredDynamicCatalog();
  const priceLists = getStoredPriceLists();
  const assignedPriceList = priceLists.find(
    pl => pl.id === currentPhotographer.assignedPriceListId || pl.code === 'photographer_b2b'
  );

  const photographerOrders = allOrders.filter(
    o =>
      o.photographerId === currentPhotographer.id ||
      (o.referralCode && o.referralCode.toUpperCase() === currentPhotographer.referralCode.toUpperCase())
  );

  const totalVolume = photographerOrders.reduce((sum, o) => sum + o.totalAmount, 0);
  const totalCommission = photographerOrders.reduce(
    (sum, o) =>
      sum +
      (o.manualCommissionAmount ??
        (o.totalAmount * (currentPhotographer.provvigionePercentuale || 15)) / 100),
    0
  );

  const clientReferralLink =
    typeof window !== 'undefined'
      ? `${window.location.origin}?ref=${currentPhotographer.referralCode}`
      : `https://bottegaliber.it?ref=${currentPhotographer.referralCode}`;

  const handleCopyLink = () => {
    navigator.clipboard.writeText(clientReferralLink);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2500);
  };

  const handleApproveDraft = async (order: OrderRecord) => {
    const res = await approveOrderDraftOnServer(order.id);
    if (res.ok && res.order) {
      setAllOrders(prev => prev.map(o => (o.id === res.order!.id ? res.order! : o)));
      setNotice(`Bozza approvata per ordine ${order.orderNumber}.`);
    }
  };

  const handleSubmitMod = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modOrder || !modMsg.trim()) return;
    const res = await requestOrderModificationOnServer(modOrder.id, modMsg.trim());
    if (res.ok && res.order) {
      setAllOrders(prev => prev.map(o => (o.id === res.order!.id ? res.order! : o)));
      setNotice(`Richiesta di modifica inviata per ${modOrder.orderNumber}.`);
    }
    setModOrder(null);
    setModMsg('');
  };

  const whatsappText = encodeURIComponent(
    `Ciao! Ecco il link per configurare il tuo album artigianale Bottega Liber con il nostro studio: ${clientReferralLink}`
  );
  const whatsappUrl = `https://wa.me/?text=${whatsappText}`;

  return (
    <div className="max-w-7xl mx-auto py-8 px-4 sm:px-6 lg:px-8 space-y-8">
      {/* Studio Header Card */}
      <div className="bg-white rounded-xl border border-[#dfd6cb] p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="flex items-start gap-4">
          <div className="w-14 h-14 bg-[#2b231e] text-[#d8b082] rounded-xl flex items-center justify-center shrink-0 border border-[#b88a56]/30">
            <Camera className="w-7 h-7" />
          </div>

          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-serif text-2xl font-bold text-[#2b231e]">
                {currentPhotographer.nomeStudio}
              </h1>
              <span
                className={`text-[11px] font-semibold px-2 py-0.5 rounded ${
                  currentPhotographer.statoApprovazione === 'approved'
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                    : 'bg-amber-50 text-amber-800 border border-amber-200'
                }`}
              >
                {currentPhotographer.statoApprovazione === 'approved' ? 'Studio Accreditato' : 'In Attesa di Approvazione'}
              </span>
            </div>

            <p className="text-xs text-[#78675a] mt-1">
              Titolare: <span className="font-medium text-[#2b231e]">{currentPhotographer.titolare}</span> · Email:{' '}
              {currentPhotographer.email} · Tel: {currentPhotographer.telefono}
            </p>

            <div className="flex items-center gap-4 mt-2 text-xs">
              <span className="text-[#8c5a2b] font-medium">
                Codice Referral:{' '}
                <strong className="text-[#2b231e] bg-[#f5efe7] px-2 py-0.5 rounded border border-[#e8dfd5]">
                  {currentPhotographer.referralCode}
                </strong>
              </span>
              <span className="text-[#6e5d50]">
                Provvigione Referente: <strong>{currentPhotographer.provvigionePercentuale}%</strong>
              </span>
              <span className="text-[#6e5d50]">
                Sconto Listino B2B: <strong>{currentPhotographer.scontoPercentuale}%</strong>
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <button
            onClick={onStartNewOrderForClient}
            className="px-4 py-2.5 bg-[#b88a56] hover:bg-[#a67a47] text-white rounded-md text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-xs"
          >
            <PlusCircle className="w-4 h-4" />
            <span>Nuovo Ordine per Cliente</span>
          </button>
        </div>
      </div>

      {notice && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg text-xs font-semibold flex items-center justify-between">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* KPI Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-xl border border-[#dfd6cb]">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#8c7b6d] block mb-1">
            Ordini Totali Ricevuti
          </span>
          <div className="font-serif text-2xl font-bold text-[#2b231e] tabular-nums">
            {photographerOrders.length}
          </div>
          <span className="text-[11px] text-[#78675a] mt-1 block">Diretti e da link referral cliente</span>
        </div>

        <div className="bg-white p-5 rounded-xl border border-[#dfd6cb]">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#8c7b6d] block mb-1">
            Volume Ordini Generato
          </span>
          <div className="font-serif text-2xl font-bold text-[#2b231e] tabular-nums">
            €{totalVolume.toFixed(2)}
          </div>
          <span className="text-[11px] text-[#78675a] mt-1 block">Fatturato lordo associato</span>
        </div>

        <div className="bg-white p-5 rounded-xl border border-[#dfd6cb]">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#8c7b6d] block mb-1">
            Provvigioni Maturate
          </span>
          <div className="font-serif text-2xl font-bold text-emerald-700 tabular-nums">
            €{totalCommission.toFixed(2)}
          </div>
          <span className="text-[11px] text-emerald-800/80 mt-1 block">Saldo liquidabile a fine mese</span>
        </div>

        <div className="bg-white p-5 rounded-xl border border-[#dfd6cb]">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#8c7b6d] block mb-1">
            Condizioni di Pagamento
          </span>
          <div className="font-serif text-base font-bold text-[#2b231e]">
            {currentPhotographer.pagamentoDifferitoAbilitato ? 'Differito 30 Giorni' : 'Immediato / Bonifico'}
          </div>
          <span className="text-[11px] text-[#78675a] mt-1 block">
            {currentPhotographer.pagamentoDifferitoAbilitato
              ? 'Fatturazione riepilogativa mensile'
              : "Standard con conferma d'ordine"}
          </span>
        </div>
      </div>

      {/* Referral Link Quick Share Bar */}
      <div className="bg-[#fbf6ee] rounded-xl border border-[#e8dac9] p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h3 className="font-serif text-base font-bold text-[#2b231e] flex items-center gap-2">
            <Share2 className="w-4 h-4 text-[#b88a56]" />
            <span>Condividi il Tuo Link Referral con i Clienti</span>
          </h3>
          <p className="text-xs text-[#78675a] mt-0.5">
            I clienti che aprono il link vedranno il tuo studio come referente.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <input
            type="text"
            readOnly
            value={clientReferralLink}
            className="px-3 py-2 bg-white border border-[#d8cec4] rounded text-xs text-[#2b231e] font-mono select-all w-64 md:w-80"
          />
          <button
            onClick={handleCopyLink}
            className="px-3 py-2 bg-[#2b231e] text-[#f7f2ea] hover:bg-[#42362f] rounded text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
          >
            {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copiedLink ? 'Copiato!' : 'Copia Link'}</span>
          </button>

          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="px-3 py-2 bg-[#25D366] text-white hover:bg-[#20b858] rounded text-xs font-semibold flex items-center gap-1.5 transition-colors shrink-0"
          >
            <Send className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Invia WhatsApp</span>
          </a>
        </div>
      </div>

      {/* Sub Tabs */}
      <div className="border-b border-[#dfd6cb] flex items-center gap-4 text-xs font-semibold">
        <button
          onClick={() => setSelectedSubTab('orders')}
          className={`pb-3 transition-colors cursor-pointer border-b-2 ${
            selectedSubTab === 'orders'
              ? 'border-[#b88a56] text-[#2b231e]'
              : 'border-transparent text-[#8c7b6d] hover:text-[#2b231e]'
          }`}
        >
          Ordini Studio ({photographerOrders.length})
        </button>

        <button
          onClick={() => setSelectedSubTab('affiliations')}
          className={`pb-3 transition-colors cursor-pointer border-b-2 flex items-center gap-1.5 ${
            selectedSubTab === 'affiliations'
              ? 'border-[#b88a56] text-[#2b231e]'
              : 'border-transparent text-[#8c7b6d] hover:text-[#2b231e]'
          }`}
        >
          <UserCheck className="w-3.5 h-3.5 text-[#b88a56]" />
          <span>Clienti Affiliati al Tuo Studio</span>
        </button>

        <button
          onClick={() => setSelectedSubTab('pricelist')}
          className={`pb-3 transition-colors cursor-pointer border-b-2 ${
            selectedSubTab === 'pricelist'
              ? 'border-[#b88a56] text-[#2b231e]'
              : 'border-transparent text-[#8c7b6d] hover:text-[#2b231e]'
          }`}
        >
          Listino Riservato B2B Fotografi
        </button>
      </div>

      {/* Sub Tab: Orders Table */}
      {selectedSubTab === 'orders' && (
        <div className="bg-white rounded-xl border border-[#dfd6cb] shadow-xs overflow-hidden">
          {photographerOrders.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#8c7b6d] space-y-2">
              <Package className="w-8 h-8 text-[#b88a56] mx-auto opacity-70" />
              <p>Nessun ordine ancora registrato per questo studio.</p>
              <button
                onClick={onStartNewOrderForClient}
                className="mt-2 px-3.5 py-1.5 bg-[#b88a56] text-white rounded text-xs font-semibold cursor-pointer"
              >
                Crea il primo ordine per un cliente
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#f7f2ea] border-b border-[#e8dfd5] text-[#78675a] uppercase font-semibold">
                  <tr>
                    <th className="py-3 px-4">N. Ordine</th>
                    <th className="py-3 px-4">Data</th>
                    <th className="py-3 px-4">Cliente / Evento</th>
                    <th className="py-3 px-4">Prodotto / Formato</th>
                    <th className="py-3 px-4">Modalità</th>
                    <th className="py-3 px-4">Priorità / Stato</th>
                    <th className="py-3 px-4">Importo</th>
                    <th className="py-3 px-4 text-right">Azioni</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eee7de]">
                  {photographerOrders.map(order => {
                    const layoutStat = inferOrderLayoutStatus(order);
                    const canApprove = order.layoutMode === 'bottega_liber' && layoutStat === 'bozza_inviata';
                    const canMod = !['cancelled', 'completed', 'shipped'].includes(order.status) && order.modificationRequest?.status !== 'pending';
                    return (
                      <tr key={order.id} className="hover:bg-[#faf8f5]">
                        <td className="py-3 px-4 font-mono font-semibold text-[#2b231e]">
                          {order.orderNumber}
                        </td>
                        <td className="py-3 px-4 text-[#78675a]">
                          {new Date(order.createdAt).toLocaleDateString('it-IT')}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-[#2b231e]">{order.customer.nomeCliente}</div>
                          <div className="text-[11px] text-[#8c7b6d]">{order.customer.nomeEvento || order.customer.citta}</div>
                        </td>
                        <td className="py-3 px-4">
                          <span className="font-medium text-[#2b231e]">{order.album.formato}</span> · {order.album.modello}
                        </td>
                        <td className="py-3 px-4 text-[#78675a]">
                          <div>{order.layoutMode === 'ready_file' ? 'File già impaginato' : 'Impaginazione Bottega'}</div>
                          {order.layoutMode === 'bottega_liber' && (
                            <div className="text-[10px] text-[#8c5a2b] font-semibold">
                              {getLayoutStatusLabel(layoutStat)}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 space-y-1">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-semibold inline-block ${
                              order.status === 'in_production'
                                ? 'bg-blue-50 text-blue-800 border border-blue-200'
                                : order.status === 'to_layout'
                                ? 'bg-purple-50 text-purple-800 border border-purple-200'
                                : order.status === 'ready'
                                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                : 'bg-amber-50 text-amber-800 border border-amber-200'
                            }`}
                          >
                            {order.status}
                          </span>
                          <div className="text-[10px] text-[#6e5d50]">
                            Priorità: {order.priority === 'urgent' ? 'Urgente' : order.priority === 'high' ? 'Alta' : 'Normale'}
                          </div>
                          {order.modificationRequest?.status === 'pending' && (
                            <div className="text-[10px] text-amber-700 font-semibold flex items-center gap-0.5">
                              <AlertCircle className="w-3 h-3" />
                              Modifica richiesta
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 font-bold text-[#2b231e] tabular-nums">
                          €{order.totalAmount.toFixed(2)}
                        </td>
                        <td className="py-3 px-4 text-right space-x-1 whitespace-nowrap">
                          {canApprove && (
                            <button
                              type="button"
                              onClick={() => void handleApproveDraft(order)}
                              className="px-2 py-1 bg-emerald-700 hover:bg-emerald-800 text-white rounded text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              <span>Approva Bozza</span>
                            </button>
                          )}
                          {canMod && (
                            <button
                              type="button"
                              onClick={() => {
                                setModOrder(order);
                                setModMsg('');
                              }}
                              className="p-1.5 text-amber-700 hover:bg-amber-50 rounded cursor-pointer"
                              title="Richiedi modifica"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                          )}
                          <button
                            onClick={() => generateAndDownloadOrderPdf(order)}
                            className="p-1.5 text-[#b88a56] hover:text-[#8c5a2b] hover:bg-[#f5efe7] rounded transition-colors cursor-pointer"
                            title="Scarica PDF Ordine"
                          >
                            <Download className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Sub Tab: Affiliated Clients */}
      {selectedSubTab === 'affiliations' && (
        <div className="bg-white rounded-xl border border-[#dfd6cb] shadow-xs overflow-hidden space-y-4">
          <div className="p-5 border-b border-[#e8dfd5] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="font-serif text-lg font-bold text-[#2b231e]">
                Clienti Privati Registrati con il Tuo Codice ({currentPhotographer.referralCode})
              </h3>
              <p className="text-xs text-[#78675a]">
                Su ogni loro ordine maturi la provvigione del {currentPhotographer.provvigionePercentuale}%.
              </p>
            </div>
            <div className="text-xs font-semibold px-3 py-1.5 bg-[#fbf6ee] text-[#945f2e] rounded border border-[#e8dac9]">
              Provvigione Referente: {currentPhotographer.provvigionePercentuale}%
            </div>
          </div>

          {getAffiliatedClientsForPhotographer(currentPhotographer.referralCode).length === 0 ? (
            <div className="p-8 text-center text-xs text-[#8c7b6d] space-y-2">
              <UserCheck className="w-8 h-8 text-[#b88a56] mx-auto opacity-70" />
              <p>Nessun cliente privato ancora registrato con il codice {currentPhotographer.referralCode}.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#f7f2ea] border-b border-[#e8dfd5] text-[#78675a] uppercase font-semibold">
                  <tr>
                    <th className="py-3 px-4">Cliente</th>
                    <th className="py-3 px-4">Email &amp; Telefono</th>
                    <th className="py-3 px-4">Data Registrazione</th>
                    <th className="py-3 px-4">Listino Assegnato</th>
                    <th className="py-3 px-4">Ordini Effettuati</th>
                    <th className="py-3 px-4 text-right">Provvigioni Generate</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eee7de]">
                  {getAffiliatedClientsForPhotographer(currentPhotographer.referralCode).map(client => {
                    const clientOrders = allOrders.filter(o => o.customer.email.toLowerCase() === client.email.toLowerCase());
                    const clientSpent = clientOrders.reduce((sum, o) => sum + o.totalAmount, 0);
                    const clientComm = (clientSpent * (currentPhotographer.provvigionePercentuale || 15)) / 100;

                    return (
                      <tr key={client.id} className="hover:bg-[#faf8f5]">
                        <td className="py-3.5 px-4 font-bold text-[#2b231e]">{client.name}</td>
                        <td className="py-3.5 px-4 text-[#78675a]">
                          <div>{client.email}</div>
                          <div className="text-[11px]">{client.phone || '-'}</div>
                        </td>
                        <td className="py-3.5 px-4 text-[#78675a]">
                          {new Date(client.createdAt).toLocaleDateString('it-IT')}
                        </td>
                        <td className="py-3.5 px-4">
                          <span className="bg-emerald-50 text-emerald-800 border border-emerald-200 px-2 py-0.5 rounded text-[10px] font-semibold">
                            Listino Affiliato
                          </span>
                        </td>
                        <td className="py-3.5 px-4 font-semibold text-[#2b231e]">
                          {clientOrders.length} ordini (€{clientSpent.toFixed(2)})
                        </td>
                        <td className="py-3.5 px-4 text-right font-bold text-emerald-700 tabular-nums">
                          €{clientComm.toFixed(2)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Sub Tab: Reserved Price List */}
      {selectedSubTab === 'pricelist' && (
        <div className="bg-white rounded-xl border border-[#dfd6cb] p-6 shadow-xs space-y-6">
          <div className="border-b border-[#e8dfd5] pb-3">
            <h3 className="font-serif text-lg font-bold text-[#2b231e]">
              Listino B2B Riservato al Tuo Studio ({currentPhotographer.scontoPercentuale}% di sconto)
            </h3>
            <p className="text-xs text-[#78675a]">Prezzi netti riservati per ordini effettuati direttamente dal fotografo.</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[#945f2e] mb-3">
                Formati Album Principale
              </h4>
              <div className="border border-[#e8dfd5] rounded-lg overflow-hidden text-xs">
                <table className="w-full text-left">
                  <thead className="bg-[#f7f2ea] text-[#78675a]">
                    <tr>
                      <th className="p-2.5">Formato</th>
                      <th className="p-2.5">Prezzo Pubblico</th>
                      <th className="p-2.5 font-bold text-[#2b231e]">Prezzo Riservato B2B</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#eee7de]">
                    {dynamicCatalog.formats
                      .filter(f => f.active !== false)
                      .map(f => {
                        const override = assignedPriceList?.productOverrides?.[`format:${f.id}`];
                        const netPrice =
                          override !== undefined
                            ? override
                            : currentPhotographer.scontoPercentuale !== undefined
                            ? Math.round(f.basePrice * (1 - currentPhotographer.scontoPercentuale / 100) * 100) / 100
                            : f.photographerPrice;
                        return (
                          <tr key={f.id} className="hover:bg-[#fbf9f6]">
                            <td className="p-2.5 font-medium">{f.label}</td>
                            <td className="p-2.5 text-[#8c7b6d] line-through">€{f.basePrice.toFixed(2)}</td>
                            <td className="p-2.5 font-bold text-emerald-700">€{netPrice.toFixed(2)}</td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
            </div>

            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[#945f2e] mb-3">
                Stampe Foto Singole (a copia)
              </h4>
              <div className="border border-[#e8dfd5] rounded-lg overflow-hidden text-xs">
                <table className="w-full text-left">
                  <thead className="bg-[#f7f2ea] text-[#78675a]">
                    <tr>
                      <th className="p-2.5">Formato Stampa</th>
                      <th className="p-2.5">Prezzo Pubblico</th>
                      <th className="p-2.5 font-bold text-[#2b231e]">Prezzo Riservato B2B</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#eee7de]">
                    {dynamicCatalog.singlePhotoFormats
                      .filter(s => s.active !== false)
                      .map(s => {
                        const override = assignedPriceList?.productOverrides?.[`single:${s.id}`];
                        const netPrice = override !== undefined ? override : s.photographerPrice;
                        return (
                          <tr key={s.id} className="hover:bg-[#fbf9f6]">
                            <td className="p-2.5 font-medium">{s.label}</td>
                            <td className="p-2.5 text-[#8c7b6d] line-through">€{s.unitPrice.toFixed(2)}</td>
                            <td className="p-2.5 font-bold text-emerald-700">€{netPrice.toFixed(2)}</td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {modOrder && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-[#dfd6cb] max-w-md w-full p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-[#eee7de] pb-2">
              <h3 className="font-serif text-base font-bold text-[#2b231e]">
                Richiedi modifica · {modOrder.orderNumber}
              </h3>
              <button type="button" onClick={() => setModOrder(null)} className="cursor-pointer">
                <X className="w-4 h-4 text-[#78675a]" />
              </button>
            </div>
            <form onSubmit={handleSubmitMod} className="space-y-3">
              <textarea
                rows={4}
                required
                value={modMsg}
                onChange={e => setModMsg(e.target.value)}
                placeholder="Descrivi la modifica richiesta per questo ordine..."
                className="w-full px-3 py-2 bg-[#fbf9f6] border border-[#d8cec4] rounded text-xs"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModOrder(null)}
                  className="px-3 py-1.5 border border-[#d8cec4] rounded text-xs font-semibold cursor-pointer"
                >
                  Annulla
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-amber-700 text-white rounded text-xs font-semibold cursor-pointer"
                >
                  Invia Richiesta
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
