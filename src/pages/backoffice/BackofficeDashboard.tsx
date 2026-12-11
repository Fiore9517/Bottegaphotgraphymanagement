import React, { useState, useEffect } from 'react';
import {
  Package,
  Users,
  Camera,
  Layers,
  Search,
  Download,
  FileText,
  Plus,
  Send,
  Sparkles,
  DollarSign,
  HardDrive,
  Settings,
  UserCheck,
  CheckCircle2,
  AlertTriangle,
  Unlock,
  Mail,
  Zap,
  RefreshCw,
  X
} from 'lucide-react';
import {
  OrderRecord,
  OrderStatus,
  OrderPriority,
  LayoutWorkStatus,
  PhotographerProfile,
  UserRole,
  UserAccount
} from '../../types';
import {
  getStoredOrders,
  hydrateOrdersFromServer,
  saveOrders,
  getStoredPhotographers,
  updateOrderStatus,
  bulkUpdateOrderStatus,
  updateOrderProductionDetails,
  addOrderInternalNote,
  getAllClients,
  sanitizeOrderForProduction,
  getLayoutStatusLabel,
  inferOrderLayoutStatus
} from '../../lib/store';
import {
  fetchMyOrdersFromServer,
  updateProductionOrderOnServer,
  bulkUpdateProductionStatusOnServer,
  adminConfirmPaymentOnServer,
  adminReleaseProductionOnServer,
  adminUpdatePriorityOnServer,
  adminResolveModificationOnServer,
  adminSendOrderNotificationOnServer,
  downloadAdminOrdersCsvFromServer,
  downloadUploadedFileFromServer
} from '../../lib/apiClient';
import { generateAndDownloadOrderPdf } from '../../lib/pdfGenerator';
import { AdminProductsTab } from '../../components/admin/AdminProductsTab';
import { AdminPricingTab } from '../../components/admin/AdminPricingTab';
import { AdminPriceListsTab } from '../../components/admin/AdminPriceListsTab';
import { AdminPhotographersTab } from '../../components/admin/AdminPhotographersTab';
import { AdminClientsTab } from '../../components/admin/AdminClientsTab';
import { AdminMarketingTab } from '../../components/admin/AdminMarketingTab';
import { AdminFilesTab } from '../../components/admin/AdminFilesTab';
import { AdminSettingsTab } from '../../components/admin/AdminSettingsTab';
import { AdminApprovalsTab } from '../../components/admin/AdminApprovalsTab';
import { AdminProductionQueueTab } from '../../components/admin/AdminProductionQueueTab';

export type BackofficeTab =
  | 'orders'
  | 'approvals'
  | 'production_queue'
  | 'products'
  | 'pricing'
  | 'pricelists'
  | 'photographers'
  | 'clients'
  | 'files'
  | 'marketing'
  | 'settings';

interface BackofficeDashboardProps {
  currentRole: UserRole;
  hydrationTick?: number;
  onNavigateToConfigurator: () => void;
}

