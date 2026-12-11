import React, { useMemo, useState } from 'react';
import {
  Layers,
  Search,
  Filter,
  ChevronDown,
  ChevronRight,
  Printer,
  ExternalLink,
  CheckSquare,
  Square,
  FileText,
  Package,
  Image as ImageIcon,
  BookOpen,
  Clock,
  MapPin,
  MessageSquare,
  RotateCcw,
  Copy,
  Check,
  Sparkles,
  AlertTriangle,
  Download
} from 'lucide-react';
import {
  LayoutWorkStatus,
  OrderPriority,
  OrderRecord,
  OrderStatus,
  UserRole
} from '../../types';
import {
  getLayoutStatusLabel,
  getOrderStatusLabel,
  inferOrderLayoutStatus,
  parsePersonalizationParts,
  sanitizeOrderForProduction
} from '../../lib/store';
import { downloadUploadedFileFromServer } from '../../lib/apiClient';
import { generateProductionSheetPdf } from '../../lib/pdfGenerator';

interface AdminProductionQueueTabProps {
  orders: OrderRecord[];
  currentRole: UserRole;
  onStatusChange: (orderId: string, newStatus: OrderStatus) => void;
  onBulkStatusChange: (orderIds: string[], newStatus: OrderStatus) => void;
  onUpdateProductionDetails: (
    orderId: string,
    updates: {
      layoutStatus?: LayoutWorkStatus;
      dropboxUrl?: string;
      priority?: OrderPriority;
    }
  ) => void;
  onAddInternalNote: (orderId: string, note: string) => void;
}

type GroupByField =
  | 'none'
  | 'status'
  | 'dataEvento'
  | 'formato'
  | 'carta'
  | 'modello'
  | 'materiale'
  | 'colore'
  | 'font'
  | 'packaging'
  | 'layoutMode'
  | 'layoutStatus'
  | 'priority';

type SortByOption = 'event_asc' | 'event_desc' | 'created_desc' | 'created_asc' | 'priority_desc';

const ALL_STATUS_OPTIONS: { value: OrderStatus; label: string }[] = [
  { value: 'to_layout', label: 'Da impaginare' },
  { value: 'in_layout', label: 'In impaginazione' },
  { value: 'in_production', label: 'In produzione' },
  { value: 'ready', label: 'Pronto per spedizione' },
  { value: 'shipped', label: 'Spedito' },
  { value: 'completed', label: 'Completato' },
  { value: 'awaiting_files', label: 'In attesa file' },
  { value: 'awaiting_payment', label: 'In attesa pagamento' },
  { value: 'draft', label: 'Bozza' },
  { value: 'cancelled', label: 'Annullato' }
];

const LAYOUT_STATUS_OPTIONS: { value: LayoutWorkStatus; label: string }[] = [
  { value: 'file_pronto', label: 'File pronto' },
  { value: 'da_impaginare', label: 'Da impaginare' },
  { value: 'bozza_inviata', label: 'Bozza inviata' },
  { value: 'bozza_approvata', label: 'Bozza approvata' }
];

