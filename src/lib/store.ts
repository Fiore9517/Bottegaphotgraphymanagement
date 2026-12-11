import {
  OrderRecord,
  OrderStatus,
  OrderPriority,
  LayoutWorkStatus,
  PhotographerProfile,
  UserRole,
  UserAccount,
  ClientPriceList,
  PriceListDefinition,
  MarketingLead,
  CouponDefinition
} from '../types';
import {
  syncAdminPhotographersToServer,
  syncAdminOrdersToServer,
  syncAdminClientsToServer,
  syncAdminPriceListsToServer,
  syncAdminCouponsToServer,
  syncAdminLeadsToServer,
  updateProductionOrderOnServer,
  bulkUpdateProductionStatusOnServer
} from './apiClient';
import { isDemoLoginEnabled } from './supabaseClient';
import { clearCatalogCache } from './catalogStore';

// ONLY UI preference keys are permitted in localStorage
const STORAGE_CURRENT_ROLE_KEY = 'bottega_liber_current_role';
const STORAGE_REFERRAL_CODE_KEY = 'bottega_liber_active_referral';

const LEGACY_DATA_STORAGE_KEYS = [
  'bottega_liber_orders_v1',
  'bottega_liber_photographers_v1',
  'bottega_liber_users_v1',
  'bottega_liber_current_user',
  'bottega_liber_pricelists_v1',
  'bottega_liber_pricelists_v2',
  'bottega_liber_leads_v1',
  'bottega_liber_coupons_v1',
  'bottega_liber_dynamic_catalog_v1',
  'bottega_liber_dynamic_catalog_v2',
  'bottega_liber_pricing_rules_v1',
  'bottega_liber_pricing_rules_v2'
];

export function purgeLegacyDataFromLocalStorage(): void {
  if (typeof window === 'undefined') return;
  try {
    for (const key of LEGACY_DATA_STORAGE_KEYS) {
      window.localStorage.removeItem(key);
    }
  } catch {
    // ignore storage access issues
  }
}

purgeLegacyDataFromLocalStorage();

export const INITIAL_USERS: UserAccount[] = [
  {
    id: 'user-admin',
    email: 'admin@bottegaliber.it',
    name: 'Amministrazione Bottega Liber',
    role: 'admin',
    phone: '+39 045 1234567',
    priceList: 'standard_public',
    approvalStatus: 'approved',
    createdAt: '2026-01-01T08:00:00Z'
  },
  {
    id: 'user-production',
    email: 'produzione@bottegaliber.it',
    name: 'Laboratorio Produzione Bottega Liber',
    role: 'production_operator',
    priceList: 'standard_public',
    approvalStatus: 'approved',
    createdAt: '2026-01-05T08:00:00Z'
  },
  {
    id: 'user-photo-1',
    email: 'info@studioluceombre.it',
    name: 'Matteo Marini (Studio Luce & Ombre)',
    role: 'photographer',
    phone: '+39 06 87654321',
    photographerProfileId: 'photo-1',
    priceList: 'photographer_b2b',
    approvalStatus: 'approved',
    assignedDiscountPercent: 25,
    createdAt: '2026-02-15T09:30:00Z'
  },
  {
    id: 'user-photo-2',
    email: 'chiara@rossifotografia.it',
    name: 'Chiara Rossi (Rossi Fotografia)',
    role: 'photographer',
    phone: '+39 02 98765432',
    photographerProfileId: 'photo-2',
    priceList: 'photographer_b2b',
    approvalStatus: 'approved',
    assignedDiscountPercent: 25,
    createdAt: '2026-03-10T11:00:00Z'
  },
  {
    id: 'user-client-1',
    email: 'giulia.moretti@gmail.com',
    name: 'Giulia Moretti',
    role: 'private_client',
    phone: '+39 340 1234567',
    affiliatedPhotographerCode: 'LUCE26',
    affiliatedPhotographerStudio: 'Studio Fotografico Luce & Ombre',
    priceList: 'affiliated_client',
    approvalStatus: 'approved',
    assignedDiscountPercent: 10,
    createdAt: '2026-04-05T14:20:00Z',
    shippingAddress: {
      indirizzo: 'Via Garibaldi 42',
      citta: 'Firenze',
      cap: '50123',
      provincia: 'FI',
      codiceFiscale: 'MRTGLI88A41D612K'
    }
  },
  {
    id: 'user-client-2',
    email: 'marco.bianchi@gmail.com',
    name: 'Marco Bianchi',
    role: 'private_client',
    phone: '+39 335 7766554',
    priceList: 'standard_public',
    approvalStatus: 'approved',
    assignedDiscountPercent: 0,
    createdAt: '2026-05-12T16:45:00Z',
    shippingAddress: {
      indirizzo: 'Via Nazionale 88',
      citta: 'Milano',
      cap: '20124',
      provincia: 'MI',
      codiceFiscale: 'BNCMRA82C10F205W'
    }
  },
  {
    id: 'user-client-pending',
    email: 'francesca.neri@gmail.com',
    name: 'Francesca Neri (Nuova Registrazione)',
    role: 'private_client',
    phone: '+39 349 9988776',
    priceList: 'standard_public',
    approvalStatus: 'pending',
    affiliatedPhotographerCode: 'ROSSI26',
    createdAt: '2026-06-01T10:00:00Z'
  },
  {
    id: 'user-photo-pending',
    email: 'info@studiobiancowedding.it',
    name: 'Davide Bianco (Studio Bianco Wedding)',
    role: 'photographer',
    phone: '+39 080 5544332',
    photographerProfileId: 'photo-pending-1',
    priceList: 'photographer_b2b',
    approvalStatus: 'pending',
    createdAt: '2026-06-02T11:30:00Z'
  }
];