export const BackofficeDashboard: React.FC<BackofficeDashboardProps> = ({
  currentRole,
  hydrationTick,
  onNavigateToConfigurator
}) => {
  const isProductionOperator = currentRole === 'production_operator';
  const [activeTab, setActiveTab] = useState<BackofficeTab>(
    isProductionOperator ? 'production_queue' : 'orders'
  );
  const [orders, setOrders] = useState<OrderRecord[]>(() =>
    isProductionOperator
      ? getStoredOrders()
          .filter(o => o.approvedForProduction === true && (o.paymentStatus === 'paid' || o.paymentStatus === 'deferred_approved'))
          .map(sanitizeOrderForProduction)
      : getStoredOrders()
  );
  const [photographers, setPhotographers] = useState<PhotographerProfile[]>(getStoredPhotographers());
  const [registeredClients, setRegisteredClients] = useState<UserAccount[]>(getAllClients());

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [layoutFilter, setLayoutFilter] = useState<string>('all');

  const [selectedOrder, setSelectedOrder] = useState<OrderRecord | null>(null);
  const [newNoteText, setNewNoteText] = useState('');
  const [adminToast, setAdminToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const showToast = (type: 'ok' | 'err', text: string) => {
    setAdminToast({ type, text });
    setTimeout(() => setAdminToast(null), 4000);
  };

  useEffect(() => {
    if (isProductionOperator && activeTab !== 'production_queue' && activeTab !== 'files') {
      setActiveTab('production_queue');
    }
  }, [isProductionOperator, activeTab]);

  const syncOrdersFromServer = async () => {
    const serverOrders = await fetchMyOrdersFromServer();
    if (serverOrders) {
      hydrateOrdersFromServer(serverOrders);
      if (isProductionOperator) {
        setOrders(serverOrders.map(sanitizeOrderForProduction));
      } else {
        setOrders(serverOrders);
        if (selectedOrder) {
          const updatedSel = serverOrders.find(o => o.id === selectedOrder.id);
          if (updatedSel) setSelectedOrder(updatedSel);
        }
      }
    }
  };

  useEffect(() => {
    void syncOrdersFromServer();
  }, [isProductionOperator]);

  const refreshData = () => {
    const latest = getStoredOrders();
    setOrders(
      isProductionOperator
        ? latest
            .filter(o => o.approvedForProduction === true && (o.paymentStatus === 'paid' || o.paymentStatus === 'deferred_approved'))
            .map(sanitizeOrderForProduction)
        : latest
    );
    if (!isProductionOperator) {
      setPhotographers(getStoredPhotographers());
      setRegisteredClients(getAllClients());
    }
  };

  useEffect(() => {
    refreshData();
  }, [hydrationTick, isProductionOperator]);

  const applyUpdatedOrder = (updated: OrderRecord) => {
    const clean = isProductionOperator ? sanitizeOrderForProduction(updated) : updated;
    setOrders(prev => prev.map(o => (o.id === clean.id ? clean : o)));
    if (!isProductionOperator) {
      const localAll = getStoredOrders();
      saveOrders(localAll.map(o => (o.id === clean.id ? clean : o)));
    }
    if (selectedOrder && selectedOrder.id === clean.id) {
      setSelectedOrder(clean);
    }
  };

  const visibleOrders = isProductionOperator
    ? orders
        .filter(o => o.approvedForProduction === true && (o.paymentStatus === 'paid' || o.paymentStatus === 'deferred_approved'))
        .map(sanitizeOrderForProduction)
    : orders;

  const filteredOrders = visibleOrders.filter(order => {
    const q = searchTerm.toLowerCase();
    const matchesSearch =
      order.orderNumber.toLowerCase().includes(q) ||
      order.customer.nomeCliente.toLowerCase().includes(q) ||
      order.customer.email.toLowerCase().includes(q) ||
      (order.referralCode && order.referralCode.toLowerCase().includes(q));

    const matchesStatus = statusFilter === 'all' || order.status === statusFilter;
    const matchesLayout = layoutFilter === 'all' || order.layoutMode === layoutFilter;
    return matchesSearch && matchesStatus && matchesLayout;
  });

  const totalRevenue = isProductionOperator ? 0 : visibleOrders.reduce((sum, o) => sum + o.totalAmount, 0);
  const ordersInProduction = visibleOrders.filter(o => o.status === 'in_production').length;
  const ordersToLayout = visibleOrders.filter(o => o.status === 'to_layout' || o.status === 'in_layout').length;
  const ordersReadyToShip = visibleOrders.filter(o => o.status === 'ready').length;
  const pendingPhotographers = isProductionOperator ? 0 : photographers.filter(p => p.statoApprovazione === 'pending').length;
  const pendingClients = isProductionOperator ? 0 : registeredClients.filter(u => u.approvalStatus === 'pending').length;
  const totalPendingApprovals = pendingPhotographers + pendingClients;

  const handleStatusChange = async (orderId: string, newStatus: OrderStatus) => {
    const targetOrder = orders.find(o => o.id === orderId);
    if (isProductionOperator && targetOrder?.modificationRequest?.status === 'pending') {
      showToast('err', 'Ordine bloccato per richiesta modifica cliente. Attendi la risoluzione dell’admin.');
      return;
    }
    const serverUpdated = await updateProductionOrderOnServer(orderId, { status: newStatus });
    if (serverUpdated) {
      applyUpdatedOrder(serverUpdated);
      return;
    }
    const updated = updateOrderStatus(orderId, newStatus);
    if (updated) {
      refreshData();
      if (selectedOrder && selectedOrder.id === orderId) {
        setSelectedOrder(isProductionOperator ? sanitizeOrderForProduction(updated) : updated);
      }
    }
  };

  const handleBulkStatusChange = async (orderIds: string[], newStatus: OrderStatus) => {
    const serverList = await bulkUpdateProductionStatusOnServer(orderIds, newStatus);
    if (serverList) {
      await syncOrdersFromServer();
      return;
    }
    bulkUpdateOrderStatus(orderIds, newStatus);
    refreshData();
  };

  const handleUpdateProductionDetails = async (
    orderId: string,
    updates: {
      layoutStatus?: LayoutWorkStatus;
      dropboxUrl?: string;
      priority?: OrderPriority;
    }
  ) => {
    const serverUpdated = await updateProductionOrderOnServer(orderId, updates);
    if (serverUpdated) {
      applyUpdatedOrder(serverUpdated);
      return;
    }
    const updated = updateOrderProductionDetails(orderId, updates);
    if (updated) {
      refreshData();
      if (selectedOrder && selectedOrder.id === orderId) {
        setSelectedOrder(isProductionOperator ? sanitizeOrderForProduction(updated) : updated);
      }
    }
  };

  const handleAddInternalNoteDirect = async (orderId: string, noteText: string) => {
    const serverUpdated = await updateProductionOrderOnServer(orderId, { noteInterneText: noteText });
    if (serverUpdated) {
      applyUpdatedOrder(serverUpdated);
      return;
    }
    const updated = addOrderInternalNote(orderId, noteText);
    if (updated) {
      refreshData();
      if (selectedOrder && selectedOrder.id === orderId) {
        setSelectedOrder(isProductionOperator ? sanitizeOrderForProduction(updated) : updated);
      }
    }
  };

  const handleAddNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrder || !newNoteText.trim()) return;
    void handleAddInternalNoteDirect(selectedOrder.id, newNoteText.trim());
    setNewNoteText('');
  };

  const handleConfirmPayment = async (order: OrderRecord, status: 'paid' | 'deferred_approved') => {
    const res = await adminConfirmPaymentOnServer(order.id, status);
    if (res) {
      applyUpdatedOrder(res);
      showToast('ok', `Pagamento aggiornato per ${order.orderNumber}.`);
    }
  };

  const handleReleaseToProduction = async (order: OrderRecord) => {
    const res = await adminReleaseProductionOnServer(order.id);
    if (res.ok && res.order) {
      applyUpdatedOrder(res.order);
      showToast('ok', `Ordine ${order.orderNumber} sbloccato e inviato in coda produzione.`);
    } else if (res.error) {
      showToast('err', res.error);
    }
  };

  const handleAdminPriorityChange = async (order: OrderRecord, priority: OrderPriority) => {
    const res = await adminUpdatePriorityOnServer(order.id, priority);
    if (res) {
      applyUpdatedOrder(res);
      showToast('ok', `Priorità aggiornata a ${priority} per ${order.orderNumber}.`);
    }
  };

  const handleResolveModification = async (order: OrderRecord) => {
    const res = await adminResolveModificationOnServer(order.id);
    if (res) {
      applyUpdatedOrder(res);
      showToast('ok', `Richiesta modifica risolta per ${order.orderNumber}. Coda produzione sbloccata.`);
    }
  };

  const handleSendNotification = async (
    order: OrderRecord,
    templateKey: 'order_confirmation' | 'draft_ready' | 'order_shipped'
  ) => {
    const res = await adminSendOrderNotificationOnServer(order.id, templateKey);
    if (res.ok && res.order) {
      applyUpdatedOrder(res.order);
      showToast('ok', `Notifica email (${templateKey}) elaborata per ${order.orderNumber}.`);
    } else if (res.error) {
      showToast('err', res.error);
    }
  };

  const handleExportCsv = async () => {
    const downloaded = await downloadAdminOrdersCsvFromServer();
    if (downloaded) return;

    const headers = [
      'Numero Ordine',
      'Data',
      'Priorita',
      'Cliente',
      'Email',
      'Telefono',
      'Indirizzo',
      'CAP',
      'Citta',
      'Provincia',
      'Evento',
      'Data Evento',
      'Formato',
      'Modello',
      'Carta',
      'Impaginazione',
      'Referral',
      'Pagamento',
      'Sblocco Produzione',
      'Totale',
      'Stato'
    ];
    const rows = filteredOrders.map(o => [
      o.orderNumber,
      new Date(o.createdAt).toLocaleDateString('it-IT'),
      o.priority,
      `"${o.customer.nomeCliente}"`,
      o.customer.email,
      o.customer.telefono,
      `"${o.customer.indirizzo}"`,
      o.customer.cap,
      o.customer.citta,
      o.customer.provincia,
      `"${o.customer.nomeEvento || ''}"`,
      o.customer.dataEvento || '',
      o.album.formato,
      o.album.modello,
      o.album.tipologiaCarta,
      o.layoutMode,
      o.referralCode || '-',
      o.paymentStatus,
      o.approvedForProduction ? 'SI' : 'NO',
      o.totalAmount.toFixed(2),
      o.status
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `BottegaLiber-Ordini-${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="max-w-7xl mx-auto py-8 px-4 sm:px-6 lg:px-8 space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#dfd6cb] pb-6">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-serif text-3xl font-bold text-[#2b231e]">
              {isProductionOperator ? 'Laboratorio Produzione Bottega Liber' : 'Backoffice Gestionale Bottega Liber'}
            </h1>
            <span className="text-xs bg-[#2b231e] text-[#f7f2ea] px-2.5 py-0.5 rounded font-mono">
              {isProductionOperator ? 'Reparto Legatoria' : 'Amministrazione'}
            </span>
          </div>
          <p className="text-xs sm:text-sm text-[#78675a] mt-1">
            {isProductionOperator
              ? 'Coda lavorazione tecnica: sono mostrati esclusivamente gli ordini pagati e sbloccati da Bottega Liber.'
              : 'Centro unificato: sblocco produzione, pagamenti, approvazioni listini, priorità, email automatiche e backup.'}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => void syncOrdersFromServer()}
            className="px-3 py-2 bg-white border border-[#d8cec4] hover:bg-[#fbf9f6] text-[#2b231e] rounded text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5 text-[#8c5a2b]" />
            <span>Aggiorna</span>
          </button>

          {!isProductionOperator && (
            <>
              <button
                onClick={() => void handleExportCsv()}
                className="px-3.5 py-2 bg-white border border-[#d8cec4] hover:bg-[#fbf9f6] text-[#2b231e] rounded text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4 text-[#8c5a2b]" />
                <span>Esporta CSV</span>
              </button>

              <button
                onClick={onNavigateToConfigurator}
                className="px-4 py-2 bg-[#b88a56] hover:bg-[#a67a47] text-white rounded text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
              >
                <Plus className="w-4 h-4" />
                <span>Nuovo Ordine Manuale</span>
              </button>
            </>
          )}
        </div>
      </div>

      {adminToast && (
        <div
          className={`p-3.5 rounded-lg border text-xs font-semibold flex items-center justify-between ${
            adminToast.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <span>{adminToast.text}</span>
          <button type="button" onClick={() => setAdminToast(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* KPI Overview Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-xl border border-[#dfd6cb]">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#8c7b6d] block mb-1">
            {isProductionOperator ? 'Ordini Sbloccati in Coda' : 'Ordini Registrati'}
          </span>
          <div className="font-serif text-2xl font-bold text-[#2b231e] tabular-nums">{visibleOrders.length}</div>
          <span className="text-[11px] text-[#78675a] mt-1 block">
            {isProductionOperator
              ? 'Commesse pagate e rilasciate al reparto'
              : `Fatturato complessivo: €${totalRevenue.toFixed(2)}`}
          </span>
        </div>

        <div className="bg-white p-5 rounded-xl border border-[#dfd6cb]">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#945f2e] block mb-1">
            Da Impaginare (Bottega)
          </span>
          <div className="font-serif text-2xl font-bold text-[#b88a56] tabular-nums">{ordersToLayout}</div>
          <span className="text-[11px] text-[#78675a] mt-1 block">Richieste di layout artigianale</span>
        </div>

        <div className="bg-white p-5 rounded-xl border border-[#dfd6cb]">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-blue-700 block mb-1">
            In Produzione / Stampa
          </span>
          <div className="font-serif text-2xl font-bold text-blue-900 tabular-nums">{ordersInProduction}</div>
          <span className="text-[11px] text-[#78675a] mt-1 block">Lavorazione nei reparti di legatoria</span>
        </div>

        {isProductionOperator ? (
          <div className="bg-white p-5 rounded-xl border border-[#dfd6cb]">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700 block mb-1">
              Pronti per Spedizione
            </span>
            <div className="font-serif text-2xl font-bold text-emerald-800 tabular-nums">{ordersReadyToShip}</div>
            <span className="text-[11px] text-[#78675a] mt-1 block">Completati con indirizzo attivo</span>
          </div>
        ) : (
          <div
            onClick={() => setActiveTab('approvals')}
            className="bg-white p-5 rounded-xl border border-[#dfd6cb] hover:border-[#b88a56] cursor-pointer transition-colors"
          >
            <span className="text-[11px] font-semibold uppercase tracking-wider text-amber-800 block mb-1">
              Approvazioni in Attesa
            </span>
            <div className="font-serif text-2xl font-bold text-amber-900 tabular-nums flex items-center gap-2">
              <span>{totalPendingApprovals}</span>
              {totalPendingApprovals > 0 && (
                <span className="text-[10px] font-sans font-bold bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full border border-amber-300">
                  Azione richiesta
                </span>
              )}
            </div>
            <span className="text-[11px] text-[#78675a] mt-1 block">
              {pendingClients} clienti · {pendingPhotographers} fotografi
            </span>
          </div>
        )}
      </div>

      {/* Tabs */}
      <div className="border-b border-[#dfd6cb] flex items-center gap-1 overflow-x-auto pb-px text-xs font-semibold scrollbar-none">
        {!isProductionOperator && (
          <>
            <button
              onClick={() => setActiveTab('orders')}
              className={`py-3 px-3 transition-colors cursor-pointer border-b-2 whitespace-nowrap flex items-center gap-1.5 ${
                activeTab === 'orders' ? 'border-[#b88a56] text-[#2b231e]' : 'border-transparent text-[#8c7b6d] hover:text-[#2b231e]'
              }`}
            >
              <Package className="w-3.5 h-3.5 text-[#b88a56]" />
              <span>Ordini ({visibleOrders.length})</span>
            </button>

            <button
              onClick={() => setActiveTab('approvals')}
              className={`py-3 px-3 transition-colors cursor-pointer border-b-2 whitespace-nowrap flex items-center gap-1.5 ${
                activeTab === 'approvals' ? 'border-[#b88a56] text-[#2b231e]' : 'border-transparent text-[#8c7b6d] hover:text-[#2b231e]'
              }`}
            >
              <UserCheck className="w-3.5 h-3.5 text-[#b88a56]" />
              <span>Approvazioni &amp; Listini</span>
              {totalPendingApprovals > 0 && (
                <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-amber-500 text-white animate-pulse">
                  {totalPendingApprovals}
                </span>
              )}
            </button>
          </>
        )}

        <button
          onClick={() => setActiveTab('production_queue')}
          className={`py-3 px-3 transition-colors cursor-pointer border-b-2 whitespace-nowrap flex items-center gap-1.5 ${
            activeTab === 'production_queue' ? 'border-[#b88a56] text-[#2b231e]' : 'border-transparent text-[#8c7b6d] hover:text-[#2b231e]'
          }`}
        >
          <Layers className="w-3.5 h-3.5 text-[#b88a56]" />
          <span>Coda Lavorazione</span>
        </button>

        {!isProductionOperator && (
          <>
            <button
              onClick={() => setActiveTab('products')}
              className={`py-3 px-3 transition-colors cursor-pointer border-b-2 whitespace-nowrap flex items-center gap-1.5 ${
                activeTab === 'products' ? 'border-[#b88a56] text-[#2b231e]' : 'border-transparent text-[#8c7b6d] hover:text-[#2b231e]'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 text-[#b88a56]" />
              <span>Prodotti &amp; Varianti</span>
            </button>

            <button
              onClick={() => setActiveTab('pricing')}
              className={`py-3 px-3 transition-colors cursor-pointer border-b-2 whitespace-nowrap flex items-center gap-1.5 ${
                activeTab === 'pricing' ? 'border-[#b88a56] text-[#2b231e]' : 'border-transparent text-[#8c7b6d] hover:text-[#2b231e]'
              }`}
            >
              <DollarSign className="w-3.5 h-3.5 text-[#b88a56]" />
              <span>Regole Prezzi</span>
            </button>

            <button
              onClick={() => setActiveTab('pricelists')}
              className={`py-3 px-3 transition-colors cursor-pointer border-b-2 whitespace-nowrap flex items-center gap-1.5 ${
                activeTab === 'pricelists' ? 'border-[#b88a56] text-[#2b231e]' : 'border-transparent text-[#8c7b6d] hover:text-[#2b231e]'
              }`}
            >
              <FileText className="w-3.5 h-3.5 text-[#b88a56]" />
              <span>Listini &amp; Margini</span>
            </button>

            <button
              onClick={() => setActiveTab('photographers')}
              className={`py-3 px-3 transition-colors cursor-pointer border-b-2 whitespace-nowrap flex items-center gap-1.5 ${
                activeTab === 'photographers' ? 'border-[#b88a56] text-[#2b231e]' : 'border-transparent text-[#8c7b6d] hover:text-[#2b231e]'
              }`}
            >
              <Camera className="w-3.5 h-3.5 text-[#b88a56]" />
              <span>Fotografi ({photographers.length})</span>
            </button>

            <button
              onClick={() => setActiveTab('clients')}
              className={`py-3 px-3 transition-colors cursor-pointer border-b-2 whitespace-nowrap flex items-center gap-1.5 ${
                activeTab === 'clients' ? 'border-[#b88a56] text-[#2b231e]' : 'border-transparent text-[#8c7b6d] hover:text-[#2b231e]'
              }`}
            >
              <Users className="w-3.5 h-3.5 text-[#b88a56]" />
              <span>Clienti ({registeredClients.length})</span>
            </button>
          </>
        )}

        <button
          onClick={() => setActiveTab('files')}
          className={`py-3 px-3 transition-colors cursor-pointer border-b-2 whitespace-nowrap flex items-center gap-1.5 ${
            activeTab === 'files' ? 'border-[#b88a56] text-[#2b231e]' : 'border-transparent text-[#8c7b6d] hover:text-[#2b231e]'
          }`}
        >
          <HardDrive className="w-3.5 h-3.5 text-[#b88a56]" />
          <span>File &amp; Qualità</span>
        </button>

        {!isProductionOperator && (
          <>
            <button
              onClick={() => setActiveTab('marketing')}
              className={`py-3 px-3 transition-colors cursor-pointer border-b-2 whitespace-nowrap flex items-center gap-1.5 ${
                activeTab === 'marketing' ? 'border-[#b88a56] text-[#2b231e]' : 'border-transparent text-[#8c7b6d] hover:text-[#2b231e]'
              }`}
            >
              <Send className="w-3.5 h-3.5 text-[#b88a56]" />
              <span>Marketing &amp; Coupon</span>
            </button>

            <button
              onClick={() => setActiveTab('settings')}
              className={`py-3 px-3 transition-colors cursor-pointer border-b-2 whitespace-nowrap flex items-center gap-1.5 ${
                activeTab === 'settings' ? 'border-[#b88a56] text-[#2b231e]' : 'border-transparent text-[#8c7b6d] hover:text-[#2b231e]'
              }`}
            >
              <Settings className="w-3.5 h-3.5 text-[#b88a56]" />
              <span>Impostazioni, Email &amp; Backup</span>
            </button>
          </>
        )}
      </div>

      {/* Tab: Orders List (Admin Only) */}
      {!isProductionOperator && activeTab === 'orders' && (
        <div className="space-y-4">
          <div className="bg-white p-4 rounded-xl border border-[#dfd6cb] flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 text-xs">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#8c7b6d] absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                placeholder="Cerca per n. ordine, cliente, email, referral..."
                className="w-full pl-9 pr-3 py-2 bg-[#fbf9f6] border border-[#d8cec4] rounded text-xs text-[#2b231e] focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-2">
              <select
                value={statusFilter}
                onChange={e => setStatusFilter(e.target.value)}
                className="px-3 py-2 bg-[#fbf9f6] border border-[#d8cec4] rounded text-xs text-[#2b231e]"
              >
                <option value="all">Tutti gli stati</option>
                <option value="draft">Bozza</option>
                <option value="awaiting_payment">In attesa pagamento</option>
                <option value="to_layout">Da Impaginare</option>
                <option value="in_production">In Produzione</option>
                <option value="ready">Pronto per spedizione</option>
                <option value="shipped">Spedito</option>
                <option value="completed">Completato</option>
              </select>

              <select
                value={layoutFilter}
                onChange={e => setLayoutFilter(e.target.value)}
                className="px-3 py-2 bg-[#fbf9f6] border border-[#d8cec4] rounded text-xs text-[#2b231e]"
              >
                <option value="all">Tutte le modalità impaginazione</option>
                <option value="ready_file">File già impaginato</option>
                <option value="bottega_liber">Impaginazione Bottega Liber</option>
              </select>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-[#dfd6cb] shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#f7f2ea] border-b border-[#e8dfd5] text-[#78675a] uppercase font-semibold">
                  <tr>
                    <th className="py-3 px-4">N. Ordine / Priorità</th>
                    <th className="py-3 px-4">Data</th>
                    <th className="py-3 px-4">Cliente / Evento</th>
                    <th className="py-3 px-4">Album &amp; Impaginazione</th>
                    <th className="py-3 px-4">Pagamento &amp; Sblocco</th>
                    <th className="py-3 px-4">Stato</th>
                    <th className="py-3 px-4">Totale</th>
                    <th className="py-3 px-4 text-right">Azioni</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eee7de]">
                  {filteredOrders.map(order => (
                    <tr
                      key={order.id}
                      onClick={() => setSelectedOrder(order)}
                      className="hover:bg-[#faf8f5] cursor-pointer"
                    >
                      <td className="py-3.5 px-4 font-mono font-semibold text-[#2b231e]">
                        <div>{order.orderNumber}</div>
                        <div className="flex flex-wrap gap-1 mt-1">
                          <span
                            className={`text-[9px] font-sans font-bold uppercase px-1.5 py-0.5 rounded ${
                              order.priority === 'urgent'
                                ? 'bg-rose-100 text-rose-800'
                                : order.priority === 'high'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-stone-100 text-stone-700'
                            }`}
                          >
                            {order.priority === 'urgent' ? 'Urgente' : order.priority === 'high' ? 'Alta' : 'Normale'}
                          </span>
                          {order.modificationRequest?.status === 'pending' && (
                            <span className="text-[9px] font-sans font-bold uppercase px-1.5 py-0.5 rounded bg-rose-600 text-white">
                              Modifica richiesta
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-[#78675a]">
                        <div>{new Date(order.createdAt).toLocaleDateString('it-IT')}</div>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-[#2b231e]">{order.customer.nomeCliente}</div>
                        <div className="text-[11px] text-[#8c7b6d]">
                          {order.customer.nomeEvento || order.customer.citta}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-medium text-[#2b231e]">
                          {order.album.formato} · {order.album.modello}
                        </div>
                        <div className="text-[10px] text-[#78675a]">
                          {order.layoutMode === 'bottega_liber'
                            ? `Bottega Liber (${getLayoutStatusLabel(inferOrderLayoutStatus(order))})`
                            : 'File già impaginato'}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 space-y-1">
                        <div className="flex items-center gap-1">
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                              order.paymentStatus === 'paid' || order.paymentStatus === 'deferred_approved'
                                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                : 'bg-amber-50 text-amber-800 border border-amber-200'
                            }`}
                          >
                            {order.paymentStatus === 'paid'
                              ? 'Pagato'
                              : order.paymentStatus === 'deferred_approved'
                              ? 'Differito 30gg'
                              : 'Da confermare'}
                          </span>
                        </div>
                        <div>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                              order.approvedForProduction
                                ? 'bg-blue-50 text-blue-800 border border-blue-200'
                                : 'bg-stone-100 text-stone-700 border border-stone-300'
                            }`}
                          >
                            {order.approvedForProduction ? 'Sbloccato Prod.' : 'Bloccato (Admin)'}
                          </span>
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <select
                          value={order.status}
                          onClick={e => e.stopPropagation()}
                          onChange={e => void handleStatusChange(order.id, e.target.value as OrderStatus)}
                          className="text-[11px] font-semibold px-2 py-1 rounded border bg-[#fbf9f6] border-[#d8cec4]"
                        >
                          <option value="draft">Bozza</option>
                          <option value="awaiting_payment">In attesa pagamento</option>
                          <option value="to_layout">Da Impaginare</option>
                          <option value="in_production">In Produzione</option>
                          <option value="ready">Pronto per spedizione</option>
                          <option value="shipped">Spedito</option>
                          <option value="completed">Completato</option>
                          <option value="cancelled">Annullato</option>
                        </select>
                      </td>
                      <td className="py-3.5 px-4 font-bold text-[#2b231e] tabular-nums">
                        €{order.totalAmount.toFixed(2)}
                      </td>
                      <td className="py-3.5 px-4 text-right space-x-1 whitespace-nowrap">
                        {!order.approvedForProduction && (
                          <button
                            type="button"
                            onClick={e => {
                              e.stopPropagation();
                              const isPaid = order.paymentStatus === 'paid' || order.paymentStatus === 'deferred_approved';
                              if (!isPaid) {
                                const nextPayStatus = order.paymentMethod === 'deferred_photographer' ? 'deferred_approved' : 'paid';
                                void handleConfirmPayment(order, nextPayStatus).then(() => handleReleaseToProduction(order));
                              } else {
                                void handleReleaseToProduction(order);
                              }
                            }}
                            className="px-2 py-1 bg-emerald-700 hover:bg-emerald-800 text-white rounded text-[10px] font-semibold cursor-pointer inline-flex items-center gap-1"
                            title="Conferma pagamento e sblocca per coda produzione"
                          >
                            <Unlock className="w-3 h-3" />
                            <span>Sblocca</span>
                          </button>
                        )}
                        <button
                          onClick={e => {
                            e.stopPropagation();
                            generateAndDownloadOrderPdf(order);
                          }}
                          className="p-1.5 text-[#b88a56] hover:bg-[#f5efe7] rounded transition-colors cursor-pointer"
                          title="Scarica PDF Riepilogo"
                        >
                          <Download className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'production_queue' && (
        <AdminProductionQueueTab
          orders={visibleOrders}
          currentRole={currentRole}
          onStatusChange={handleStatusChange}
          onBulkStatusChange={handleBulkStatusChange}
          onUpdateProductionDetails={handleUpdateProductionDetails}
          onAddInternalNote={handleAddInternalNoteDirect}
        />
      )}

      {!isProductionOperator && activeTab === 'approvals' && <AdminApprovalsTab key={`approvals-${hydrationTick ?? 0}`} onDataChanged={refreshData} />}
      {!isProductionOperator && activeTab === 'products' && <AdminProductsTab key={`products-${hydrationTick ?? 0}`} onCatalogChanged={refreshData} />}
      {!isProductionOperator && activeTab === 'pricing' && <AdminPricingTab key={`pricing-${hydrationTick ?? 0}`} onPricingChanged={refreshData} />}
      {!isProductionOperator && activeTab === 'pricelists' && <AdminPriceListsTab key={`pricelists-${hydrationTick ?? 0}`} onDataChanged={refreshData} />}
      {!isProductionOperator && activeTab === 'photographers' && <AdminPhotographersTab key={`photographers-${hydrationTick ?? 0}`} orders={visibleOrders} onDataChanged={refreshData} />}
      {!isProductionOperator && activeTab === 'clients' && <AdminClientsTab key={`clients-${hydrationTick ?? 0}`} orders={visibleOrders} onDataChanged={refreshData} />}
      {activeTab === 'files' && <AdminFilesTab orders={visibleOrders} />}
      {!isProductionOperator && activeTab === 'marketing' && <AdminMarketingTab key={`marketing-${hydrationTick ?? 0}`} />}
      {!isProductionOperator && activeTab === 'settings' && <AdminSettingsTab />}

      {/* Order Detail Modal / Drawer (Admin Only) */}
      {!isProductionOperator && selectedOrder && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-end">
          <div className="w-full max-w-2xl h-full bg-white shadow-2xl overflow-y-auto p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-[#dfd6cb] pb-4">
              <div>
                <span className="text-xs text-[#8c7b6d] font-mono">Dettaglio Ordine Admin</span>
                <h3 className="font-serif text-2xl font-bold text-[#2b231e]">{selectedOrder.orderNumber}</h3>
              </div>
              <button
                onClick={() => setSelectedOrder(null)}
                className="p-1.5 text-[#6e5d50] hover:bg-[#f5efe7] rounded cursor-pointer"
              >
                ✕ Chiudi
              </button>
            </div>

            {/* Modification Request Alert */}
            {selectedOrder.modificationRequest?.status === 'pending' && (
              <div className="p-4 bg-rose-50 border-2 border-rose-300 rounded-lg space-y-2 text-xs text-rose-950">
                <div className="font-bold flex items-center gap-1.5 text-rose-800">
                  <AlertTriangle className="w-4 h-4" />
                  <span>RICHIESTA DI MODIFICA CLIENTE — LAVORAZIONE SOSPESA</span>
                </div>
                <p>{selectedOrder.modificationRequest.message}</p>
                <div className="text-[11px] text-rose-700">
                  Inviata il {new Date(selectedOrder.modificationRequest.requestedAt).toLocaleString('it-IT')} da{' '}
                  {selectedOrder.modificationRequest.requestedBy}
                </div>
                <button
                  type="button"
                  onClick={() => void handleResolveModification(selectedOrder)}
                  className="px-3 py-1.5 bg-rose-700 hover:bg-rose-800 text-white rounded font-semibold cursor-pointer"
                >
                  Segna Risolta e Sblocca Lavorazione
                </button>
              </div>
            )}

            {/* Payment & Production Gate */}
            <div className="bg-[#fbf6ee] p-4 rounded-lg border border-[#e6d7c3] space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-bold text-[#2b231e] block">Controllo Pagamento &amp; Sblocco Produzione</span>
                  <span className="text-[11px] text-[#78675a]">
                    Un ordine entra nella coda di produzione solo dopo conferma pagamento e sblocco manuale admin.
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {selectedOrder.paymentStatus !== 'paid' && selectedOrder.paymentStatus !== 'deferred_approved' && (
                    <button
                      type="button"
                      onClick={() =>
                        void handleConfirmPayment(
                          selectedOrder,
                          selectedOrder.paymentMethod === 'deferred_photographer' ? 'deferred_approved' : 'paid'
                        )
                      }
                      className="px-3 py-1.5 bg-amber-700 hover:bg-amber-800 text-white rounded font-semibold cursor-pointer"
                    >
                      Conferma Pagamento
                    </button>
                  )}
                  {!selectedOrder.approvedForProduction ? (
                    <button
                      type="button"
                      disabled={selectedOrder.paymentStatus !== 'paid' && selectedOrder.paymentStatus !== 'deferred_approved'}
                      onClick={() => void handleReleaseToProduction(selectedOrder)}
                      className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-40"
                    >
                      <Unlock className="w-3.5 h-3.5" />
                      <span>Sblocca per Produzione</span>
                    </button>
                  ) : (
                    <span className="px-2.5 py-1 bg-emerald-100 text-emerald-800 rounded font-semibold flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Sbloccato per Produzione
                    </span>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-[#e8dac9]">
                <div className="flex items-center gap-1.5">
                  <Zap className="w-3.5 h-3.5 text-[#b88a56]" />
                  <span className="font-semibold">Priorità:</span>
                  <select
                    value={selectedOrder.priority || 'normal'}
                    onChange={e => void handleAdminPriorityChange(selectedOrder, e.target.value as OrderPriority)}
                    className="px-2 py-1 bg-white border border-[#d8cec4] rounded font-semibold"
                  >
                    <option value="normal">Normale</option>
                    <option value="high">Alta</option>
                    <option value="urgent">Urgente</option>
                  </select>
                </div>

                {selectedOrder.prioritySurchargeAmount && selectedOrder.prioritySurchargeAmount > 0 && (
                  <span className="text-[11px] font-semibold text-[#8c5a2b]">
                    Supplemento Priorità: €{selectedOrder.prioritySurchargeAmount.toFixed(2)}
                  </span>
                )}
              </div>
            </div>

            {/* Status, Layout Approval & Email Notifications */}
            <div className="bg-[#fbf9f6] p-4 rounded-lg border border-[#e8dfd5] space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-[#78675a] block">Stato Ordine &amp; PDF:</span>
                  <select
                    value={selectedOrder.status}
                    onChange={e => void handleStatusChange(selectedOrder.id, e.target.value as OrderStatus)}
                    className="mt-1 px-3 py-1.5 bg-white border border-[#d8cec4] rounded text-xs font-semibold"
                  >
                    <option value="draft">Bozza</option>
                    <option value="awaiting_payment">In attesa pagamento</option>
                    <option value="to_layout">Da Impaginare</option>
                    <option value="in_production">In Produzione</option>
                    <option value="ready">Pronto per spedizione</option>
                    <option value="shipped">Spedito</option>
                    <option value="completed">Completato</option>
                    <option value="cancelled">Annullato</option>
                  </select>
                </div>

                <div className="flex flex-wrap gap-2">
                  {selectedOrder.layoutMode === 'bottega_liber' && (
                    <button
                      type="button"
                      onClick={() => void handleSendNotification(selectedOrder, 'draft_ready')}
                      className="px-3 py-1.5 bg-purple-700 hover:bg-purple-800 text-white rounded font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      <span>Notifica Bozza Pronta</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleSendNotification(selectedOrder, 'order_shipped')}
                    className="px-3 py-1.5 bg-teal-700 hover:bg-teal-800 text-white rounded font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    <span>Notifica Spedito</span>
                  </button>
                  <button
                    onClick={() => generateAndDownloadOrderPdf(selectedOrder)}
                    className="px-3 py-1.5 bg-[#b88a56] hover:bg-[#a67a47] text-white rounded font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>PDF</span>
                  </button>
                </div>
              </div>

              {selectedOrder.draftApproval && (
                <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded text-emerald-900 text-[11px]">
                  <strong>Approvazione Bozza Cliente:</strong> Approvata il{' '}
                  {new Date(selectedOrder.draftApproval.approvedAt).toLocaleString('it-IT')} da{' '}
                  <strong>{selectedOrder.draftApproval.approvedByName}</strong>
                </div>
              )}
            </div>

            {/* Customer info */}
            <div className="border border-[#dfd6cb] rounded-lg p-4 space-y-2 text-xs">
              <h4 className="font-bold text-[#2b231e] uppercase tracking-wider text-[11px] border-b border-[#eee7de] pb-1">
                Cliente, Spedizione &amp; Dati Fiscali
              </h4>
              <div><strong>Nome:</strong> {selectedOrder.customer.nomeCliente}</div>
              <div><strong>Email:</strong> {selectedOrder.customer.email} · <strong>Tel:</strong> {selectedOrder.customer.telefono}</div>
              <div>
                <strong>Indirizzo:</strong> {selectedOrder.customer.indirizzo}, {selectedOrder.customer.cap}{' '}
                {selectedOrder.customer.citta} ({selectedOrder.customer.provincia})
              </div>
              <div>
                <strong>CF / Fatturazione:</strong> {selectedOrder.customer.codiceFiscale}{' '}
                {selectedOrder.customer.partitaIva && `· P.IVA ${selectedOrder.customer.partitaIva}`}{' '}
                {selectedOrder.customer.codiceSdi && `· SDI ${selectedOrder.customer.codiceSdi}`}
              </div>
            </div>

            {/* Uploaded Files */}
            <div className="border border-[#dfd6cb] rounded-lg p-4 space-y-2 text-xs">
              <h4 className="font-bold text-[#2b231e] uppercase tracking-wider text-[11px] border-b border-[#eee7de] pb-1">
                File Originali Caricati
              </h4>
              {(selectedOrder.album?.printFiles || []).length === 0 ? (
                <p className="text-[#8c7b6d] italic">Nessun file album caricato.</p>
              ) : (
                <div className="space-y-1 max-h-32 overflow-y-auto">
                  {selectedOrder.album.printFiles.map(f => (
                    <div key={f.id} className="flex items-center justify-between bg-[#fbf9f6] px-2.5 py-1.5 rounded border border-[#eee7de]">
                      <span className="truncate">{f.name} ({(f.sizeBytes / 1024 / 1024).toFixed(2)} MB)</span>
                      {f.uploadId && (
                        <button
                          type="button"
                          onClick={() => void downloadUploadedFileFromServer(f.uploadId!, f.name)}
                          className="text-[#8c5a2b] hover:underline font-semibold cursor-pointer shrink-0 ml-2"
                        >
                          Scarica
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Manual Internal Notes */}
            <div className="border border-[#dfd6cb] rounded-lg p-4 space-y-3 text-xs">
              <h4 className="font-bold text-[#2b231e] uppercase tracking-wider text-[11px] border-b border-[#eee7de] pb-1">
                Note Interne di Bottega (Solo Staff)
              </h4>
              <div className="space-y-1.5 max-h-36 overflow-y-auto">
                {(selectedOrder.noteInterne || []).length === 0 ? (
                  <p className="text-[#8c7b6d] italic">Nessuna nota manuale inserita.</p>
                ) : (
                  (selectedOrder.noteInterne || []).map((note, i) => (
                    <div key={i} className="p-2 bg-[#fbf9f6] rounded border border-[#eee7de] text-[#2b231e]">
                      {note}
                    </div>
                  ))
                )}
              </div>

              <form onSubmit={handleAddNote} className="flex gap-2 pt-1">
                <input
                  type="text"
                  value={newNoteText}
                  onChange={e => setNewNoteText(e.target.value)}
                  placeholder="Aggiungi una nota interna manuale..."
                  className="flex-1 px-3 py-1.5 bg-[#fbf9f6] border border-[#d8cec4] rounded text-xs"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 bg-[#2b231e] text-white rounded text-xs font-semibold cursor-pointer"
                >
                  Salva Nota
                </button>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
