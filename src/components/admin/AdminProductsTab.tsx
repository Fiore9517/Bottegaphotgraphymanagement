import React, { useState } from 'react';
import {
  Package,
  Plus,
  Edit3,
  Check,
  X,
  Power,
  Trash2,
  Image as ImageIcon,
  Layers,
  Sparkles,
  Box,
  Camera,
  Sliders,
  BookOpen
} from 'lucide-react';
import {
  DynamicCatalogConfig,
  AlbumFormat,
  ModelDefinition,
  MaterialDefinition,
  PaperTypeItem,
  CustomizationDefinition,
  PackagingCatalogItem,
  SinglePhotoFormatItem,
  CatalogExtraProduct,
  ExtraProductCategory
} from '../../types';
import { getStoredDynamicCatalog, saveDynamicCatalog } from '../../lib/catalogStore';

type ProductSubSection =
  | 'formats'
  | 'models'
  | 'materials'
  | 'papers'
  | 'customizations'
  | 'packaging'
  | 'single_photos'
  | 'extras';

interface AdminProductsTabProps {
  onCatalogChanged?: () => void;
}

export const AdminProductsTab: React.FC<AdminProductsTabProps> = ({ onCatalogChanged }) => {
  const [catalog, setCatalog] = useState<DynamicCatalogConfig>(getStoredDynamicCatalog());
  const [section, setSection] = useState<ProductSubSection>('formats');
  const [orientationFilter, setOrientationFilter] = useState<'all' | 'quadrato' | 'verticale' | 'orizzontale'>('all');
  const [toast, setToast] = useState<string | null>(null);

  // Format modal/editor
  const [editingFormat, setEditingFormat] = useState<AlbumFormat | null>(null);
  const [isNewFormat, setIsNewFormat] = useState(false);

  // Model editor
  const [editingModel, setEditingModel] = useState<ModelDefinition | null>(null);
  const [isNewModel, setIsNewModel] = useState(false);

  // Material editor
  const [editingMaterial, setEditingMaterial] = useState<MaterialDefinition | null>(null);
  const [isNewMaterial, setIsNewMaterial] = useState(false);
  const [newColorInput, setNewColorInput] = useState('');

  // Paper editor
  const [editingPaper, setEditingPaper] = useState<PaperTypeItem | null>(null);
  const [isNewPaper, setIsNewPaper] = useState(false);

  // Customization editor
  const [editingCust, setEditingCust] = useState<CustomizationDefinition | null>(null);
  const [isNewCust, setIsNewCust] = useState(false);

  // Packaging editor
  const [editingPkg, setEditingPkg] = useState<PackagingCatalogItem | null>(null);
  const [isNewPkg, setIsNewPkg] = useState(false);

  // Single photo format editor
  const [editingSingle, setEditingSingle] = useState<SinglePhotoFormatItem | null>(null);
  const [isNewSingle, setIsNewSingle] = useState(false);

  // Extra product editor
  const [editingExtra, setEditingExtra] = useState<CatalogExtraProduct | null>(null);
  const [isNewExtra, setIsNewExtra] = useState(false);
  const [extraVariantsText, setExtraVariantsText] = useState('');

  const persist = (next: DynamicCatalogConfig, message: string) => {
    setCatalog(next);
    saveDynamicCatalog(next);
    if (onCatalogChanged) onCatalogChanged();
    setToast(message);
    setTimeout(() => setToast(null), 3000);
  };

  // --- FORMAT HANDLERS ---
  const openNewFormat = () => {
    setIsNewFormat(true);
    setEditingFormat({
      id: '',
      label: '',
      orientation: 'quadrato',
      widthMm: 300,
      heightMm: 300,
      minDpi: 300,
      basePrice: 250,
      photographerPrice: 185,
      active: true,
      notes: '',
      imageUrl: '',
      compatibilityNotes: ''
    });
  };

  const saveFormatForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingFormat) return;
    const cleanId = (editingFormat.id || editingFormat.label).trim();
    if (!cleanId) return;
    const finalItem: AlbumFormat = {
      ...editingFormat,
      id: cleanId,
      label: editingFormat.label.trim() || `${cleanId} cm`
    };
    const nextFormats = isNewFormat
      ? [...catalog.formats, finalItem]
      : catalog.formats.map(f => (f.id === finalItem.id ? finalItem : f));
    persist({ ...catalog, formats: nextFormats }, `Formato "${finalItem.label}" salvato nel catalogo.`);
    setEditingFormat(null);
  };

  const toggleFormatActive = (id: string) => {
    const nextFormats = catalog.formats.map(f =>
      f.id === id ? { ...f, active: f.active === false ? true : false } : f
    );
    persist({ ...catalog, formats: nextFormats }, 'Stato formato aggiornato.');
  };

  // --- MODEL HANDLERS ---
  const openNewModel = () => {
    setIsNewModel(true);
    setEditingModel({
      id: '',
      name: '',
      description: '',
      basePriceDelta: 0,
      allowedMaterials: catalog.materials.map(m => m.name).slice(0, 3),
      allowedCustomizations: ['Nessuna', 'Laser'],
      active: true,
      notes: '',
      imageUrl: ''
    });
  };

  const saveModelForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingModel || !editingModel.name.trim()) return;
    const id = editingModel.id.trim() || editingModel.name.trim();
    const finalItem: ModelDefinition = { ...editingModel, id };
    const nextModels = isNewModel
      ? [...catalog.models, finalItem]
      : catalog.models.map(m => (m.id === finalItem.id ? finalItem : m));
    persist({ ...catalog, models: nextModels }, `Modello "${finalItem.name}" salvato.`);
    setEditingModel(null);
  };

  const toggleModelActive = (id: string) => {
    const nextModels = catalog.models.map(m =>
      m.id === id ? { ...m, active: m.active === false ? true : false } : m
    );
    persist({ ...catalog, models: nextModels }, 'Stato modello aggiornato.');
  };

  // --- MATERIAL HANDLERS ---
  const openNewMaterial = () => {
    setIsNewMaterial(true);
    setNewColorInput('');
    setEditingMaterial({
      id: `mat-${Date.now()}`,
      name: '',
      scope: 'both',
      priceDelta: 0,
      colors: [{ name: 'Naturale', active: true }],
      active: true,
      notes: ''
    });
  };

  const saveMaterialForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMaterial || !editingMaterial.name.trim()) return;
    const nextMaterials = isNewMaterial
      ? [...catalog.materials, editingMaterial]
      : catalog.materials.map(m => (m.id === editingMaterial.id ? editingMaterial : m));
    persist({ ...catalog, materials: nextMaterials }, `Materiale "${editingMaterial.name}" salvato.`);
    setEditingMaterial(null);
  };

  const toggleMaterialActive = (id: string) => {
    const next = catalog.materials.map(m => (m.id === id ? { ...m, active: !m.active } : m));
    persist({ ...catalog, materials: next }, 'Stato materiale aggiornato.');
  };

  // --- PAPER HANDLERS ---
  const openNewPaper = () => {
    setIsNewPaper(true);
    setEditingPaper({
      id: '',
      label: '',
      description: '',
      priceDelta: 0,
      photographerPriceDelta: 0,
      active: true,
      notes: ''
    });
  };

  const savePaperForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPaper || !editingPaper.label.trim()) return;
    const id = editingPaper.id.trim() || editingPaper.label.trim().replace(/\s+/g, '');
    const item = { ...editingPaper, id };
    const next = isNewPaper
      ? [...catalog.papers, item]
      : catalog.papers.map(p => (p.id === item.id ? item : p));
    persist({ ...catalog, papers: next }, `Carta "${item.label}" salvata.`);
    setEditingPaper(null);
  };

  // --- CUSTOMIZATION HANDLERS ---
  const openNewCust = () => {
    setIsNewCust(true);
    setEditingCust({
      id: `cust-${Date.now()}`,
      name: '',
      description: '',
      priceDelta: 20,
      photographerPriceDelta: 15,
      requiresText: true,
      requiresLogo: false,
      active: true,
      notes: ''
    });
  };

  const saveCustForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCust || !editingCust.name.trim()) return;
    const next = isNewCust
      ? [...catalog.customizations, editingCust]
      : catalog.customizations.map(c => (c.id === editingCust.id ? editingCust : c));
    persist({ ...catalog, customizations: next }, `Personalizzazione "${editingCust.name}" salvata.`);
    setEditingCust(null);
  };

  // --- PACKAGING HANDLERS ---
  const openNewPkg = () => {
    setIsNewPkg(true);
    setEditingPkg({
      id: `pkg-${Date.now()}`,
      modello: '',
      description: '',
      basePrice: 50,
      photographerPrice: 38,
      allowedMaterials: ['Carta', 'Tela'],
      active: true,
      notes: '',
      imageUrl: ''
    });
  };

  const savePkgForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPkg || !editingPkg.modello.trim()) return;
    const finalPkg = { ...editingPkg, modello: editingPkg.modello.trim().toUpperCase() };
    const next = isNewPkg
      ? [...catalog.packagingCatalog, finalPkg]
      : catalog.packagingCatalog.map(p => (p.id === finalPkg.id ? finalPkg : p));
    persist({ ...catalog, packagingCatalog: next }, `Packaging "${finalPkg.modello}" salvato.`);
    setEditingPkg(null);
  };

  // --- SINGLE PHOTO HANDLERS ---
  const openNewSingle = () => {
    setIsNewSingle(true);
    setEditingSingle({
      id: '',
      label: '',
      unitPrice: 3,
      photographerPrice: 2.2,
      minWidthPx: 1800,
      minHeightPx: 2400,
      active: true,
      notes: ''
    });
  };

  const saveSingleForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSingle || !editingSingle.label.trim()) return;
    const id = editingSingle.id.trim() || editingSingle.label.trim();
    const item = { ...editingSingle, id };
    const next = isNewSingle
      ? [...catalog.singlePhotoFormats, item]
      : catalog.singlePhotoFormats.map(s => (s.id === item.id ? item : s));
    persist({ ...catalog, singlePhotoFormats: next }, `Formato stampa "${item.label}" salvato.`);
    setEditingSingle(null);
  };

  // --- EXTRA PRODUCTS HANDLERS ---
  const openNewExtra = () => {
    setIsNewExtra(true);
    setExtraVariantsText('Standard, Premium');
    setEditingExtra({
      id: `extra-${Date.now()}`,
      name: '',
      category: 'extra',
      description: '',
      basePrice: 25,
      photographerPrice: 18,
      variants: ['Standard', 'Premium'],
      imageUrl: '',
      notes: '',
      compatibilityRules: '',
      active: true
    });
  };

  const saveExtraForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingExtra || !editingExtra.name.trim()) return;
    const finalExtra: CatalogExtraProduct = {
      ...editingExtra,
      variants: extraVariantsText
        .split(',')
        .map(v => v.trim())
        .filter(Boolean)
    };
    const next = isNewExtra
      ? [...catalog.extras, finalExtra]
      : catalog.extras.map(ex => (ex.id === finalExtra.id ? finalExtra : ex));
    persist({ ...catalog, extras: next }, `Articolo "${finalExtra.name}" salvato.`);
    setEditingExtra(null);
  };

  const deleteExtra = (id: string) => {
    const next = catalog.extras.filter(e => e.id !== id);
    persist({ ...catalog, extras: next }, 'Articolo rimosso dal catalogo.');
  };

  const filteredFormats = catalog.formats.filter(
    f => orientationFilter === 'all' || f.orientation === orientationFilter
  );

  const subTabs: { id: ProductSubSection; label: string; count: number }[] = [
    { id: 'formats', label: 'Formati Album', count: catalog.formats.length },
    { id: 'models', label: 'Modelli & Compatibilità', count: catalog.models.length },
    { id: 'materials', label: 'Materiali & Colori', count: catalog.materials.length },
    { id: 'papers', label: 'Carte & Rilegature', count: catalog.papers.length },
    { id: 'customizations', label: 'Cover & Personalizzazioni', count: catalog.customizations.length },
    { id: 'packaging', label: 'Box & Packaging', count: catalog.packagingCatalog.length },
    { id: 'single_photos', label: 'Foto Singole', count: catalog.singlePhotoFormats.length },
    { id: 'extras', label: 'Extra & Articoli Custom', count: catalog.extras.length }
  ];

  return (
    <div className="bg-white rounded-xl border border-[#dfd6cb] shadow-xs overflow-hidden space-y-6 p-6">
      {toast && (
        <div className="p-3 bg-emerald-50 border border-emerald-300 text-emerald-900 rounded-lg text-xs font-semibold flex items-center gap-2">
          <Check className="w-4 h-4 text-emerald-600" />
          <span>{toast}</span>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#e8dfd5] pb-4">
        <div>
          <h2 className="font-serif text-xl font-bold text-[#2b231e] flex items-center gap-2">
            <Package className="w-5 h-5 text-[#b88a56]" />
            <span>Gestione Completa Prodotti, Varianti & Compatibilità</span>
          </h2>
          <p className="text-xs text-[#78675a] mt-0.5">
            Crea nuovi prodotti, modifica prezzi, varianti, immagini, note e regole di compatibilità senza toccare il codice.
          </p>
        </div>
      </div>

      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[#eee7de] pb-3 text-xs font-semibold">
        {subTabs.map(tab => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSection(tab.id)}
            className={`px-3 py-1.5 rounded transition-colors cursor-pointer ${
              section === tab.id
                ? 'bg-[#2b231e] text-[#f7f2ea]'
                : 'bg-[#fbf9f6] text-[#78675a] hover:text-[#2b231e] border border-[#e8dfd5]'
            }`}
          >
            {tab.label} ({tab.count})
          </button>
        ))}
      </div>

      {/* SECTION 1: FORMATS */}
      {section === 'formats' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2">
              <span className="text-[#8c7b6d]">Orientamento:</span>
              {(['all', 'quadrato', 'verticale', 'orizzontale'] as const).map(ori => (
                <button
                  key={ori}
                  type="button"
                  onClick={() => setOrientationFilter(ori)}
                  className={`px-2.5 py-1 rounded capitalize cursor-pointer ${
                    orientationFilter === ori
                      ? 'bg-[#b88a56] text-white font-semibold'
                      : 'bg-[#f5efe7] text-[#6e5d50]'
                  }`}
                >
                  {ori === 'all' ? 'Tutti' : ori}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={openNewFormat}
              className="px-3.5 py-1.5 bg-[#b88a56] hover:bg-[#a67a47] text-white rounded font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Nuovo Formato Album</span>
            </button>
          </div>

          <div className="overflow-x-auto border border-[#e8dfd5] rounded-lg">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#f7f2ea] text-[#78675a] uppercase font-semibold">
                <tr>
                  <th className="py-2.5 px-3">Formato</th>
                  <th className="py-2.5 px-3">Orientamento</th>
                  <th className="py-2.5 px-3">Dimensioni / DPI</th>
                  <th className="py-2.5 px-3">Prezzo Base</th>
                  <th className="py-2.5 px-3">Prezzo Fotografo</th>
                  <th className="py-2.5 px-3">Stato</th>
                  <th className="py-2.5 px-3 text-right">Azioni</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#eee7de]">
                {filteredFormats.map(f => {
                  const isActive = f.active !== false;
                  return (
                    <tr key={f.id} className={`hover:bg-[#faf8f5] ${!isActive ? 'opacity-60' : ''}`}>
                      <td className="py-3 px-3 font-bold text-[#2b231e]">
                        <div>{f.label}</div>
                        {f.notes && <div className="text-[10px] font-normal text-[#8c7b6d]">{f.notes}</div>}
                      </td>
                      <td className="py-3 px-3 capitalize text-[#6e5d50]">{f.orientation}</td>
                      <td className="py-3 px-3 font-mono text-[#78675a]">
                        {f.widthMm}×{f.heightMm}mm · {f.minDpi} DPI
                      </td>
                      <td className="py-3 px-3 font-bold text-[#2b231e] tabular-nums">€{f.basePrice.toFixed(2)}</td>
                      <td className="py-3 px-3 font-bold text-emerald-700 tabular-nums">€{f.photographerPrice.toFixed(2)}</td>
                      <td className="py-3 px-3">
                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded border ${
                            isActive
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : 'bg-gray-100 text-gray-600 border-gray-300'
                          }`}
                        >
                          {isActive ? 'Attivo' : 'Disattivato'}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setIsNewFormat(false);
                              setEditingFormat({ ...f });
                            }}
                            className="p-1.5 text-[#2b231e] hover:bg-[#f5efe7] rounded cursor-pointer"
                            title="Modifica formato"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleFormatActive(f.id)}
                            className="p-1.5 text-[#78675a] hover:bg-[#f5efe7] rounded cursor-pointer"
                            title={isActive ? 'Disattiva' : 'Attiva'}
                          >
                            <Power className={`w-3.5 h-3.5 ${isActive ? 'text-emerald-700' : 'text-gray-400'}`} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SECTION 2: MODELS */}
      {section === 'models' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={openNewModel}
              className="px-3.5 py-1.5 bg-[#b88a56] hover:bg-[#a67a47] text-white rounded text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Nuovo Modello Copertina</span>
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {catalog.models.map(model => {
              const isActive = model.active !== false;
              return (
                <div
                  key={model.id}
                  className={`border border-[#e8dfd5] rounded-xl p-4 bg-[#fbf9f6] space-y-3 ${!isActive ? 'opacity-60' : ''}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-serif font-bold text-base text-[#2b231e]">{model.name}</h3>
                      <span className="text-[11px] font-semibold text-[#945f2e]">
                        Delta modello: +€{(model.basePriceDelta || 0).toFixed(2)}
                      </span>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setIsNewModel(false);
                          setEditingModel({ ...model });
                        }}
                        className="p-1 text-[#2b231e] hover:bg-white rounded cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleModelActive(model.id)}
                        className="p-1 text-[#78675a] hover:bg-white rounded cursor-pointer"
                      >
                        <Power className={`w-3.5 h-3.5 ${isActive ? 'text-emerald-700' : 'text-gray-400'}`} />
                      </button>
                    </div>
                  </div>
                  <p className="text-xs text-[#78675a]">{model.description}</p>
                  <div>
                    <span className="text-[10px] font-bold uppercase text-[#8c7b6d] block mb-1">Materiali Compatibili:</span>
                    <div className="flex flex-wrap gap-1 text-[11px]">
                      {model.allowedMaterials.map(mat => (
                        <span key={mat} className="bg-white px-2 py-0.5 rounded border border-[#dfd6cb] text-[#2b231e]">
                          {mat}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold uppercase text-[#8c7b6d] block mb-1">Personalizzazioni Ammesse:</span>
                    <div className="flex flex-wrap gap-1 text-[10px]">
                      {model.allowedCustomizations.map(c => (
                        <span key={c} className="bg-[#f0e8df] px-1.5 py-0.5 rounded text-[#6e5d50]">
                          {c}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* SECTION 3: MATERIALS */}
      {section === 'materials' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={openNewMaterial}
              className="px-3.5 py-1.5 bg-[#b88a56] hover:bg-[#a67a47] text-white rounded text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Nuovo Materiale</span>
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {catalog.materials.map(mat => (
              <div
                key={mat.id}
                className={`border border-[#e8dfd5] rounded-xl p-4 bg-[#fbf9f6] space-y-3 ${!mat.active ? 'opacity-60' : ''}`}
              >
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-serif font-bold text-base text-[#2b231e]">{mat.name}</h3>
                    <span className="text-[11px] text-[#78675a]">
                      Uso: <strong>{mat.scope}</strong> · Maggiorazione: <strong>+€{mat.priceDelta.toFixed(2)}</strong>
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setIsNewMaterial(false);
                        setNewColorInput('');
                        setEditingMaterial({ ...mat, colors: [...mat.colors] });
                      }}
                      className="p-1.5 text-[#2b231e] hover:bg-white rounded cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleMaterialActive(mat.id)}
                      className="p-1.5 hover:bg-white rounded cursor-pointer"
                    >
                      <Power className={`w-3.5 h-3.5 ${mat.active ? 'text-emerald-700' : 'text-gray-400'}`} />
                    </button>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {mat.colors.map(col => (
                    <span
                      key={col.name}
                      className={`px-2.5 py-1 rounded border text-xs font-medium ${
                        col.active
                          ? 'bg-white border-[#dfd6cb] text-[#2b231e]'
                          : 'bg-gray-100 border-gray-200 text-gray-400 line-through'
                      }`}
                    >
                      {col.name}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SECTION 4: PAPERS & BLOCKS */}
      {section === 'papers' && (
        <div className="space-y-6">
          <div className="flex justify-between items-center">
            <h3 className="font-serif text-base font-bold text-[#2b231e] flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-[#b88a56]" />
              <span>Tipi di Carta Fine Art & Fotografica</span>
            </h3>
            <button
              type="button"
              onClick={openNewPaper}
              className="px-3.5 py-1.5 bg-[#b88a56] hover:bg-[#a67a47] text-white rounded text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Nuova Carta</span>
            </button>
          </div>
          <div className="border border-[#e8dfd5] rounded-lg overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#f7f2ea] text-[#78675a] uppercase font-semibold">
                <tr>
                  <th className="p-3">Carta</th>
                  <th className="p-3">Descrizione</th>
                  <th className="p-3">Delta Pubblico</th>
                  <th className="p-3">Delta Fotografo</th>
                  <th className="p-3">Stato</th>
                  <th className="p-3 text-right">Azioni</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#eee7de]">
                {catalog.papers.map(paper => (
                  <tr key={paper.id} className={!paper.active ? 'opacity-60' : ''}>
                    <td className="p-3 font-bold text-[#2b231e]">{paper.label}</td>
                    <td className="p-3 text-[#78675a]">{paper.description}</td>
                    <td className="p-3 font-bold text-[#2b231e]">+€{paper.priceDelta.toFixed(2)}</td>
                    <td className="p-3 font-bold text-emerald-700">
                      +€{(paper.photographerPriceDelta ?? Math.round(paper.priceDelta * 0.75)).toFixed(2)}
                    </td>
                    <td className="p-3">
                      <span
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded border ${
                          paper.active ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-gray-100 text-gray-600'
                        }`}
                      >
                        {paper.active ? 'Attiva' : 'Disattivata'}
                      </span>
                    </td>
                    <td className="p-3 text-right space-x-1">
                      <button
                        type="button"
                        onClick={() => {
                          setIsNewPaper(false);
                          setEditingPaper({ ...paper });
                        }}
                        className="p-1.5 hover:bg-[#f5efe7] rounded cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const next = catalog.papers.map(p => (p.id === paper.id ? { ...p, active: !p.active } : p));
                          persist({ ...catalog, papers: next }, 'Stato carta aggiornato.');
                        }}
                        className="p-1.5 hover:bg-[#f5efe7] rounded cursor-pointer"
                      >
                        <Power className={`w-3.5 h-3.5 ${paper.active ? 'text-emerald-700' : 'text-gray-400'}`} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SECTION 5: CUSTOMIZATIONS */}
      {section === 'customizations' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={openNewCust}
              className="px-3.5 py-1.5 bg-[#b88a56] hover:bg-[#a67a47] text-white rounded text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Nuova Personalizzazione Cover</span>
            </button>
          </div>
          <div className="border border-[#e8dfd5] rounded-lg overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#f7f2ea] text-[#78675a] uppercase font-semibold">
                <tr>
                  <th className="p-3">Nome Lavorazione</th>
                  <th className="p-3">Testo / Logo</th>
                  <th className="p-3">Delta Pubblico</th>
                  <th className="p-3">Delta B2B</th>
                  <th className="p-3">Stato</th>
                  <th className="p-3 text-right">Azioni</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#eee7de]">
                {catalog.customizations.map(cust => (
                  <tr key={cust.id} className={!cust.active ? 'opacity-60' : ''}>
                    <td className="p-3 font-bold text-[#2b231e]">
                      <div>{cust.name}</div>
                      {cust.description && <div className="text-[10px] font-normal text-[#78675a]">{cust.description}</div>}
                    </td>
                    <td className="p-3 text-[#6e5d50]">
                      {cust.requiresText ? 'Richiede testo/font' : 'Solo applicazione'}
                      {cust.requiresLogo ? ' + Logo' : ''}
                    </td>
                    <td className="p-3 font-bold text-[#2b231e]">+€{cust.priceDelta.toFixed(2)}</td>
                    <td className="p-3 font-bold text-emerald-700">
                      +€{(cust.photographerPriceDelta ?? Math.round(cust.priceDelta * 0.75)).toFixed(2)}
                    </td>
                    <td className="p-3">
                      <span
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded border ${
                          cust.active ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-gray-100 text-gray-600'
                        }`}
                      >
                        {cust.active ? 'Attiva' : 'Disattivata'}
                      </span>
                    </td>
                    <td className="p-3 text-right space-x-1">
                      <button
                        type="button"
                        onClick={() => {
                          setIsNewCust(false);
                          setEditingCust({ ...cust });
                        }}
                        className="p-1.5 hover:bg-[#f5efe7] rounded cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const next = catalog.customizations.map(c =>
                            c.id === cust.id ? { ...c, active: !c.active } : c
                          );
                          persist({ ...catalog, customizations: next }, 'Stato personalizzazione aggiornato.');
                        }}
                        className="p-1.5 hover:bg-[#f5efe7] rounded cursor-pointer"
                      >
                        <Power className={`w-3.5 h-3.5 ${cust.active ? 'text-emerald-700' : 'text-gray-400'}`} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SECTION 6: PACKAGING */}
      {section === 'packaging' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={openNewPkg}
              className="px-3.5 py-1.5 bg-[#b88a56] hover:bg-[#a67a47] text-white rounded text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Nuova Confezione / Box</span>
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {catalog.packagingCatalog.map(pkg => (
              <div
                key={pkg.id}
                className={`border border-[#e8dfd5] rounded-xl p-4 bg-[#fbf9f6] space-y-2.5 ${!pkg.active ? 'opacity-60' : ''}`}
              >
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="font-serif font-bold text-base text-[#2b231e]">{pkg.modello}</h3>
                    <div className="text-xs font-bold text-[#945f2e]">
                      Pubblico: €{pkg.basePrice.toFixed(2)} · B2B: €{pkg.photographerPrice.toFixed(2)}
                    </div>
                  </div>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setIsNewPkg(false);
                        setEditingPkg({ ...pkg });
                      }}
                      className="p-1 hover:bg-white rounded cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const next = catalog.packagingCatalog.map(p =>
                          p.id === pkg.id ? { ...p, active: !p.active } : p
                        );
                        persist({ ...catalog, packagingCatalog: next }, 'Stato packaging aggiornato.');
                      }}
                      className="p-1 hover:bg-white rounded cursor-pointer"
                    >
                      <Power className={`w-3.5 h-3.5 ${pkg.active ? 'text-emerald-700' : 'text-gray-400'}`} />
                    </button>
                  </div>
                </div>
                <p className="text-xs text-[#78675a]">{pkg.description}</p>
                <div className="flex flex-wrap gap-1 text-[10px]">
                  {pkg.allowedMaterials.map(m => (
                    <span key={m} className="bg-white px-2 py-0.5 rounded border border-[#dfd6cb] text-[#2b231e]">
                      {m}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SECTION 7: SINGLE PHOTOS */}
      {section === 'single_photos' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={openNewSingle}
              className="px-3.5 py-1.5 bg-[#b88a56] hover:bg-[#a67a47] text-white rounded text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Nuovo Formato Stampa</span>
            </button>
          </div>
          <div className="border border-[#e8dfd5] rounded-xl overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#f7f2ea] text-[#78675a] uppercase font-semibold">
                <tr>
                  <th className="py-3 px-4">Formato</th>
                  <th className="py-3 px-4">Prezzo Pubblico</th>
                  <th className="py-3 px-4">Prezzo B2B</th>
                  <th className="py-3 px-4">Risoluzione Minima</th>
                  <th className="py-3 px-4">Stato</th>
                  <th className="py-3 px-4 text-right">Azioni</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#eee7de]">
                {catalog.singlePhotoFormats.map(item => (
                  <tr key={item.id} className={!item.active ? 'opacity-60' : ''}>
                    <td className="py-3 px-4 font-bold text-[#2b231e]">{item.label}</td>
                    <td className="py-3 px-4 font-bold text-[#2b231e]">€{item.unitPrice.toFixed(2)}</td>
                    <td className="py-3 px-4 font-bold text-emerald-700">€{item.photographerPrice.toFixed(2)}</td>
                    <td className="py-3 px-4 font-mono text-[#78675a]">
                      {item.minWidthPx}×{item.minHeightPx} px
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded border ${
                          item.active ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-gray-100 text-gray-600'
                        }`}
                      >
                        {item.active ? 'Attivo' : 'Disattivato'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right space-x-1">
                      <button
                        type="button"
                        onClick={() => {
                          setIsNewSingle(false);
                          setEditingSingle({ ...item });
                        }}
                        className="p-1.5 hover:bg-[#f5efe7] rounded cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const next = catalog.singlePhotoFormats.map(s =>
                            s.id === item.id ? { ...s, active: !s.active } : s
                          );
                          persist({ ...catalog, singlePhotoFormats: next }, 'Stato formato stampa aggiornato.');
                        }}
                        className="p-1.5 hover:bg-[#f5efe7] rounded cursor-pointer"
                      >
                        <Power className={`w-3.5 h-3.5 ${item.active ? 'text-emerald-700' : 'text-gray-400'}`} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SECTION 8: EXTRAS & CUSTOM PRODUCTS */}
      {section === 'extras' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <p className="text-xs text-[#78675a]">
              Aggiungi articoli personalizzati (Chiavette USB, Veline, Co-fanetti speciali, Servizi Extra) disponibili nello Step 4 del configuratore.
            </p>
            <button
              type="button"
              onClick={openNewExtra}
              className="px-3.5 py-1.5 bg-[#b88a56] hover:bg-[#a67a47] text-white rounded text-xs font-semibold flex items-center gap-1.5 cursor-pointer self-start"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Nuovo Articolo Extra</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {catalog.extras.map(extra => (
              <div
                key={extra.id}
                className={`border border-[#e8dfd5] rounded-xl p-4 bg-[#fbf9f6] space-y-2.5 ${!extra.active ? 'opacity-60' : ''}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[10px] uppercase font-bold text-[#8c5a2b] bg-[#f5efe7] px-2 py-0.5 rounded">
                      {extra.category}
                    </span>
                    <h4 className="font-serif font-bold text-base text-[#2b231e] mt-1">{extra.name}</h4>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setIsNewExtra(false);
                        setExtraVariantsText(extra.variants.join(', '));
                        setEditingExtra({ ...extra });
                      }}
                      className="p-1.5 hover:bg-white rounded cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const next = catalog.extras.map(e => (e.id === extra.id ? { ...e, active: !e.active } : e));
                        persist({ ...catalog, extras: next }, 'Stato articolo aggiornato.');
                      }}
                      className="p-1.5 hover:bg-white rounded cursor-pointer"
                    >
                      <Power className={`w-3.5 h-3.5 ${extra.active ? 'text-emerald-700' : 'text-gray-400'}`} />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteExtra(extra.id)}
                      className="p-1.5 text-rose-700 hover:bg-rose-50 rounded cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <p className="text-xs text-[#78675a]">{extra.description}</p>
                <div className="flex items-center justify-between text-xs pt-1">
                  <span>
                    Pubblico: <strong className="text-[#2b231e]">€{extra.basePrice.toFixed(2)}</strong> · B2B:{' '}
                    <strong className="text-emerald-700">€{extra.photographerPrice.toFixed(2)}</strong>
                  </span>
                </div>
                {extra.variants.length > 0 && (
                  <div className="flex flex-wrap gap-1 text-[10px]">
                    {extra.variants.map(v => (
                      <span key={v} className="bg-white px-2 py-0.5 rounded border border-[#dfd6cb]">
                        {v}
                      </span>
                    ))}
                  </div>
                )}
                {extra.compatibilityRules && (
                  <div className="text-[11px] text-[#8c7b6d] bg-white p-2 rounded border border-[#eee7de]">
                    <strong>Compatibilità:</strong> {extra.compatibilityRules}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* MODALS FOR EDITING EACH ENTITY */}
      {editingFormat && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4">
          <form onSubmit={saveFormatForm} className="bg-white rounded-xl border border-[#dfd6cb] max-w-lg w-full p-6 space-y-4 shadow-xl text-xs">
            <div className="flex items-center justify-between border-b border-[#eee7de] pb-3">
              <h3 className="font-serif text-lg font-bold text-[#2b231e]">
                {isNewFormat ? 'Nuovo Formato Album' : `Modifica Formato ${editingFormat.label}`}
              </h3>
              <button type="button" onClick={() => setEditingFormat(null)} className="p-1 text-[#8c7b6d] hover:text-[#2b231e] cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="font-semibold block mb-1">Codice Formato (es. 35x45)</label>
                <input
                  type="text"
                  required
                  disabled={!isNewFormat}
                  value={editingFormat.id}
                  onChange={e => setEditingFormat({ ...editingFormat, id: e.target.value })}
                  className="w-full px-3 py-1.5 border border-[#d8cec4] rounded bg-[#fbf9f6]"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Etichetta (es. 35x45 cm)</label>
                <input
                  type="text"
                  required
                  value={editingFormat.label}
                  onChange={e => setEditingFormat({ ...editingFormat, label: e.target.value })}
                  className="w-full px-3 py-1.5 border border-[#d8cec4] rounded"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Orientamento</label>
                <select
                  value={editingFormat.orientation}
                  onChange={e => setEditingFormat({ ...editingFormat, orientation: e.target.value as any })}
                  className="w-full px-3 py-1.5 border border-[#d8cec4] rounded"
                >
                  <option value="quadrato">Quadrato</option>
                  <option value="verticale">Verticale</option>
                  <option value="orizzontale">Orizzontale</option>
                </select>
              </div>
              <div>
                <label className="font-semibold block mb-1">DPI Minimi</label>
                <input
                  type="number"
                  value={editingFormat.minDpi}
                  onChange={e => setEditingFormat({ ...editingFormat, minDpi: parseInt(e.target.value) || 300 })}
                  className="w-full px-3 py-1.5 border border-[#d8cec4] rounded"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Larghezza (mm)</label>
                <input
                  type="number"
                  value={editingFormat.widthMm}
                  onChange={e => setEditingFormat({ ...editingFormat, widthMm: parseInt(e.target.value) || 200 })}
                  className="w-full px-3 py-1.5 border border-[#d8cec4] rounded"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Altezza (mm)</label>
                <input
                  type="number"
                  value={editingFormat.heightMm}
                  onChange={e => setEditingFormat({ ...editingFormat, heightMm: parseInt(e.target.value) || 200 })}
                  className="w-full px-3 py-1.5 border border-[#d8cec4] rounded"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Prezzo Base Pubblico (€)</label>
                <input
                  type="number"
                  step="0.5"
                  value={editingFormat.basePrice}
                  onChange={e => setEditingFormat({ ...editingFormat, basePrice: parseFloat(e.target.value) || 0 })}
                  className="w-full px-3 py-1.5 border border-[#d8cec4] rounded font-bold"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Prezzo B2B Fotografo (€)</label>
                <input
                  type="number"
                  step="0.5"
                  value={editingFormat.photographerPrice}
                  onChange={e => setEditingFormat({ ...editingFormat, photographerPrice: parseFloat(e.target.value) || 0 })}
                  className="w-full px-3 py-1.5 border border-[#d8cec4] rounded font-bold text-emerald-800"
                />
              </div>
            </div>
            <div>
              <label className="font-semibold block mb-1">Note / Compatibilità</label>
              <input
                type="text"
                value={editingFormat.notes || ''}
                onChange={e => setEditingFormat({ ...editingFormat, notes: e.target.value })}
                placeholder="Es. Rilegatura panoramica consigliata"
                className="w-full px-3 py-1.5 border border-[#d8cec4] rounded"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditingFormat(null)} className="px-4 py-1.5 border border-[#d8cec4] rounded cursor-pointer">
                Annulla
              </button>
              <button type="submit" className="px-4 py-1.5 bg-[#b88a56] text-white rounded font-semibold cursor-pointer">
                Salva Formato
              </button>
            </div>
          </form>
        </div>
      )}

      {editingModel && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4">
          <form onSubmit={saveModelForm} className="bg-white rounded-xl border border-[#dfd6cb] max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-4 shadow-xl text-xs">
            <div className="flex items-center justify-between border-b border-[#eee7de] pb-3">
              <h3 className="font-serif text-lg font-bold text-[#2b231e]">
                {isNewModel ? 'Nuovo Modello Copertina' : `Modifica Modello ${editingModel.name}`}
              </h3>
              <button type="button" onClick={() => setEditingModel(null)} className="p-1 text-[#8c7b6d] cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="font-semibold block mb-1">Nome Modello</label>
                <input
                  type="text"
                  required
                  value={editingModel.name}
                  onChange={e => setEditingModel({ ...editingModel, name: e.target.value, id: isNewModel ? e.target.value : editingModel.id })}
                  className="w-full px-3 py-1.5 border border-[#d8cec4] rounded"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Maggiorazione Modello (€)</label>
                <input
                  type="number"
                  step="1"
                  value={editingModel.basePriceDelta || 0}
                  onChange={e => setEditingModel({ ...editingModel, basePriceDelta: parseFloat(e.target.value) || 0 })}
                  className="w-full px-3 py-1.5 border border-[#d8cec4] rounded font-bold"
                />
              </div>
            </div>
            <div>
              <label className="font-semibold block mb-1">Descrizione</label>
              <textarea
                rows={2}
                value={editingModel.description}
                onChange={e => setEditingModel({ ...editingModel, description: e.target.value })}
                className="w-full px-3 py-1.5 border border-[#d8cec4] rounded"
              />
            </div>
            <div>
              <label className="font-semibold block mb-1">URL Immagine (opzionale)</label>
              <input
                type="text"
                value={editingModel.imageUrl || ''}
                onChange={e => setEditingModel({ ...editingModel, imageUrl: e.target.value })}
                placeholder="https://..."
                className="w-full px-3 py-1.5 border border-[#d8cec4] rounded"
              />
            </div>
            <div>
              <label className="font-semibold block mb-1.5">Regole Compatibilità Materiali</label>
              <div className="flex flex-wrap gap-2">
                {catalog.materials.map(m => {
                  const checked = editingModel.allowedMaterials.includes(m.name);
                  return (
                    <label key={m.id} className="inline-flex items-center gap-1.5 bg-[#fbf9f6] px-2.5 py-1 rounded border border-[#dfd6cb] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => {
                          const next = checked
                            ? editingModel.allowedMaterials.filter(x => x !== m.name)
                            : [...editingModel.allowedMaterials, m.name];
                          setEditingModel({ ...editingModel, allowedMaterials: next });
                        }}
                        className="accent-[#b88a56]"
                      />
                      <span>{m.name}</span>
                    </label>
                  );
                })}
              </div>
            </div>
            <div>
              <label className="font-semibold block mb-1.5">Regole Compatibilità Personalizzazioni</label>
              <div className="flex flex-wrap gap-2">
                {catalog.customizations.map(c => {
                  const checked = editingModel.allowedCustomizations.includes(c.name);
                  return (
                    <label key={c.id} className="inline-flex items-center gap-1.5 bg-[#fbf9f6] px-2.5 py-1 rounded border border-[#dfd6cb] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => {
                          const next = checked
                            ? editingModel.allowedCustomizations.filter(x => x !== c.name)
                            : [...editingModel.allowedCustomizations, c.name];
                          setEditingModel({ ...editingModel, allowedCustomizations: next });
                        }}
                        className="accent-[#b88a56]"
                      />
                      <span>{c.name}</span>
                    </label>
                  );
                })}
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditingModel(null)} className="px-4 py-1.5 border border-[#d8cec4] rounded cursor-pointer">
                Annulla
              </button>
              <button type="submit" className="px-4 py-1.5 bg-[#b88a56] text-white rounded font-semibold cursor-pointer">
                Salva Modello
              </button>
            </div>
          </form>
        </div>
      )}

      {editingMaterial && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4">
          <form onSubmit={saveMaterialForm} className="bg-white rounded-xl border border-[#dfd6cb] max-w-lg w-full p-6 space-y-4 shadow-xl text-xs">
            <div className="flex items-center justify-between border-b border-[#eee7de] pb-3">
              <h3 className="font-serif text-lg font-bold text-[#2b231e]">
                {isNewMaterial ? 'Nuovo Materiale' : `Modifica Materiale: ${editingMaterial.name}`}
              </h3>
              <button type="button" onClick={() => setEditingMaterial(null)} className="p-1 text-[#8c7b6d] cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="font-semibold block mb-1">Nome Materiale</label>
                <input
                  type="text"
                  required
                  value={editingMaterial.name}
                  onChange={e => setEditingMaterial({ ...editingMaterial, name: e.target.value })}
                  className="w-full px-3 py-1.5 border border-[#d8cec4] rounded"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Utilizzo</label>
                <select
                  value={editingMaterial.scope}
                  onChange={e => setEditingMaterial({ ...editingMaterial, scope: e.target.value as any })}
                  className="w-full px-3 py-1.5 border border-[#d8cec4] rounded"
                >
                  <option value="both">Album & Box</option>
                  <option value="album">Solo Album</option>
                  <option value="packaging">Solo Packaging</option>
                </select>
              </div>
              <div>
                <label className="font-semibold block mb-1">Delta (€)</label>
                <input
                  type="number"
                  step="1"
                  value={editingMaterial.priceDelta}
                  onChange={e => setEditingMaterial({ ...editingMaterial, priceDelta: parseFloat(e.target.value) || 0 })}
                  className="w-full px-3 py-1.5 border border-[#d8cec4] rounded font-bold"
                />
              </div>
            </div>
            <div className="space-y-2">
              <label className="font-semibold block">Colori & Varianti</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newColorInput}
                  onChange={e => setNewColorInput(e.target.value)}
                  placeholder="Nuova tonalità (es. Verde Oliva)"
                  className="flex-1 px-3 py-1.5 border border-[#d8cec4] rounded"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newColorInput.trim()) return;
                    setEditingMaterial({
                      ...editingMaterial,
                      colors: [...editingMaterial.colors, { name: newColorInput.trim(), active: true }]
                    });
                    setNewColorInput('');
                  }}
                  className="px-3 py-1.5 bg-[#2b231e] text-white rounded font-semibold cursor-pointer"
                >
                  Aggiungi Colore
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {editingMaterial.colors.map((c, idx) => (
                  <span key={idx} className="inline-flex items-center gap-1.5 bg-[#fbf9f6] px-2.5 py-1 rounded border border-[#dfd6cb]">
                    <input
                      type="checkbox"
                      checked={c.active}
                      onChange={() => {
                        const updated = editingMaterial.colors.map((x, i) =>
                          i === idx ? { ...x, active: !x.active } : x
                        );
                        setEditingMaterial({ ...editingMaterial, colors: updated });
                      }}
                      className="accent-[#b88a56]"
                    />
                    <span className={!c.active ? 'line-through text-gray-400' : ''}>{c.name}</span>
                  </span>
                ))}
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditingMaterial(null)} className="px-4 py-1.5 border border-[#d8cec4] rounded cursor-pointer">
                Annulla
              </button>
              <button type="submit" className="px-4 py-1.5 bg-[#b88a56] text-white rounded font-semibold cursor-pointer">
                Salva Materiale
              </button>
            </div>
          </form>
        </div>
      )}

      {editingPaper && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4">
          <form onSubmit={savePaperForm} className="bg-white rounded-xl border border-[#dfd6cb] max-w-md w-full p-6 space-y-4 shadow-xl text-xs">
            <div className="flex items-center justify-between border-b border-[#eee7de] pb-3">
              <h3 className="font-serif text-lg font-bold text-[#2b231e]">
                {isNewPaper ? 'Nuova Carta' : `Modifica Carta ${editingPaper.label}`}
              </h3>
              <button type="button" onClick={() => setEditingPaper(null)} className="p-1 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="font-semibold block mb-1">Nome Carta</label>
                <input
                  type="text"
                  required
                  value={editingPaper.label}
                  onChange={e => setEditingPaper({ ...editingPaper, label: e.target.value })}
                  className="w-full px-3 py-1.5 border border-[#d8cec4] rounded"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Codice Univoco</label>
                <input
                  type="text"
                  disabled={!isNewPaper}
                  value={editingPaper.id}
                  onChange={e => setEditingPaper({ ...editingPaper, id: e.target.value })}
                  placeholder="Es. FineartBaryta"
                  className="w-full px-3 py-1.5 border border-[#d8cec4] rounded bg-[#fbf9f6]"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Maggiorazione Pubblico (€)</label>
                <input
                  type="number"
                  step="0.5"
                  value={editingPaper.priceDelta}
                  onChange={e => setEditingPaper({ ...editingPaper, priceDelta: parseFloat(e.target.value) || 0 })}
                  className="w-full px-3 py-1.5 border border-[#d8cec4] rounded font-bold"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Maggiorazione B2B (€)</label>
                <input
                  type="number"
                  step="0.5"
                  value={editingPaper.photographerPriceDelta ?? 0}
                  onChange={e => setEditingPaper({ ...editingPaper, photographerPriceDelta: parseFloat(e.target.value) || 0 })}
                  className="w-full px-3 py-1.5 border border-[#d8cec4] rounded font-bold text-emerald-700"
                />
              </div>
            </div>
            <div>
              <label className="font-semibold block mb-1">Descrizione</label>
              <textarea
                rows={2}
                value={editingPaper.description}
                onChange={e => setEditingPaper({ ...editingPaper, description: e.target.value })}
                className="w-full px-3 py-1.5 border border-[#d8cec4] rounded"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setEditingPaper(null)} className="px-4 py-1.5 border border-[#d8cec4] rounded cursor-pointer">Annulla</button>
              <button type="submit" className="px-4 py-1.5 bg-[#b88a56] text-white rounded font-semibold cursor-pointer">Salva Carta</button>
            </div>
          </form>
        </div>
      )}

      {editingCust && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4">
          <form onSubmit={saveCustForm} className="bg-white rounded-xl border border-[#dfd6cb] max-w-md w-full p-6 space-y-4 shadow-xl text-xs">
            <div className="flex items-center justify-between border-b border-[#eee7de] pb-3">
              <h3 className="font-serif text-lg font-bold text-[#2b231e]">
                {isNewCust ? 'Nuova Personalizzazione' : `Modifica ${editingCust.name}`}
              </h3>
              <button type="button" onClick={() => setEditingCust(null)} className="p-1 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="font-semibold block mb-1">Nome Personalizzazione</label>
              <input
                type="text"
                required
                value={editingCust.name}
                onChange={e => setEditingCust({ ...editingCust, name: e.target.value })}
                className="w-full px-3 py-1.5 border border-[#d8cec4] rounded"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="font-semibold block mb-1">Delta Pubblico (€)</label>
                <input
                  type="number"
                  step="0.5"
                  value={editingCust.priceDelta}
                  onChange={e => setEditingCust({ ...editingCust, priceDelta: parseFloat(e.target.value) || 0 })}
                  className="w-full px-3 py-1.5 border border-[#d8cec4] rounded font-bold"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Delta B2B (€)</label>
                <input
                  type="number"
                  step="0.5"
                  value={editingCust.photographerPriceDelta ?? 0}
                  onChange={e => setEditingCust({ ...editingCust, photographerPriceDelta: parseFloat(e.target.value) || 0 })}
                  className="w-full px-3 py-1.5 border border-[#d8cec4] rounded font-bold text-emerald-700"
                />
              </div>
            </div>
            <div className="flex items-center gap-4">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editingCust.requiresText}
                  onChange={e => setEditingCust({ ...editingCust, requiresText: e.target.checked })}
                  className="accent-[#b88a56]"
                />
                <span>Richiede testo/font</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={!!editingCust.requiresLogo}
                  onChange={e => setEditingCust({ ...editingCust, requiresLogo: e.target.checked })}
                  className="accent-[#b88a56]"
                />
                <span>Richiede file logo</span>
              </label>
            </div>
            <div>
              <label className="font-semibold block mb-1">Descrizione</label>
              <input
                type="text"
                value={editingCust.description || ''}
                onChange={e => setEditingCust({ ...editingCust, description: e.target.value })}
                className="w-full px-3 py-1.5 border border-[#d8cec4] rounded"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setEditingCust(null)} className="px-4 py-1.5 border border-[#d8cec4] rounded cursor-pointer">Annulla</button>
              <button type="submit" className="px-4 py-1.5 bg-[#b88a56] text-white rounded font-semibold cursor-pointer">Salva</button>
            </div>
          </form>
        </div>
      )}

      {editingPkg && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4">
          <form onSubmit={savePkgForm} className="bg-white rounded-xl border border-[#dfd6cb] max-w-lg w-full p-6 space-y-4 shadow-xl text-xs">
            <div className="flex items-center justify-between border-b border-[#eee7de] pb-3">
              <h3 className="font-serif text-lg font-bold text-[#2b231e]">
                {isNewPkg ? 'Nuovo Packaging / Box' : `Modifica ${editingPkg.modello}`}
              </h3>
              <button type="button" onClick={() => setEditingPkg(null)} className="p-1 cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="font-semibold block mb-1">Nome Box</label>
                <input
                  type="text"
                  required
                  value={editingPkg.modello}
                  onChange={e => setEditingPkg({ ...editingPkg, modello: e.target.value })}
                  className="w-full px-3 py-1.5 border border-[#d8cec4] rounded"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Prezzo Pubblico (€)</label>
                <input
                  type="number"
                  step="0.5"
                  value={editingPkg.basePrice}
                  onChange={e => setEditingPkg({ ...editingPkg, basePrice: parseFloat(e.target.value) || 0 })}
                  className="w-full px-3 py-1.5 border border-[#d8cec4] rounded font-bold"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Prezzo B2B (€)</label>
                <input
                  type="number"
                  step="0.5"
                  value={editingPkg.photographerPrice}
                  onChange={e => setEditingPkg({ ...editingPkg, photographerPrice: parseFloat(e.target.value) || 0 })}
                  className="w-full px-3 py-1.5 border border-[#d8cec4] rounded font-bold text-emerald-700"
                />
              </div>
            </div>
            <div>
              <label className="font-semibold block mb-1">Descrizione</label>
              <input
                type="text"
                value={editingPkg.description}
                onChange={e => setEditingPkg({ ...editingPkg, description: e.target.value })}
                className="w-full px-3 py-1.5 border border-[#d8cec4] rounded"
              />
            </div>
            <div>
              <label className="font-semibold block mb-1.5">Materiali Rivestimento Compatibili</label>
              <div className="flex flex-wrap gap-2">
                {catalog.materials.map(m => {
                  const checked = editingPkg.allowedMaterials.includes(m.name);
                  return (
                    <label key={m.id} className="inline-flex items-center gap-1.5 bg-[#fbf9f6] px-2.5 py-1 rounded border border-[#dfd6cb] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => {
                          const next = checked
                            ? editingPkg.allowedMaterials.filter(x => x !== m.name)
                            : [...editingPkg.allowedMaterials, m.name];
                          setEditingPkg({ ...editingPkg, allowedMaterials: next });
                        }}
                        className="accent-[#b88a56]"
                      />
                      <span>{m.name}</span>
                    </label>
                  );
                })}
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setEditingPkg(null)} className="px-4 py-1.5 border border-[#d8cec4] rounded cursor-pointer">Annulla</button>
              <button type="submit" className="px-4 py-1.5 bg-[#b88a56] text-white rounded font-semibold cursor-pointer">Salva Packaging</button>
            </div>
          </form>
        </div>
      )}

      {editingSingle && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4">
          <form onSubmit={saveSingleForm} className="bg-white rounded-xl border border-[#dfd6cb] max-w-md w-full p-6 space-y-4 shadow-xl text-xs">
            <div className="flex items-center justify-between border-b border-[#eee7de] pb-3">
              <h3 className="font-serif text-lg font-bold text-[#2b231e]">
                {isNewSingle ? 'Nuovo Formato Stampa Singola' : `Modifica Stampa ${editingSingle.label}`}
              </h3>
              <button type="button" onClick={() => setEditingSingle(null)} className="p-1 cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="font-semibold block mb-1">Formato (es. 24x36)</label>
                <input
                  type="text"
                  required
                  value={editingSingle.label}
                  onChange={e => setEditingSingle({ ...editingSingle, label: e.target.value })}
                  className="w-full px-3 py-1.5 border border-[#d8cec4] rounded"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Codice ID</label>
                <input
                  type="text"
                  disabled={!isNewSingle}
                  value={editingSingle.id}
                  onChange={e => setEditingSingle({ ...editingSingle, id: e.target.value })}
                  placeholder="24x36"
                  className="w-full px-3 py-1.5 border border-[#d8cec4] rounded bg-[#fbf9f6]"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Prezzo Unitario Pubblico (€)</label>
                <input
                  type="number"
                  step="0.1"
                  value={editingSingle.unitPrice}
                  onChange={e => setEditingSingle({ ...editingSingle, unitPrice: parseFloat(e.target.value) || 0 })}
                  className="w-full px-3 py-1.5 border border-[#d8cec4] rounded font-bold"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Prezzo Unitario B2B (€)</label>
                <input
                  type="number"
                  step="0.1"
                  value={editingSingle.photographerPrice}
                  onChange={e => setEditingSingle({ ...editingSingle, photographerPrice: parseFloat(e.target.value) || 0 })}
                  className="w-full px-3 py-1.5 border border-[#d8cec4] rounded font-bold text-emerald-700"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Larghezza Min (px)</label>
                <input
                  type="number"
                  value={editingSingle.minWidthPx}
                  onChange={e => setEditingSingle({ ...editingSingle, minWidthPx: parseInt(e.target.value) || 1200 })}
                  className="w-full px-3 py-1.5 border border-[#d8cec4] rounded"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Altezza Min (px)</label>
                <input
                  type="number"
                  value={editingSingle.minHeightPx}
                  onChange={e => setEditingSingle({ ...editingSingle, minHeightPx: parseInt(e.target.value) || 1800 })}
                  className="w-full px-3 py-1.5 border border-[#d8cec4] rounded"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setEditingSingle(null)} className="px-4 py-1.5 border border-[#d8cec4] rounded cursor-pointer">Annulla</button>
              <button type="submit" className="px-4 py-1.5 bg-[#b88a56] text-white rounded font-semibold cursor-pointer">Salva Stampa</button>
            </div>
          </form>
        </div>
      )}

      {editingExtra && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4">
          <form onSubmit={saveExtraForm} className="bg-white rounded-xl border border-[#dfd6cb] max-w-lg w-full p-6 space-y-4 shadow-xl text-xs">
            <div className="flex items-center justify-between border-b border-[#eee7de] pb-3">
              <h3 className="font-serif text-lg font-bold text-[#2b231e]">
                {isNewExtra ? 'Nuovo Articolo Extra' : `Modifica ${editingExtra.name}`}
              </h3>
              <button type="button" onClick={() => setEditingExtra(null)} className="p-1 cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="font-semibold block mb-1">Nome Articolo</label>
                <input
                  type="text"
                  required
                  value={editingExtra.name}
                  onChange={e => setEditingExtra({ ...editingExtra, name: e.target.value })}
                  className="w-full px-3 py-1.5 border border-[#d8cec4] rounded"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Categoria</label>
                <select
                  value={editingExtra.category}
                  onChange={e => setEditingExtra({ ...editingExtra, category: e.target.value as ExtraProductCategory })}
                  className="w-full px-3 py-1.5 border border-[#d8cec4] rounded"
                >
                  <option value="extra">Extra</option>
                  <option value="album">Album</option>
                  <option value="mini_album">Mini Album</option>
                  <option value="cover">Cover</option>
                  <option value="box">Box</option>
                  <option value="packaging">Packaging</option>
                  <option value="foto_singole">Foto Singole</option>
                  <option value="personalizzazioni">Personalizzazioni</option>
                </select>
              </div>
              <div>
                <label className="font-semibold block mb-1">Prezzo Pubblico (€)</label>
                <input
                  type="number"
                  step="0.5"
                  value={editingExtra.basePrice}
                  onChange={e => setEditingExtra({ ...editingExtra, basePrice: parseFloat(e.target.value) || 0 })}
                  className="w-full px-3 py-1.5 border border-[#d8cec4] rounded font-bold"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Prezzo B2B Fotografo (€)</label>
                <input
                  type="number"
                  step="0.5"
                  value={editingExtra.photographerPrice}
                  onChange={e => setEditingExtra({ ...editingExtra, photographerPrice: parseFloat(e.target.value) || 0 })}
                  className="w-full px-3 py-1.5 border border-[#d8cec4] rounded font-bold text-emerald-700"
                />
              </div>
            </div>
            <div>
              <label className="font-semibold block mb-1">Descrizione</label>
              <textarea
                rows={2}
                value={editingExtra.description}
                onChange={e => setEditingExtra({ ...editingExtra, description: e.target.value })}
                className="w-full px-3 py-1.5 border border-[#d8cec4] rounded"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="font-semibold block mb-1">Varianti (separate da virgola)</label>
                <input
                  type="text"
                  value={extraVariantsText}
                  onChange={e => setExtraVariantsText(e.target.value)}
                  className="w-full px-3 py-1.5 border border-[#d8cec4] rounded"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">URL Immagine (opzionale)</label>
                <input
                  type="text"
                  value={editingExtra.imageUrl || ''}
                  onChange={e => setEditingExtra({ ...editingExtra, imageUrl: e.target.value })}
                  className="w-full px-3 py-1.5 border border-[#d8cec4] rounded"
                />
              </div>
            </div>
            <div>
              <label className="font-semibold block mb-1">Regole di Compatibilità & Note</label>
              <input
                type="text"
                value={editingExtra.compatibilityRules || ''}
                onChange={e => setEditingExtra({ ...editingExtra, compatibilityRules: e.target.value })}
                className="w-full px-3 py-1.5 border border-[#d8cec4] rounded"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setEditingExtra(null)} className="px-4 py-1.5 border border-[#d8cec4] rounded cursor-pointer">Annulla</button>
              <button type="submit" className="px-4 py-1.5 bg-[#b88a56] text-white rounded font-semibold cursor-pointer">Salva Articolo</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