export const INITIAL_PHOTOGRAPHERS: PhotographerProfile[] = [
  {
    id: 'photo-1',
    nomeStudio: 'Studio Fotografico Luce & Ombre',
    titolare: 'Matteo Marini',
    email: 'info@studioluceombre.it',
    telefono: '+39 06 87654321',
    referralCode: 'LUCE26',
    scontoPercentuale: 25,
    provvigionePercentuale: 15,
    statoApprovazione: 'approved',
    pagamentoDifferitoAbilitato: true
  },
  {
    id: 'photo-2',
    nomeStudio: 'Rossi Fotografia Fine Art',
    titolare: 'Chiara Rossi',
    email: 'chiara@rossifotografia.it',
    telefono: '+39 02 98765432',
    referralCode: 'ROSSI26',
    scontoPercentuale: 25,
    provvigionePercentuale: 12,
    statoApprovazione: 'approved',
    pagamentoDifferitoAbilitato: false
  },
  {
    id: 'photo-3',
    nomeStudio: 'Vianello Wedding Studio',
    titolare: 'Elena Vianello',
    email: 'elena@vianellostudio.com',
    telefono: '+39 041 5544332',
    referralCode: 'VIANELLO',
    scontoPercentuale: 30,
    provvigionePercentuale: 15,
    statoApprovazione: 'approved',
    pagamentoDifferitoAbilitato: true
  },
  {
    id: 'photo-4',
    nomeStudio: 'Bellini & Co. Studio',
    titolare: 'Marco Bellini',
    email: 'marco@belliniphoto.it',
    telefono: '+39 055 4433221',
    referralCode: 'BELLINI',
    scontoPercentuale: 20,
    provvigionePercentuale: 10,
    statoApprovazione: 'pending',
    pagamentoDifferitoAbilitato: false
  },
  {
    id: 'photo-pending-1',
    nomeStudio: 'Studio Bianco Wedding',
    titolare: 'Davide Bianco',
    email: 'info@studiobiancowedding.it',
    telefono: '+39 080 5544332',
    referralCode: 'BIANCO26',
    scontoPercentuale: 25,
    provvigionePercentuale: 15,
    statoApprovazione: 'pending',
    pagamentoDifferitoAbilitato: false
  }
];

