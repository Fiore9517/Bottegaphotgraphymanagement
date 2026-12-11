import { AlbumFormat, BlockType, PaperType } from '../types';

export const ALBUM_FORMATS: AlbumFormat[] = [
  // Quadrati
  { id: '20x20', label: '20x20', orientation: 'quadrato', widthMm: 200, heightMm: 200, minDpi: 250, basePrice: 190, photographerPrice: 140 },
  { id: '25x25', label: '25x25', orientation: 'quadrato', widthMm: 250, heightMm: 250, minDpi: 250, basePrice: 240, photographerPrice: 180 },
  { id: '30x30', label: '30x30', orientation: 'quadrato', widthMm: 300, heightMm: 300, minDpi: 250, basePrice: 290, photographerPrice: 220 },
  { id: '35x35', label: '35x35', orientation: 'quadrato', widthMm: 350, heightMm: 350, minDpi: 250, basePrice: 350, photographerPrice: 265 },

  // Verticali
  { id: '15x20', label: '15x20', orientation: 'verticale', widthMm: 150, heightMm: 200, minDpi: 250, basePrice: 175, photographerPrice: 130 },
  { id: '20x30 verticale', label: '20x30 verticale', orientation: 'verticale', widthMm: 200, heightMm: 300, minDpi: 250, basePrice: 250, photographerPrice: 190 },
  { id: '25x30', label: '25x30', orientation: 'verticale', widthMm: 250, heightMm: 300, minDpi: 250, basePrice: 280, photographerPrice: 210 },
  { id: '30x40', label: '30x40', orientation: 'verticale', widthMm: 300, heightMm: 400, minDpi: 250, basePrice: 380, photographerPrice: 290 },

  // Orizzontali
  { id: '20x15', label: '20x15', orientation: 'orizzontale', widthMm: 200, heightMm: 150, minDpi: 250, basePrice: 175, photographerPrice: 130 },
  { id: '30x20 orizzontale', label: '30x20 orizzontale', orientation: 'orizzontale', widthMm: 300, heightMm: 200, minDpi: 250, basePrice: 250, photographerPrice: 190 },
  { id: '30x25', label: '30x25', orientation: 'orizzontale', widthMm: 300, heightMm: 250, minDpi: 250, basePrice: 280, photographerPrice: 210 },
  { id: '35x25', label: '35x25', orientation: 'orizzontale', widthMm: 350, heightMm: 250, minDpi: 250, basePrice: 320, photographerPrice: 240 },
  { id: '40x30', label: '40x30', orientation: 'orizzontale', widthMm: 400, heightMm: 300, minDpi: 250, basePrice: 380, photographerPrice: 290 }
];

export const BLOCK_TYPES: { id: BlockType; label: string; description: string }[] = [
  { id: 'Traditional', label: 'Traditional (Pagine Cartonate)', description: 'Stampa montata su cartoncino rigido con velina protettiva tra i fogli' },
  { id: 'Photobook', label: 'Photobook (Stampa Continua Panoramica)', description: 'Apertura piatta a 180° ideale per panoramiche a doppia pagina senza interruzioni' }
];

export const PAPER_TYPES: { id: PaperType; label: string; description: string; priceDelta: number }[] = [
  { id: 'Lux', label: 'Carta Fotografica Lux (HD Satin)', description: 'Finitura satinata ad altissima definizione con riflesso morbido', priceDelta: 0 },
  { id: 'SuperiorMatte', label: 'Superior Matte (Opaca vellutata)', description: 'Profondità cromatica calda e vellutata al tatto, antiriflesso', priceDelta: 20 },
  { id: 'Fineart', label: 'Cotone Fine Art Museum Grade (100% Cotone)', description: 'Carta cotone naturale con texture artistica e resa museale', priceDelta: 45 }
];

