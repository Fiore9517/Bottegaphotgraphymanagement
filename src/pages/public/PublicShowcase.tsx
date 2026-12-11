import React, { useState, useEffect, useCallback } from 'react';
import {
  Lock,
  BookOpen,
  Camera,
  ArrowRight,
  Layers,
  Award,
  X,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Clock
} from 'lucide-react';
import { BrandLogo } from '../../components/brand/BrandLogo';
import { getStoredDynamicCatalog } from '../../lib/catalogStore';
import { fetchPublicShowcaseFromServer, PublicShowcaseModel } from '../../lib/apiClient';
import { UserRole } from '../../types';

interface PublicShowcaseProps {
  onOpenAuth: (role?: UserRole, isRegister?: boolean) => void;
}

type GalleryCategory = 'all' | 'velvet_leather' | 'linen_wood' | 'boxes' | 'ceremony';

interface AtelierLookbookItem {
  id: string;
  src: string;
  title: string;
  materialLine: string;
  craftNote: string;
  category: Exclude<GalleryCategory, 'all'>;
}

const ATELIER_LOOKBOOK: AtelierLookbookItem[] = [
  {
    id: 'wood-suitecase-official',
    src: '/src/assets/images/wood_suitcase_official_logo_1796800626516.jpg',
    title: 'Wood Suitecase con Sigillo Bottega Liber',
    materialLine: 'Noce massello · Manici in cuoio · Cerniere in ottone',
    craftNote:
      'Valigetta artigianale foderata in tela naturale con nastro estraibile in cotone e timbro ufficiale Bottega Liber impresso all’interno.',
    category: 'boxes'
  },
  {
    id: 'velvet-trio-eleonora',
    src: '/assets/aistudio/IMG-20261207-WA0025_eeb09136.jpg',
    title: 'Collezione Velluti Sartoriali',
    materialLine: 'Rosa cipria · Carta da zucchero · Sabbia · Miele',
    craftNote:
      'Velluto di alta manifattura steso a mano con dorso nervato a filo continuo e incisione calligrafica personalizzata.',
    category: 'velvet_leather'
  },
  {
    id: 'linen-window-olive',
    src: '/assets/aistudio/IMG-20261207-WA0015_b89f4771.jpg',
    title: 'Lino Naturale con Finestratura & Suitecase',
    materialLine: 'Tela grezza melange · Passe-partout centrale · Ciondolo ulivo',
    craftNote:
      'Copertina e valigetta coordinate in lino naturale con finestra fotografica incassata e dettaglio botanico in metallo.',
    category: 'linen_wood'
  },
  {
    id: 'camel-plexi-box',
    src: '/assets/aistudio/IMG-20261207-WA0019_af17a1e2.jpg',
    title: 'Pelle Cuoio con Targa in Plexiglass',
    materialLine: 'Pelle bottalata cuoio · Monogramma acrilico · Cofanetto noce',
    craftNote:
      'Contrasto materico tra la grana calda della pelle e la trasparenza satinata della placca centrale serigrafata.',
    category: 'velvet_leather'
  },
  {
    id: 'boat-rovere-denim',
    src: '/assets/curated/ig_boat_rovere.jpg',
    title: 'Modello Boat — Rovere & Lino Jeans',
    materialLine: 'Legno rovere naturale · Dorso in lino · Intaglio laser',
    craftNote:
      'Essenza legnosa tagliata e rifinita a mano con iniziali intagliate che svelano la trama del lino sottostante.',
    category: 'linen_wood'
  },
  {
    id: 'velvet-oliva-gold',
    src: '/assets/curated/ig_velluto_oliva.jpg',
    title: 'Velluto Verde Oliva & Transfer Oro',
    materialLine: 'Velluto mano pesca · Stampa a caldo oro · Rilegatura 180°',
    craftNote:
      'Lavorazione grafica geometrica con lamina dorata pressata a caldo su velluto verde bosco.',
    category: 'velvet_leather'
  },
  {
    id: 'ivory-debossed-leather',
    src: '/assets/aistudio/IMG-20261207-WA0024_db2b96ca.jpg',
    title: 'Pelle Avorio con Impressione a Secco',
    materialLine: 'Pelle pieno fiore avorio · Debossing calligrafico a caldo',
    craftNote:
      'Superficie pura e luminosa incisa a pressione termica per un risultato sobrio e intramontabile.',
    category: 'velvet_leather'
  },
  {
    id: 'wood-cover-michele-ilaria',
    src: '/assets/aistudio/IMG-20261207-WA0021_fe328f3a.jpg',
    title: 'Copertina in Legno Massello & Dorso Cuoio',
    materialLine: 'Noce spazzolato · Dorso in vera pelle · Finitura cera d’api',
    craftNote:
      'Tavola in legno naturale con venatura a vista abbinata a un robusto dorso in cuoio pieno fiore.',
    category: 'linen_wood'
  },
  {
    id: 'espresso-leather-olive',
    src: '/assets/curated/ig_cuoio_olive.jpg',
    title: 'Pelle Testa di Moro & Rametto Botanico',
    materialLine: 'Pelle marrone fondente · Blocco a foglio continuo · Ulivo',
    craftNote:
      'Angoli arrotondati rimboccati a mano con applicazione metallica del ramoscello d’ulivo emblema Bottega Liber.',
    category: 'velvet_leather'
  },
  {
    id: 'honey-velvet-ms',
    src: '/assets/curated/ig_velluto_miele.jpg',
    title: 'Velluto Sea Honey con Monogramma a Secco',
    materialLine: 'Velluto senape oro · Debossing profondo · Dorso sartoriale',
    craftNote:
      'Tonalità calda mediterranea con rilievo tattile inciso direttamente nella fibra del velluto.',
    category: 'velvet_leather'
  },
  {
    id: 'taupe-tie-leather',
    src: '/assets/aistudio/IMG-20261207-WA0016_246bbda7.jpg',
    title: 'Pelle Morbida con Laccio Annodato',
    materialLine: 'Nabuk tortora · Chiusura avvolgente · Incisione a secco',
    craftNote:
      'Copertina flessibile con fascia in pelle coordinata annodata sul fronte per custodire ricordi intimi.',
    category: 'velvet_leather'
  },
  {
    id: 'magenta-linen-bookmark',
    src: '/assets/aistudio/IMG-20261207-WA0023_031e97d9.jpg',
    title: 'Lino Lampone con Cinturino & Segnalibro',
    materialLine: 'Tela lino rubino · Fascia fotografica Fine Art · Cuoio tabacco',
    craftNote:
      'Abbinamento cromatico tra la tessitura vivace del lino e la fascetta passante stampata su carta cotone.',
    category: 'linen_wood'
  },
  {
    id: 'grey-linen-puglia',
    src: '/assets/curated/ig_lino_label.jpg',
    title: 'Lino Grigio & Certificato Made in Puglia',
    materialLine: 'Tela grezza perla · Stampa Fine Art · Cartellino artigianale',
    craftNote:
      'Ogni manufatto esce dal laboratorio accompagnato dal certificato di garanzia materica Made in Puglia.',
    category: 'linen_wood'
  },
  {
    id: 'ivory-box-clasp',
    src: '/assets/aistudio/IMG-20261207-WA0018_a6e74f30.jpg',
    title: 'Cofanetto Rigido con Linguetta in Cuoio',
    materialLine: 'Tela carta burro · Fianchi in legno · Chiusura con borchia',
    craftNote:
      'Box rigido con fianchi in legno a vista, linguetta in cuoio rivettata a mano e stampa tipografica sul coperchio.',
    category: 'boxes'
  },
  {
    id: 'woodbox-studio-edition',
    src: '/assets/curated/wa20_woodbox.jpg',
    title: 'WoodBox Personalizzato per Studi',
    materialLine: 'Legno noce · Coperchio rivestito in tela · Stampa logo studio',
    craftNote:
      'Soluzione dedicata ai fotografi professionisti con personalizzazione del marchio di studio sul coperchio.',
    category: 'boxes'
  },
  {
    id: 'ceremony-communion-edition',
    src: '/assets/aistudio/IMG-20261207-WA0017_f200ccc5.jpg',
    title: 'Edizioni Cerimonia — Prima Comunione',
    materialLine: 'Tela ghiaccio · Illustrazione botanica UV · Rilegatura piana',
    craftNote:
      'Album dedicati a battesimi, comunioni e ricorrenze familiari con grafiche acquerellate stampate ad alta definizione.',
    category: 'ceremony'
  }
];