export const INITIAL_ORDERS: OrderRecord[] = [
  {
    id: 'ord-101',
    orderNumber: 'BL-2026-000101',
    createdAt: '2026-11-18T10:14:00Z',
    updatedAt: '2026-11-19T14:20:00Z',
    status: 'in_production',
    priority: 'high',
    customer: {
      nomeCliente: 'Giulia & Alessandro Moretti',
      email: 'giulia.moretti@gmail.com',
      telefono: '+39 340 1234567',
      indirizzo: 'Via Garibaldi 42',
      citta: 'Firenze',
      cap: '50123',
      provincia: 'FI',
      codiceFiscale: 'MRTGLI88A41D612K',
      richiestaFattura: false,
      nomeEvento: 'Matrimonio Giulia & Alessandro',
      dataEvento: '2026-09-12'
    },
    layoutMode: 'ready_file',
    layoutStatus: 'file_pronto',
    dropboxUrl: 'https://www.dropbox.com/sh/bottegaliber-demo/BL-2026-000101',
    album: {
      formato: '30x30',
      tipologiaBlocco: 'Traditional',
      tipologiaCarta: 'Fineart',
      numeroInterni: 34,
      personalizzazioneFodera: 'Iniziali dorate G&A',
      modello: 'Wood',
      materiale: 'Rustic',
      colore: 'Tortora',
      personalizzazioneCover: 'Laser',
      simboloPersonalizzazione: 'Laser',
      colorePersonalizzazione: 'Legno naturale',
      fontSelect: 'Mirrabella',
      indicazioniPersonalizzazione: 'Incisione laser: Giulia & Alessandro - 12 Settembre 2026',
      printFiles: [
        { id: 'pf-101-1', name: 'BL-101-Imp-01-17.pdf', sizeBytes: 42500000 },
        { id: 'pf-101-2', name: 'BL-101-Imp-18-34.pdf', sizeBytes: 44100000 }
      ]
    },
    miniAlbum: {
      enabled: true,
      quantity: 2,
      formato: '20x20',
      tipologiaBlocco: 'Traditional',
      tipologiaCarta: 'Fineart',
      numeroInterni: 34,
      informazioniAggiuntive: 'Coppia album genitori identica all album sposi',
      abbinatoCover: true,
      modello: 'Wood',
      materiale: 'Rustic',
      colore: 'Tortora',
      personalizzazioneCover: 'Laser',
      fontSelect: 'Mirrabella',
      indicazioniPersonalizzazione: 'Giulia & Alessandro',
      pricePerUnit: 87.5
    },
    packagings: [
      {
        id: 'pkg-1',
        modello: 'WOODBOX',
        materiale: 'Rustic',
        colore: 'Tortora',
        quantity: 1,
        info: 'Cofanetto legno con chiusura magnetica per album sposi 30x30',
        pricePerUnit: 55
      }
    ],
    photoGroups: [],
    referralCode: 'LUCE26',
    photographerId: 'photo-1',
    photographerStudioName: 'Studio Fotografico Luce & Ombre',
    utmSource: 'photographer_referral',
    discountAmount: 0,
    subtotal: 565,
    taxAmount: 101.89,
    totalAmount: 565,
    paymentMethod: 'stripe',
    paymentStatus: 'paid',
    approvedForProduction: true,
    approvedForProductionAt: '2026-11-18T11:00:00Z',
    approvedForProductionBy: 'Amministrazione Bottega Liber',
    noteInterne: ['File di stampa verificati, risoluzione ottima.', 'Incisione legno programmata per venerdì.'],
    pdfGenerated: true,
    needsManualLayout: false
  },
  {
    id: 'ord-102',
    orderNumber: 'BL-2026-000102',
    createdAt: '2026-11-19T16:30:00Z',
    updatedAt: '2026-11-20T09:10:00Z',
    status: 'to_layout',
    priority: 'normal',
    customer: {
      nomeCliente: 'Francesca De Luca',
      email: 'f.deluca@outlook.it',
      telefono: '+39 333 9876543',
      indirizzo: 'Corso Vittorio Emanuele 110',
      citta: 'Bari',
      cap: '70122',
      provincia: 'BA',
      codiceFiscale: 'DLCFNC90T55A662X',
      richiestaFattura: true,
      partitaIva: '07891230721',
      codiceSdi: 'M5UXCR1',
      nomeEvento: 'Battesimo Edoardo',
      dataEvento: '2026-10-04'
    },
    layoutMode: 'bottega_liber',
    layoutStatus: 'da_impaginare',
    dropboxUrl: 'https://www.dropbox.com/sh/bottegaliber-demo/BL-2026-000102',
    album: {
      formato: '25x25',
      tipologiaBlocco: 'Photobook',
      tipologiaCarta: 'SuperiorMatte',
      numeroInterni: 30,
      personalizzazioneFodera: '',
      modello: 'Apulia',
      materiale: 'Canvas',
      colore: 'Sabbia',
      personalizzazioneCover: 'Pumo (Azzurro)',
      simboloPersonalizzazione: 'Pumo',
      colorePersonalizzazione: 'Azzurro',
      fontSelect: 'Baskerville',
      indicazioniPersonalizzazione: 'Edoardo - Il mio primo anno',
      printFiles: [
        { id: 'pf-102-1', name: 'Scatti_Battesimo_01.jpg', sizeBytes: 12400000 },
        { id: 'pf-102-2', name: 'Scatti_Battesimo_02.jpg', sizeBytes: 11800000 },
        { id: 'pf-102-3', name: 'Scatti_Battesimo_03.jpg', sizeBytes: 13200000 }
      ]
    },
    miniAlbum: {
      enabled: false,
      quantity: 0,
      formato: '20x20',
      tipologiaBlocco: 'Photobook',
      tipologiaCarta: 'SuperiorMatte',
      numeroInterni: 30,
      informazioniAggiuntive: '',
      abbinatoCover: true,
      modello: '',
      materiale: '',
      colore: '',
      personalizzazioneCover: '',
      fontSelect: '',
      indicazioniPersonalizzazione: '',
      pricePerUnit: 0
    },
    packagings: [
      {
        id: 'pkg-2',
        modello: 'PAPER BOX',
        materiale: 'Carta',
        colore: 'Basic',
        quantity: 1,
        info: 'Scatola rigida su misura',
        pricePerUnit: 30
      }
    ],
    photoGroups: [
      {
        id: 'fs-1',
        label: 'Stampe ricordo per nonni',
        formato: '15x21',
        carta: 'SuperiorMatte',
        quantity: 2,
        packagingModello: 'COTTON BAG',
        packagingMateriale: 'Cotone',
        packagingColore: 'Naturale',
        packagingQuantity: 2,
        indicazioni: 'Stampe con bordino bianco 3mm',
        files: [
          { id: 'sg-102-1', name: 'Nonni_01.jpg', sizeBytes: 8500000 },
          { id: 'sg-102-2', name: 'Nonni_02.jpg', sizeBytes: 8900000 },
          { id: 'sg-102-3', name: 'Nonni_03.jpg', sizeBytes: 9100000 }
        ],
        unitPrice: 2.5,
        totalPrice: 45
      }
    ],
    utmSource: 'instagram',
    discountAmount: 0,
    subtotal: 420,
    taxAmount: 75.74,
    totalAmount: 420,
    paymentMethod: 'stripe',
    paymentStatus: 'paid',
    approvedForProduction: true,
    approvedForProductionAt: '2026-11-19T17:00:00Z',
    approvedForProductionBy: 'Amministrazione Bottega Liber',
    noteInterne: [],
    pdfGenerated: true,
    needsManualLayout: true
  },
  {
    id: 'ord-103',
    orderNumber: 'BL-2026-000103',
    createdAt: '2026-11-21T09:00:00Z',
    updatedAt: '2026-11-24T17:15:00Z',
    status: 'ready',
    priority: 'urgent',
    customer: {
      nomeCliente: 'Lorenzo & Elena Visconti',
      email: 'lorenzo.visconti@gmail.com',
      telefono: '+39 348 4455667',
      indirizzo: 'Via Brera 28',
      citta: 'Milano',
      cap: '20121',
      provincia: 'MI',
      codiceFiscale: 'VSCLNZ87E14F205P',
      richiestaFattura: false,
      nomeEvento: 'Matrimonio Lorenzo & Elena',
      dataEvento: '2026-08-29'
    },
    layoutMode: 'ready_file',
    layoutStatus: 'file_pronto',
    dropboxUrl: 'https://www.dropbox.com/sh/bottegaliber-demo/BL-2026-000103',
    album: {
      formato: '30x30',
      tipologiaBlocco: 'Traditional',
      tipologiaCarta: 'Fineart',
      numeroInterni: 40,
      personalizzazioneFodera: '',
      modello: 'Reef',
      materiale: 'Elegance',
      colore: 'Canapa',
      personalizzazioneCover: 'Transfer Oro',
      simboloPersonalizzazione: 'Transfer',
      colorePersonalizzazione: 'Oro',
      fontSelect: 'Mirrabella',
      indicazioniPersonalizzazione: 'Lorenzo & Elena',
      printFiles: [
        { id: 'pf-103-1', name: 'BL-103-MasterPrint.pdf', sizeBytes: 98000000 }
      ]
    },
    miniAlbum: {
      enabled: false,
      quantity: 0,
      formato: '20x20',
      tipologiaBlocco: 'Traditional',
      tipologiaCarta: 'Fineart',
      numeroInterni: 30,
      informazioniAggiuntive: '',
      abbinatoCover: true,
      modello: '',
      materiale: '',
      colore: '',
      personalizzazioneCover: '',
      fontSelect: '',
      indicazioniPersonalizzazione: '',
      pricePerUnit: 0
    },
    packagings: [
      {
        id: 'pkg-3',
        modello: 'PAPER BOX',
        materiale: 'Carta',
        colore: 'Basic',
        quantity: 2,
        info: 'Doppia scatola protettiva imballo studio',
        pricePerUnit: 30
      },
      {
        id: 'pkg-4',
        modello: 'COTTON BAG',
        materiale: 'Cotone',
        colore: 'Naturale',
        quantity: 2,
        info: 'Sacchetto cotone coordinato',
        pricePerUnit: 12
      }
    ],
    photoGroups: [
      {
        id: 'fs-3',
        label: 'Stampe Tavolo Confettata',
        formato: '15x21',
        carta: 'SuperiorMatte',
        quantity: 2,
        packagingModello: 'COTTON BAG',
        packagingMateriale: 'Cotone',
        packagingColore: 'Naturale',
        packagingQuantity: 1,
        indicazioni: 'Taglio vivo senza bordo',
        files: [
          { id: 'sg-103-1', name: 'Confettata_01.jpg', sizeBytes: 7200000 },
          { id: 'sg-103-2', name: 'Confettata_02.jpg', sizeBytes: 7400000 },
          { id: 'sg-103-3', name: 'Confettata_03.jpg', sizeBytes: 7100000 }
        ],
        unitPrice: 2.2,
        totalPrice: 13.2
      }
    ],
    referralCode: 'ROSSI26',
    photographerId: 'photo-2',
    photographerStudioName: 'Rossi Fotografia Fine Art',
    utmSource: 'photographer_referral',
    discountAmount: 0,
    subtotal: 495,
    taxAmount: 89.26,
    totalAmount: 495,
    paymentMethod: 'stripe',
    paymentStatus: 'paid',
    approvedForProduction: true,
    approvedForProductionAt: '2026-11-21T10:00:00Z',
    approvedForProductionBy: 'Amministrazione Bottega Liber',
    noteInterne: ['Controllo qualità superato. Imballato per corriere espresso.'],
    pdfGenerated: true,
    needsManualLayout: false
  }
];