export const ALBUM_MODELS = [
  { id: 'Reef', name: 'Reef', description: 'Design essenziale, rifinitura sartoriale su pelli e tessuti pregiati' },
  { id: 'Salt', name: 'Salt', description: 'Linea contemporanea con opzione finestratura plexiglass e doppi tessuti' },
  { id: 'Grape', name: 'Grape', description: 'Stile materico in pelle stone e venature artigianali' },
  { id: 'Wood', name: 'Wood', description: 'Copertina con inserto in vero legno massello inciso al laser' },
  { id: 'Apulia', name: 'Apulia', description: 'Ispirazione mediterranea con pumo pugliese in ceramica o cactus' },
  { id: 'Hamlet', name: 'Hamlet', description: 'Eleganza in puro canvas con finestra foto panoramica 7x21' },
  { id: 'Sea', name: 'Sea', description: 'Velluti morbidi e cotoni naturali dalle tonalità marine' },
  { id: 'Port', name: 'Port', description: 'Texture rustiche e jeans con placca logo centrale 8x8' },
  { id: 'Three', name: 'Three', description: 'Copertina grafica interamente plastificata e laminata' }
];

export const MATERIALE_OPTIONS: Record<string, string[]> = {
  'Elegance': ['Bianco', 'Canapa', 'Ice', 'Tabacco', 'Petrolio', 'Olive', 'Bianco Ottico', 'Brown'],
  'Maya': ['Pietra', 'Cognac', 'Brown', 'Champagne', 'Muschio', 'Blu'],
  'Stone': ['Cuoio', 'Grey', 'Rye', 'Barley'],
  'Velvet': ['Grey', 'Green', 'Nature', 'Deep Rose', 'Baby Blue', 'Honey', 'Sand'],
  'Rustic': ['Bianco lana', 'Sabbia', 'Tortora', 'Grigio', 'Rosa', 'Verde', 'Blu'],
  'Canvas': ['Arancio', 'Crema', 'Grigio', 'Sabbia', 'Marrone', 'Ocra', 'Verde', 'Viola'],
  'Pull Up': ['Brown', 'Cognac'],
  'Brina': ['Perla', 'Cammello', 'Marmotta', 'Caffè'],
  'Jeans': ['Stone', 'Snow', 'Sand', 'Dolphin', 'Pink', 'Atlantic', 'Deep Green'],
  'Carta Plastificata': ['Grafica Personalizzata']
};

export const MODELLO_MATERIALE_MAP: Record<string, string[]> = {
  'Reef': ['Elegance', 'Maya', 'Pull Up', 'Brina'],
  'Salt': ['Maya', 'Elegance', 'Pull Up', 'Brina', 'Velvet', 'Rustic', 'Jeans'],
  'Grape': ['Stone', 'Elegance', 'Maya', 'Pull Up', 'Brina'],
  'Wood': ['Elegance', 'Maya', 'Pull Up', 'Brina', 'Velvet', 'Rustic', 'Jeans'],
  'Apulia': ['Brina', 'Elegance', 'Maya', 'Pull Up', 'Canvas'],
  'Hamlet': ['Canvas'],
  'Sea': ['Velvet', 'Canvas', 'Jeans', 'Rustic'],
  'Port': ['Rustic', 'Jeans', 'Canvas', 'Velvet', 'Elegance', 'Maya', 'Pull Up', 'Brina'],
  'Three': ['Carta Plastificata']
};

export const MODELLO_PERSONALIZZAZIONE_MAP: Record<string, string[]> = {
  'Reef': ['Nessuna', 'Clichè', 'Transfer Oro', 'Transfer Argento', 'Logo Cliente', 'Laser'],
  'Salt': ['Nessuna', 'Clichè', 'Transfer Oro', 'Transfer Argento', 'Plexi 6x6', 'Logo Cliente'],
  'Grape': ['Nessuna', 'Clichè', 'Transfer Oro', 'Transfer Argento', 'Logo Cliente'],
  'Wood': ['Nessuna', 'Laser', 'Logo Cliente'],
  'Apulia': ['Nessuna', 'Pumo (Azzurro)', 'Pumo (Bianco)', 'Pumo (Giallo Ocra)', 'Pumo (Verde Rosa)', 'Cactus Verde'],
  'Hamlet': ['Nessuna', 'Foto (7x21)'],
  'Sea': ['Nessuna', 'Clichè', 'Transfer Oro', 'Transfer Argento'],
  'Port': ['Nessuna', 'Logo (8x8)'],
  'Three': ['Nessuna', 'Grafica', 'Transfer Oro', 'Transfer Argento']
};

