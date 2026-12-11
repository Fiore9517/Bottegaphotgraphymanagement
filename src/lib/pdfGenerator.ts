import { jsPDF } from 'jspdf';
import { OrderRecord } from '../types';
import { LAYOUT_MODES_INFO, ALBUM_FORMATS, PAPER_TYPES } from './catalogData';
import {
  getOrderStatusLabel,
  getLayoutStatusLabel,
  inferOrderLayoutStatus,
  parsePersonalizationParts
} from './store';

function pdfClean(text: string | null | undefined): string {
  if (!text) return '-';
  return String(text)
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/€/g, 'EUR ')
    .replace(/[^\x09\x0A\x0D\x20-\x7E\u00A0-\u00FF]/g, '');
}

function buildOrderConfirmationDoc(order: OrderRecord): jsPDF {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const W = 210;
  const H = 297;
  const M = 14;
  const CW = W - 2 * M;
  let y = 0;

  const DARK = [43, 35, 30];
  const ACC = [184, 138, 86];
  const LIGHT = [249, 246, 241];
  const LINE = [228, 220, 210];
  const GREY = [125, 115, 105];
  const TXT = [40, 32, 28];

  const orderNo = order.orderNumber || 'BL-ORDINE';
  const today = new Date().toLocaleDateString('it-IT');
  const eventDate = order.customer.dataEvento
    ? new Date(order.customer.dataEvento).toLocaleDateString('it-IT')
    : '';
  const prioLabel =
    order.priority === 'urgent' ? 'Urgente' : order.priority === 'high' ? 'Alta' : 'Normale';

  // Header
  doc.setFillColor(DARK[0], DARK[1], DARK[2]);
  doc.rect(0, 0, W, 34, 'F');
  doc.setFillColor(ACC[0], ACC[1], ACC[2]);
  doc.rect(0, 34, W, 1.8, 'F');

  doc.setFillColor(255, 255, 255);
  doc.circle(M + 14, 17, 13, 'F');
  doc.setDrawColor(LINE[0], LINE[1], LINE[2]);
  doc.setLineWidth(0.35);
  doc.circle(M + 14, 17, 12.2, 'S');
  doc.circle(M + 14, 17, 11.2, 'S');

  doc.setDrawColor(DARK[0], DARK[1], DARK[2]);
  doc.setLineWidth(0.38);
  doc.line(M + 7.5, 17, M + 20.5, 17);
  doc.ellipse(M + 10.5, 15.8, 1.5, 0.75, 'S');
  doc.ellipse(M + 14, 15.8, 1.6, 0.8, 'S');
  doc.ellipse(M + 17.5, 15.8, 1.5, 0.75, 'S');
  doc.ellipse(M + 12.2, 18.2, 1.5, 0.75, 'S');
  doc.ellipse(M + 15.8, 18.2, 1.5, 0.75, 'S');

  doc.setTextColor(255, 255, 255);
  doc.setFont('times', 'bold');
  doc.setFontSize(12);
  doc.text('BOTTEGA LIBER', M + 31, 15.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.5);
  doc.setTextColor(ACC[0] + 45, ACC[1] + 45, ACC[2] + 45);
  doc.text('HANDMADE PRODUCT  ·  LEGATORIA D ARTE', M + 31, 20.5);

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text('CONFERMA ORDINE', W - M, 15, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(ACC[0] + 40, ACC[1] + 40, ACC[2] + 40);
  doc.text(pdfClean(`Ordine: ${orderNo}   |   Data: ${today}`), W - M, 22, { align: 'right' });

  if (order.photographerStudioName || order.referralCode) {
    doc.setFontSize(8);
    doc.setTextColor(240, 230, 220);
    doc.text(
      pdfClean(`Fotografo Referente: ${order.photographerStudioName || 'Studio Affiliato'} (Cod. ${order.referralCode || '-'})`),
      W - M,
      28,
      { align: 'right' }
    );
  }

  y = 44;

  function ensureSpace(heightNeeded: number) {
    if (y + heightNeeded > H - 22) {
      doc.addPage();
      y = 16;
    }
  }

  function sectionBar(title: string) {
    ensureSpace(20);
    doc.setFillColor(ACC[0], ACC[1], ACC[2]);
    doc.roundedRect(M, y, CW, 7, 1.2, 1.2, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(255, 255, 255);
    doc.text(pdfClean(title).toUpperCase(), M + 4, y + 4.8);
    y += 9.5;
  }

  function subSectionBar(title: string) {
    ensureSpace(16);
    doc.setFillColor(LIGHT[0], LIGHT[1], LIGHT[2]);
    doc.rect(M, y, CW, 6, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(DARK[0], DARK[1], DARK[2]);
    doc.text(pdfClean(title), M + 3, y + 4.2);
    y += 7.5;
  }

  function renderGridRows(rows: [string, string][]) {
    const validRows = rows.filter(r => r[1] && r[1].trim() !== '');
    const colW = (CW - 4) / 2;
    let i = 0;

    while (i < validRows.length) {
      const a = validRows[i];
      const isLong = (val: string) => val.length > 40 || val.indexOf('\n') > -1;
      const items = [a];

      if (!isLong(a[1]) && i + 1 < validRows.length && !isLong(validRows[i + 1][1])) {
        items.push(validRows[i + 1]);
      }

      const fullWidth = items.length === 1 && isLong(a[1]);
      const width = fullWidth ? CW - 6 : colW - 4;
      let maxLines = 1;
      const wrapped: string[][] = [];

      items.forEach(it => {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.5);
        const ls = doc.splitTextToSize(pdfClean(it[1]), width);
        wrapped.push(ls);
        if (ls.length > maxLines) maxLines = ls.length;
      });

      const rowH = 4.5 + maxLines * 4.2 + 2;
      ensureSpace(rowH);

      items.forEach((it, k) => {
        const x = M + 3 + k * colW;
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7);
        doc.setTextColor(GREY[0], GREY[1], GREY[2]);
        doc.text(pdfClean(it[0]).toUpperCase(), x, y + 3.2);

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.5);
        doc.setTextColor(TXT[0], TXT[1], TXT[2]);
        doc.text(wrapped[k], x, y + 7.2);
      });

      y += rowH;
      doc.setDrawColor(LINE[0], LINE[1], LINE[2]);
      doc.setLineWidth(0.2);
      doc.line(M + 2, y - 0.5, W - M - 2, y - 0.5);

      i += items.length;
    }
  }

  // 1. INFORMAZIONI CLIENTE & EVENTO
  sectionBar('1. Informazioni Cliente, Evento & Priorita');
  const custRows: [string, string][] = [
    ['Cliente / Ordinante', order.customer.nomeCliente],
    ['Email', order.customer.email],
    ['Telefono', order.customer.telefono],
    ['Indirizzo di Spedizione', `${order.customer.indirizzo}, ${order.customer.cap} ${order.customer.citta} (${order.customer.provincia})`],
    ['Codice Fiscale', order.customer.codiceFiscale],
    [
      'Richiesta Fattura',
      order.customer.richiestaFattura
        ? `Si - P.IVA: ${order.customer.partitaIva || '-'} | ${order.customer.codiceSdi ? `SDI: ${order.customer.codiceSdi}` : `PEC: ${order.customer.pec || '-'}`}`
        : 'No (Ricevuta)'
    ],
    ['Priorita Lavorazione', prioLabel]
  ];
  if (order.customer.nomeEvento) {
    custRows.push(['Nome Evento', order.customer.nomeEvento]);
  }
  if (eventDate) {
    custRows.push(['Data Evento', eventDate]);
  }
  renderGridRows(custRows);
  y += 4;

  // 2. CONFIGURAZIONE ALBUM PRINCIPALE
  sectionBar('2. Configurazione Album Principale');
  const formatObj = ALBUM_FORMATS.find(f => f.id === order.album.formato);
  const paperObj = PAPER_TYPES.find(p => p.id === order.album.tipologiaCarta);
  const persParts = parsePersonalizationParts(order.album);
  const albumRows: [string, string][] = [
    ['Formato', `${order.album.formato} (${formatObj?.orientation || 'quadrato'})`],
    ['Tipologia Blocco', order.album.tipologiaBlocco],
    ['Tipologia Carta', paperObj ? paperObj.label : order.album.tipologiaCarta],
    ['Numero Interni / Pagine', `${order.album.numeroInterni || 30} pagine`],
    ['Modello Cover', order.album.modello],
    ['Materiale Copertina', order.album.materiale],
    ['Colore Copertina', order.album.colore],
    ['Personalizzazione Cover', order.album.personalizzazioneCover || 'Nessuna']
  ];
  if (order.album.personalizzazioneCover && order.album.personalizzazioneCover !== 'Nessuna') {
    if (persParts.simbolo || persParts.tecnica) {
      albumRows.push(['Simbolo / Tecnica', persParts.simbolo || persParts.tecnica]);
    }
    if (persParts.colore) {
      albumRows.push(['Colore Personalizzazione', persParts.colore]);
    }
    if (order.album.fontSelect) {
      albumRows.push(['Carattere / Font', order.album.fontSelect]);
    }
    if (order.album.indicazioniPersonalizzazione) {
      albumRows.push(['Indicazioni Personalizzazione', order.album.indicazioniPersonalizzazione]);
    }
  }
  if (order.album.personalizzazioneFodera) {
    albumRows.push(['Personalizzazione Fodera', order.album.personalizzazioneFodera]);
  }
  renderGridRows(albumRows);
  y += 4;

  // 3. MODALITÀ DI IMPAGINAZIONE
  sectionBar('3. Modalita di Impaginazione & File');
  const layoutInfo = LAYOUT_MODES_INFO.find(l => l.id === order.layoutMode);
  const albumFilesCount = (order.album?.printFiles || []).length;
  renderGridRows([
    ['Modalita Scelta', layoutInfo?.title || (order.layoutMode === 'bottega_liber' ? 'Impaginazione a cura di Bottega Liber' : 'File gia impaginato')],
    ['Dettaglio Servizio', order.layoutMode === 'bottega_liber' ? 'Incarico impaginazione artigianale Bottega Liber' : 'File di stampa pronto fornito dal cliente'],
    ['File Album Caricati', `${albumFilesCount} file originali`]
  ]);
  y += 4;

  // 4. MINI ALBUM GENITORI (Se presenti)
  if (order.miniAlbum && order.miniAlbum.enabled && order.miniAlbum.quantity > 0) {
    sectionBar('4. Mini Album Coordinati');
    const miniRows: [string, string][] = [
      ['Quantita Mini Album', `${order.miniAlbum.quantity} copie`],
      ['Formato Mini Album', `${order.miniAlbum.formato} (${order.miniAlbum.tipologiaBlocco})`],
      ['Carta & Pagine', `${order.miniAlbum.tipologiaCarta} - ${order.miniAlbum.numeroInterni} pag.`],
      [
        'Cover Mini Album',
        order.miniAlbum.abbinatoCover
          ? 'Abbinato esattamente alla cover principale'
          : `${order.miniAlbum.modello} / ${order.miniAlbum.materiale} / ${order.miniAlbum.colore}`
      ]
    ];
    if (order.miniAlbum.informazioniAggiuntive) {
      miniRows.push(['Informazioni Aggiuntive', order.miniAlbum.informazioniAggiuntive]);
    }
    renderGridRows(miniRows);
    y += 4;
  }

  // 5. PACKAGING & COFANETTI (Se presenti)
  if (order.packagings && order.packagings.length > 0) {
    sectionBar('5. Packaging & Scatole Artigianali');
    order.packagings.forEach((pkg, idx) => {
      subSectionBar(`Confezione ${idx + 1}: ${pkg.modello}`);
      renderGridRows([
        ['Modello Packaging', pkg.modello],
        ['Materiale & Colore', `${pkg.materiale} / ${pkg.colore}`],
        ['Quantita', `${pkg.quantity || 1} pz`],
        ['Note / Indicazioni', pkg.info || 'Nessuna']
      ]);
    });
    y += 4;
  }

  // 6. GRUPPI DI FOTO SINGOLE (Se presenti)
  if (order.photoGroups && order.photoGroups.length > 0) {
    sectionBar('6. Gruppi di Foto Singole');
    order.photoGroups.forEach((group, idx) => {
      subSectionBar(`Gruppo ${idx + 1}: ${group.label || 'Stampe Singole'}`);
      const filesCount = (group.files || []).length;
      const totalPrints = filesCount * (group.quantity || 1);
      const groupRows: [string, string][] = [
        ['Formato Stampa', group.formato],
        ['Tipo Carta', group.carta],
        ['Quantita Copie per Foto', `${group.quantity || 1} (${totalPrints} stampe totali)`],
        ['File Caricati', `${filesCount} file`]
      ];
      if (group.packagingModello && group.packagingModello !== 'Nessuna') {
        groupRows.push([
          'Packaging Dedicato',
          `${group.packagingModello} (${group.packagingMateriale || ''} ${group.packagingColore || ''}) - q.ta: ${group.packagingQuantity || 1}`
        ]);
      }
      // ALWAYS print Indicazioni di stampa even when "Nessuna"
      groupRows.push(['Indicazioni di stampa', group.indicazioni || 'Nessuna']);
      renderGridRows(groupRows);
    });
    y += 4;
  }

  // 7. RIEPILOGO ECONOMICO
  sectionBar('7. Riepilogo Economico & Pagamento');
  const payRows: [string, string][] = [
    ['Subtotale Prodotti', `EUR ${order.subtotal.toFixed(2)}`],
    [
      'Metodo di Pagamento',
      order.paymentMethod === 'stripe'
        ? 'Carta di Credito / Online (Stripe)'
        : order.paymentMethod === 'paypal'
        ? 'PayPal'
        : order.paymentMethod === 'bank_transfer'
        ? 'Bonifico Bancario'
        : 'Pagamento Differito Fotografo (30gg)'
    ],
    [
      'Stato Pagamento',
      order.paymentStatus === 'paid'
        ? 'Pagato con successo'
        : order.paymentStatus === 'deferred_approved'
        ? 'Approvato con pagamento differito'
        : 'In attesa di accredito'
    ]
  ];
  if (order.prioritySurchargeAmount && order.prioritySurchargeAmount > 0) {
    payRows.push(['Supplemento Priorita', `EUR ${order.prioritySurchargeAmount.toFixed(2)}`]);
  }
  if (order.discountAmount > 0) {
    payRows.push(['Sconto Applicato', `- EUR ${order.discountAmount.toFixed(2)}`]);
  }
  payRows.push(['TOTALE COMPLESSIVO (IVA inc.)', `EUR ${order.totalAmount.toFixed(2)}`]);
  renderGridRows(payRows);
  y += 6;

  // NOTA FINALE
  ensureSpace(24);
  const nota =
    "L'ordine viene elaborato e completato entro 15 giorni lavorativi. Invitiamo a controllare attentamente l'ordine al momento della consegna. Eventuali anomalie o reclami dovranno essere comunicati entro e non oltre 3 giorni dalla ricezione. Bottega Liber cura ogni pezzo con sapienza artigianale made in Italy.";
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(8);
  const nl = doc.splitTextToSize(nota, CW - 12);
  const bh = nl.length * 4.2 + 8;
  doc.setFillColor(LIGHT[0], LIGHT[1], LIGHT[2]);
  doc.setDrawColor(ACC[0], ACC[1], ACC[2]);
  doc.setLineWidth(0.3);
  doc.roundedRect(M, y, CW, bh, 1.5, 1.5, 'FD');
  doc.setTextColor(DARK[0], DARK[1], DARK[2]);
  doc.text(nl, W / 2, y + 5.5, { align: 'center' });

  const nPages = doc.getNumberOfPages();
  for (let p = 1; p <= nPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(LINE[0], LINE[1], LINE[2]);
    doc.setLineWidth(0.3);
    doc.line(M, H - 12, W - M, H - 12);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(GREY[0], GREY[1], GREY[2]);
    doc.text(`Bottega Liber · Conferma Ordine n. ${pdfClean(orderNo)}`, M, H - 7.5);
    doc.text(`Pagina ${p} di ${nPages}`, W - M, H - 7.5, { align: 'right' });
  }

  return doc;
}