let photographersInMemory: PhotographerProfile[] = isDemoLoginEnabled()
  ? [...INITIAL_PHOTOGRAPHERS]
  : [];

let ordersInMemory: OrderRecord[] = isDemoLoginEnabled()
  ? [...INITIAL_ORDERS]
  : [];

export function getStoredPhotographers(): PhotographerProfile[] {
  return photographersInMemory;
}

export function savePhotographers(photographers: PhotographerProfile[]) {
  photographersInMemory = [...photographers];
  if (getCurrentUser()?.role === 'admin') {
    void syncAdminPhotographersToServer(photographersInMemory, getStoredUsers());
  }
}

function sanitizeFileForStorage(file: import('../types').SinglePhotoFile): import('../types').SinglePhotoFile {
  if (file.dataUrl && file.dataUrl.length > 10240) {
    const { dataUrl, ...rest } = file;
    return rest;
  }
  return file;
}

export function sanitizeOrderForStorage(order: OrderRecord): OrderRecord {
  return {
    ...order,
    album: {
      ...order.album,
      printFiles: (order.album?.printFiles || []).map(sanitizeFileForStorage)
    },
    photoGroups: (order.photoGroups || []).map(group => ({
      ...group,
      files: (group.files || []).map(sanitizeFileForStorage)
    }))
  };
}

function normalizeOrderRecord(order: any): OrderRecord {
  const cleaned = { ...order };
  if (cleaned.statusHistory) {
    delete cleaned.statusHistory;
  }
  if (cleaned.layoutMode === 'self_service') {
    cleaned.layoutMode = 'ready_file';
    cleaned.layoutStatus = 'file_pronto';
  }
  if (!cleaned.priority) {
    cleaned.priority = 'normal';
  }
  return sanitizeOrderForStorage(cleaned as OrderRecord);
}

export function hydrateOrdersFromServer(orders: OrderRecord[]): void {
  ordersInMemory = (orders || []).map(normalizeOrderRecord);
}

export function getStoredOrders(): OrderRecord[] {
  return ordersInMemory;
}

export function saveOrders(orders: OrderRecord[]) {
  ordersInMemory = orders.map(normalizeOrderRecord);
  if (getCurrentUser()?.role === 'admin') {
    void syncAdminOrdersToServer(ordersInMemory);
  }
}

export function getOrderStatusLabel(status: OrderStatus): string {
  switch (status) {
    case 'draft': return 'Bozza';
    case 'awaiting_files': return 'In attesa file';
    case 'awaiting_payment': return 'In attesa pagamento';
    case 'to_layout': return 'Da impaginare';
    case 'in_layout': return 'In impaginazione';
    case 'in_production': return 'In produzione';
    case 'ready': return 'Pronto per spedizione';
    case 'shipped': return 'Spedito';
    case 'completed': return 'Completato';
    case 'cancelled': return 'Annullato';
    default: return status;
  }
}

export function getLayoutStatusLabel(status: LayoutWorkStatus): string {
  switch (status) {
    case 'file_pronto': return 'File pronto';
    case 'da_impaginare': return 'Da impaginare';
    case 'bozza_inviata': return 'Bozza inviata';
    case 'bozza_approvata': return 'Bozza approvata';
    default: return status;
  }
}

export function inferOrderLayoutStatus(order: OrderRecord): LayoutWorkStatus {
  if (order.layoutStatus) return order.layoutStatus;
  if (order.layoutMode === 'ready_file') return 'file_pronto';
  if (order.status === 'to_layout' || order.status === 'in_layout') return 'da_impaginare';
  if (order.status === 'in_production' || order.status === 'ready' || order.status === 'shipped' || order.status === 'completed') {
    return 'bozza_approvata';
  }
  return 'da_impaginare';
}

export function parsePersonalizationParts(album: OrderRecord['album']): {
  tecnica: string;
  simbolo: string;
  colore: string;
} {
  const tecnica = album.personalizzazioneCover || '';
  if (!tecnica || tecnica === 'Nessuna') {
    return { tecnica: '', simbolo: album.simboloPersonalizzazione || '', colore: album.colorePersonalizzazione || '' };
  }
  let simbolo = album.simboloPersonalizzazione || '';
  let colore = album.colorePersonalizzazione || '';
  if (!simbolo || !colore) {
    const parenMatch = tecnica.match(/^([^(]+)\(([^)]+)\)$/);
    if (parenMatch) {
      if (!simbolo) simbolo = parenMatch[1].trim();
      if (!colore) colore = parenMatch[2].trim();
    } else if (tecnica.toLowerCase().startsWith('transfer ')) {
      if (!simbolo) simbolo = 'Transfer';
      if (!colore) colore = tecnica.slice(9).trim();
    } else {
      if (!simbolo) simbolo = tecnica;
    }
  }
  return { tecnica, simbolo, colore };
}

export function sanitizeOrderForProduction(order: OrderRecord): OrderRecord {
  const isReadyForShipping = order.status === 'ready';
  return {
    ...order,
    referralCode: undefined,
    photographerId: undefined,
    photographerStudioName: undefined,
    couponCode: undefined,
    discountAmount: 0,
    prioritySurchargeAmount: 0,
    subtotal: 0,
    taxAmount: 0,
    totalAmount: 0,
    manualCommissionPercentSnapshot: undefined,
    manualCommissionAmount: undefined,
    appliedPriceList: undefined,
    customer: {
      nomeCliente: order.customer?.nomeCliente || '',
      email: '',
      telefono: '',
      indirizzo: isReadyForShipping ? (order.customer?.indirizzo || '') : '',
      citta: isReadyForShipping ? (order.customer?.citta || '') : '',
      cap: isReadyForShipping ? (order.customer?.cap || '') : '',
      provincia: isReadyForShipping ? (order.customer?.provincia || '') : '',
      codiceFiscale: '',
      partitaIva: undefined,
      codiceSdi: undefined,
      pec: undefined,
      richiestaFattura: false,
      nomeEvento: order.customer?.nomeEvento || '',
      dataEvento: order.customer?.dataEvento || '',
      noteSpedizione: isReadyForShipping ? order.customer?.noteSpedizione : undefined
    },
    miniAlbum: {
      ...order.miniAlbum,
      pricePerUnit: 0
    },
    packagings: (order.packagings || []).map(p => ({ ...p, pricePerUnit: 0 })),
    photoGroups: (order.photoGroups || []).map(g => ({ ...g, unitPrice: 0, totalPrice: 0 })),
    selectedExtras: (order.selectedExtras || []).map(ex => ({ ...ex, unitPrice: 0 }))
  };
}