export const FONTS_CATALOG = [
  { id: 'Mirrabella', label: 'Mirrabella (Corsivo Elegante)' },
  { id: 'Lato', label: 'Lato (Lineare Moderno)' },
  { id: 'Baskerville', label: 'Baskerville (Classico Tradizionale)' },
  { id: 'BohemeFloral', label: 'Boheme Floral (Calligrafico Artigianale)' },
  { id: 'Showcase', label: 'Showcase (Lapidario Moderno)' },
  { id: 'Endless', label: 'Endless (Corsivo Romantico)' }
];

export const PACKAGING_MODELS = [
  'WOODSUITECASE',
  'WOODBOX',
  'WOODLUX',
  'PLEXIBOX',
  'PAPER BOX',
  'ESSENCE',
  'COTTON BAG'
];

export const PACKAGING_MATERIAL_MAP: Record<string, string[]> = {
  'WOODSUITECASE': ['Carta', 'Canvas', 'Rustic', 'Velvet', 'Jeans'],
  'WOODBOX': ['Carta', 'Canvas', 'Rustic', 'Velvet', 'Jeans'],
  'WOODLUX': ['Carta', 'Canvas', 'Rustic', 'Velvet', 'Jeans'],
  'PLEXIBOX': ['Carta'],
  'PAPER BOX': ['Carta'],
  'ESSENCE': ['Pull-Up', 'Elegance'],
  'COTTON BAG': ['Cotone']
};

export const PACKAGING_COLOR_MAP: Record<string, string[]> = {
  'Carta': ['Basic'],
  'Cotone': ['Naturale'],
  'Pull-Up': ['Brown', 'Cognac'],
  'Elegance': ['Bianco', 'Canapa', 'Ice', 'Grey', 'Tabacco', 'Petrolio', 'Olive', 'Bianco Ottico', 'Brown'],
  'Velvet': ['Grey', 'Green', 'Nature', 'Deep Rose', 'Baby Blue', 'Honey', 'Sand'],
  'Rustic': ['Bianco lana', 'Sabbia', 'Tortora', 'Grigio', 'Rosa', 'Verde', 'Blu'],
  'Canvas': ['Arancio', 'Crema', 'Grigio', 'Sabbia', 'Marrone', 'Ocra', 'Verde', 'Viola'],
  'Jeans': ['Stone', 'Snow', 'Sand', 'Dolphin', 'Pink', 'Atlantic', 'Deep Green']
};

export const SINGLE_PHOTO_FORMATS = [
  { id: '10x15', label: '10x15 cm', unitPrice: 0.90, photographerPrice: 0.65, minWidthPx: 1180, minHeightPx: 1770 },
  { id: '13x18', label: '13x18 cm', unitPrice: 1.40, photographerPrice: 1.00, minWidthPx: 1535, minHeightPx: 2125 },
  { id: '15x21', label: '15x21 cm', unitPrice: 2.20, photographerPrice: 1.60, minWidthPx: 1770, minHeightPx: 2480 },
  { id: '20x30', label: '20x30 cm', unitPrice: 4.80, photographerPrice: 3.50, minWidthPx: 2360, minHeightPx: 3540 },
  { id: '30x20', label: '30x20 cm (Orizzontale)', unitPrice: 4.80, photographerPrice: 3.50, minWidthPx: 3540, minHeightPx: 2360 }
];

export const LAYOUT_MODES_INFO = [
  {
    id: 'ready_file' as const,
    title: 'File già impaginato dal cliente',
    subtitle: 'Prezzo base · Caricamento diretto file pronti',
    description: 'Hai già pronto il file di stampa (PDF ad alta risoluzione, TIFF o JPG impaginati). Eseguiamo il controllo tecnico pre-stampa e procediamo con la produzione.',
    fee: 0
  },
  {
    id: 'bottega_liber' as const,
    title: 'Impaginazione a cura di Bottega Liber',
    subtitle: 'Servizio artigianale manuale · Bozza approvata prima della stampa',
    description: 'Carica le tue foto originali senza compressione. I nostri maestri impaginatori creeranno una narrazione visiva su misura e ti invieranno la bozza da approvare prima della stampa.',
    fee: 85
  }
];

export function getCompatibleMiniAlbumFormat(mainFormatId: string): string {
  if (['20x20', '25x25', '30x30', '35x35'].includes(mainFormatId)) {
    return '20x20';
  }
  if (['20x15', '30x25', '35x25', '40x30', '30x20 orizzontale'].includes(mainFormatId)) {
    return '20x15';
  }
  return '15x20';
}