function isSafeHttpUrl(val?: string): boolean {
  if (!val) return false;
  try {
    const parsed = new URL(val.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function getLayoutModeLabel(mode: OrderRecord['layoutMode']): string {
  if (mode === 'ready_file') return 'File pronto';
  return 'Bottega Liber';
}

function getPriorityLabel(priority?: OrderPriority): string {
  if (priority === 'urgent') return 'Urgente';
  if (priority === 'high') return 'Alta';
  return 'Normale';
}

function getPriorityRank(priority?: OrderPriority): number {
  if (priority === 'urgent') return 3;
  if (priority === 'high') return 2;
  return 1;
}

function getStatusBadgeClass(status: OrderStatus): string {
  switch (status) {
    case 'to_layout':
      return 'bg-purple-50 text-purple-800 border-purple-200';
    case 'in_layout':
      return 'bg-fuchsia-50 text-fuchsia-800 border-fuchsia-200';
    case 'in_production':
      return 'bg-blue-50 text-blue-800 border-blue-200';
    case 'ready':
      return 'bg-emerald-50 text-emerald-800 border-emerald-300';
    case 'shipped':
      return 'bg-teal-50 text-teal-800 border-teal-200';
    case 'completed':
      return 'bg-stone-100 text-stone-800 border-stone-300';
    case 'cancelled':
      return 'bg-rose-50 text-rose-800 border-rose-200';
    default:
      return 'bg-amber-50 text-amber-800 border-amber-200';
  }
}

export const AdminProductionQueueTab: React.FC<AdminProductionQueueTabProps> = ({
  orders,
  currentRole,
  onStatusChange,
  onBulkStatusChange,
  onUpdateProductionDetails,
  onAddInternalNote
}) => {
  const isProductionRole = currentRole === 'production_operator';

  // Ensure strict gate + sanitization in UI for production_operator
  const safeOrders = useMemo(
    () =>
      isProductionRole
        ? orders
            .filter(
              o =>
                o.approvedForProduction === true &&
                (o.paymentStatus === 'paid' || o.paymentStatus === 'deferred_approved')
            )
            .map(sanitizeOrderForProduction)
        : orders,
    [orders, isProductionRole]
  );

  // Filters & controls
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('active_queue');
  const [eventDateFilter, setEventDateFilter] = useState<string>('all');
  const [formatFilter, setFormatFilter] = useState<string>('all');
  const [paperFilter, setPaperFilter] = useState<string>('all');
  const [modelFilter, setModelFilter] = useState<string>('all');
  const [materialFilter, setMaterialFilter] = useState<string>('all');
  const [colorFilter, setColorFilter] = useState<string>('all');
  const [fontFilter, setFontFilter] = useState<string>('all');
  const [packagingFilter, setPackagingFilter] = useState<string>('all');
  const [layoutFilter, setLayoutFilter] = useState<string>('all');
  const [priorityFilter, setPriorityFilter] = useState<string>('all');
  const [showAdvancedFilters, setShowAdvancedFilters] = useState<boolean>(true);

  // Sort & Group
  const [sortBy, setSortBy] = useState<SortByOption>('event_asc');
  const [groupBy, setGroupBy] = useState<GroupByField>('none');

  // Row Expansion & Multi-select
  const [expandedOrderIds, setExpandedOrderIds] = useState<Record<string, boolean>>({});
  const [selectedOrderIds, setSelectedOrderIds] = useState<string[]>([]);
  const [bulkStatusTarget, setBulkStatusTarget] = useState<OrderStatus>('in_production');
  const [copiedSummary, setCopiedSummary] = useState(false);

  // Inline detail inputs per order
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [dropboxDrafts, setDropboxDrafts] = useState<Record<string, string>>({});
  const [dropboxError, setDropboxError] = useState<Record<string, string>>({});

  // Dynamic filter options derived from orders
  const filterOptions = useMemo(() => {
    const formats = new Set<string>();
    const papers = new Set<string>();
    const models = new Set<string>();
    const materials = new Set<string>();
    const colors = new Set<string>();
    const fonts = new Set<string>();
    const packagings = new Set<string>();
    const eventDates = new Set<string>();

    safeOrders.forEach(o => {
      if (o.album?.formato) formats.add(o.album.formato);
      if (o.album?.tipologiaCarta) papers.add(o.album.tipologiaCarta);
      if (o.album?.modello) models.add(o.album.modello);
      if (o.album?.materiale) materials.add(o.album.materiale);
      if (o.album?.colore) colors.add(o.album.colore);
      if (o.album?.fontSelect) fonts.add(o.album.fontSelect);
      if (o.customer?.dataEvento) eventDates.add(o.customer.dataEvento);
      (o.packagings || []).forEach(p => {
        if (p.modello) packagings.add(p.modello);
      });
      (o.photoGroups || []).forEach(g => {
        if (g.packagingModello && g.packagingModello !== 'Nessuna') packagings.add(g.packagingModello);
      });
    });

    return {
      formats: Array.from(formats).sort(),
      papers: Array.from(papers).sort(),
      models: Array.from(models).sort(),
      materials: Array.from(materials).sort(),
      colors: Array.from(colors).sort(),
      fonts: Array.from(fonts).sort(),
      packagings: Array.from(packagings).sort(),
      eventDates: Array.from(eventDates).sort()
    };
  }, [safeOrders]);

  // Filtered + Sorted orders
  const filteredOrders = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const filtered = safeOrders.filter(order => {
      if (q) {
        const matchOrder = order.orderNumber.toLowerCase().includes(q);
        const matchClient = (order.customer?.nomeCliente || '').toLowerCase().includes(q);
        const matchEvent = (order.customer?.nomeEvento || '').toLowerCase().includes(q);
        if (!matchOrder && !matchClient && !matchEvent) return false;
      }

      if (statusFilter === 'active_queue') {
        if (!['to_layout', 'in_layout', 'in_production', 'ready'].includes(order.status)) {
          return false;
        }
      } else if (statusFilter !== 'all' && order.status !== statusFilter) {
        return false;
      }

      if (eventDateFilter !== 'all') {
        if (eventDateFilter === 'missing') {
          if (order.customer?.dataEvento) return false;
        } else if (order.customer?.dataEvento !== eventDateFilter) {
          return false;
        }
      }

      if (formatFilter !== 'all' && order.album?.formato !== formatFilter) return false;
      if (paperFilter !== 'all' && order.album?.tipologiaCarta !== paperFilter) return false;
      if (modelFilter !== 'all' && order.album?.modello !== modelFilter) return false;
      if (materialFilter !== 'all' && order.album?.materiale !== materialFilter) return false;
      if (colorFilter !== 'all' && order.album?.colore !== colorFilter) return false;
      if (fontFilter !== 'all' && order.album?.fontSelect !== fontFilter) return false;

      if (packagingFilter !== 'all') {
        if (packagingFilter === 'none') {
          const hasAnyPkg =
            (order.packagings && order.packagings.length > 0) ||
            (order.photoGroups || []).some(g => Boolean(g.packagingModello && g.packagingModello !== 'Nessuna'));
          if (hasAnyPkg) return false;
        } else {
          const hasPkg =
            (order.packagings || []).some(p => p.modello === packagingFilter) ||
            (order.photoGroups || []).some(g => g.packagingModello === packagingFilter);
          if (!hasPkg) return false;
        }
      }

      if (layoutFilter !== 'all') {
        const lStatus = inferOrderLayoutStatus(order);
        if (layoutFilter.startsWith('mode:')) {
          if (order.layoutMode !== layoutFilter.slice(5)) return false;
        } else if (layoutFilter.startsWith('status:')) {
          if (lStatus !== layoutFilter.slice(7)) return false;
        }
      }

      if (priorityFilter !== 'all' && (order.priority || 'normal') !== priorityFilter) {
        return false;
      }

      return true;
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === 'priority_desc') {
        const diff = getPriorityRank(b.priority) - getPriorityRank(a.priority);
        if (diff !== 0) return diff;
        const da = a.customer?.dataEvento || '9999-12-31';
        const db = b.customer?.dataEvento || '9999-12-31';
        return da.localeCompare(db);
      }
      if (sortBy === 'event_asc') {
        const da = a.customer?.dataEvento || '9999-12-31';
        const db = b.customer?.dataEvento || '9999-12-31';
        return da.localeCompare(db);
      }
      if (sortBy === 'event_desc') {
        const da = a.customer?.dataEvento || '0000-01-01';
        const db = b.customer?.dataEvento || '0000-01-01';
        return db.localeCompare(da);
      }
      if (sortBy === 'created_asc') {
        return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      }
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }, [
    safeOrders,
    searchTerm,
    statusFilter,
    eventDateFilter,
    formatFilter,
    paperFilter,
    modelFilter,
    materialFilter,
    colorFilter,
    fontFilter,
    packagingFilter,
    layoutFilter,
    priorityFilter,
    sortBy
  ]);

  // Grouping logic for batch work
  const groupedOrders = useMemo(() => {
    if (groupBy === 'none') {
      return [{ key: 'all', label: '', items: filteredOrders }];
    }

    const groups = new Map<string, OrderRecord[]>();
    const addToGroup = (groupLabel: string, order: OrderRecord) => {
      const list = groups.get(groupLabel) || [];
      list.push(order);
      groups.set(groupLabel, list);
    };

    filteredOrders.forEach(order => {
      switch (groupBy) {
        case 'status':
          addToGroup(getOrderStatusLabel(order.status), order);
          break;
        case 'dataEvento':
          addToGroup(
            order.customer?.dataEvento
              ? new Date(order.customer.dataEvento).toLocaleDateString('it-IT')
              : 'Senza data evento',
            order
          );
          break;
        case 'formato':
          addToGroup(order.album?.formato || 'Senza formato', order);
          break;
        case 'carta':
          addToGroup(order.album?.tipologiaCarta || 'Senza carta', order);
          break;
        case 'modello':
          addToGroup(order.album?.modello || 'Senza modello', order);
          break;
        case 'materiale':
          addToGroup(order.album?.materiale || 'Senza materiale', order);
          break;
        case 'colore':
          addToGroup(order.album?.colore || 'Senza colore', order);
          break;
        case 'font':
          addToGroup(order.album?.fontSelect || 'Nessun font', order);
          break;
        case 'packaging': {
          const pkgLabel =
            order.packagings && order.packagings.length > 0
              ? order.packagings.map(p => `${p.modello} (${p.materiale} ${p.colore})`).join(' + ')
              : 'Senza packaging principale';
          addToGroup(pkgLabel, order);
          break;
        }
        case 'layoutMode':
          addToGroup(getLayoutModeLabel(order.layoutMode), order);
          break;
        case 'layoutStatus':
          addToGroup(getLayoutStatusLabel(inferOrderLayoutStatus(order)), order);
          break;
        case 'priority':
          addToGroup(`Priorità: ${getPriorityLabel(order.priority)}`, order);
          break;
      }
    });

    return Array.from(groups.entries()).map(([label, items]) => ({
      key: label,
      label,
      items
    }));
  }, [filteredOrders, groupBy]);

  // Selected orders objects + Materials Aggregation Summary
  const selectedOrders = useMemo(() => {
    const idSet = new Set(selectedOrderIds);
    return filteredOrders.filter(o => idSet.has(o.id));
  }, [filteredOrders, selectedOrderIds]);

  const materialsSummary = useMemo(() => {
    if (selectedOrders.length === 0) return { parts: [] as string[], text: '' };

    const packagingCounts = new Map<string, number>();
    const printCounts = new Map<string, number>();
    const albumCounts = new Map<string, number>();
    const miniAlbumCounts = new Map<string, number>();

    selectedOrders.forEach(order => {
      // Main album
      const albumKey = `Album ${order.album.formato} ${order.album.tipologiaBlocco} ${order.album.tipologiaCarta} (${order.album.modello} ${order.album.materiale} ${order.album.colore})`;
      albumCounts.set(albumKey, (albumCounts.get(albumKey) || 0) + 1);

      // Mini album
      if (order.miniAlbum?.enabled && order.miniAlbum.quantity > 0) {
        const miniKey = `Mini Album ${order.miniAlbum.formato} ${order.miniAlbum.tipologiaCarta}`;
        miniAlbumCounts.set(miniKey, (miniAlbumCounts.get(miniKey) || 0) + order.miniAlbum.quantity);
      }

      // Main order packagings
      (order.packagings || []).forEach(pkg => {
        const colorOrMat = pkg.colore && pkg.colore !== 'Basic' ? pkg.colore : `${pkg.materiale || ''} ${pkg.colore || ''}`.trim();
        const pkgKey = [pkg.modello, colorOrMat].filter(Boolean).join(' ');
        packagingCounts.set(pkgKey, (packagingCounts.get(pkgKey) || 0) + (pkg.quantity || 1));
      });

      // Single photos & dedicated packagings
      (order.photoGroups || []).forEach(group => {
        const fileCount = group.files && group.files.length > 0 ? group.files.length : 1;
        const totalPrints = fileCount * (group.quantity || 1);
        const printKey = `stampe ${group.formato} ${group.carta}`;
        printCounts.set(printKey, (printCounts.get(printKey) || 0) + totalPrints);

        if (group.packagingModello && group.packagingModello !== 'Nessuna') {
          const dedicatedPkg = [
            group.packagingModello,
            group.packagingColore || group.packagingMateriale
          ]
            .filter(Boolean)
            .join(' ');
          packagingCounts.set(
            dedicatedPkg,
            (packagingCounts.get(dedicatedPkg) || 0) + (group.packagingQuantity || 1)
          );
        }
      });
    });

    const parts: string[] = [];
    packagingCounts.forEach((qty, label) => parts.push(`${qty} ${label}`));
    printCounts.forEach((qty, label) => parts.push(`${qty} ${label}`));
    miniAlbumCounts.forEach((qty, label) => parts.push(`${qty} ${label}`));
    albumCounts.forEach((qty, label) => parts.push(`${qty} ${label}`));

    return {
      parts,
      text: parts.join(', ')
    };
  }, [selectedOrders]);

  const toggleExpand = (orderId: string) => {
    setExpandedOrderIds(prev => ({ ...prev, [orderId]: !prev[orderId] }));
  };

  const toggleSelectOrder = (orderId: string) => {
    setSelectedOrderIds(prev =>
      prev.includes(orderId) ? prev.filter(id => id !== orderId) : [...prev, orderId]
    );
  };

  const toggleSelectGroup = (groupItems: OrderRecord[]) => {
    const groupIds = groupItems.map(o => o.id);
    const allSelected = groupIds.every(id => selectedOrderIds.includes(id));
    if (allSelected) {
      setSelectedOrderIds(prev => prev.filter(id => !groupIds.includes(id)));
    } else {
      setSelectedOrderIds(prev => Array.from(new Set([...prev, ...groupIds])));
    }
  };

  const toggleSelectAllFiltered = () => {
    const allIds = filteredOrders.map(o => o.id);
    const allSelected = allIds.length > 0 && allIds.every(id => selectedOrderIds.includes(id));
    if (allSelected) {
      setSelectedOrderIds([]);
    } else {
      setSelectedOrderIds(allIds);
    }
  };

  const resetAllFilters = () => {
    setSearchTerm('');
    setStatusFilter('active_queue');
    setEventDateFilter('all');
    setFormatFilter('all');
    setPaperFilter('all');
    setModelFilter('all');
    setMaterialFilter('all');
    setColorFilter('all');
    setFontFilter('all');
    setPackagingFilter('all');
    setLayoutFilter('all');
    setPriorityFilter('all');
  };

  const handleSaveDropbox = (order: OrderRecord) => {
    const draft = (dropboxDrafts[order.id] ?? order.dropboxUrl ?? '').trim();
    if (draft && !isSafeHttpUrl(draft)) {
      setDropboxError(prev => ({
        ...prev,
        [order.id]: 'Inserisci un link valido che inizi con https:// o http://'
      }));
      return;
    }
    setDropboxError(prev => ({ ...prev, [order.id]: '' }));
    onUpdateProductionDetails(order.id, { dropboxUrl: draft });
  };

  const handleSaveNote = (e: React.FormEvent, orderId: string) => {
    e.preventDefault();
    const txt = (noteDrafts[orderId] || '').trim();
    if (!txt) return;
    onAddInternalNote(orderId, txt);
    setNoteDrafts(prev => ({ ...prev, [orderId]: '' }));
  };

  const handleCopyMaterialsSummary = () => {
    if (!materialsSummary.text || typeof navigator === 'undefined' || !navigator.clipboard) return;
    navigator.clipboard.writeText(materialsSummary.text).then(() => {
      setCopiedSummary(true);
      setTimeout(() => setCopiedSummary(false), 2000);
    });
  };

  const activeFiltersCount = [
    statusFilter !== 'active_queue',
    eventDateFilter !== 'all',
    formatFilter !== 'all',
    paperFilter !== 'all',
    modelFilter !== 'all',
    materialFilter !== 'all',
    colorFilter !== 'all',
    fontFilter !== 'all',
    packagingFilter !== 'all',
    layoutFilter !== 'all',
    priorityFilter !== 'all'
  ].filter(Boolean).length;

  return (
    <div className="space-y-4">
      {/* Header Banner */}
      <div className="bg-[#fbf6ee] p-4 rounded-xl border border-[#e8dac9] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Layers className="w-5 h-5 text-[#b88a56] shrink-0" />
          <div>
            <h3 className="font-serif text-base font-bold text-[#2b231e]">
              Coda Operativa di Laboratorio & Impaginazione
            </h3>
            <p className="text-xs text-[#78675a]">
              Clicca su una riga per aprire la scheda tecnica completa, raggruppa per lavorazioni in serie o seleziona più ordini per azioni massive e riepilogo materiali.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="px-2.5 py-1 bg-white border border-[#dfd6cb] rounded font-semibold text-[#2b231e]">
            {filteredOrders.length} ordini mostrati
          </span>
          <button
            type="button"
            onClick={toggleSelectAllFiltered}
            className="px-2.5 py-1 bg-white hover:bg-[#f5efe7] border border-[#d8cec4] rounded font-semibold text-[#2b231e] flex items-center gap-1.5 cursor-pointer"
          >
            {filteredOrders.length > 0 && filteredOrders.every(o => selectedOrderIds.includes(o.id)) ? (
              <CheckSquare className="w-3.5 h-3.5 text-[#b88a56]" />
            ) : (
              <Square className="w-3.5 h-3.5 text-[#8c7b6d]" />
            )}
            <span>Seleziona Tutti ({filteredOrders.length})</span>
          </button>
        </div>
      </div>

      {/* Search, Grouping, Sorting & Filters Panel */}
      <div className="bg-white p-4 rounded-xl border border-[#dfd6cb] space-y-3 text-xs">
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#8c7b6d] absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              placeholder="Cerca per numero ordine, nome cliente o nome evento..."
              className="w-full pl-9 pr-3 py-2 bg-[#fbf9f6] border border-[#d8cec4] rounded text-xs text-[#2b231e] focus:outline-none focus:border-[#b88a56]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 bg-[#fbf9f6] border border-[#d8cec4] rounded px-2.5 py-1.5">
              <span className="text-[11px] font-semibold text-[#78675a]">Raggruppa:</span>
              <select
                value={groupBy}
                onChange={e => setGroupBy(e.target.value as GroupByField)}
                className="bg-transparent font-semibold text-[#2b231e] focus:outline-none cursor-pointer"
              >
                <option value="none">Nessuno (Elenco continuo)</option>
                <option value="status">Stato produzione</option>
                <option value="dataEvento">Data evento (scadenza)</option>
                <option value="formato">Formato album</option>
                <option value="carta">Carta</option>
                <option value="modello">Modello cover</option>
                <option value="materiale">Materiale cover</option>
                <option value="colore">Colore cover</option>
                <option value="font">Font personalizzazione</option>
                <option value="packaging">Packaging</option>
                <option value="layoutMode">Modalità impaginazione</option>
                <option value="layoutStatus">Stato impaginazione</option>
                <option value="priority">Priorità</option>
              </select>
            </div>

            <div className="flex items-center gap-1.5 bg-[#fbf9f6] border border-[#d8cec4] rounded px-2.5 py-1.5">
              <span className="text-[11px] font-semibold text-[#78675a]">Ordina:</span>
              <select
                value={sortBy}
                onChange={e => setSortBy(e.target.value as SortByOption)}
                className="bg-transparent font-semibold text-[#2b231e] focus:outline-none cursor-pointer"
              >
                <option value="event_asc">Data evento (più vicina)</option>
                <option value="event_desc">Data evento (più lontana)</option>
                <option value="priority_desc">Priorità (Urgente → Normale)</option>
                <option value="created_desc">Data ordine (più recente)</option>
                <option value="created_asc">Data ordine (meno recente)</option>
              </select>
            </div>

            <button
              type="button"
              onClick={() => setShowAdvancedFilters(prev => !prev)}
              className={`px-3 py-1.5 rounded border font-semibold flex items-center gap-1.5 cursor-pointer ${
                showAdvancedFilters
                  ? 'bg-[#2b231e] text-white border-[#2b231e]'
                  : 'bg-[#fbf9f6] text-[#2b231e] border-[#d8cec4]'
              }`}
            >
              <Filter className="w-3.5 h-3.5" />
              <span>Filtri {activeFiltersCount > 0 ? `(${activeFiltersCount})` : ''}</span>
            </button>

            {activeFiltersCount > 0 && (
              <button
                type="button"
                onClick={resetAllFilters}
                className="px-2.5 py-1.5 rounded border border-rose-200 bg-rose-50 text-rose-800 font-semibold flex items-center gap-1 cursor-pointer hover:bg-rose-100"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset</span>
              </button>
            )}
          </div>
        </div>

        {/* Multi-Field Filters Grid */}
        {showAdvancedFilters && (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2 pt-2 border-t border-[#eee7de]">
            <div>
              <label className="block text-[10px] font-semibold uppercase text-[#8c7b6d] mb-0.5">Stato</label>
              <select
                value={statusFilter}
                onChange={e => setStatusFilter(e.target.value)}
                className="w-full px-2 py-1.5 bg-[#fbf9f6] border border-[#d8cec4] rounded text-[11px]"
              >
                <option value="active_queue">Coda Attiva (Imp./Prod./Pronti)</option>
                <option value="all">Tutti gli stati</option>
                {ALL_STATUS_OPTIONS.map(s => (
                  <option key={s.value} value={s.value}>{s.label}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-semibold uppercase text-[#8c7b6d] mb-0.5">Data Evento</label>
              <select
                value={eventDateFilter}
                onChange={e => setEventDateFilter(e.target.value)}
                className="w-full px-2 py-1.5 bg-[#fbf9f6] border border-[#d8cec4] rounded text-[11px]"
              >
                <option value="all">Tutte le date</option>
                {filterOptions.eventDates.map(d => (
                  <option key={d} value={d}>{new Date(d).toLocaleDateString('it-IT')}</option>
                ))}
                <option value="missing">Senza data evento</option>
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-semibold uppercase text-[#8c7b6d] mb-0.5">Formato</label>
              <select
                value={formatFilter}
                onChange={e => setFormatFilter(e.target.value)}
                className="w-full px-2 py-1.5 bg-[#fbf9f6] border border-[#d8cec4] rounded text-[11px]"
              >
                <option value="all">Tutti</option>
                {filterOptions.formats.map(f => (
                  <option key={f} value={f}>{f}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-semibold uppercase text-[#8c7b6d] mb-0.5">Carta</label>
              <select
                value={paperFilter}
                onChange={e => setPaperFilter(e.target.value)}
                className="w-full px-2 py-1.5 bg-[#fbf9f6] border border-[#d8cec4] rounded text-[11px]"
              >
                <option value="all">Tutte</option>
                {filterOptions.papers.map(p => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-semibold uppercase text-[#8c7b6d] mb-0.5">Modello Cover</label>
              <select
                value={modelFilter}
                onChange={e => setModelFilter(e.target.value)}
                className="w-full px-2 py-1.5 bg-[#fbf9f6] border border-[#d8cec4] rounded text-[11px]"
              >
                <option value="all">Tutti</option>
                {filterOptions.models.map(m => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-semibold uppercase text-[#8c7b6d] mb-0.5">Materiale Cover</label>
              <select
                value={materialFilter}
                onChange={e => setMaterialFilter(e.target.value)}
                className="w-full px-2 py-1.5 bg-[#fbf9f6] border border-[#d8cec4] rounded text-[11px]"
              >
                <option value="all">Tutti</option>
                {filterOptions.materials.map(m => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-semibold uppercase text-[#8c7b6d] mb-0.5">Colore Cover</label>
              <select
                value={colorFilter}
                onChange={e => setColorFilter(e.target.value)}
                className="w-full px-2 py-1.5 bg-[#fbf9f6] border border-[#d8cec4] rounded text-[11px]"
              >
                <option value="all">Tutti</option>
                {filterOptions.colors.map(c => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-semibold uppercase text-[#8c7b6d] mb-0.5">Font</label>
              <select
                value={fontFilter}
                onChange={e => setFontFilter(e.target.value)}
                className="w-full px-2 py-1.5 bg-[#fbf9f6] border border-[#d8cec4] rounded text-[11px]"
              >
                <option value="all">Tutti</option>
                {filterOptions.fonts.map(f => (
                  <option key={f} value={f}>{f}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-semibold uppercase text-[#8c7b6d] mb-0.5">Packaging</label>
              <select
                value={packagingFilter}
                onChange={e => setPackagingFilter(e.target.value)}
                className="w-full px-2 py-1.5 bg-[#fbf9f6] border border-[#d8cec4] rounded text-[11px]"
              >
                <option value="all">Tutti</option>
                {filterOptions.packagings.map(pk => (
                  <option key={pk} value={pk}>{pk}</option>
                ))}
                <option value="none">Senza packaging</option>
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-semibold uppercase text-[#8c7b6d] mb-0.5">Impaginazione</label>
              <select
                value={layoutFilter}
                onChange={e => setLayoutFilter(e.target.value)}
                className="w-full px-2 py-1.5 bg-[#fbf9f6] border border-[#d8cec4] rounded text-[11px]"
              >
                <option value="all">Tutte</option>
                <optgroup label="Modalità">
                  <option value="mode:ready_file">File pronto (modalità)</option>
                  <option value="mode:bottega_liber">Bottega Liber (modalità)</option>
                </optgroup>
                <optgroup label="Stato Impaginazione">
                  {LAYOUT_STATUS_OPTIONS.map(ls => (
                    <option key={ls.value} value={`status:${ls.value}`}>{ls.label}</option>
                  ))}
                </optgroup>
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-semibold uppercase text-[#8c7b6d] mb-0.5">Priorità</label>
              <select
                value={priorityFilter}
                onChange={e => setPriorityFilter(e.target.value)}
                className="w-full px-2 py-1.5 bg-[#fbf9f6] border border-[#d8cec4] rounded text-[11px]"
              >
                <option value="all">Tutte</option>
                <option value="urgent">Urgente</option>
                <option value="high">Alta</option>
                <option value="normal">Normale</option>
              </select>
            </div>
          </div>
        )}
      </div>

      {/* Bulk Actions Bar & Aggregated Materials Summary */}
      {selectedOrders.length > 0 && (
        <div className="sticky top-20 z-20 bg-[#2b231e] text-[#f7f2ea] rounded-xl border border-[#b88a56] p-4 shadow-lg space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-xs">
              <span className="px-2.5 py-1 bg-[#b88a56] text-white rounded font-bold">
                {selectedOrders.length} {selectedOrders.length === 1 ? 'ordine selezionato' : 'ordini selezionati'}
              </span>
              <button
                type="button"
                onClick={() => setSelectedOrderIds([])}
                className="text-[11px] text-[#d8b082] hover:text-white underline cursor-pointer"
              >
                Deseleziona tutto
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <div className="flex items-center gap-1.5 bg-[#3a3029] border border-[#5a4a3f] rounded px-2 py-1">
                <span className="text-[11px] text-[#d8b082]">Cambio stato massivo:</span>
                <select
                  value={bulkStatusTarget}
                  onChange={e => setBulkStatusTarget(e.target.value as OrderStatus)}
                  className="bg-[#2b231e] text-white text-xs font-semibold px-2 py-1 rounded border border-[#6e5d50]"
                >
                  {ALL_STATUS_OPTIONS.map(s => (
                    <option key={s.value} value={s.value}>{s.label}</option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => onBulkStatusChange(selectedOrders.map(o => o.id), bulkStatusTarget)}
                  className="px-2.5 py-1 bg-[#b88a56] hover:bg-[#a67a47] text-white rounded font-semibold cursor-pointer"
                >
                  Applica
                </button>
              </div>

              <button
                type="button"
                onClick={() => generateProductionSheetPdf(selectedOrders)}
                className="px-3 py-1.5 bg-white hover:bg-[#f5efe7] text-[#2b231e] rounded font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5 text-[#8c5a2b]" />
                <span>Stampa {selectedOrders.length} Schede A4</span>
              </button>
            </div>
          </div>

          {/* Materials Aggregation Summary */}
          <div className="bg-[#3a3029] border border-[#5a4a3f] rounded-lg p-3 text-xs space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#d8b082] flex items-center gap-1.5">
                <Package className="w-3.5 h-3.5" />
                <span>Riepilogo Sommato Materiali Necessari (Selezionati)</span>
              </span>
              {materialsSummary.text && (
                <button
                  type="button"
                  onClick={handleCopyMaterialsSummary}
                  className="text-[11px] text-[#e8dfd5] hover:text-white flex items-center gap-1 cursor-pointer"
                >
                  {copiedSummary ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedSummary ? 'Copiato!' : 'Copia elenco'}</span>
                </button>
              )}
            </div>
            <p className="text-xs text-white leading-relaxed">
              {materialsSummary.text || 'Nessun materiale extra rilevato.'}
            </p>
          </div>
        </div>
      )}

      {/* Orders List (Grouped or Continuous) */}
      {filteredOrders.length === 0 ? (
        <div className="bg-white rounded-xl border border-[#dfd6cb] p-10 text-center space-y-2">
          <Layers className="w-8 h-8 text-[#b88a56] mx-auto opacity-60" />
          <div className="font-serif text-base font-bold text-[#2b231e]">
            Nessun ordine corrisponde ai filtri selezionati
          </div>
          <p className="text-xs text-[#78675a]">
            Modifica i filtri o seleziona "Tutti gli stati" per visualizzare lo storico completo della bottega.
          </p>
          <button
            type="button"
            onClick={resetAllFilters}
            className="mt-2 px-3.5 py-1.5 bg-[#2b231e] text-white rounded text-xs font-semibold cursor-pointer"
          >
            Ripristina filtri coda
          </button>
        </div>
      ) : (
        <div className="space-y-5">
          {groupedOrders.map(group => {
            const groupAllSelected =
              group.items.length > 0 && group.items.every(o => selectedOrderIds.includes(o.id));
            return (
              <div key={group.key} className="space-y-2.5">
                {groupBy !== 'none' && (
                  <div className="bg-[#f5efe7] border border-[#dfd6cb] px-4 py-2 rounded-lg flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2 font-bold text-[#2b231e]">
                      <span className="font-serif text-sm">{group.label}</span>
                      <span className="px-2 py-0.5 bg-white border border-[#d8cec4] rounded text-[11px] font-mono">
                        {group.items.length} {group.items.length === 1 ? 'ordine' : 'ordini'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleSelectGroup(group.items)}
                      className="text-[11px] font-semibold text-[#8c5a2b] hover:text-[#2b231e] flex items-center gap-1 cursor-pointer"
                    >
                      {groupAllSelected ? <CheckSquare className="w-3.5 h-3.5" /> : <Square className="w-3.5 h-3.5" />}
                      <span>{groupAllSelected ? 'Deseleziona gruppo' : 'Seleziona tutto il gruppo'}</span>
                    </button>
                  </div>
                )}

                <div className="space-y-2">
                  {group.items.map(order => {
                    const isExpanded = Boolean(expandedOrderIds[order.id]);
                    const isSelected = selectedOrderIds.includes(order.id);
                    const lStatus = inferOrderLayoutStatus(order);
                    const pers = parsePersonalizationParts(order.album);
                    const hasPers = Boolean(
                      (pers.tecnica && pers.tecnica !== 'Nessuna') ||
                        pers.simbolo ||
                        pers.colore ||
                        order.album.indicazioniPersonalizzazione
                    );
                    const hasMini = Boolean(order.miniAlbum?.enabled && order.miniAlbum.quantity > 0);
                    const hasPackagings = Boolean(order.packagings && order.packagings.length > 0);
                    const hasSinglePhotos = Boolean(order.photoGroups && order.photoGroups.length > 0);
                    const albumFilesCount = order.album?.printFiles?.length || 0;
                    const singleFilesCount = (order.photoGroups || []).reduce(
                      (sum, g) => sum + (g.files?.length || 0),
                      0
                    );
                    const totalFilesCount = albumFilesCount + singleFilesCount;
                    const hasDropbox = isSafeHttpUrl(order.dropboxUrl);
                    const hasNotes = Boolean(order.noteInterne && order.noteInterne.length > 0);
                    const isReadyToShip = order.status === 'ready';
                    const hasPendingMod = order.modificationRequest?.status === 'pending';

                    return (
                      <div
                        key={order.id}
                        className={`bg-white rounded-xl border transition-all overflow-hidden ${
                          isSelected
                            ? 'border-[#b88a56] ring-1 ring-[#b88a56]/50 shadow-xs'
                            : 'border-[#dfd6cb] hover:border-[#c8b9a8]'
                        }`}
                      >
                        {/* Always-visible Compact Row */}
                        <div
                          onClick={() => toggleExpand(order.id)}
                          className="p-3.5 cursor-pointer space-y-2.5"
                        >
                          {/* Top Line: Selection, IDs, Dates, Priority, Event, Client, Status & Quick Actions */}
                          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-2.5">
                            <div className="flex flex-wrap items-center gap-2 sm:gap-3 text-xs">
                              <button
                                type="button"
                                onClick={e => {
                                  e.stopPropagation();
                                  toggleSelectOrder(order.id);
                                }}
                                className="p-0.5 text-[#2b231e] hover:text-[#b88a56] cursor-pointer"
                                title="Seleziona ordine"
                              >
                                {isSelected ? (
                                  <CheckSquare className="w-4 h-4 text-[#b88a56]" />
                                ) : (
                                  <Square className="w-4 h-4 text-[#8c7b6d]" />
                                )}
                              </button>

                              <span className="font-mono font-bold text-sm text-[#2b231e]">
                                {order.orderNumber}
                              </span>

                              <span className="text-[11px] text-[#78675a]">
                                Ord: <strong className="text-[#2b231e]">{new Date(order.createdAt).toLocaleDateString('it-IT')}</strong>
                              </span>

                              {order.customer?.dataEvento && (
                                <span className="text-[11px] px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-900 font-semibold flex items-center gap-1">
                                  <Clock className="w-3 h-3 text-amber-700" />
                                  <span>Evento: {new Date(order.customer.dataEvento).toLocaleDateString('it-IT')}</span>
                                </span>
                              )}

                              <span
                                className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded border ${
                                  order.priority === 'urgent'
                                    ? 'bg-rose-100 text-rose-800 border-rose-300'
                                    : order.priority === 'high'
                                    ? 'bg-amber-100 text-amber-800 border-amber-300'
                                    : 'bg-[#f7f2ea] text-[#6e5d50] border-[#e2d8cb]'
                                }`}
                              >
                                {getPriorityLabel(order.priority)}
                              </span>

                              <div className="flex items-center gap-1.5 text-xs">
                                {order.customer?.nomeEvento && (
                                  <span className="font-semibold text-[#8c5a2b]">
                                    {order.customer.nomeEvento} ·
                                  </span>
                                )}
                                <span className="font-bold text-[#2b231e]">
                                  {order.customer?.nomeCliente}
                                </span>
                              </div>
                            </div>

                            {/* Right Side Controls */}
                            <div
                              className="flex flex-wrap items-center gap-1.5 shrink-0"
                              onClick={e => e.stopPropagation()}
                            >
                              {hasPendingMod && (
                                <span className="px-2 py-1 bg-rose-600 text-white rounded text-[10px] font-bold uppercase flex items-center gap-1">
                                  <AlertTriangle className="w-3 h-3" />
                                  <span>Fermo: Modifica Richiesta</span>
                                </span>
                              )}

                              <select
                                value={order.status}
                                disabled={isProductionRole && hasPendingMod}
                                onChange={e => onStatusChange(order.id, e.target.value as OrderStatus)}
                                className={`text-[11px] font-bold px-2.5 py-1 rounded border cursor-pointer focus:outline-none disabled:opacity-50 ${getStatusBadgeClass(
                                  order.status
                                )}`}
                              >
                                {ALL_STATUS_OPTIONS.map(s => (
                                  <option key={s.value} value={s.value}>{s.label}</option>
                                ))}
                              </select>

                              {order.status === 'to_layout' && !(isProductionRole && hasPendingMod) && (
                                <button
                                  type="button"
                                  onClick={() => onStatusChange(order.id, 'in_production')}
                                  className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded text-[11px] font-semibold cursor-pointer"
                                >
                                  Passa a Produzione →
                                </button>
                              )}

                              {order.status === 'in_production' && !(isProductionRole && hasPendingMod) && (
                                <button
                                  type="button"
                                  onClick={() => onStatusChange(order.id, 'ready')}
                                  className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-[11px] font-semibold cursor-pointer"
                                >
                                  Pronto per spedizione ✓
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => generateProductionSheetPdf(order)}
                                className="px-2.5 py-1 bg-[#fbf6ee] hover:bg-[#f0e4d7] border border-[#d8cec4] text-[#8c5a2b] rounded text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                                title="Stampa scheda produzione A4"
                              >
                                <Printer className="w-3.5 h-3.5" />
                                <span>Scheda A4</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => toggleExpand(order.id)}
                                className="p-1 text-[#78675a] hover:text-[#2b231e] rounded cursor-pointer"
                                title={isExpanded ? 'Comprimi dettaglio' : 'Espandi dettaglio'}
                              >
                                {isExpanded ? (
                                  <ChevronDown className="w-4 h-4" />
                                ) : (
                                  <ChevronRight className="w-4 h-4" />
                                )}
                              </button>
                            </div>
                          </div>

                          {/* Compact Production Spec Cells (Empty / non-applicable blocks take ZERO space) */}
                          <div className="flex flex-wrap items-start gap-2 text-[11px] pt-1 border-t border-[#f3ece3]">
                            {/* Album */}
                            <div className="bg-[#faf8f5] border border-[#eae1d6] rounded px-2.5 py-1">
                              <span className="text-[10px] font-bold uppercase text-[#8c7b6d] mr-1">Album:</span>
                              <span className="font-semibold text-[#2b231e]">
                                {order.album.formato} · {order.album.tipologiaBlocco} · {order.album.tipologiaCarta} · {order.album.numeroInterni || 30} pag.
                              </span>
                            </div>

                            {/* Cover */}
                            <div className="bg-[#faf8f5] border border-[#eae1d6] rounded px-2.5 py-1">
                              <span className="text-[10px] font-bold uppercase text-[#8c7b6d] mr-1">Cover:</span>
                              <span className="font-semibold text-[#2b231e]">
                                {order.album.modello} · {order.album.materiale} · {order.album.colore}
                              </span>
                            </div>

                            {/* Personalizzazione (only if applicable) */}
                            {hasPers && (
                              <div className="bg-[#fbf6ee] border border-[#e8dac9] rounded px-2.5 py-1 text-[#6e4720]">
                                <span className="text-[10px] font-bold uppercase text-[#8c5a2b] mr-1">Pers:</span>
                                <span>
                                  {[pers.simbolo || pers.tecnica, pers.colore, order.album.fontSelect].filter(Boolean).join(' · ')}
                                  {order.album.indicazioniPersonalizzazione ? ` · "${order.album.indicazioniPersonalizzazione}"` : ''}
                                </span>
                              </div>
                            )}

                            {/* Impaginazione */}
                            <div className="bg-[#faf8f5] border border-[#eae1d6] rounded px-2.5 py-1">
                              <span className="text-[10px] font-bold uppercase text-[#8c7b6d] mr-1">Impag:</span>
                              <span className="font-semibold text-[#2b231e]">{getLayoutModeLabel(order.layoutMode)}</span>
                              <span className="mx-1 text-[#b8aa9d]">·</span>
                              <span className="font-semibold text-[#8c5a2b]">{getLayoutStatusLabel(lStatus)}</span>
                            </div>

                            {/* Mini Album (ONLY if present) */}
                            {hasMini && (
                              <div className="bg-indigo-50/60 border border-indigo-200 rounded px-2.5 py-1 text-indigo-950">
                                <span className="text-[10px] font-bold uppercase text-indigo-700 mr-1">Mini Album:</span>
                                <span className="font-semibold">
                                  {order.miniAlbum.quantity}× {order.miniAlbum.formato} ({order.miniAlbum.tipologiaBlocco}, {order.miniAlbum.tipologiaCarta},{' '}
                                  {order.miniAlbum.abbinatoCover ? 'cover abbinata' : `${order.miniAlbum.modello} ${order.miniAlbum.materiale} ${order.miniAlbum.colore}`})
                                </span>
                              </div>
                            )}

                            {/* Packaging (ONLY if present) */}
                            {hasPackagings && (
                              <div className="bg-[#faf8f5] border border-[#eae1d6] rounded px-2.5 py-1">
                                <span className="text-[10px] font-bold uppercase text-[#8c7b6d] mr-1">Packaging:</span>
                                <span className="font-semibold text-[#2b231e]">
                                  {order.packagings
                                    .map(p => `${p.quantity || 1}× ${p.modello} (${p.materiale}/${p.colore})`)
                                    .join(' + ')}
                                </span>
                              </div>
                            )}

                            {/* Foto Singole (ONLY if present) */}
                            {hasSinglePhotos && (
                              <div className="bg-teal-50/60 border border-teal-200 rounded px-2.5 py-1 text-teal-950">
                                <span className="text-[10px] font-bold uppercase text-teal-800 mr-1">
                                  Foto singole ({order.photoGroups.length} {order.photoGroups.length === 1 ? 'gruppo' : 'gruppi'}):
                                </span>
                                <span>
                                  {order.photoGroups
                                    .map(
                                      g =>
                                        `${g.formato} ${g.carta} (${g.quantity} copie/foto${
                                          g.packagingModello && g.packagingModello !== 'Nessuna'
                                            ? `, pkg: ${g.packagingQuantity || 1}× ${g.packagingModello} ${g.packagingMateriale}/${g.packagingColore}`
                                            : ''
                                        } · Ind: ${g.indicazioni || 'Nessuna'})`
                                    )
                                    .join(' | ')}
                                </span>
                              </div>
                            )}

                            {/* File & Dropbox */}
                            <div className="bg-[#faf8f5] border border-[#eae1d6] rounded px-2.5 py-1 flex items-center gap-1.5">
                              <span className="text-[10px] font-bold uppercase text-[#8c7b6d]">File:</span>
                              <span className="font-semibold text-[#2b231e]">{totalFilesCount} caricati</span>
                              {hasDropbox && (
                                <a
                                  href={order.dropboxUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  onClick={e => e.stopPropagation()}
                                  className="text-blue-700 hover:underline font-semibold inline-flex items-center gap-0.5 ml-1"
                                >
                                  <span>Dropbox</span>
                                  <ExternalLink className="w-3 h-3" />
                                </a>
                              )}
                            </div>

                            {/* Shipping address ONLY when status === 'ready' ("Pronto per spedizione") */}
                            {isReadyToShip && order.customer?.indirizzo && (
                              <div className="bg-emerald-50 border border-emerald-300 rounded px-2.5 py-1 text-emerald-950 flex items-center gap-1">
                                <MapPin className="w-3 h-3 text-emerald-700 shrink-0" />
                                <span className="font-semibold">
                                  Spedizione: {order.customer.indirizzo}, {order.customer.cap} {order.customer.citta} ({order.customer.provincia})
                                </span>
                              </div>
                            )}

                            {/* Internal Notes preview (ONLY if present) */}
                            {hasNotes && (
                              <div className="bg-amber-50/70 border border-amber-200 rounded px-2.5 py-1 text-amber-950 max-w-md truncate">
                                <span className="text-[10px] font-bold uppercase text-amber-800 mr-1">
                                  Note ({order.noteInterne!.length}):
                                </span>
                                <span>{order.noteInterne![order.noteInterne!.length - 1]}</span>
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Expandable Full Detail Card */}
                        {isExpanded && (
                          <div className="border-t border-[#e8dfd5] bg-[#fcfaf7] p-4 sm:p-5 space-y-4 text-xs">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#e8dfd5]">
                              <div className="flex items-center gap-2">
                                <FileText className="w-4 h-4 text-[#b88a56]" />
                                <h4 className="font-serif text-base font-bold text-[#2b231e]">
                                  Scheda Tecnica Completa · {order.orderNumber}
                                </h4>
                              </div>
                              <button
                                type="button"
                                onClick={() => generateProductionSheetPdf(order)}
                                className="px-3.5 py-1.5 bg-[#2b231e] hover:bg-[#42362f] text-white rounded text-xs font-semibold flex items-center gap-1.5 cursor-pointer self-start"
                              >
                                <Printer className="w-3.5 h-3.5 text-[#d8b082]" />
                                <span>Stampa scheda produzione (A4)</span>
                              </button>
                            </div>

                            {hasPendingMod && (
                              <div className="p-3 bg-rose-50 border-2 border-rose-300 rounded-lg text-rose-950 space-y-1">
                                <div className="font-bold flex items-center gap-1.5 text-rose-800">
                                  <AlertTriangle className="w-4 h-4" />
                                  <span>RICHIESTA MODIFICA CLIENTE — FERMO LAVORAZIONE</span>
                                </div>
                                <p>{order.modificationRequest?.message}</p>
                                <div className="text-[11px] text-rose-700">
                                  Richiesta inviata il{' '}
                                  {order.modificationRequest?.requestedAt
                                    ? new Date(order.modificationRequest.requestedAt).toLocaleString('it-IT')
                                    : ''}{' '}
                                  · Lo sblocco della lavorazione spetta all&apos;Amministrazione.
                                </div>
                              </div>
                            )}

                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                              {/* 1. Dati Ordine */}
                              <div className="bg-white rounded-lg border border-[#dfd6cb] p-3.5 space-y-2">
                                <div className="font-bold uppercase tracking-wider text-[10px] text-[#8c5a2b] border-b border-[#eee7de] pb-1">
                                  Dati Ordine & Scadenza
                                </div>
                                <div><strong>Numero Ordine:</strong> {order.orderNumber}</div>
                                <div><strong>Data Ordine:</strong> {new Date(order.createdAt).toLocaleString('it-IT')}</div>
                                <div>
                                  <strong>Data Evento (Scadenza):</strong>{' '}
                                  {order.customer?.dataEvento
                                    ? new Date(order.customer.dataEvento).toLocaleDateString('it-IT')
                                    : 'Non specificata'}
                                </div>
                                <div><strong>Nome Evento:</strong> {order.customer?.nomeEvento || '-'}</div>
                                <div><strong>Cliente:</strong> {order.customer?.nomeCliente || '-'}</div>
                                <div className="flex items-center gap-2 pt-1">
                                  <strong>Priorità:</strong>
                                  <select
                                    value={order.priority || 'normal'}
                                    onChange={e =>
                                      onUpdateProductionDetails(order.id, {
                                        priority: e.target.value as OrderPriority
                                      })
                                    }
                                    className="px-2 py-1 bg-[#fbf9f6] border border-[#d8cec4] rounded text-xs font-semibold"
                                  >
                                    <option value="normal">Normale</option>
                                    <option value="high">Alta</option>
                                    <option value="urgent">Urgente</option>
                                  </select>
                                </div>
                                {isReadyToShip ? (
                                  <div className="mt-2 p-2.5 bg-emerald-50 border border-emerald-300 rounded text-emerald-950 space-y-0.5">
                                    <div className="font-bold text-[10px] uppercase text-emerald-800 flex items-center gap-1">
                                      <MapPin className="w-3 h-3" />
                                      <span>Indirizzo Spedizione (Pronto)</span>
                                    </div>
                                    <div>{order.customer?.indirizzo}</div>
                                    <div>
                                      {order.customer?.cap} {order.customer?.citta} ({order.customer?.provincia})
                                    </div>
                                    {order.customer?.noteSpedizione && (
                                      <div className="text-[11px] italic">Note: {order.customer.noteSpedizione}</div>
                                    )}
                                  </div>
                                ) : (
                                  <div className="mt-2 p-2 bg-[#fbf9f6] border border-[#eee7de] rounded text-[11px] text-[#8c7b6d]">
                                    Indirizzo di spedizione visibile esclusivamente nello stato <strong>Pronto per spedizione</strong>.
                                  </div>
                                )}
                              </div>

                              {/* 2. Album Principale */}
                              <div className="bg-white rounded-lg border border-[#dfd6cb] p-3.5 space-y-1.5">
                                <div className="font-bold uppercase tracking-wider text-[10px] text-[#8c5a2b] border-b border-[#eee7de] pb-1 flex items-center gap-1">
                                  <BookOpen className="w-3.5 h-3.5" />
                                  <span>Album Principale & Personalizzazione</span>
                                </div>
                                <div><strong>Formato:</strong> {order.album.formato}</div>
                                <div><strong>Tipologia Blocco:</strong> {order.album.tipologiaBlocco}</div>
                                <div><strong>Carta:</strong> {order.album.tipologiaCarta}</div>
                                <div><strong>Numero Pagine:</strong> {order.album.numeroInterni || 30}</div>
                                <div><strong>Modello Cover:</strong> {order.album.modello}</div>
                                <div><strong>Materiale / Colore:</strong> {order.album.materiale} / {order.album.colore}</div>
                                <div>
                                  <strong>Personalizzazione:</strong>{' '}
                                  {pers.tecnica || 'Nessuna'}
                                  {pers.simbolo ? ` · Simbolo: ${pers.simbolo}` : ''}
                                  {pers.colore ? ` · Colore: ${pers.colore}` : ''}
                                </div>
                                <div><strong>Font:</strong> {order.album.fontSelect || '-'}</div>
                                {order.album.indicazioniPersonalizzazione && (
                                  <div className="p-2 bg-[#fbf6ee] border border-[#e8dac9] rounded">
                                    <strong>Testo:</strong> "{order.album.indicazioniPersonalizzazione}"
                                  </div>
                                )}
                                {order.album.personalizzazioneFodera && (
                                  <div><strong>Fodera Interna:</strong> {order.album.personalizzazioneFodera}</div>
                                )}
                              </div>

                              {/* 3. Impaginazione */}
                              <div className="bg-white rounded-lg border border-[#dfd6cb] p-3.5 space-y-2">
                                <div className="font-bold uppercase tracking-wider text-[10px] text-[#8c5a2b] border-b border-[#eee7de] pb-1 flex items-center gap-1">
                                  <Sparkles className="w-3.5 h-3.5" />
                                  <span>Impaginazione</span>
                                </div>
                                <div><strong>Modalità:</strong> {getLayoutModeLabel(order.layoutMode)}</div>
                                <div className="space-y-1">
                                  <label className="block font-semibold text-[#2b231e]">Stato Impaginazione:</label>
                                  <select
                                    value={lStatus}
                                    onChange={e =>
                                      onUpdateProductionDetails(order.id, {
                                        layoutStatus: e.target.value as LayoutWorkStatus
                                      })
                                    }
                                    className="w-full px-2.5 py-1.5 bg-[#fbf9f6] border border-[#d8cec4] rounded text-xs font-semibold"
                                  >
                                    {LAYOUT_STATUS_OPTIONS.map(opt => (
                                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                                    ))}
                                  </select>
                                </div>
                                <div>
                                  <strong>Lavorazione Grafica Bottega:</strong>{' '}
                                  {order.needsManualLayout ? 'Sì (Incarico interno)' : 'No'}
                                </div>

                                {/* Mini Album inside column if present */}
                                {hasMini && (
                                  <div className="pt-2 mt-2 border-t border-[#eee7de] space-y-1">
                                    <div className="font-bold uppercase tracking-wider text-[10px] text-indigo-800">
                                      Mini Album ({order.miniAlbum.quantity} pz)
                                    </div>
                                    <div><strong>Formato & Blocco:</strong> {order.miniAlbum.formato} · {order.miniAlbum.tipologiaBlocco}</div>
                                    <div><strong>Carta & Pagine:</strong> {order.miniAlbum.tipologiaCarta} · {order.miniAlbum.numeroInterni} pag.</div>
                                    <div>
                                      <strong>Cover:</strong>{' '}
                                      {order.miniAlbum.abbinatoCover
                                        ? 'Abbinata all’album principale'
                                        : `${order.miniAlbum.modello} · ${order.miniAlbum.materiale} · ${order.miniAlbum.colore}`}
                                    </div>
                                    {order.miniAlbum.indicazioniPersonalizzazione && (
                                      <div><strong>Testo:</strong> "{order.miniAlbum.indicazioniPersonalizzazione}" ({order.miniAlbum.fontSelect})</div>
                                    )}
                                    {order.miniAlbum.informazioniAggiuntive && (
                                      <div className="text-[#78675a]">{order.miniAlbum.informazioniAggiuntive}</div>
                                    )}
                                  </div>
                                )}
                              </div>
                            </div>

                            {/* Packaging & Single Photo Groups */}
                            {(hasPackagings || hasSinglePhotos) && (
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                {hasPackagings && (
                                  <div className="bg-white rounded-lg border border-[#dfd6cb] p-3.5 space-y-2">
                                    <div className="font-bold uppercase tracking-wider text-[10px] text-[#8c5a2b] border-b border-[#eee7de] pb-1 flex items-center gap-1">
                                      <Package className="w-3.5 h-3.5" />
                                      <span>Packaging ({order.packagings.length})</span>
                                    </div>
                                    <div className="space-y-2">
                                      {order.packagings.map((pkg, i) => (
                                        <div key={pkg.id || i} className="p-2.5 bg-[#fbf9f6] rounded border border-[#eee7de]">
                                          <div className="font-bold text-[#2b231e]">
                                            {pkg.quantity || 1}× {pkg.modello} — {pkg.materiale} ({pkg.colore})
                                          </div>
                                          {pkg.info && <div className="text-[11px] text-[#78675a] mt-0.5">{pkg.info}</div>}
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                )}

                                {hasSinglePhotos && (
                                  <div className="bg-white rounded-lg border border-[#dfd6cb] p-3.5 space-y-2">
                                    <div className="font-bold uppercase tracking-wider text-[10px] text-teal-800 border-b border-[#eee7de] pb-1 flex items-center gap-1">
                                      <ImageIcon className="w-3.5 h-3.5" />
                                      <span>Gruppi di Foto Singole ({order.photoGroups.length})</span>
                                    </div>
                                    <div className="space-y-2">
                                      {order.photoGroups.map((group, i) => (
                                        <div key={group.id || i} className="p-2.5 bg-[#fbf9f6] rounded border border-[#eee7de] space-y-1">
                                          <div className="font-bold text-[#2b231e]">
                                            Gruppo {i + 1}: {group.label || 'Stampe Singole'}
                                          </div>
                                          <div>
                                            <strong>Formato:</strong> {group.formato} · <strong>Carta:</strong> {group.carta} ·{' '}
                                            <strong>Copie per foto:</strong> {group.quantity} ·{' '}
                                            <strong>File:</strong> {group.files?.length || 0}
                                          </div>
                                          {group.packagingModello && group.packagingModello !== 'Nessuna' && (
                                            <div className="text-teal-900">
                                              <strong>Packaging dedicato:</strong> {group.packagingQuantity || 1}× {group.packagingModello} ({group.packagingMateriale} {group.packagingColore})
                                            </div>
                                          )}
                                          <div className="text-[#8c5a2b]">
                                            <strong>Indicazioni stampa:</strong> {group.indicazioni || 'Nessuna'}
                                          </div>
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                )}
                              </div>
                            )}

                            {/* Files/Dropbox & Internal Notes (Staff-only manual notes) */}
                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                              {/* File & Dropbox */}
                              <div className="bg-white rounded-lg border border-[#dfd6cb] p-3.5 space-y-2.5">
                                <div className="font-bold uppercase tracking-wider text-[10px] text-[#8c5a2b] border-b border-[#eee7de] pb-1">
                                  File Caricati & Cartella Dropbox
                                </div>
                                <div>
                                  <strong>Totale file:</strong> {totalFilesCount} ({albumFilesCount} album, {singleFilesCount} foto singole)
                                </div>
                                {(albumFilesCount > 0 || singleFilesCount > 0) && (
                                  <div className="max-h-32 overflow-y-auto bg-[#fbf9f6] p-2 rounded border border-[#eee7de] space-y-1 font-mono text-[10px]">
                                    {(order.album?.printFiles || []).map((f, idx) => (
                                      <div key={f.id || idx} className="flex items-center justify-between gap-2">
                                        <span className="truncate">Album: {f.name}</span>
                                        {f.uploadId && (
                                          <button
                                            type="button"
                                            onClick={() => void downloadUploadedFileFromServer(f.uploadId!, f.name)}
                                            className="px-1.5 py-0.5 bg-white border border-[#d8cec4] rounded text-[#8c5a2b] font-sans font-semibold inline-flex items-center gap-0.5 cursor-pointer shrink-0"
                                          >
                                            <Download className="w-3 h-3" />
                                            <span>Scarica</span>
                                          </button>
                                        )}
                                      </div>
                                    ))}
                                    {(order.photoGroups || []).flatMap((g, gIdx) =>
                                      (g.files || []).map((f, fIdx) => (
                                        <div key={f.id || `${gIdx}-${fIdx}`} className="flex items-center justify-between gap-2">
                                          <span className="truncate">G{gIdx + 1}: {f.name}</span>
                                          {f.uploadId && (
                                            <button
                                              type="button"
                                              onClick={() => void downloadUploadedFileFromServer(f.uploadId!, f.name)}
                                              className="px-1.5 py-0.5 bg-white border border-[#d8cec4] rounded text-[#8c5a2b] font-sans font-semibold inline-flex items-center gap-0.5 cursor-pointer shrink-0"
                                            >
                                              <Download className="w-3 h-3" />
                                              <span>Scarica</span>
                                            </button>
                                          )}
                                        </div>
                                      ))
                                    )}
                                  </div>
                                )}
                                <div className="space-y-1.5 pt-1">
                                  <label className="block font-semibold text-[#2b231e]">Link Cartella Dropbox:</label>
                                  <div className="flex gap-1.5">
                                    <input
                                      type="url"
                                      value={dropboxDrafts[order.id] ?? order.dropboxUrl ?? ''}
                                      onChange={e =>
                                        setDropboxDrafts(prev => ({ ...prev, [order.id]: e.target.value }))
                                      }
                                      placeholder="https://www.dropbox.com/..."
                                      className="flex-1 px-2.5 py-1.5 bg-[#fbf9f6] border border-[#d8cec4] rounded text-[11px]"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => handleSaveDropbox(order)}
                                      className="px-2.5 py-1.5 bg-[#2b231e] text-white rounded text-[11px] font-semibold cursor-pointer"
                                    >
                                      Salva
                                    </button>
                                  </div>
                                  {dropboxError[order.id] && (
                                    <div className="text-[11px] text-rose-700 flex items-center gap-1">
                                      <AlertTriangle className="w-3 h-3" />
                                      <span>{dropboxError[order.id]}</span>
                                    </div>
                                  )}
                                  {hasDropbox && (
                                    <a
                                      href={order.dropboxUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 hover:underline"
                                    >
                                      <span>Apri cartella Dropbox</span>
                                      <ExternalLink className="w-3 h-3" />
                                    </a>
                                  )}
                                </div>
                              </div>

                              {/* Note Interne (solo personale Bottega Liber) */}
                              <div className="bg-white rounded-lg border border-[#dfd6cb] p-3.5 space-y-2.5">
                                <div className="font-bold uppercase tracking-wider text-[10px] text-[#8c5a2b] border-b border-[#eee7de] pb-1 flex items-center gap-1">
                                  <MessageSquare className="w-3.5 h-3.5" />
                                  <span>Note Interne (Personale Bottega Liber)</span>
                                </div>
                                <div className="space-y-1.5 max-h-32 overflow-y-auto">
                                  {(order.noteInterne || []).length === 0 ? (
                                    <div className="text-[11px] text-[#8c7b6d] italic">Nessuna nota interna scritta dal personale.</div>
                                  ) : (
                                    order.noteInterne!.map((note, idx) => (
                                      <div key={idx} className="p-2 bg-[#fbf9f6] border border-[#eee7de] rounded text-[11px] text-[#2b231e]">
                                        {note}
                                      </div>
                                    ))
                                  )}
                                </div>
                                <form onSubmit={e => handleSaveNote(e, order.id)} className="flex gap-1.5">
                                  <input
                                    type="text"
                                    value={noteDrafts[order.id] || ''}
                                    onChange={e =>
                                      setNoteDrafts(prev => ({ ...prev, [order.id]: e.target.value }))
                                    }
                                    placeholder="Scrivi una nota interna (solo personale Bottega Liber)..."
                                    className="flex-1 px-2.5 py-1.5 bg-[#fbf9f6] border border-[#d8cec4] rounded text-[11px]"
                                  />
                                  <button
                                    type="submit"
                                    className="px-2.5 py-1.5 bg-[#b88a56] hover:bg-[#a67a47] text-white rounded text-[11px] font-semibold cursor-pointer"
                                  >
                                    Aggiungi
                                  </button>
                                </form>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