export function addOrder(newOrder: OrderRecord): OrderRecord {
  const current = getStoredOrders();
  const updated = [newOrder, ...current];
  saveOrders(updated);
  return newOrder;
}

export function updateOrderStatus(orderId: string, newStatus: OrderRecord['status']): OrderRecord | null {
  const current = getStoredOrders();
  const actor = getCurrentUser();
  const nowIso = new Date().toISOString();
  let updatedOrder: OrderRecord | null = null;
  const updated = current.map(o => {
    if (o.id === orderId) {
      updatedOrder = {
        ...o,
        status: newStatus,
        updatedAt: nowIso
      };
      return updatedOrder;
    }
    return o;
  });
  if (updatedOrder) {
    saveOrders(updated);
    if (actor?.role === 'production_operator' || actor?.role === 'admin') {
      void updateProductionOrderOnServer(orderId, { status: newStatus });
    }
  }
  return updatedOrder;
}

export function bulkUpdateOrderStatus(orderIds: string[], newStatus: OrderStatus): OrderRecord[] {
  if (!orderIds.length) return [];
  const idSet = new Set(orderIds);
  const current = getStoredOrders();
  const actor = getCurrentUser();
  const nowIso = new Date().toISOString();
  const updatedList: OrderRecord[] = [];
  const nextOrders = current.map(o => {
    if (!idSet.has(o.id)) return o;
    const nextOrder: OrderRecord = {
      ...o,
      status: newStatus,
      updatedAt: nowIso
    };
    updatedList.push(nextOrder);
    return nextOrder;
  });
  saveOrders(nextOrders);
  if (actor?.role === 'production_operator' || actor?.role === 'admin') {
    void bulkUpdateProductionStatusOnServer(orderIds, newStatus);
  }
  return updatedList;
}

export function updateOrderProductionDetails(
  orderId: string,
  updates: {
    layoutStatus?: LayoutWorkStatus;
    dropboxUrl?: string;
    priority?: OrderPriority;
    status?: OrderStatus;
  }
): OrderRecord | null {
  const current = getStoredOrders();
  const actor = getCurrentUser();
  const nowIso = new Date().toISOString();
  let updatedOrder: OrderRecord | null = null;
  const nextOrders = current.map(o => {
    if (o.id !== orderId) return o;
    updatedOrder = {
      ...o,
      ...updates,
      updatedAt: nowIso
    };
    return updatedOrder;
  });
  if (updatedOrder) {
    saveOrders(nextOrders);
    if (actor?.role === 'production_operator' || actor?.role === 'admin') {
      void updateProductionOrderOnServer(orderId, updates);
    }
  }
  return updatedOrder;
}

export function updateOrderPriority(orderId: string, priority: NonNullable<OrderRecord['priority']>): OrderRecord | null {
  return updateOrderProductionDetails(orderId, { priority });
}

export function addOrderInternalNote(orderId: string, noteText: string): OrderRecord | null {
  const actor = getCurrentUser();
  if (!actor || (actor.role !== 'admin' && actor.role !== 'production_operator')) {
    return null;
  }
  const trimmed = noteText.trim();
  if (!trimmed) return null;

  const current = getStoredOrders();
  const formatted = `[${new Date().toLocaleDateString('it-IT')} - ${actor.name}] ${trimmed}`;
  let updatedOrder: OrderRecord | null = null;
  const updated = current.map(o => {
    if (o.id === orderId) {
      const notes = [...(o.noteInterne || []), formatted];
      updatedOrder = {
        ...o,
        noteInterne: notes,
        updatedAt: new Date().toISOString()
      };
      return updatedOrder;
    }
    return o;
  });
  if (updatedOrder) {
    saveOrders(updated);
    if (actor.role === 'production_operator' || actor.role === 'admin') {
      void updateProductionOrderOnServer(orderId, { noteInterneText: formatted });
    }
  }
  return updatedOrder;
}

// Active referral code persistence
export function getActiveReferralCode(): string {
  try {
    // Check URL first
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const ref = params.get('ref') || params.get('fotografo');
      if (ref) {
        localStorage.setItem(STORAGE_REFERRAL_CODE_KEY, ref.toUpperCase());
        return ref.toUpperCase();
      }
    }
    return localStorage.getItem(STORAGE_REFERRAL_CODE_KEY) || '';
  } catch {
    return '';
  }
}

export function setActiveReferralCode(code: string) {
  try {
    localStorage.setItem(STORAGE_REFERRAL_CODE_KEY, code.toUpperCase());
  } catch (e) {
    console.error(e);
  }
}

export function findPhotographerByReferral(code: string): PhotographerProfile | null {
  if (!code) return null;
  const list = getStoredPhotographers();
  return list.find(p => p.referralCode.toUpperCase() === code.trim().toUpperCase() && p.statoApprovazione === 'approved') || null;
}

// Current User Role Simulation & Persistence
export function getCurrentRole(): UserRole {
  try {
    const user = getCurrentUser();
    if (user) return user.role;
    return (localStorage.getItem(STORAGE_CURRENT_ROLE_KEY) as UserRole) || 'private_client';
  } catch {
    return 'private_client';
  }
}

export function setCurrentRole(role: UserRole) {
  try {
    localStorage.setItem(STORAGE_CURRENT_ROLE_KEY, role);
  } catch (e) {
    console.error(e);
  }
}

let usersInMemory: UserAccount[] = isDemoLoginEnabled()
  ? [...INITIAL_USERS]
  : [];

export function getStoredUsers(): UserAccount[] {
  return usersInMemory;
}

export function saveUsers(users: UserAccount[]) {
  usersInMemory = [...users];
  if (getCurrentUser()?.role === 'admin') {
    void syncAdminClientsToServer(usersInMemory);
  }
}

let activeUserInMemory: UserAccount | null = null;

export function getCurrentUser(): UserAccount | null {
  return activeUserInMemory;
}

export function setCurrentUser(user: UserAccount | null) {
  activeUserInMemory = user;
  try {
    if (user) {
      localStorage.setItem(STORAGE_CURRENT_ROLE_KEY, user.role);
    }
  } catch (e) {
    console.error('Error updating role preference', e);
  }
}

export function loginUser(email: string): UserAccount | null {
  if (!isDemoLoginEnabled()) return null;
  const users = getStoredUsers();
  const found = users.find(u => u.email.toLowerCase().trim() === email.toLowerCase().trim());
  if (found) {
    setCurrentUser(found);
    return found;
  }
  return null;
}