const MODEL_PHOTO_FALLBACK: Record<string, { src: string; material: string }> = {
  reef: { src: '/assets/aistudio/IMG-20261207-WA0025_eeb09136.jpg', material: 'Velluti & Pelli' },
  salt: { src: '/assets/aistudio/IMG-20261207-WA0019_af17a1e2.jpg', material: 'Pelle & Plexiglass' },
  grape: { src: '/assets/aistudio/IMG-20261207-WA0015_b89f4771.jpg', material: 'Lino & Finestratura' },
  boat: { src: '/assets/curated/ig_boat_rovere.jpg', material: 'Legno & Lino Jeans' },
  wood: { src: '/assets/aistudio/IMG-20261207-WA0021_fe328f3a.jpg', material: 'Legno Massello & Cuoio' },
  soft: { src: '/assets/aistudio/IMG-20261207-WA0016_246bbda7.jpg', material: 'Pelle Morbida & Laccio' },
  label: { src: '/assets/curated/ig_lino_label.jpg', material: 'Lino & Fascetta Foto' },
  velvet: { src: '/assets/curated/ig_velluto_oliva.jpg', material: 'Velluto Mano Pesca' },
  minimal: { src: '/assets/aistudio/IMG-20261207-WA0024_db2b96ca.jpg', material: 'Pelle Pieno Fiore' }
};

