import {
  AlbumConfig,
  MiniAlbumConfig,
  PackagingItem,
  SinglePhotoGroup,
  LayoutMode,
  CustomerData,
  OrderPriority
} from '../types';

export interface ValidationResult {
  valid: boolean;
  errorsByField: Record<string, string>;
  firstErrorStep?: number;
  firstErrorElementId?: string;
  message: string;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_RE = /^[+\d\s().-]{7,20}$/;
const CAP_RE = /^\d{5}$/;
const PROV_RE = /^[A-Za-z]{2}$/;
const CF_RE = /^[A-Za-z]{6}\d{2}[A-Za-z]\d{2}[A-Za-z]\d{3}[A-Za-z]$/;
const PIVA_RE = /^\d{11}$/;
const SDI_RE = /^[A-Za-z0-9]{7}$/;
const ALLOWED_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.tif', '.tiff', '.pdf', '.zip']);

export function isValidExtension(fileName: string): boolean {
  const lower = (fileName || '').toLowerCase();
  const dot = lower.lastIndexOf('.');
  if (dot === -1) return false;
  return ALLOWED_EXTENSIONS.has(lower.slice(dot));
}

export function getMinPhotosForBottegaLiber(numeroInterni: number): number {
  const pages = Math.max(20, Number(numeroInterni) || 30);
  return Math.ceil(pages / 2);
}

export function validateStep1(album: AlbumConfig): ValidationResult {
  const errorsByField: Record<string, string> = {};
  if (!album.formato?.trim()) {
    errorsByField['album.formato'] = 'Seleziona il formato dell’album.';
  }
  const firstKey = Object.keys(errorsByField)[0];
  return {
    valid: !firstKey,
    errorsByField,
    firstErrorStep: firstKey ? 1 : undefined,
    firstErrorElementId: firstKey ? `field-${firstKey}` : undefined,
    message: firstKey ? errorsByField[firstKey] : ''
  };
}

export function validateStep2(album: AlbumConfig): ValidationResult {
  const errorsByField: Record<string, string> = {};
  if (!album.tipologiaBlocco?.trim()) {
    errorsByField['album.tipologiaBlocco'] = 'Seleziona la tipologia blocco.';
  }
  if (!album.tipologiaCarta?.trim()) {
    errorsByField['album.tipologiaCarta'] = 'Seleziona la tipologia carta.';
  }
  if (!album.numeroInterni || album.numeroInterni < 20) {
    errorsByField['album.numeroInterni'] = 'Seleziona il numero di pagine interne.';
  }
  if (!album.modello?.trim()) {
    errorsByField['album.modello'] = 'Seleziona il modello copertina.';
  }
  if (!album.materiale?.trim()) {
    errorsByField['album.materiale'] = 'Seleziona il materiale della copertina.';
  }
  if (!album.colore?.trim()) {
    errorsByField['album.colore'] = 'Seleziona il colore della copertina.';
  }
  if (!album.personalizzazioneCover?.trim()) {
    errorsByField['album.personalizzazioneCover'] = 'Seleziona un’opzione per la personalizzazione cover.';
  } else if (album.personalizzazioneCover !== 'Nessuna') {
    if (!album.simboloPersonalizzazione?.trim()) {
      errorsByField['album.simboloPersonalizzazione'] = 'Specifica il simbolo o tecnica di personalizzazione.';
    }
    if (!album.colorePersonalizzazione?.trim()) {
      errorsByField['album.colorePersonalizzazione'] = 'Seleziona il colore della personalizzazione.';
    }
    if (!album.fontSelect?.trim()) {
      errorsByField['album.fontSelect'] = 'Seleziona il font per la personalizzazione.';
    }
    if (!album.indicazioniPersonalizzazione?.trim()) {
      errorsByField['album.indicazioniPersonalizzazione'] = 'Inserisci il testo o le indicazioni per la cover (obbligatorio).';
    }
  }

  const firstKey = Object.keys(errorsByField)[0];
  return {
    valid: !firstKey,
    errorsByField,
    firstErrorStep: firstKey ? 2 : undefined,
    firstErrorElementId: firstKey ? `field-${firstKey}` : undefined,
    message: firstKey ? errorsByField[firstKey] : ''
  };
}

export function validateStep3(miniAlbum: MiniAlbumConfig): ValidationResult {
  const errorsByField: Record<string, string> = {};
  if (!miniAlbum.enabled) {
    return { valid: true, errorsByField, message: '' };
  }
  if (!miniAlbum.quantity || miniAlbum.quantity < 1) {
    errorsByField['miniAlbum.quantity'] = 'Indica la quantità di Mini Album (minimo 1).';
  }
  if (!miniAlbum.formato?.trim()) {
    errorsByField['miniAlbum.formato'] = 'Seleziona il formato del Mini Album.';
  }
  if (!miniAlbum.tipologiaBlocco?.trim()) {
    errorsByField['miniAlbum.tipologiaBlocco'] = 'Seleziona la tipologia blocco del Mini Album.';
  }
  if (!miniAlbum.tipologiaCarta?.trim()) {
    errorsByField['miniAlbum.tipologiaCarta'] = 'Seleziona la carta del Mini Album.';
  }
  if (!miniAlbum.numeroInterni || miniAlbum.numeroInterni < 20) {
    errorsByField['miniAlbum.numeroInterni'] = 'Seleziona il numero di pagine del Mini Album.';
  }
  if (!miniAlbum.informazioniAggiuntive?.trim()) {
    errorsByField['miniAlbum.informazioniAggiuntive'] = 'Compila le informazioni aggiuntive Mini Album (o scrivi "Nessuna").';
  }
  if (!miniAlbum.abbinatoCover) {
    if (!miniAlbum.modello?.trim()) {
      errorsByField['miniAlbum.modello'] = 'Seleziona il modello copertina del Mini Album.';
    }
    if (!miniAlbum.materiale?.trim()) {
      errorsByField['miniAlbum.materiale'] = 'Seleziona il materiale del Mini Album.';
    }
    if (!miniAlbum.colore?.trim()) {
      errorsByField['miniAlbum.colore'] = 'Seleziona il colore del Mini Album.';
    }
    if (!miniAlbum.personalizzazioneCover?.trim()) {
      errorsByField['miniAlbum.personalizzazioneCover'] = 'Seleziona la personalizzazione del Mini Album.';
    }
    if (miniAlbum.personalizzazioneCover && miniAlbum.personalizzazioneCover !== 'Nessuna') {
      if (!miniAlbum.fontSelect?.trim()) {
        errorsByField['miniAlbum.fontSelect'] = 'Seleziona il font del Mini Album.';
      }
      if (!miniAlbum.indicazioniPersonalizzazione?.trim()) {
        errorsByField['miniAlbum.indicazioniPersonalizzazione'] = 'Inserisci il testo di personalizzazione del Mini Album.';
      }
    }
  }

  const firstKey = Object.keys(errorsByField)[0];
  return {
    valid: !firstKey,
    errorsByField,
    firstErrorStep: firstKey ? 3 : undefined,
    firstErrorElementId: firstKey ? `field-${firstKey}` : undefined,
    message: firstKey ? errorsByField[firstKey] : ''
  };
}

export function validateStep4(packagings: PackagingItem[]): ValidationResult {
  const errorsByField: Record<string, string> = {};
  packagings.forEach((pkg, idx) => {
    if (!pkg.modello?.trim()) {
      errorsByField[`packaging.${idx}.modello`] = `Confezione ${idx + 1}: seleziona il modello.`;
    }
    if (!pkg.materiale?.trim()) {
      errorsByField[`packaging.${idx}.materiale`] = `Confezione ${idx + 1}: seleziona il materiale.`;
    }
    if (!pkg.colore?.trim()) {
      errorsByField[`packaging.${idx}.colore`] = `Confezione ${idx + 1}: seleziona il colore.`;
    }
    if (!pkg.quantity || pkg.quantity < 1) {
      errorsByField[`packaging.${idx}.quantity`] = `Confezione ${idx + 1}: quantità minima 1.`;
    }
    if (!pkg.info?.trim()) {
      errorsByField[`packaging.${idx}.info`] = `Confezione ${idx + 1}: compila le note o scrivi "Nessuna".`;
    }
  });

  const firstKey = Object.keys(errorsByField)[0];
  return {
    valid: !firstKey,
    errorsByField,
    firstErrorStep: firstKey ? 4 : undefined,
    firstErrorElementId: firstKey ? `field-${firstKey}` : undefined,
    message: firstKey ? errorsByField[firstKey] : ''
  };
}

export function validateStep5(layoutMode: LayoutMode, album: AlbumConfig): ValidationResult {
  const errorsByField: Record<string, string> = {};
  if (layoutMode !== 'ready_file' && layoutMode !== 'bottega_liber') {
    errorsByField['layoutMode'] = 'Seleziona una modalità di impaginazione valida.';
  }

  const files = album.printFiles || [];
  if (layoutMode === 'ready_file') {
    if (files.length === 0) {
      errorsByField['album.printFiles'] = 'Carica almeno 1 file pronto per la stampa.';
    }
  } else if (layoutMode === 'bottega_liber') {
    const minPhotos = getMinPhotosForBottegaLiber(album.numeroInterni || 30);
    if (files.length < minPhotos) {
      errorsByField['album.printFiles'] = `Per l’impaginazione Bottega Liber servono almeno ${minPhotos} foto originali (1 per facciata/spread da ${album.numeroInterni || 30} pag.). Caricate: ${files.length}.`;
    }
  }

  const invalidExt = files.find(f => !isValidExtension(f.name));
  if (invalidExt) {
    errorsByField['album.printFiles'] = `Formato file non supportato (${invalidExt.name}). Usa JPG, PNG, TIFF, PDF o ZIP.`;
  }

  const failedUpload = files.find(f => f.integrityStatus === 'uploading' || f.integrityStatus === 'failed');
  if (failedUpload) {
    errorsByField['album.printFiles'] = `Attendi il completamento del caricamento per ${failedUpload.name} (o ricaricalo in caso di errore).`;
  }

  const firstKey = Object.keys(errorsByField)[0];
  return {
    valid: !firstKey,
    errorsByField,
    firstErrorStep: firstKey ? 5 : undefined,
    firstErrorElementId: firstKey ? `field-${firstKey}` : undefined,
    message: firstKey ? errorsByField[firstKey] : ''
  };
}

export function validateStep6(photoGroups: SinglePhotoGroup[]): ValidationResult {
  const errorsByField: Record<string, string> = {};
  photoGroups.forEach((group, idx) => {
    if (!group.formato?.trim()) {
      errorsByField[`photoGroup.${idx}.formato`] = `Gruppo ${idx + 1}: seleziona il formato stampa.`;
    }
    if (!group.carta?.trim()) {
      errorsByField[`photoGroup.${idx}.carta`] = `Gruppo ${idx + 1}: seleziona il tipo di carta.`;
    }
    if (!group.quantity || group.quantity < 1) {
      errorsByField[`photoGroup.${idx}.quantity`] = `Gruppo ${idx + 1}: indica almeno 1 copia per foto.`;
    }
    if (!group.packagingModello?.trim()) {
      errorsByField[`photoGroup.${idx}.packagingModello`] = `Gruppo ${idx + 1}: scegli un packaging dedicato o seleziona "Nessuna".`;
    } else if (group.packagingModello !== 'Nessuna') {
      if (!group.packagingMateriale?.trim()) {
        errorsByField[`photoGroup.${idx}.packagingMateriale`] = `Gruppo ${idx + 1}: seleziona il materiale del packaging.`;
      }
      if (!group.packagingColore?.trim()) {
        errorsByField[`photoGroup.${idx}.packagingColore`] = `Gruppo ${idx + 1}: seleziona il colore del packaging.`;
      }
      if (!group.packagingQuantity || group.packagingQuantity < 1) {
        errorsByField[`photoGroup.${idx}.packagingQuantity`] = `Gruppo ${idx + 1}: indica la quantità packaging (minimo 1).`;
      }
    }
    if (!group.files || group.files.length === 0) {
      errorsByField[`photoGroup.${idx}.files`] = `Gruppo ${idx + 1}: carica almeno 1 file fotografico.`;
    } else {
      const badExt = group.files.find(f => !isValidExtension(f.name));
      if (badExt) {
        errorsByField[`photoGroup.${idx}.files`] = `Gruppo ${idx + 1}: formato file non supportato (${badExt.name}).`;
      }
      const pending = group.files.find(f => f.integrityStatus === 'uploading' || f.integrityStatus === 'failed');
      if (pending) {
        errorsByField[`photoGroup.${idx}.files`] = `Gruppo ${idx + 1}: attendi il completamento del caricamento per ${pending.name}.`;
      }
    }
    if (!group.indicazioni?.trim()) {
      errorsByField[`photoGroup.${idx}.indicazioni`] = `Gruppo ${idx + 1}: compila le Indicazioni di stampa (o scrivi "Nessuna").`;
    }
  });

  const firstKey = Object.keys(errorsByField)[0];
  return {
    valid: !firstKey,
    errorsByField,
    firstErrorStep: firstKey ? 6 : undefined,
    firstErrorElementId: firstKey ? `field-${firstKey}` : undefined,
    message: firstKey ? errorsByField[firstKey] : ''
  };
}

export function validateStep7(customer: CustomerData, priority: OrderPriority): ValidationResult {
  const errorsByField: Record<string, string> = {};

  if (!['normal', 'high', 'urgent'].includes(priority)) {
    errorsByField['priority'] = 'Seleziona una priorità di lavorazione.';
  }
  if (!customer.nomeCliente?.trim()) {
    errorsByField['customer.nomeCliente'] = 'Inserisci nome e cognome (o intestazione studio).';
  }
  if (!customer.email?.trim() || !EMAIL_RE.test(customer.email.trim())) {
    errorsByField['customer.email'] = 'Inserisci un indirizzo email valido.';
  }
  if (!customer.telefono?.trim() || !PHONE_RE.test(customer.telefono.trim())) {
    errorsByField['customer.telefono'] = 'Inserisci un numero di telefono valido.';
  }
  if (!customer.indirizzo?.trim()) {
    errorsByField['customer.indirizzo'] = 'Inserisci l’indirizzo di spedizione.';
  }
  if (!customer.cap?.trim() || !CAP_RE.test(customer.cap.trim())) {
    errorsByField['customer.cap'] = 'Il CAP deve essere composto da 5 cifre.';
  }
  if (!customer.citta?.trim()) {
    errorsByField['customer.citta'] = 'Inserisci la città di destinazione.';
  }
  if (!customer.provincia?.trim() || !PROV_RE.test(customer.provincia.trim())) {
    errorsByField['customer.provincia'] = 'La provincia deve essere di 2 lettere (es. MI, FI, BA).';
  }
  if (!customer.codiceFiscale?.trim() || !CF_RE.test(customer.codiceFiscale.trim())) {
    errorsByField['customer.codiceFiscale'] = 'Inserisci un Codice Fiscale italiano valido (16 caratteri).';
  }
  if (!customer.nomeEvento?.trim()) {
    errorsByField['customer.nomeEvento'] = 'Inserisci il nome dell’evento o del servizio.';
  }
  if (!customer.dataEvento?.trim()) {
    errorsByField['customer.dataEvento'] = 'Seleziona la data dell’evento.';
  }

  if (customer.richiestaFattura) {
    if (!customer.partitaIva?.trim() || !PIVA_RE.test(customer.partitaIva.trim())) {
      errorsByField['customer.partitaIva'] = 'La Partita IVA deve contenere 11 cifre.';
    }
    const hasValidSdi = Boolean(customer.codiceSdi?.trim() && SDI_RE.test(customer.codiceSdi.trim()));
    const hasValidPec = Boolean(customer.pec?.trim() && EMAIL_RE.test(customer.pec.trim()));
    if (!hasValidSdi && !hasValidPec) {
      errorsByField['customer.codiceSdi'] = 'Con fattura richiesta inserisci un Codice SDI (7 caratteri) oppure una PEC valida.';
    }
  }

  const firstKey = Object.keys(errorsByField)[0];
  return {
    valid: !firstKey,
    errorsByField,
    firstErrorStep: firstKey ? 7 : undefined,
    firstErrorElementId: firstKey ? `field-${firstKey}` : undefined,
    message: firstKey ? errorsByField[firstKey] : ''
  };
}

export function validateStep(
  step: number,
  state: {
    album: AlbumConfig;
    miniAlbum: MiniAlbumConfig;
    packagings: PackagingItem[];
    layoutMode: LayoutMode;
    photoGroups: SinglePhotoGroup[];
    customer: CustomerData;
    priority: OrderPriority;
    verifiedData?: boolean;
    termsAccepted?: boolean;
  }
): ValidationResult {
  if (step === 1) return validateStep1(state.album);
  if (step === 2) return validateStep2(state.album);
  if (step === 3) return validateStep3(state.miniAlbum);
  if (step === 4) return validateStep4(state.packagings);
  if (step === 5) return validateStep5(state.layoutMode, state.album);
  if (step === 6) return validateStep6(state.photoGroups);
  if (step === 7) return validateStep7(state.customer, state.priority);
  if (step === 8) {
    const errorsByField: Record<string, string> = {};
    if (!state.verifiedData) {
      errorsByField['review.verifiedData'] = 'Conferma di aver verificato tutti i dati dell’ordine.';
    }
    if (!state.termsAccepted) {
      errorsByField['review.termsAccepted'] = 'Accetta i Termini di Servizio e la Privacy Policy.';
    }
    const firstKey = Object.keys(errorsByField)[0];
    return {
      valid: !firstKey,
      errorsByField,
      firstErrorStep: firstKey ? 8 : undefined,
      firstErrorElementId: firstKey ? `field-${firstKey}` : undefined,
      message: firstKey ? errorsByField[firstKey] : ''
    };
  }
  return { valid: true, errorsByField: {}, message: '' };
}

export function validateFullOrder(state: {
  album: AlbumConfig;
  miniAlbum: MiniAlbumConfig;
  packagings: PackagingItem[];
  layoutMode: LayoutMode;
  photoGroups: SinglePhotoGroup[];
  customer: CustomerData;
  priority: OrderPriority;
  verifiedData?: boolean;
  termsAccepted?: boolean;
}): ValidationResult {
  const stepsToCheck = [1, 2, 3, 4, 5, 6, 7];
  if (state.verifiedData !== undefined || state.termsAccepted !== undefined) {
    stepsToCheck.push(8);
  }
  for (const step of stepsToCheck) {
    const res = validateStep(step, state);
    if (!res.valid) return res;
  }
  return { valid: true, errorsByField: {}, message: '' };
}