export function clearSensitiveInMemoryCaches(): void {
  purgeLegacyDataFromLocalStorage();
  clearCatalogCache();
  ordersInMemory = isDemoLoginEnabled() ? [...INITIAL_ORDERS] : [];
  photographersInMemory = isDemoLoginEnabled() ? [...INITIAL_PHOTOGRAPHERS] : [];
  usersInMemory = isDemoLoginEnabled() ? [...INITIAL_USERS] : [];
  priceListsInMemory = isDemoLoginEnabled() ? [...INITIAL_PRICE_LISTS] : [];
  leadsInMemory = isDemoLoginEnabled() ? [...INITIAL_MARKETING_LEADS] : [];
  couponsInMemory = isDemoLoginEnabled() ? [...INITIAL_COUPONS] : [];
}

export function logoutUser() {
  setCurrentUser(null);
  setCurrentRole('private_client');
  clearSensitiveInMemoryCaches();
}

export function registerUser(params: {
  email: string;
  name: string;
  role: UserRole;
  phone?: string;
  referralCode?: string;
  photographerStudioName?: string;
}): UserAccount {
  const users = getStoredUsers();
  const existing = users.find(u => u.email.toLowerCase() === params.email.toLowerCase());
  if (existing) {
    setCurrentUser(existing);
    return existing;
  }

  let priceList: ClientPriceList = 'standard_public';
  let affiliatedPhotographerStudio: string | undefined = undefined;
  let affiliatedPhotographerCode: string | undefined = undefined;
  let photographerProfileId: string | undefined = undefined;
  const approvalStatus: 'pending' | 'approved' = params.role === 'admin' ? 'approved' : 'pending';

  if (params.role === 'photographer') {
    priceList = 'photographer_b2b';
    // Create new photographer profile with 'pending' status
    const photographers = getStoredPhotographers();
    const newRefCode = params.referralCode ? params.referralCode.toUpperCase() : `FOTO${Math.floor(100 + Math.random() * 900)}`;
    const newProfile: PhotographerProfile = {
      id: `photo-${Date.now()}`,
      nomeStudio: params.photographerStudioName || `${params.name} Photography`,
      titolare: params.name,
      email: params.email,
      telefono: params.phone || '+39 000 0000000',
      referralCode: newRefCode,
      scontoPercentuale: 25,
      provvigionePercentuale: 15,
      statoApprovazione: 'pending', // Bottega Liber must approve!
      pagamentoDifferitoAbilitato: false
    };
    photographerProfileId = newProfile.id;
    savePhotographers([...photographers, newProfile]);
  } else if (params.role === 'private_client') {
    if (params.referralCode) {
      const photo = findPhotographerByReferral(params.referralCode);
      if (photo) {
        priceList = 'affiliated_client';
        affiliatedPhotographerCode = photo.referralCode;
        affiliatedPhotographerStudio = photo.nomeStudio;
      }
    }
  }

  const newUser: UserAccount = {
    id: `user-${Date.now()}`,
    email: params.email,
    name: params.name,
    role: params.role,
    phone: params.phone,
    photographerProfileId,
    affiliatedPhotographerCode,
    affiliatedPhotographerStudio,
    priceList,
    approvalStatus,
    assignedDiscountPercent: params.role === 'photographer' ? 25 : (affiliatedPhotographerCode ? 10 : 0),
    createdAt: new Date().toISOString()
  };

  const updated = [...users, newUser];
  saveUsers(updated);
  setCurrentUser(newUser);
  return newUser;
}

export function approveUserClient(
  userId: string,
  priceList: ClientPriceList,
  discountPercent: number = 0,
  assignedPriceListId?: string,
  manualDiscountType: 'percentage' | 'fixed' = 'percentage',
  manualDiscountValue?: number
): UserAccount | null {
  const users = getStoredUsers();
  const idx = users.findIndex(u => u.id === userId);
  if (idx === -1) return null;

  const updated: UserAccount = {
    ...users[idx],
    approvalStatus: 'approved',
    priceList,
    assignedPriceListId: assignedPriceListId || users[idx].assignedPriceListId,
    assignedDiscountPercent: manualDiscountType === 'percentage' ? (manualDiscountValue ?? discountPercent) : 0,
    manualDiscountType,
    manualDiscountValue: manualDiscountValue ?? discountPercent,
    approvalDate: new Date().toISOString()
  };
  users[idx] = updated;
  saveUsers(users);

  const cur = getCurrentUser();
  if (cur && cur.id === userId) {
    setCurrentUser(updated);
  }
  return updated;
}

export function updateClientAccountByAdmin(
  userId: string,
  updates: Partial<UserAccount>
): UserAccount | null {
  const users = getStoredUsers();
  const idx = users.findIndex(u => u.id === userId);
  if (idx === -1) return null;

  const updated: UserAccount = {
    ...users[idx],
    ...updates
  };
  users[idx] = updated;
  saveUsers(users);

  const cur = getCurrentUser();
  if (cur && cur.id === userId) {
    setCurrentUser(updated);
  }
  return updated;
}

export function createPhotographerManually(params: {
  nomeStudio: string;
  titolare: string;
  email: string;
  telefono: string;
  referralCode: string;
  scontoPercentuale: number;
  provvigionePercentuale: number;
  pagamentoDifferitoAbilitato: boolean;
  assignedPriceListId?: string;
  statoApprovazione?: PhotographerProfile['statoApprovazione'];
}): PhotographerProfile {
  const photographers = getStoredPhotographers();
  const newProfile: PhotographerProfile = {
    id: `photo-${Date.now()}`,
    nomeStudio: params.nomeStudio.trim(),
    titolare: params.titolare.trim(),
    email: params.email.trim().toLowerCase(),
    telefono: params.telefono.trim(),
    referralCode: params.referralCode.trim().toUpperCase(),
    scontoPercentuale: params.scontoPercentuale,
    provvigionePercentuale: params.provvigionePercentuale,
    statoApprovazione: params.statoApprovazione || 'approved',
    pagamentoDifferitoAbilitato: params.pagamentoDifferitoAbilitato,
    assignedPriceListId: params.assignedPriceListId || 'plist-b2b-base'
  };
  savePhotographers([newProfile, ...photographers]);

  // Ensure matching UserAccount exists
  const users = getStoredUsers();
  const existingIdx = users.findIndex(u => u.email.toLowerCase() === newProfile.email);
  if (existingIdx === -1) {
    const newUser: UserAccount = {
      id: `user-${Date.now()}`,
      email: newProfile.email,
      name: `${newProfile.titolare} (${newProfile.nomeStudio})`,
      role: 'photographer',
      phone: newProfile.telefono,
      photographerProfileId: newProfile.id,
      priceList: 'photographer_b2b',
      assignedPriceListId: newProfile.assignedPriceListId,
      approvalStatus: newProfile.statoApprovazione,
      assignedDiscountPercent: newProfile.scontoPercentuale,
      manualDiscountType: 'percentage',
      manualDiscountValue: newProfile.scontoPercentuale,
      approvalDate: new Date().toISOString(),
      createdAt: new Date().toISOString()
    };
    saveUsers([...users, newUser]);
  }
  return newProfile;
}