const CATEGORY_TABS: Array<{ id: GalleryCategory; label: string }> = [
  { id: 'all', label: 'Tutta la Collezione' },
  { id: 'velvet_leather', label: 'Velluti & Pelli' },
  { id: 'linen_wood', label: 'Lino & Legno' },
  { id: 'boxes', label: 'Cofanetti & Suitecase' },
  { id: 'ceremony', label: 'Edizioni Cerimonia' }
];

interface ResilientImageProps {
  src: string;
  alt: string;
  className?: string;
  fallbackTitle: string;
  eager?: boolean;
}

const ResilientAtelierImage: React.FC<ResilientImageProps> = ({
  src,
  alt,
  className = '',
  fallbackTitle,
  eager = false
}) => {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div className="w-full h-full bg-gradient-to-br from-[#ede5da] to-[#dfd3c3] flex flex-col items-center justify-center p-6 text-center text-[#6e5d50]">
        <BookOpen className="w-7 h-7 text-[#9c7143] mb-2 opacity-80" />
        <span className="font-serif text-sm font-semibold text-[#2b231e]">{fallbackTitle}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading={eager ? 'eager' : 'lazy'}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};

export const PublicShowcase: React.FC<PublicShowcaseProps> = ({ onOpenAuth }) => {
  const [activeModels, setActiveModels] = useState<PublicShowcaseModel[]>(() =>
    getStoredDynamicCatalog()
      .models.filter(m => m.active !== false)
      .map(m => ({ id: m.id, name: m.name, description: m.description, imageUrl: m.imageUrl }))
  );
  const [selectedCategory, setSelectedCategory] = useState<GalleryCategory>('all');
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  useEffect(() => {
    void fetchPublicShowcaseFromServer().then(models => {
      if (models && models.length > 0) {
        setActiveModels(models);
      }
    });
  }, []);

  const filteredLookbook =
    selectedCategory === 'all'
      ? ATELIER_LOOKBOOK
      : ATELIER_LOOKBOOK.filter(item => item.category === selectedCategory);

  const handleOpenLightbox = (index: number) => {
    setLightboxIndex(index);
  };

  const handleCloseLightbox = useCallback(() => {
    setLightboxIndex(null);
  }, []);

  const handleStepLightbox = useCallback(
    (delta: number) => {
      if (lightboxIndex === null || filteredLookbook.length === 0) return;
      setLightboxIndex((lightboxIndex + delta + filteredLookbook.length) % filteredLookbook.length);
    },
    [lightboxIndex, filteredLookbook.length]
  );

  useEffect(() => {
    if (lightboxIndex === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleCloseLightbox();
      else if (e.key === 'ArrowRight') handleStepLightbox(1);
      else if (e.key === 'ArrowLeft') handleStepLightbox(-1);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxIndex, handleCloseLightbox, handleStepLightbox]);

  const activeLightboxItem =
    lightboxIndex !== null && filteredLookbook[lightboxIndex] ? filteredLookbook[lightboxIndex] : null;

  const resolveModelPhoto = (model: PublicShowcaseModel, index: number): string => {
    if (model.imageUrl && (model.imageUrl.startsWith('/') || model.imageUrl.startsWith('http'))) {
      return model.imageUrl;
    }
    const normalized = model.name.trim().toLowerCase();
    for (const key of Object.keys(MODEL_PHOTO_FALLBACK)) {
      if (normalized.includes(key)) {
        return MODEL_PHOTO_FALLBACK[key].src;
      }
    }
    return ATELIER_LOOKBOOK[index % ATELIER_LOOKBOOK.length].src;
  };

  return (
    <div className="bg-[#faf8f5] text-[#2b231e]">
      {/* =================================================================== */}
      {/* 1. EDITORIAL ATELIER HERO SPLIT (No public prices, balanced 1440px) */}
      {/* =================================================================== */}
      <section className="border-b border-[#e5dcd2] bg-gradient-to-b from-[#f6f1ea] to-[#faf8f5]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-12 lg:pt-14 lg:pb-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            {/* Left Column: Official Brand Seal, Typography & Reserved Access */}
            <div className="lg:col-span-6 flex flex-col justify-between space-y-8">
              <div className="space-y-6">
                <div className="flex items-center justify-start">
                  <BrandLogo size="lg" layout="horizontal" showSubtitle={true} />
                </div>

                <h1
                  className="font-serif text-4xl sm:text-5xl font-semibold text-[#231d19] tracking-tight leading-[1.12] max-w-xl"
                  style={{ textWrap: 'balance' }}
                >
                  Legatoria d&apos;Arte Contemporanea,{' '}
                  <span className="italic font-normal text-[#8c5a2b]">
                    rilegata a mano per custodire il tempo.
                  </span>
                </h1>

                <p className="text-sm sm:text-base text-[#5e5147] max-w-xl leading-relaxed">
                  Nel nostro laboratorio artigianale in Puglia realizziamo album matrimoniali, fotolibri d&apos;autore e cofanetti in legno massello per privati e fotografi professionisti. Ogni cucitura, tela e pelle nasce su ordinazione sartoriale.
                </p>
              </div>

              {/* Reserved Access Action Block (Clean single-elevation, zero nested card clutter) */}
              <div className="bg-[#f3ece3] border border-[#e2d6c7] rounded-xl p-6 space-y-4">
                <div className="flex items-center gap-2 text-xs font-semibold tracking-wide text-[#7d5228]">
                  <Lock className="w-3.5 h-3.5 shrink-0" />
                  <span>Catalogo, Configuratore & Listini ad Accesso Riservato</span>
                </div>

                <p className="text-xs text-[#6a5a4e] leading-relaxed">
                  I prezzi, i listini dedicati agli studi e il configuratore interattivo sono accessibili esclusivamente dopo l&apos;accreditamento approvato dal laboratorio.
                </p>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => onOpenAuth('private_client', true)}
                    className="px-5 py-2.5 bg-[#9c7143] hover:bg-[#855e35] text-white rounded-md text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <span>Richiedi Accesso Privato</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => onOpenAuth('photographer', true)}
                    className="px-5 py-2.5 bg-[#231d19] hover:bg-[#3a3029] text-[#f7f2ea] rounded-md text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Camera className="w-3.5 h-3.5 text-[#d8b082]" />
                    <span>Accreditamento Fotografi B2B</span>
                  </button>
                </div>

                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => onOpenAuth('private_client', false)}
                    className="text-xs text-[#7d5228] hover:text-[#231d19] underline font-medium cursor-pointer"
                  >
                    Hai già un account approvato? Accedi ora
                  </button>
                </div>
              </div>
            </div>

            {/* Right Column: Hero Showcase Photograph + Official Wood Suitecase Inset */}
            <div className="lg:col-span-6 flex flex-col gap-4">
              <div
                onClick={() => {
                  setSelectedCategory('all');
                  handleOpenLightbox(1);
                }}
                role="button"
                tabIndex={0}
                onKeyDown={e => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedCategory('all');
                    handleOpenLightbox(1);
                  }
                }}
                className="relative flex-1 min-h-[300px] lg:min-h-[360px] rounded-xl overflow-hidden border border-[#e2d6c7] bg-[#f4efe7] group cursor-pointer"
              >
                <ResilientAtelierImage
                  src="/assets/aistudio/IMG-20261207-WA0025_eeb09136.jpg"
                  alt="Collezione di album artigianali Bottega Liber rivestiti in velluto rosa cipria, carta da zucchero, sabbia e miele"
                  fallbackTitle="Collezione Velluti Sartoriali"
                  eager={true}
                  className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.02]"
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#1e1814]/80 via-[#1e1814]/35 to-transparent p-5 flex items-end justify-between text-white">
                  <div>
                    <p className="text-[11px] uppercase tracking-widest text-[#e6cba9] font-medium">
                      Velluto Sartoriale · Made in Puglia
                    </p>
                    <p className="font-serif text-lg font-medium text-white">
                      Collezione Velluti — Incisione a Secco
                    </p>
                  </div>
                  <span className="p-2 rounded-md bg-white/15 backdrop-blur-xs text-white opacity-90 group-hover:opacity-100 transition-opacity">
                    <Maximize2 className="w-4 h-4" />
                  </span>
                </div>
              </div>

              {/* Secondary Signature Row: Fixed Wood Suitecase + Raw Linen with Olive Charm */}
              <div className="grid grid-cols-2 gap-4 h-40 sm:h-44">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategory('all');
                    handleOpenLightbox(0);
                  }}
                  className="relative rounded-xl overflow-hidden border border-[#e2d6c7] bg-[#f4efe7] group cursor-pointer text-left"
                >
                  <ResilientAtelierImage
                    src="/src/assets/images/wood_suitcase_official_logo_1796800626516.jpg"
                    alt="Valigetta artigianale Wood Suitecase con logo ufficiale Bottega Liber"
                    fallbackTitle="Wood Suitecase"
                    eager={true}
                    className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                  />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/30 to-transparent px-3.5 py-2.5">
                    <span className="text-[11px] font-medium text-white block truncate">
                      Wood Suitecase · Sigillo Ufficiale
                    </span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategory('all');
                    handleOpenLightbox(2);
                  }}
                  className="relative rounded-xl overflow-hidden border border-[#e2d6c7] bg-[#f4efe7] group cursor-pointer text-left"
                >
                  <ResilientAtelierImage
                    src="/assets/aistudio/IMG-20261207-WA0015_b89f4771.jpg"
                    alt="Album in lino naturale con finestra fotografica e rametto d'ulivo"
                    fallbackTitle="Lino Naturale"
                    eager={true}
                    className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                  />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/30 to-transparent px-3.5 py-2.5">
                    <span className="text-[11px] font-medium text-white block truncate">
                      Lino Grezzo & Ciondolo Ulivo
                    </span>
                  </div>
                </button>
              </div>
            </div>
          </div>

          {/* Atelier Craftsmanship 4-Pillar Strip (Clean full-width horizontal rhythm) */}
          <div className="mt-10 pt-8 border-t border-[#e5dcd2] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 text-xs">
            <div className="space-y-1">
              <span className="text-[11px] font-medium text-[#8c7b6d] uppercase tracking-wider">
                01 · Rilegatura
              </span>
              <p className="font-serif text-base font-semibold text-[#231d19]">
                Apertura Panoramica 180°
              </p>
              <p className="text-[#6a5a4e] leading-relaxed">
                Fogli continui rigidi o flessibili senza interruzioni lungo la piega centrale.
              </p>
            </div>

            <div className="space-y-1">
              <span className="text-[11px] font-medium text-[#8c7b6d] uppercase tracking-wider">
                02 · Carte Museali
              </span>
              <p className="font-serif text-base font-semibold text-[#231d19]">
                100% Cotone Fine Art pH Neutro
              </p>
              <p className="text-[#6a5a4e] leading-relaxed">
                Resa cromatica certificata d&apos;archivio su carte fotografiche e cotone puro.
              </p>
            </div>

            <div className="space-y-1">
              <span className="text-[11px] font-medium text-[#8c7b6d] uppercase tracking-wider">
                03 · Materie Prime
              </span>
              <p className="font-serif text-base font-semibold text-[#231d19]">
                Legni Masselli, Tele & Pelli
              </p>
              <p className="text-[#6a5a4e] leading-relaxed">
                Pelli pieno fiore italiane, velluti morbidi, lini grezzi e noce lavorato a mano.
              </p>
            </div>

            <div className="space-y-1">
              <span className="text-[11px] font-medium text-[#8c7b6d] uppercase tracking-wider flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-[#9c7143]" />
                <span>04 · Consegna Lavorazione</span>
              </span>
              <p className="font-serif text-base font-semibold text-[#231d19]">
                Completamento entro 15 gg lavorativi
              </p>
              <p className="text-[#6a5a4e] leading-relaxed">
                Dall&apos;approvazione dell&apos;ordine e dei file alla spedizione tracciata dal laboratorio.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* =================================================================== */}
      {/* 2. LOOKBOOK FOTOGRAFICO DI BOTTEGA (Real Photos + Category Filter)  */}
      {/* =================================================================== */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 space-y-10">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 border-b border-[#e8dfd5] pb-6">
          <div className="space-y-2 max-w-2xl">
            <span className="text-xs uppercase tracking-[0.2em] font-medium text-[#8c7b6d]">
              Galleria Reale del Laboratorio
            </span>
            <h2
              className="font-serif text-3xl sm:text-4xl font-semibold text-[#231d19]"
              style={{ textWrap: 'balance' }}
            >
              Lavorazioni, Texture & Cofanetti su Misura
            </h2>
            <p className="text-sm text-[#6a5a4e]">
              Seleziona una categoria materica e clicca qualsiasi fotografia per esaminare dettagli di cucitura, incisioni e finiture.
            </p>
          </div>

          {/* Functional Segmented Filter Buttons */}
          <div
            className="flex flex-wrap items-center gap-1.5 bg-[#f2ebe2] p-1 rounded-lg border border-[#e5dcd2]"
            role="tablist"
            aria-label="Filtra collezione per materiale"
          >
            {CATEGORY_TABS.map(tab => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={selectedCategory === tab.id}
                onClick={() => {
                  setSelectedCategory(tab.id);
                  setLightboxIndex(null);
                }}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedCategory === tab.id
                    ? 'bg-white text-[#231d19] shadow-xs'
                    : 'text-[#6a5a4e] hover:text-[#231d19]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Uniform Editorial Product Grid (4:3 ratio across cards, single border level) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-7">
          {filteredLookbook.map((item, idx) => (
            <article
              key={item.id}
              className="group bg-white rounded-xl border border-[#e5dcd2] overflow-hidden transition-transform duration-200 hover:-translate-y-0.5 flex flex-col"
            >
              <button
                type="button"
                onClick={() => handleOpenLightbox(idx)}
                className="relative aspect-[4/3] w-full overflow-hidden bg-[#f4efe7] cursor-pointer block text-left"
              >
                <ResilientAtelierImage
                  src={item.src}
                  alt={`${item.title} - ${item.materialLine}`}
                  fallbackTitle={item.title}
                  className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                />
                <span className="absolute bottom-3 right-3 p-2 rounded-md bg-[#231d19]/70 text-white opacity-0 group-hover:opacity-100 transition-opacity">
                  <Maximize2 className="w-3.5 h-3.5" />
                </span>
              </button>

              <div className="p-5 flex-1 flex flex-col justify-between space-y-3">
                <div className="space-y-1.5">
                  <p className="text-[11px] uppercase tracking-wider font-medium text-[#8c7b6d]">
                    {item.materialLine}
                  </p>
                  <h3 className="font-serif text-lg font-semibold text-[#231d19] leading-snug">
                    {item.title}
                  </h3>
                  <p className="text-xs text-[#6a5a4e] leading-relaxed">
                    {item.craftNote}
                  </p>
                </div>

                <div className="pt-3 border-t border-[#f0e9e0] flex items-center justify-between text-[11px] text-[#7d5228]">
                  <span className="flex items-center gap-1.5 font-medium">
                    <Lock className="w-3 h-3" />
                    <span>Configurabile dopo accesso</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => handleOpenLightbox(idx)}
                    className="font-semibold hover:underline cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Ingrandisci
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* =================================================================== */}
      {/* 3. MODELLI DI COPERTINA DAL CATALOGO SERVER (Zero Prices Shown)     */}
      {/* =================================================================== */}
      <section className="border-t border-[#e8dfd5] bg-[#f4efe8] py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="space-y-2 max-w-2xl">
              <span className="text-xs uppercase tracking-[0.2em] font-medium text-[#8c7b6d]">
                Campionario Esclusivo Bottega Liber
              </span>
              <h2 className="font-serif text-3xl font-semibold text-[#231d19]">
                Le Linee di Copertina del Configuratore
              </h2>
            </div>

            <button
              type="button"
              onClick={() => onOpenAuth('private_client', true)}
              className="text-xs font-semibold text-[#7d5228] hover:text-[#231d19] underline whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
            >
              Registrati per aprire il configuratore
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {activeModels.map((model, idx) => (
              <div
                key={model.id}
                className="bg-white rounded-xl border border-[#e2d8cc] overflow-hidden flex flex-col"
              >
                <div className="aspect-[16/10] w-full bg-[#efe8de] overflow-hidden">
                  <ResilientAtelierImage
                    src={resolveModelPhoto(model, idx)}
                    alt={`Modello ${model.name} - Bottega Liber`}
                    fallbackTitle={`Modello ${model.name}`}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="p-5 flex-1 flex flex-col justify-between space-y-3">
                  <div className="space-y-1.5">
                    <div className="text-[11px] uppercase tracking-wider text-[#8c7b6d] font-medium">
                      Linea Artigianale · Fatto a Mano
                    </div>
                    <h3 className="font-serif text-xl font-semibold text-[#231d19]">
                      Modello {model.name}
                    </h3>
                    <p className="text-xs text-[#6a5a4e] leading-relaxed">
                      {model.description}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-[#f0e9e0] flex items-center justify-between text-[11px]">
                    <span className="text-[#7d5228] font-medium flex items-center gap-1.5">
                      <Lock className="w-3 h-3" />
                      <span>Listino riservato agli account approvati</span>
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* =================================================================== */}
      {/* 4. SEZIONE ATELIER ESPRESSO (B2B Fotografi, Fine Art & Suitecase)   */}
      {/* =================================================================== */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="bg-[#231d19] text-[#f7f2ea] rounded-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-7 p-8 sm:p-12 flex flex-col justify-between space-y-8">
            <div className="space-y-4">
              <span className="text-xs uppercase tracking-[0.2em] font-medium text-[#d8b082]">
                Area Riservata Studi Fotografici
              </span>
              <h2
                className="font-serif text-3xl sm:text-4xl font-semibold text-white leading-tight"
                style={{ textWrap: 'balance' }}
              >
                Stampe Fine Art, Cofanetti & Convenzioni Professionali
              </h2>
              <p className="text-sm text-[#cfc2b2] leading-relaxed max-w-xl">
                I fotografi accreditati dispongono di listini dedicati, campionari fisici di bottega e un codice referral studio per offrire ai propri sposi e clienti condizioni privilegiate con gestione ordini trasparente.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-2 border-t border-white/10 text-xs">
              <div className="space-y-1.5">
                <BookOpen className="w-4 h-4 text-[#d8b082]" />
                <h4 className="font-serif text-base font-medium text-white">Cotone Museale</h4>
                <p className="text-[#c7baa8] leading-relaxed">
                  Carte 100% cotone pH neutro per stampe opache vellutate ad altissima tenuta nel tempo.
                </p>
              </div>
              <div className="space-y-1.5">
                <Layers className="w-4 h-4 text-[#d8b082]" />
                <h4 className="font-serif text-base font-medium text-white">Doppia Impaginazione</h4>
                <p className="text-[#c7baa8] leading-relaxed">
                  Invia il tuo file già pronto oppure affida ai nostri grafici l&apos;impaginazione con bozza da approvare.
                </p>
              </div>
              <div className="space-y-1.5">
                <Award className="w-4 h-4 text-[#d8b082]" />
                <h4 className="font-serif text-base font-medium text-white">Suitecase in Noce</h4>
                <p className="text-[#c7baa8] leading-relaxed">
                  Custodie rigide su misura con chiusura in cuoio, ottone e marchio ufficiale Bottega Liber.
                </p>
              </div>
            </div>

            <div className="pt-2 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => onOpenAuth('photographer', true)}
                className="px-6 py-3 bg-[#d8b082] hover:bg-[#c89e6f] text-[#231d19] rounded-md font-semibold text-xs whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              >
                Richiedi Convenzione Studio B2B
              </button>
              <button
                type="button"
                onClick={() => onOpenAuth('private_client', false)}
                className="text-xs text-[#e5d8cb] hover:text-white underline cursor-pointer whitespace-nowrap shrink-0"
              >
                Accedi all&apos;Area Riservata
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 min-h-[280px] bg-[#1b1613]">
            <ResilientAtelierImage
              src="/src/assets/images/wood_suitcase_official_logo_1796800626516.jpg"
              alt="Valigetta Wood Suitecase con sigillo ufficiale Bottega Liber"
              fallbackTitle="Wood Suitecase Bottega Liber"
              className="w-full h-full object-cover"
            />
          </div>
        </div>
      </section>

      {/* Quiet Editorial Atelier Footer */}
      <footer className="border-t border-[#e5dcd2] bg-[#f4efe8] py-10 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-6">
          <BrandLogo size="sm" layout="horizontal" showSubtitle={true} />
          <p className="text-xs text-[#78675a] text-center sm:text-right">
            Bottega Liber — Atelier di Legatoria Artigianale · Made in Puglia, Italia · Accesso Riservato
          </p>
        </div>
      </footer>

      {/* Atelier Lightbox Modal */}
      {activeLightboxItem && (
        <div
          className="fixed inset-0 z-50 bg-[#1a1512]/90 backdrop-blur-xs flex items-center justify-center p-4 sm:p-8"
          role="dialog"
          aria-modal="true"
          aria-label={activeLightboxItem.title}
          onClick={handleCloseLightbox}
        >
          <div
            className="bg-[#faf8f5] rounded-2xl max-w-4xl w-full overflow-hidden shadow-2xl border border-[#e2d6c7] flex flex-col md:flex-row"
            onClick={e => e.stopPropagation()}
          >
            <div className="md:w-7/12 bg-[#efe8de] relative flex items-center justify-center min-h-[280px] max-h-[70vh]">
              <ResilientAtelierImage
                src={activeLightboxItem.src}
                alt={activeLightboxItem.title}
                fallbackTitle={activeLightboxItem.title}
                eager={true}
                className="w-full h-full max-h-[70vh] object-contain"
              />
              {filteredLookbook.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() => handleStepLightbox(-1)}
                    aria-label="Foto precedente"
                    className="absolute left-3 top-1/2 -translate-y-1/2 p-2 rounded-full bg-white/90 hover:bg-white text-[#231d19] shadow cursor-pointer"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStepLightbox(1)}
                    aria-label="Foto successiva"
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-2 rounded-full bg-white/90 hover:bg-white text-[#231d19] shadow cursor-pointer"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </>
              )}
            </div>

            <div className="md:w-5/12 p-6 sm:p-8 flex flex-col justify-between space-y-6">
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-4">
                  <span className="text-[11px] uppercase tracking-wider font-medium text-[#8c7b6d]">
                    {activeLightboxItem.materialLine}
                  </span>
                  <button
                    type="button"
                    onClick={handleCloseLightbox}
                    aria-label="Chiudi anteprima"
                    className="p-1.5 rounded-md text-[#6a5a4e] hover:text-[#231d19] hover:bg-[#ede5da] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <h3 className="font-serif text-2xl font-semibold text-[#231d19]">
                  {activeLightboxItem.title}
                </h3>

                <p className="text-sm text-[#5e5147] leading-relaxed">
                  {activeLightboxItem.craftNote}
                </p>
              </div>

              <div className="space-y-3 pt-4 border-t border-[#e5dcd2]">
                <p className="text-xs text-[#7d5228] flex items-center gap-1.5 font-medium">
                  <Lock className="w-3.5 h-3.5 shrink-0" />
                  <span>Richiedi l&apos;accesso per configurare formati e finiture</span>
                </p>
                <div className="flex flex-col sm:flex-row gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      handleCloseLightbox();
                      onOpenAuth('private_client', true);
                    }}
                    className="flex-1 px-4 py-2.5 bg-[#9c7143] hover:bg-[#855e35] text-white rounded-md text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap"
                  >
                    Richiedi Accesso
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      handleCloseLightbox();
                      onOpenAuth('photographer', true);
                    }}
                    className="flex-1 px-4 py-2.5 bg-[#231d19] hover:bg-[#3a3029] text-white rounded-md text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap"
                  >
                    Accesso Fotografi
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
