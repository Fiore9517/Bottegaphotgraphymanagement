import React from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  BookOpen,
  Package,
  Image as ImageIcon,
  Layers,
  User,
  Zap,
  ShieldCheck,
  Clock
} from 'lucide-react';
import {
  AlbumConfig,
  MiniAlbumConfig,
  PackagingItem,
  SinglePhotoGroup,
  LayoutMode,
  CustomerData,
  OrderPriority,
  PaymentMethod,
  OrderExtraSelection,
  DynamicCatalogConfig
} from '../../types';
import { PricingBreakdown } from '../../lib/pricing';

interface OrderReviewStepProps {
  album: AlbumConfig;
  miniAlbum: MiniAlbumConfig;
  packagings: PackagingItem[];
  photoGroups: SinglePhotoGroup[];
  selectedExtras: OrderExtraSelection[];
  layoutMode: LayoutMode;
  customer: CustomerData;
  priority: OrderPriority;
  paymentMethod: PaymentMethod;
  pricing: PricingBreakdown;
  catalog: DynamicCatalogConfig;
  verifiedData: boolean;
  onChangeVerifiedData: (val: boolean) => void;
  termsAccepted: boolean;
  onChangeTermsAccepted: (val: boolean) => void;
  errors?: Record<string, string>;
  firstIncompleteStep?: number;
  firstIncompleteMessage?: string;
  onJumpToStep?: (step: number) => void;
}

const PRIORITY_LABELS: Record<OrderPriority, string> = {
  normal: 'Normale',
  high: 'Alta',
  urgent: 'Urgente'
};