export function updatePhotographerByAdmin(
  photographerId: string,
  updates: Partial<PhotographerProfile>
): PhotographerProfile | null {
  const photographers = getStoredPhotographers();
  const idx = photographers.findIndex(p => p.id === photographerId);
  if (idx === -1) return null;

  const updated: PhotographerProfile = {
    ...photographers[idx],
    ...updates,
    referralCode: updates.referralCode ? updates.referralCode.toUpperCase() : photographers[idx].referralCode
  };
  photographers[idx] = updated;
  savePhotographers(photographers);

  // Sync matching UserAccount
  const users = getStoredUsers();
  const userIdx = users.findIndex(
    u => u.photographerProfileId === photographerId || u.email.toLowerCase() === updated.email.toLowerCase()
  );
  if (userIdx !== -1) {
    users[userIdx] = {
      ...users[userIdx],
      approvalStatus: updated.statoApprovazione,
      assignedDiscountPercent: updated.scontoPercentuale,
      manualDiscountValue: updated.scontoPercentuale,
      assignedPriceListId: updated.assignedPriceListId
    };
    saveUsers(users);
    const cur = getCurrentUser();
    if (cur && cur.id === users[userIdx].id) {
      setCurrentUser(users[userIdx]);
    }
  }
  return updated;
}

export function approvePhotographerStudio(
  photographerId: string,
  referralCode: string,
  discountPercent: number = 25,
  commissionPercent: number = 15,
  deferredPayment: boolean = false,
  assignedPriceListId?: string
): PhotographerProfile | null {
  return updatePhotographerByAdmin(photographerId, {
    referralCode: referralCode.toUpperCase(),
    scontoPercentuale: discountPercent,
    provvigionePercentuale: commissionPercent,
    pagamentoDifferitoAbilitato: deferredPayment,
    assignedPriceListId: assignedPriceListId || 'plist-b2b-base',
    statoApprovazione: 'approved'
  });
}

export function rejectOrSuspendUser(
  userId: string,
  status: 'rejected' | 'suspended' = 'suspended',
  rejectionReason?: string
): UserAccount | null {
  const users = getStoredUsers();
  const idx = users.findIndex(u => u.id === userId);
  if (idx === -1) return null;

  const updated: UserAccount = {
    ...users[idx],
    approvalStatus: status,
    rejectionReason: status === 'rejected' ? (rejectionReason?.trim() || undefined) : undefined
  };
  users[idx] = updated;
  saveUsers(users);

  const cur = getCurrentUser();
  if (cur && cur.id === userId) {
    setCurrentUser(updated);
  }
  return updated;
}

export function getAffiliatedClientsForPhotographer(referralCode: string): UserAccount[] {
  if (!referralCode) return [];
  const users = getStoredUsers();
  return users.filter(
    u => u.role === 'private_client' && u.affiliatedPhotographerCode?.toUpperCase() === referralCode.toUpperCase()
  );
}

export function getAllClients(): UserAccount[] {
  const users = getStoredUsers();
  return users.filter(u => u.role === 'private_client');
}

export function updateUserAffiliation(userId: string, referralCode: string): UserAccount | null {
  const users = getStoredUsers();
  const index = users.findIndex(u => u.id === userId);
  if (index === -1) return null;

  const photo = findPhotographerByReferral(referralCode);
  if (!photo) return null;

  const updatedUser: UserAccount = {
    ...users[index],
    affiliatedPhotographerCode: photo.referralCode,
    affiliatedPhotographerStudio: photo.nomeStudio,
    priceList: 'affiliated_client'
  };

  users[index] = updatedUser;
  saveUsers(users);
  setCurrentUser(updatedUser);
  return updatedUser;
}

// -------------------------------------------------------------
// PRICE LISTS MANAGEMENT
// -------------------------------------------------------------
export const INITIAL_PRICE_LISTS: import('../types').PriceListDefinition[] = [
  {
    id: 'plist-standard',
    code: 'standard_public',
    name: 'Listino Privati Standard',
    targetRole: 'private_client',
    discountType: 'percentage',
    discountValue: 0,
    discountPercent: 0,
    includedProductIds: [],
    productOverrides: {},
    status: 'active',
    description: 'Tariffario base per clienti privati senza affiliazione diretta.',
    isDefault: true
  },
  {
    id: 'plist-affiliated',
    code: 'affiliated_client',
    name: 'Listino Clienti Affiliati (-10%)',
    targetRole: 'private_client',
    discountType: 'percentage',
    discountValue: 10,
    discountPercent: 10,
    includedProductIds: [],
    productOverrides: {},
    status: 'active',
    description: 'Riservato ai clienti privati collegati a un codice referral fotografo.',
    isDefault: false
  },
  {
    id: 'plist-b2b-base',
    code: 'photographer_b2b',
    name: 'Listino Fotografi Base (-25%)',
    targetRole: 'photographer',
    discountType: 'percentage',
    discountValue: 25,
    discountPercent: 25,
    includedProductIds: [],
    productOverrides: {},
    status: 'active',
    description: 'Tariffario riservato per studi fotografici accreditati.',
    isDefault: true
  },
  {
    id: 'plist-b2b-gold',
    code: 'photographer_gold',
    name: 'Listino Fotografi Gold (-30%)',
    targetRole: 'photographer',
    discountType: 'percentage',
    discountValue: 30,
    discountPercent: 30,
    includedProductIds: [],
    productOverrides: {},
    status: 'active',
    description: 'Tariffario premium per studi ad alto volume.',
    isDefault: false
  },
  {
    id: 'plist-wedding-planner',
    code: 'wedding_planner_pro',
    name: 'Listino Wedding Planner (-20%)',
    targetRole: 'wedding_planner',
    discountType: 'percentage',
    discountValue: 20,
    discountPercent: 20,
    includedProductIds: [],
    productOverrides: {},
    status: 'active',
    description: 'Condizioni dedicate per agenzie e wedding planner.',
    isDefault: false
  },
  {
    id: 'plist-promo-fiera',
    code: 'promo_fiera_2026',
    name: 'Listino Promo Stagionale (-15%)',
    targetRole: 'promo',
    discountType: 'percentage',
    discountValue: 15,
    discountPercent: 15,
    validFrom: '2026-01-01',
    validTo: '2026-12-31',
    includedProductIds: [],
    productOverrides: {},
    status: 'active',
    description: 'Campagna promo temporanea con validità annuale.',
    isDefault: false
  }
];