export function generateOrderPdfBase64(order: OrderRecord): string {
  const doc = buildOrderConfirmationDoc(order);
  const dataUri = doc.output('datauristring');
  const idx = dataUri.indexOf(',');
  return idx >= 0 ? dataUri.slice(idx + 1) : '';
}

export function generateAndDownloadOrderPdf(order: OrderRecord): void {
  const doc = buildOrderConfirmationDoc(order);
  const safeOrderNo = (order.orderNumber || 'ordine').replace(/[^A-Za-z0-9_-]+/g, '_');
  doc.save(`BottegaLiber-Conferma-Ordine-${safeOrderNo}.pdf`);
}

export function generateProductionSheetPdf(ordersInput: OrderRecord | OrderRecord[]): void {
  const orderList = Array.isArray(ordersInput) ? ordersInput : [ordersInput];
  if (orderList.length === 0) return;

  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const W = 210;
  const H = 297;
  const M = 14;
  const CW = W - 2 * M;

  const DARK = [43, 35, 30];
  const ACC = [184, 138, 86];
  const LIGHT = [249, 246, 241];
  const LINE = [228, 220, 210];
  const GREY = [125, 115, 105];
  const TXT = [40, 32, 28];

  orderList.forEach((order, orderIdx) => {
    if (orderIdx > 0) {
      doc.addPage();
    }

    let y = 0;
    const orderNo = order.orderNumber || 'BL-ORDINE';
    const orderDate = order.createdAt ? new Date(order.createdAt).toLocaleDateString('it-IT') : '-';
    const eventDate = order.customer?.dataEvento ? new Date(order.customer.dataEvento).toLocaleDateString('it-IT') : '-';
    const prioLabel = order.priority === 'urgent' ? 'URGENTE' : order.priority === 'high' ? 'ALTA' : 'Normale';
    const statusLabel = getOrderStatusLabel(order.status);

    doc.setFillColor(DARK[0], DARK[1], DARK[2]);
    doc.rect(0, 0, W, 30, 'F');
    doc.setFillColor(ACC[0], ACC[1], ACC[2]);
    doc.rect(0, 30, W, 1.8, 'F');

    doc.setTextColor(255, 255, 255);
    doc.setFont('times', 'bold');
    doc.setFontSize(13);
    doc.text('BOTTEGA LIBER  ·  SCHEDA PRODUZIONE', M, 13);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(ACC[0] + 45, ACC[1] + 45, ACC[2] + 45);
    doc.text(pdfClean(`Stato: ${statusLabel}   |   Priorita: ${prioLabel}`), M, 21);

    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.text(pdfClean(orderNo), W - M, 13, { align: 'right' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(235, 225, 215);
    doc.text(pdfClean(`Ordine: ${orderDate}  |  Evento: ${eventDate}`), W - M, 21, { align: 'right' });

    y = 38;

    const ensureSpace = (heightNeeded: number) => {
      if (y + heightNeeded > H - 20) {
        doc.addPage();
        y = 16;
      }
    };

    const sectionBar = (title: string) => {
      ensureSpace(18);
      doc.setFillColor(ACC[0], ACC[1], ACC[2]);
      doc.roundedRect(M, y, CW, 6.5, 1.2, 1.2, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(255, 255, 255);
      doc.text(pdfClean(title).toUpperCase(), M + 3.5, y + 4.5);
      y += 8.5;
    };

    const subSectionBar = (title: string) => {
      ensureSpace(14);
      doc.setFillColor(LIGHT[0], LIGHT[1], LIGHT[2]);
      doc.rect(M, y, CW, 5.5, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(DARK[0], DARK[1], DARK[2]);
      doc.text(pdfClean(title), M + 3, y + 3.8);
      y += 7;
    };

    const renderGridRows = (rows: [string, string][]) => {
      const validRows = rows.filter(r => r[1] && r[1].trim() !== '');
      const colW = (CW - 4) / 2;
      let i = 0;
      while (i < validRows.length) {
        const a = validRows[i];
        const isLong = (val: string) => val.length > 38 || val.indexOf('\n') > -1;
        const items = [a];
        if (!isLong(a[1]) && i + 1 < validRows.length && !isLong(validRows[i + 1][1])) {
          items.push(validRows[i + 1]);
        }
        const fullWidth = items.length === 1 && isLong(a[1]);
        const width = fullWidth ? CW - 6 : colW - 4;
        let maxLines = 1;
        const wrapped: string[][] = [];

        items.forEach(it => {
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(8.2);
          const ls = doc.splitTextToSize(pdfClean(it[1]), width);
          wrapped.push(ls);
          if (ls.length > maxLines) maxLines = ls.length;
        });

        const rowH = 4.2 + maxLines * 4 + 1.8;
        ensureSpace(rowH);

        items.forEach((it, k) => {
          const x = M + 3 + k * colW;
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(6.8);
          doc.setTextColor(GREY[0], GREY[1], GREY[2]);
          doc.text(pdfClean(it[0]).toUpperCase(), x, y + 3);

          doc.setFont('helvetica', 'normal');
          doc.setFontSize(8.2);
          doc.setTextColor(TXT[0], TXT[1], TXT[2]);
          doc.text(wrapped[k], x, y + 6.8);
        });

        y += rowH;
        doc.setDrawColor(LINE[0], LINE[1], LINE[2]);
        doc.setLineWidth(0.2);
        doc.line(M + 2, y - 0.5, W - M - 2, y - 0.5);
        i += items.length;
      }
    };

    // 1. DATI ORDINE & PRIORITÀ (ZERO PREZZI O SUPPLEMENTI)
    sectionBar('1. Dati Ordine & Scadenza');
    const orderRows: [string, string][] = [
      ['Numero Ordine', orderNo],
      ['Data Ordine / Data Evento', `${orderDate}  /  ${eventDate}`],
      ['Cliente', order.customer?.nomeCliente || '-'],
      ['Nome Evento', order.customer?.nomeEvento || '-'],
      ['Priorita Lavorazione', prioLabel],
      ['Stato Produzione', statusLabel]
    ];
    if (order.modificationRequest?.status === 'pending') {
      orderRows.push([
        'ATTENZIONE - RICHIESTA MODIFICA CLIENTE',
        order.modificationRequest.message
      ]);
    }
    if (order.status === 'ready' && order.customer?.indirizzo) {
      orderRows.push([
        'Indirizzo di Spedizione (Pronto per spedizione)',
        `${order.customer.indirizzo}, ${order.customer.cap || ''} ${order.customer.citta || ''} (${order.customer.provincia || ''})${
          order.customer.noteSpedizione ? ` — Note: ${order.customer.noteSpedizione}` : ''
        }`
      ]);
    }
    renderGridRows(orderRows);
    y += 3;

    // 2. ALBUM PRINCIPALE & PERSONALIZZAZIONE
    sectionBar('2. Album Principale, Cover & Personalizzazione');
    const formatObj = ALBUM_FORMATS.find(f => f.id === order.album.formato);
    const paperObj = PAPER_TYPES.find(p => p.id === order.album.tipologiaCarta);
    const persParts = parsePersonalizationParts(order.album);
    const albumRows: [string, string][] = [
      ['Formato', `${order.album.formato} (${formatObj?.orientation || 'standard'})`],
      ['Tipologia Blocco', order.album.tipologiaBlocco],
      ['Carta', paperObj ? paperObj.label : order.album.tipologiaCarta],
      ['Numero Pagine', `${order.album.numeroInterni || 30} pagine`],
      ['Modello Cover', order.album.modello],
      ['Materiale & Colore Cover', `${order.album.materiale} / ${order.album.colore}`],
      ['Personalizzazione Cover', order.album.personalizzazioneCover || 'Nessuna']
    ];
    if (order.album.personalizzazioneCover && order.album.personalizzazioneCover !== 'Nessuna') {
      if (persParts.simbolo || persParts.tecnica) {
        albumRows.push(['Tecnica / Simbolo', persParts.simbolo || persParts.tecnica]);
      }
      if (persParts.colore) {
        albumRows.push(['Colore Personalizzazione', persParts.colore]);
      }
      if (order.album.fontSelect) {
        albumRows.push(['Font', order.album.fontSelect]);
      }
      if (order.album.indicazioniPersonalizzazione) {
        albumRows.push(['Testo Personalizzazione', order.album.indicazioniPersonalizzazione]);
      }
    }
    if (order.album.personalizzazioneFodera) {
      albumRows.push(['Fodera Interna', order.album.personalizzazioneFodera]);
    }
    renderGridRows(albumRows);
    y += 3;

    // 3. IMPAGINAZIONE
    sectionBar('3. Impaginazione');
    const layoutInfo = LAYOUT_MODES_INFO.find(l => l.id === order.layoutMode);
    const lStatus = getLayoutStatusLabel(inferOrderLayoutStatus(order));
    renderGridRows([
      ['Modalita Impaginazione', layoutInfo?.title || order.layoutMode],
      ['Stato Impaginazione', lStatus]
    ]);
    y += 3;

    // 4. MINI ALBUM (SOLO SE PRESENTE)
    if (order.miniAlbum && order.miniAlbum.enabled && order.miniAlbum.quantity > 0) {
      sectionBar('4. Mini Album Coordinati');
      const miniRows: [string, string][] = [
        ['Quantita', `${order.miniAlbum.quantity} pz`],
        ['Formato & Blocco', `${order.miniAlbum.formato} · ${order.miniAlbum.tipologiaBlocco}`],
        ['Carta & Pagine', `${order.miniAlbum.tipologiaCarta} · ${order.miniAlbum.numeroInterni} pag.`],
        ['Cover Mini Album', order.miniAlbum.abbinatoCover ? 'Abbinata all album principale' : `${order.miniAlbum.modello} / ${order.miniAlbum.materiale} / ${order.miniAlbum.colore}`]
      ];
      if (!order.miniAlbum.abbinatoCover && order.miniAlbum.personalizzazioneCover !== 'Nessuna') {
        miniRows.push(['Personalizzazione', `${order.miniAlbum.personalizzazioneCover} (${order.miniAlbum.fontSelect || '-'}): ${order.miniAlbum.indicazioniPersonalizzazione || '-'}`]);
      }
      if (order.miniAlbum.informazioniAggiuntive) {
        miniRows.push(['Note Mini Album', order.miniAlbum.informazioniAggiuntive]);
      }
      renderGridRows(miniRows);
      y += 3;
    }

    // 5. PACKAGING (SOLO SE PRESENTE)
    if (order.packagings && order.packagings.length > 0) {
      sectionBar('5. Packaging & Confezioni');
      order.packagings.forEach((pkg, idx) => {
        subSectionBar(`Confezione ${idx + 1}: ${pkg.modello} (${pkg.quantity || 1} pz)`);
        renderGridRows([
          ['Modello', pkg.modello],
          ['Materiale / Colore', `${pkg.materiale} / ${pkg.colore}`],
          ['Quantita', `${pkg.quantity || 1} pz`],
          ['Indicazioni', pkg.info || 'Nessuna']
        ]);
      });
      y += 3;
    }

    // 6. FOTO SINGOLE (SOLO SE PRESENTI - SEMPRE CON INDICAZIONI DI STAMPA)
    if (order.photoGroups && order.photoGroups.length > 0) {
      sectionBar(`6. Gruppi di Foto Singole (${order.photoGroups.length})`);
      order.photoGroups.forEach((group, idx) => {
        subSectionBar(`Gruppo ${idx + 1}: ${group.label || 'Stampe Singole'}`);
        const filesCount = (group.files || []).length;
        const gRows: [string, string][] = [
          ['Formato Stampa', group.formato],
          ['Carta', group.carta],
          ['Copie per Foto', `${group.quantity || 1} (${filesCount * (group.quantity || 1)} stampe totali)`],
          ['Numero File Gruppo', `${filesCount} file`]
        ];
        if (group.packagingModello && group.packagingModello !== 'Nessuna') {
          gRows.push([
            'Packaging Dedicato',
            `${group.packagingModello} (${group.packagingMateriale || '-'} ${group.packagingColore || '-'}) · q.ta ${group.packagingQuantity || 1}`
          ]);
        }
        // ALWAYS printed even if "Nessuna"
        gRows.push(['Indicazioni di stampa', group.indicazioni || 'Nessuna']);
        renderGridRows(gRows);
      });
      y += 3;
    }

    // 7. FILE, DROPBOX & NOTE INTERNE (ZERO STORICO STATI)
    sectionBar('7. File & Note Interne');
    const albumFilesCount = (order.album?.printFiles || []).length;
    const singleFilesCount = (order.photoGroups || []).reduce((acc, g) => acc + (g.files?.length || 0), 0);
    const totalFilesCount = albumFilesCount + singleFilesCount;
    const fileRows: [string, string][] = [
      ['File Caricati', `${totalFilesCount} file totali (${albumFilesCount} album + ${singleFilesCount} foto singole)`],
      ['Cartella Dropbox', order.dropboxUrl || 'Archivio locale / da associare']
    ];
    if (order.noteInterne && order.noteInterne.length > 0) {
      fileRows.push(['Note Interne Laboratorio', order.noteInterne.join('\n')]);
    }
    renderGridRows(fileRows);
  });

  const nPages = doc.getNumberOfPages();
  for (let p = 1; p <= nPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(LINE[0], LINE[1], LINE[2]);
    doc.setLineWidth(0.3);
    doc.line(M, H - 12, W - M, H - 12);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(GREY[0], GREY[1], GREY[2]);
    const label = orderList.length === 1
      ? `Bottega Liber · Scheda Produzione · ${pdfClean(orderList[0].orderNumber)}`
      : `Bottega Liber · Scheda Produzione Massiva (${orderList.length} ordini)`;
    doc.text(label, M, H - 7.5);
    doc.text(`Pagina ${p} di ${nPages}`, W - M, H - 7.5, { align: 'right' });
  }

  const fileSuffix = orderList.length === 1
    ? (orderList[0].orderNumber || 'ordine').replace(/[^A-Za-z0-9_-]+/g, '_')
    : `Lotto-${orderList.length}-Ordini`;
  doc.save(`BottegaLiber-Scheda-Produzione-${fileSuffix}.pdf`);
}