export const OrderReviewStep: React.FC<OrderReviewStepProps> = ({
  album,
  miniAlbum,
  packagings,
  photoGroups,
  selectedExtras,
  layoutMode,
  customer,
  priority,
  paymentMethod,
  pricing,
  catalog,
  verifiedData,
  onChangeVerifiedData,
  termsAccepted,
  onChangeTermsAccepted,
  errors = {},
  firstIncompleteStep,
  firstIncompleteMessage,
  onJumpToStep
}) => {
  const formatObj = catalog.formats.find(f => f.id === album.formato);
  const paperObj = catalog.papers.find(p => p.id === album.tipologiaCarta);
  const layoutObj = catalog.layoutModes.find(l => l.id === layoutMode);

  const albumFiles = album.printFiles || [];
  const lowResAlbumFiles = albumFiles.filter(f => f.qualityWarning);
  const lowResGroupFiles = photoGroups.flatMap(g => (g.files || []).filter(f => f.qualityWarning));
  const totalLowRes = lowResAlbumFiles.length + lowResGroupFiles.length;

  return (
    <div className="space-y-6">
      <div className="border-b border-[#e6ddd2] pb-3">
        <h3 className="font-serif text-xl font-bold text-[#2b231e]">
          8. Controlla il Tuo Ordine
        </h3>
        <p className="text-xs sm:text-sm text-[#736356] mt-0.5">
          Verifica ogni voce configurata prima dell&apos;invio definitivo. Dopo la conferma riceverai il PDF ufficiale di riepilogo.
        </p>
      </div>

      {firstIncompleteStep && firstIncompleteMessage && (
        <div className="p-4 bg-rose-50 border border-rose-300 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs text-rose-800">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <div>
              <strong className="block">Alcuni campi obbligatori richiedono attenzione (Passo {firstIncompleteStep}):</strong>
              <span>{firstIncompleteMessage}</span>
            </div>
          </div>
          {onJumpToStep && (
            <button
              type="button"
              onClick={() => onJumpToStep(firstIncompleteStep)}
              className="px-3 py-1.5 bg-rose-700 hover:bg-rose-800 text-white rounded text-xs font-semibold shrink-0 cursor-pointer"
            >
              Vai al Passo {firstIncompleteStep}
            </button>
          )}
        </div>
      )}

      {totalLowRes > 0 && (
        <div className="p-3.5 bg-amber-50 border border-amber-300 rounded-lg flex items-start gap-2.5 text-xs text-amber-900">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <strong>Nota qualità file (non bloccante):</strong> Sono presenti {totalLowRes} file con risoluzione inferiore a 250 DPI rispetto al formato selezionato. Puoi inviare comunque l&apos;ordine o tornare indietro per sostituirli.
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Album Principale */}
        <div className="bg-white rounded-lg border border-[#dfd6cb] p-4 space-y-2.5">
          <div className="flex items-center justify-between border-b border-[#f0e8df] pb-2">
            <div className="flex items-center gap-2 font-serif font-bold text-sm text-[#2b231e]">
              <BookOpen className="w-4 h-4 text-[#b88a56]" />
              <span>Album Principale &amp; Cover</span>
            </div>
            <span className="text-xs font-bold text-[#945f2e] tabular-nums">€{pricing.albumTotal.toFixed(2)}</span>
          </div>
          <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs">
            <dt className="text-[#78675a]">Formato:</dt>
            <dd className="font-semibold text-[#2b231e]">{formatObj?.label || album.formato}</dd>
            <dt className="text-[#78675a]">Blocco &amp; Carta:</dt>
            <dd className="font-semibold text-[#2b231e]">{album.tipologiaBlocco} · {paperObj?.label || album.tipologiaCarta}</dd>
            <dt className="text-[#78675a]">Numero Pagine:</dt>
            <dd className="font-semibold text-[#2b231e]">{album.numeroInterni} pagine</dd>
            <dt className="text-[#78675a]">Cover:</dt>
            <dd className="font-semibold text-[#2b231e]">{album.modello} · {album.materiale} · {album.colore}</dd>
            <dt className="text-[#78675a]">Personalizzazione Cover:</dt>
            <dd className="font-semibold text-[#2b231e]">{album.personalizzazioneCover}</dd>
            {album.personalizzazioneCover !== 'Nessuna' && (
              <>
                {album.simboloPersonalizzazione && (
                  <>
                    <dt className="text-[#78675a]">Simbolo / Tecnica:</dt>
                    <dd className="font-semibold text-[#2b231e]">{album.simboloPersonalizzazione}</dd>
                  </>
                )}
                {album.colorePersonalizzazione && (
                  <>
                    <dt className="text-[#78675a]">Colore Personalizzazione:</dt>
                    <dd className="font-semibold text-[#2b231e]">{album.colorePersonalizzazione}</dd>
                  </>
                )}
                {album.fontSelect && (
                  <>
                    <dt className="text-[#78675a]">Font:</dt>
                    <dd className="font-semibold text-[#2b231e]">{album.fontSelect}</dd>
                  </>
                )}
                {album.indicazioniPersonalizzazione && (
                  <>
                    <dt className="text-[#78675a]">Testo Incisione:</dt>
                    <dd className="font-semibold text-[#2b231e]">{album.indicazioniPersonalizzazione}</dd>
                  </>
                )}
              </>
            )}
            {album.personalizzazioneFodera && (
              <>
                <dt className="text-[#78675a]">Fodera Interna:</dt>
                <dd className="font-semibold text-[#2b231e]">{album.personalizzazioneFodera}</dd>
              </>
            )}
          </dl>
        </div>

        {/* Impaginazione & File */}
        <div className="bg-white rounded-lg border border-[#dfd6cb] p-4 space-y-2.5">
          <div className="flex items-center justify-between border-b border-[#f0e8df] pb-2">
            <div className="flex items-center gap-2 font-serif font-bold text-sm text-[#2b231e]">
              <Layers className="w-4 h-4 text-[#b88a56]" />
              <span>Impaginazione &amp; File Caricati</span>
            </div>
            <span className="text-xs font-bold text-[#945f2e] tabular-nums">
              {pricing.layoutFee > 0 ? `€${pricing.layoutFee.toFixed(2)}` : 'Inclusa'}
            </span>
          </div>
          <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs">
            <dt className="text-[#78675a]">Modalità:</dt>
            <dd className="font-semibold text-[#2b231e]">{layoutObj?.title || layoutMode}</dd>
            <dt className="text-[#78675a]">Stato Lavorazione:</dt>
            <dd className="font-semibold text-[#2b231e]">
              {layoutMode === 'bottega_liber' ? 'Da impaginare (attesa bozza)' : 'File pronto per la stampa'}
            </dd>
            <dt className="text-[#78675a]">File Album Caricati:</dt>
            <dd className="font-semibold text-[#2b231e]">{albumFiles.length} file originali senza compressione</dd>
          </dl>
          {albumFiles.length > 0 && (
            <div className="max-h-24 overflow-y-auto bg-[#fbf9f6] border border-[#eee7de] rounded p-2 text-[11px] space-y-0.5">
              {albumFiles.map((f, i) => (
                <div key={f.id} className="flex items-center justify-between gap-2 text-[#2b231e]">
                  <span className="truncate">{i + 1}. {f.name}</span>
                  <span className="text-[#78675a] shrink-0">{(f.sizeBytes / 1024 / 1024).toFixed(2)} MB</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Mini Album (solo se abilitato) */}
        {miniAlbum.enabled && miniAlbum.quantity > 0 && (
          <div className="bg-white rounded-lg border border-[#dfd6cb] p-4 space-y-2.5">
            <div className="flex items-center justify-between border-b border-[#f0e8df] pb-2">
              <div className="flex items-center gap-2 font-serif font-bold text-sm text-[#2b231e]">
                <BookOpen className="w-4 h-4 text-[#b88a56]" />
                <span>Mini Album Coordinati ({miniAlbum.quantity} pz)</span>
              </div>
              <span className="text-xs font-bold text-[#945f2e] tabular-nums">€{pricing.miniAlbumTotal.toFixed(2)}</span>
            </div>
            <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs">
              <dt className="text-[#78675a]">Formato &amp; Blocco:</dt>
              <dd className="font-semibold text-[#2b231e]">{miniAlbum.formato} · {miniAlbum.tipologiaBlocco}</dd>
              <dt className="text-[#78675a]">Carta &amp; Pagine:</dt>
              <dd className="font-semibold text-[#2b231e]">{miniAlbum.tipologiaCarta} · {miniAlbum.numeroInterni} pag.</dd>
              <dt className="text-[#78675a]">Cover:</dt>
              <dd className="font-semibold text-[#2b231e]">
                {miniAlbum.abbinatoCover
                  ? 'Abbinata all’album principale'
                  : `${miniAlbum.modello} · ${miniAlbum.materiale} · ${miniAlbum.colore}`}
              </dd>
              <dt className="text-[#78675a]">Note Mini Album:</dt>
              <dd className="font-semibold text-[#2b231e]">{miniAlbum.informazioniAggiuntive}</dd>
            </dl>
          </div>
        )}

        {/* Packaging & Extra (solo se presenti) */}
        {(packagings.length > 0 || selectedExtras.length > 0) && (
          <div className="bg-white rounded-lg border border-[#dfd6cb] p-4 space-y-2.5">
            <div className="flex items-center justify-between border-b border-[#f0e8df] pb-2">
              <div className="flex items-center gap-2 font-serif font-bold text-sm text-[#2b231e]">
                <Package className="w-4 h-4 text-[#b88a56]" />
                <span>Packaging &amp; Lavorazioni Extra</span>
              </div>
              <span className="text-xs font-bold text-[#945f2e] tabular-nums">
                €{(pricing.packagingsTotal + pricing.extrasTotal).toFixed(2)}
              </span>
            </div>
            <ul className="space-y-1.5 text-xs">
              {packagings.map((p, i) => (
                <li key={p.id} className="bg-[#fbf9f6] p-2 rounded border border-[#eee7de]">
                  <div className="font-semibold text-[#2b231e]">
                    {i + 1}. {p.modello} ({p.materiale} / {p.colore}) × {p.quantity} pz
                  </div>
                  <div className="text-[11px] text-[#78675a]">Note: {p.info}</div>
                </li>
              ))}
              {selectedExtras.map(ex => (
                <li key={ex.id} className="bg-[#fbf9f6] p-2 rounded border border-[#eee7de] flex justify-between">
                  <span className="font-semibold text-[#2b231e]">Extra: {ex.name} × {ex.quantity}</span>
                  <span className="text-[#945f2e] font-bold">€{(ex.unitPrice * ex.quantity).toFixed(2)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Gruppi Foto Singole (solo se presenti) */}
        {photoGroups.length > 0 && (
          <div className="bg-white rounded-lg border border-[#dfd6cb] p-4 space-y-2.5 lg:col-span-2">
            <div className="flex items-center justify-between border-b border-[#f0e8df] pb-2">
              <div className="flex items-center gap-2 font-serif font-bold text-sm text-[#2b231e]">
                <ImageIcon className="w-4 h-4 text-[#b88a56]" />
                <span>Gruppi di Foto Singole ({photoGroups.length})</span>
              </div>
              <span className="text-xs font-bold text-[#945f2e] tabular-nums">€{pricing.photoGroupsTotal.toFixed(2)}</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              {photoGroups.map((g, i) => (
                <div key={g.id} className="bg-[#fbf9f6] p-3 rounded border border-[#eee7de] space-y-1">
                  <div className="font-bold text-[#2b231e]">{i + 1}. {g.label || 'Stampe Singole'}</div>
                  <div className="text-[#6e5d50]">
                    Formato: <strong>{g.formato}</strong> · Carta: <strong>{g.carta}</strong> · Copie: <strong>{g.quantity}</strong>
                  </div>
                  <div className="text-[#6e5d50]">
                    File caricati: <strong>{g.files.length}</strong> ({g.files.length * g.quantity} stampe totali)
                  </div>
                  {g.packagingModello && g.packagingModello !== 'Nessuna' && (
                    <div className="text-[#6e5d50]">
                      Packaging: <strong>{g.packagingModello}</strong> ({g.packagingMateriale} / {g.packagingColore}) × {g.packagingQuantity}
                    </div>
                  )}
                  <div className="text-[#2b231e]">
                    Indicazioni di stampa: <strong>{g.indicazioni || 'Nessuna'}</strong>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Dati Cliente, Priorità & Totale */}
        <div className="bg-white rounded-lg border border-[#dfd6cb] p-4 space-y-2.5 lg:col-span-2">
          <div className="flex items-center justify-between border-b border-[#f0e8df] pb-2">
            <div className="flex items-center gap-2 font-serif font-bold text-sm text-[#2b231e]">
              <User className="w-4 h-4 text-[#b88a56]" />
              <span>Dati Ordinante, Spedizione, Priorità &amp; Totale</span>
            </div>
            <span className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-0.5 rounded bg-[#fbf6ee] text-[#8c5a2b] border border-[#e6d7c3]">
              <Zap className="w-3 h-3" />
              Priorità: {PRIORITY_LABELS[priority]}
              {pricing.prioritySurchargeAmount > 0 && ` (+€${pricing.prioritySurchargeAmount.toFixed(2)})`}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            <div>
              <span className="text-[#78675a] block">Ordinante:</span>
              <strong className="text-[#2b231e]">{customer.nomeCliente}</strong>
              <span className="block text-[#6e5d50]">{customer.email} · {customer.telefono}</span>
            </div>
            <div>
              <span className="text-[#78675a] block">Spedizione &amp; Evento:</span>
              <strong className="text-[#2b231e]">
                {customer.indirizzo}, {customer.cap} {customer.citta} ({customer.provincia})
              </strong>
              <span className="block text-[#6e5d50]">
                Evento: {customer.nomeEvento} ({customer.dataEvento ? new Date(customer.dataEvento).toLocaleDateString('it-IT') : '-'})
              </span>
            </div>
            <div>
              <span className="text-[#78675a] block">Dati Fiscali &amp; Pagamento:</span>
              <strong className="text-[#2b231e]">CF: {customer.codiceFiscale}</strong>
              {customer.richiestaFattura && (
                <span className="block text-[#6e5d50]">
                  P.IVA {customer.partitaIva} · {customer.codiceSdi ? `SDI ${customer.codiceSdi}` : `PEC ${customer.pec}`}
                </span>
              )}
              <span className="block text-[#8c5a2b] font-semibold mt-0.5">
                Pagamento: {paymentMethod === 'stripe' ? 'Carta (Stripe)' : paymentMethod === 'paypal' ? 'PayPal' : paymentMethod === 'bank_transfer' ? 'Bonifico' : 'Differito 30gg'}
              </span>
            </div>
          </div>

          <div className="pt-3 mt-2 border-t border-[#eee7de] flex flex-wrap items-center justify-between gap-4 text-xs">
            <div className="flex flex-wrap gap-4 text-[#6e5d50]">
              <span>Subtotale: <strong>€{pricing.subtotal.toFixed(2)}</strong></span>
              {pricing.prioritySurchargeAmount > 0 && (
                <span>Supplemento Priorità: <strong>+€{pricing.prioritySurchargeAmount.toFixed(2)}</strong></span>
              )}
              {pricing.discountAmount > 0 && (
                <span className="text-emerald-700">Sconto: <strong>-€{pricing.discountAmount.toFixed(2)}</strong></span>
              )}
              <span>Di cui IVA inclusa: <strong>€{pricing.taxAmount.toFixed(2)}</strong></span>
            </div>
            <div className="font-serif text-lg font-bold text-[#2b231e] tabular-nums">
              Totale Finale: €{pricing.totalAmount.toFixed(2)}
            </div>
          </div>
        </div>
      </div>

      {/* Conferme Obbligatorie Finali */}
      <div className="bg-white rounded-lg border-2 border-[#b88a56]/50 p-5 space-y-3">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#7a4e25]">
          <ShieldCheck className="w-4 h-4 text-[#b88a56]" />
          <span>Verifica &amp; Conferma Finale Obbligatoria</span>
        </div>

        <label
          id="field-review.verifiedData"
          className={`flex items-start gap-2.5 p-3 rounded border cursor-pointer text-xs ${
            errors['review.verifiedData'] ? 'border-rose-400 bg-rose-50/40' : 'border-[#e8dfd5] bg-[#fbf9f6]'
          }`}
        >
          <input
            type="checkbox"
            checked={verifiedData}
            onChange={e => onChangeVerifiedData(e.target.checked)}
            className="mt-0.5 accent-[#b88a56]"
          />
          <div>
            <span className="font-bold text-[#2b231e]">Ho verificato i dati *</span>
            <span className="block text-[#6e5d50] mt-0.5">
              Confermo di aver controllato formato, carte, personalizzazioni, gruppi foto, file caricati, indirizzo di spedizione e riepilogo economico.
            </span>
          </div>
        </label>
        {errors['review.verifiedData'] && (
          <p className="text-[11px] text-rose-600 font-medium">{errors['review.verifiedData']}</p>
        )}

        <label
          id="field-review.termsAccepted"
          className={`flex items-start gap-2.5 p-3 rounded border cursor-pointer text-xs ${
            errors['review.termsAccepted'] ? 'border-rose-400 bg-rose-50/40' : 'border-[#e8dfd5] bg-[#fbf9f6]'
          }`}
        >
          <input
            type="checkbox"
            checked={termsAccepted}
            onChange={e => onChangeTermsAccepted(e.target.checked)}
            className="mt-0.5 accent-[#b88a56]"
          />
          <div>
            <span className="font-bold text-[#2b231e]">Accetto Termini di Servizio e Privacy Policy *</span>
            <span className="block text-[#6e5d50] mt-0.5">
              Acconsento al trattamento dei dati e alle condizioni di lavorazione artigianale di Bottega Liber. L&apos;ordine entrerà in coda di produzione dopo la conferma del pagamento e l&apos;abilitazione del laboratorio.
            </span>
          </div>
        </label>
        {errors['review.termsAccepted'] && (
          <p className="text-[11px] text-rose-600 font-medium">{errors['review.termsAccepted']}</p>
        )}

        <div className="p-4 sm:p-5 rounded-lg bg-[#2b231e] border-2 border-[#b88a56] flex items-center gap-3.5 shadow-sm">
          <div className="w-10 h-10 rounded-lg bg-[#b88a56]/20 border border-[#b88a56]/50 flex items-center justify-center shrink-0">
            <Clock className="w-5 h-5 text-[#e6c08f]" />
          </div>
          <div>
            <span className="block text-[11px] font-bold uppercase tracking-wider text-[#d8b082]">
              Tempi di Lavorazione Artigianale
            </span>
            <p className="text-sm sm:text-base font-bold text-[#f7f2ea] leading-snug mt-0.5">
              Il completamento dell&apos;ordine avverr&agrave; entro <span className="text-[#e6c08f] underline decoration-[#b88a56] underline-offset-4">15 giorni lavorativi</span>.
            </p>
          </div>
        </div>

        {verifiedData && termsAccepted && !firstIncompleteStep && (
          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700 pt-1">
            <CheckCircle2 className="w-4 h-4" />
            <span>Tutto verificato! Clicca su &quot;Conferma e Invia Ordine&quot; qui sotto per inviare l&apos;ordine.</span>
          </div>
        )}
      </div>
    </div>
  );
};