let priceListsInMemory: PriceListDefinition[] = isDemoLoginEnabled()
  ? [...INITIAL_PRICE_LISTS]
  : [];

function normalizePriceList(pl: PriceListDefinition): PriceListDefinition {
  return {
    ...pl,
    discountType: pl.discountType || 'percentage',
    discountValue: pl.discountValue ?? pl.discountPercent ?? 0,
    discountPercent: pl.discountPercent ?? pl.discountValue ?? 0,
    includedProductIds: pl.includedProductIds || [],
    productOverrides: pl.productOverrides || {}
  };
}

export function hydratePriceListsFromServer(
  lists?: PriceListDefinition[] | null,
  assignedOnly?: PriceListDefinition | null
): void {
  if (Array.isArray(lists) && lists.length > 0) {
    priceListsInMemory = lists.map(normalizePriceList);
  } else if (assignedOnly) {
    priceListsInMemory = [normalizePriceList(assignedOnly)];
  }
}

export function getStoredPriceLists(): PriceListDefinition[] {
  return priceListsInMemory;
}

export function savePriceLists(lists: PriceListDefinition[]) {
  priceListsInMemory = lists.map(normalizePriceList);
  if (getCurrentUser()?.role === 'admin') {
    void syncAdminPriceListsToServer(priceListsInMemory);
  }
}

// -------------------------------------------------------------
// MARKETING LEADS & ABANDONED CARTS
// -------------------------------------------------------------
export const INITIAL_MARKETING_LEADS: MarketingLead[] = [
  {
    id: 'lead-1',
    email: 'federica.lorenzo.sposi@gmail.com',
    name: 'Federica & Lorenzo',
    phone: '+39 347 8899001',
    createdAt: '2026-05-10T10:15:00Z',
    lastActiveAt: '2026-05-14T17:40:00Z',
    cartStatus: 'abandoned',
    albumDraftPreview: 'Album 30x30 Wood Rustic Tortora · 30 Interni',
    referralCode: 'LUCE26',
    notes: 'Configurato al 90%, fermi alla scelta della confezione in legno.'
  },
  {
    id: 'lead-2',
    email: 'alessia.conti.wedding@yahoo.it',
    name: 'Alessia Conti',
    phone: '+39 339 1122334',
    createdAt: '2026-05-18T14:20:00Z',
    lastActiveAt: '2026-05-19T11:05:00Z',
    cartStatus: 'active_draft',
    albumDraftPreview: 'Album 25x25 Reef Elegance Salvia · 2 Mini Album',
    referralCode: 'ROSSI26',
    notes: 'In attesa di caricare i file di stampa ad alta risoluzione.'
  },
  {
    id: 'lead-3',
    email: 'stefano.valeri@outlook.it',
    name: 'Stefano Valeri',
    phone: '+39 349 5566778',
    createdAt: '2026-04-28T09:00:00Z',
    lastActiveAt: '2026-05-02T16:30:00Z',
    cartStatus: 'recovered',
    albumDraftPreview: 'Album 30x40 Salt Velvet Notte · Ordine BL-2026-003',
    referralCode: 'LUCE26',
    notes: 'Carrello recuperato dopo promemoria WhatsApp.'
  }
];

let leadsInMemory: MarketingLead[] = isDemoLoginEnabled()
  ? [...INITIAL_MARKETING_LEADS]
  : [];

export function getStoredMarketingLeads(): MarketingLead[] {
  return leadsInMemory;
}

export function saveMarketingLeads(leads: MarketingLead[]) {
  leadsInMemory = [...leads];
  if (getCurrentUser()?.role === 'admin') {
    void syncAdminLeadsToServer(leadsInMemory);
  }
}

// -------------------------------------------------------------
// COUPONS MANAGEMENT
// -------------------------------------------------------------
export const INITIAL_COUPONS: CouponDefinition[] = [
  {
    id: 'coup-1',
    code: 'BENVENUTO10',
    discountType: 'percentage',
    value: 10,
    minOrderAmount: 150,
    validUntil: '2026-12-31',
    usageCount: 14,
    maxUsageLimit: 100,
    status: 'active'
  },
  {
    id: 'coup-2',
    code: 'FIERA2026',
    discountType: 'percentage',
    value: 15,
    minOrderAmount: 200,
    validUntil: '2026-09-30',
    usageCount: 28,
    maxUsageLimit: 50,
    status: 'active'
  },
  {
    id: 'coup-3',
    code: 'PRIMAVERA50',
    discountType: 'fixed',
    value: 50,
    minOrderAmount: 350,
    validUntil: '2026-06-30',
    usageCount: 8,
    maxUsageLimit: 30,
    status: 'active'
  }
];

let couponsInMemory: CouponDefinition[] = isDemoLoginEnabled()
  ? [...INITIAL_COUPONS]
  : [];

export function getStoredCoupons(): CouponDefinition[] {
  return couponsInMemory;
}

export function saveCoupons(coupons: CouponDefinition[]) {
  couponsInMemory = [...coupons];
  if (getCurrentUser()?.role === 'admin') {
    void syncAdminCouponsToServer(couponsInMemory);
  }
}

export function hydrateAdminWorkspaceFromServer(workspace: {
  users?: UserAccount[];
  photographers?: PhotographerProfile[];
  priceLists?: PriceListDefinition[];
  coupons?: CouponDefinition[];
  leads?: MarketingLead[];
}): void {
  if (Array.isArray(workspace.users)) {
    usersInMemory = [...workspace.users];
  }
  if (Array.isArray(workspace.photographers)) {
    photographersInMemory = [...workspace.photographers];
  }
  if (Array.isArray(workspace.priceLists)) {
    priceListsInMemory = workspace.priceLists.map(normalizePriceList);
  }
  if (Array.isArray(workspace.coupons)) {
    couponsInMemory = [...workspace.coupons];
  }
  if (Array.isArray(workspace.leads)) {
    leadsInMemory = [...workspace.leads];
  }
}
