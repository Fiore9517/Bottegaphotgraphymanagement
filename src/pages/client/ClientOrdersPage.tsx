import React, { useState, useEffect } from 'react';
import {
  Package,
  Download,
  CheckCircle2,
  FileText,
  Tag,
  Camera,
  User,
  Sparkles,
  ShieldCheck,
  AlertCircle,
  Edit3,
  Zap,
  X,
  RefreshCw,
  CreditCard
} from 'lucide-react';
import {
  getStoredOrders,
  hydrateOrdersFromServer,
  saveOrders,
  updateUserAffiliation,
  findPhotographerByReferral,
  getLayoutStatusLabel,
  inferOrderLayoutStatus
} from '../../lib/store';
import {
  fetchMyOrdersFromServer,
  approveOrderDraftOnServer,
  requestOrderModificationOnServer,
  downloadUploadedFileFromServer,
  updateClientAffiliationOnServer,
  createStripeCheckoutSessionOnServer
} from '../../lib/apiClient';
import { isDemoLoginEnabled } from '../../lib/supabaseClient';
import { generateAndDownloadOrderPdf } from '../../lib/pdfGenerator';
import { OrderRecord, UserAccount, UserRole } from '../../types';

interface ClientOrdersPageProps {
  currentUser: UserAccount | null;
  hydrationTick?: number;
  onStartNewOrder: () => void;
  onOpenAuth?: (role?: UserRole) => void;
  onUpdateCurrentUser?: (user: UserAccount) => void;
}

export const ClientOrdersPage: React.FC<ClientOrdersPageProps> = ({
  currentUser,
  hydrationTick,
  onStartNewOrder,
  onOpenAuth,
  onUpdateCurrentUser
}) => {
  const [orders, setOrders] = useState<OrderRecord[]>(() => getStoredOrders());
  const [promoCodeInput, setPromoCodeInput] = useState('');
  const [codeSuccessMsg, setCodeSuccessMsg] = useState('');
  const [codeErrorMsg, setCodeErrorMsg] = useState('');
  const [actionNotice, setActionNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);

  // Modification request modal state
  const [modModalOrder, setModModalOrder] = useState<OrderRecord | null>(null);
  const [modMessage, setModMessage] = useState('');

  const syncOrders = async () => {
    const serverOrders = await fetchMyOrdersFromServer();
    if (serverOrders) {
      hydrateOrdersFromServer(serverOrders);
      setOrders(serverOrders);
    } else {
      setOrders(getStoredOrders());
    }
  };

  useEffect(() => {
    setOrders(getStoredOrders());
    void syncOrders();
  }, [currentUser?.id, hydrationTick]);

  // Filter orders strictly for the logged in user
  const userOrders = currentUser
    ? orders.filter(
        o => o.customer.email.toLowerCase().trim() === currentUser.email.toLowerCase().trim()
      )
    : [];

  const handleApplyReferralCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setCodeSuccessMsg('');
    setCodeErrorMsg('');

    if (!currentUser) {
      if (onOpenAuth) onOpenAuth('private_client');
      return;
    }

    const code = promoCodeInput.trim().toUpperCase();
    if (!code) {
      setCodeErrorMsg('Inserisci un codice fotografo valido.');
      return;
    }

    const serverRes = await updateClientAffiliationOnServer(code);
    if (serverRes.ok && serverRes.referralCode) {
      const updatedUser: UserAccount = {
        ...currentUser,
        affiliatedPhotographerCode: serverRes.referralCode,
        affiliatedPhotographerStudio: serverRes.photographerStudio,
        priceList: 'affiliated_client'
      };
      setCodeSuccessMsg(
        `Codice attivato con successo! Sei ora affiliato a ${serverRes.photographerStudio || serverRes.referralCode}. Listino agevolato attivo.`
      );
      setPromoCodeInput('');
      if (onUpdateCurrentUser) onUpdateCurrentUser(updatedUser);
      return;
    }

    if (isDemoLoginEnabled() && serverRes.error === 'Sessione non attiva.') {
      const photographer = findPhotographerByReferral(code);
      if (!photographer) {
        setCodeErrorMsg('Codice non trovato. Verifica il codice fornito dal tuo fotografo.');
        return;
      }
      const updated = updateUserAffiliation(currentUser.id, code);
      if (updated) {
        setCodeSuccessMsg(`Codice attivato con successo! Sei ora affiliato a ${photographer.nomeStudio}. Listino agevolato attivo.`);
        setPromoCodeInput('');
        if (onUpdateCurrentUser) onUpdateCurrentUser(updated);
      }
      return;
    }

    setCodeErrorMsg(serverRes.error || 'Codice non trovato. Verifica il codice fornito dal tuo fotografo.');
  };

  const applyLocalOrderUpdate = (updated: OrderRecord) => {
    setOrders(prev => prev.map(o => (o.id === updated.id ? updated : o)));
    const all = getStoredOrders();
    saveOrders(all.map(o => (o.id === updated.id ? updated : o)));
  };

  const handleApproveDraft = async (order: OrderRecord) => {
    setBusyOrderId(order.id);
    setActionNotice(null);
    const res = await approveOrderDraftOnServer(order.id);
    if (res.ok && res.order) {
      applyLocalOrderUpdate(res.order);
      setActionNotice({ type: 'ok', text: `Bozza approvata per ordine ${order.orderNumber}!` });
    } else if (res.error && !res.error.includes('Sessione')) {
      setActionNotice({ type: 'err', text: res.error });
    } else {
      // Offline/local fallback
      const now = new Date().toISOString();
      const updated: OrderRecord = {
        ...order,
        layoutStatus: 'bozza_approvata',
        status: 'in_production',
        draftApproval: {
          approvedAt: now,
          approvedByUserId: currentUser?.id || 'client',
          approvedByName: currentUser?.name || order.customer.nomeCliente
        },
        updatedAt: now
      };
      applyLocalOrderUpdate(updated);
      setActionNotice({ type: 'ok', text: `Bozza approvata per ordine ${order.orderNumber}!` });
    }
    setBusyOrderId(null);
  };

  const handleSubmitModification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modModalOrder || !modMessage.trim()) return;
    setBusyOrderId(modModalOrder.id);
    setActionNotice(null);
    const res = await requestOrderModificationOnServer(modModalOrder.id, modMessage.trim());
    if (res.ok && res.order) {
      applyLocalOrderUpdate(res.order);
      setActionNotice({
        type: 'ok',
        text: `Richiesta di modifica inviata per ${modModalOrder.orderNumber}. Bottega Liber e il laboratorio sono stati avvisati.`
      });
      setModModalOrder(null);
      setModMessage('');
    } else if (res.error && !res.error.includes('Sessione')) {
      setActionNotice({ type: 'err', text: res.error });
    } else {
      const now = new Date().toISOString();
      const updated: OrderRecord = {
        ...modModalOrder,
        modificationRequest: {
          status: 'pending',
          message: modMessage.trim(),
          requestedAt: now,
          requestedBy: currentUser?.name || modModalOrder.customer.nomeCliente
        },
        updatedAt: now
      };
      applyLocalOrderUpdate(updated);
      setActionNotice({
        type: 'ok',
        text: `Richiesta di modifica inviata per ${modModalOrder.orderNumber}.`
      });
      setModModalOrder(null);
      setModMessage('');
    }
    setBusyOrderId(null);
  };

  const handlePayWithStripe = async (order: OrderRecord) => {
    setBusyOrderId(order.id);
    setActionNotice(null);
    const res = await createStripeCheckoutSessionOnServer(order.id);
    setBusyOrderId(null);
    if (res.ok && res.checkoutUrl && /^https:\/\//i.test(res.checkoutUrl)) {
      window.location.assign(res.checkoutUrl);
      return;
    }
    setActionNotice({
      type: 'err',
      text: res.error || 'Impossibile avviare il pagamento Stripe Checkout.'
    });
  };

  const isAffiliated = currentUser?.priceList === 'affiliated_client';
  const isFixedDiscount = currentUser?.manualDiscountType === 'fixed' && (currentUser?.manualDiscountValue || 0) > 0;
  const effectiveDiscount = isFixedDiscount
    ? currentUser?.manualDiscountValue || 0
    : (currentUser?.manualDiscountValue ?? currentUser?.assignedDiscountPercent ?? (isAffiliated ? 10 : 0));
  const discountLabel = isFixedDiscount ? `-€${effectiveDiscount.toFixed(0)}` : `-${effectiveDiscount}%`;

  return (
    <div className="max-w-5xl mx-auto py-8 px-4 sm:px-6 lg:px-8 space-y-8">
      {/* Page Title & Action */}
      <div className="border-b border-[#dfd6cb] pb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-serif text-3xl font-bold text-[#2b231e]">
              Area Clienti Privati
            </h1>
            <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-[#f5efe7] text-[#8c5a2b] border border-[#e8dfd5]">
              Bottega Liber Privati
            </span>
          </div>
          <p className="text-xs sm:text-sm text-[#78675a] mt-1">
            Monitora i tuoi ordini, approva le bozze di impaginazione, richiedi eventuali modifiche e scarica le schede PDF.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => void syncOrders()}
            className="px-3 py-2.5 bg-white hover:bg-[#f5efe7] text-[#6e5d50] border border-[#d8cec4] rounded-md text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Aggiorna</span>
          </button>
          <button
            onClick={onStartNewOrder}
            className="px-5 py-2.5 bg-[#b88a56] hover:bg-[#a67a47] text-white rounded-md text-xs font-semibold cursor-pointer shadow-xs transition-colors flex items-center gap-2"
          >
            <span>+ Configura Nuovo Album</span>
          </button>
        </div>
      </div>

      {actionNotice && (
        <div
          className={`p-3.5 rounded-lg border text-xs font-semibold flex items-center justify-between gap-2 ${
            actionNotice.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <span>{actionNotice.text}</span>
          <button type="button" onClick={() => setActionNotice(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Client Profile & Listino Status Card */}
      {currentUser ? (
        <div className="bg-white rounded-xl border border-[#dfd6cb] p-6 shadow-xs space-y-5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[#eee7de] pb-4">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-full bg-[#fbf6ee] border border-[#e8dac9] flex items-center justify-center text-[#8c5a2b] font-serif font-bold text-lg shrink-0">
                {currentUser.name.charAt(0).toUpperCase()}
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="font-semibold text-base text-[#2b231e]">
                    {currentUser.name}
                  </h2>
                  <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 bg-[#f0e8df] text-[#6e5d50] rounded">
                    Cliente Privato
                  </span>
                </div>
                <div className="text-xs text-[#78675a] mt-0.5">
                  {currentUser.email} · {currentUser.phone || 'Nessun telefono registrato'}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {effectiveDiscount > 0 ? (
                <div className="px-3.5 py-2 bg-emerald-50/80 border border-emerald-200 rounded-lg text-emerald-900 text-xs">
                  <div className="font-semibold flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <span>Listino Personalizzato ({discountLabel}) Attivo</span>
                  </div>
                  <div className="text-[11px] text-emerald-700 mt-0.5">
                    {currentUser.affiliatedPhotographerStudio || currentUser.affiliatedPhotographerCode
                      ? <>Affiliato allo Studio: <strong>{currentUser.affiliatedPhotographerStudio || currentUser.affiliatedPhotographerCode}</strong></>
                      : 'Condizioni dedicate assegnate da Bottega Liber'}
                  </div>
                </div>
              ) : (
                <div className="px-3.5 py-2 bg-[#fbf9f6] border border-[#d8cec4] rounded-lg text-[#6e5d50] text-xs">
                  <div className="font-semibold text-[#2b231e] flex items-center gap-1.5">
                    <Tag className="w-4 h-4 text-[#8c7b6d]" />
                    <span>Listino Riservato Assegnato</span>
                  </div>
                  <div className="text-[11px] text-[#8c7b6d] mt-0.5">
                    Approvato da Bottega Liber
                  </div>
                </div>
              )}
            </div>
          </div>

          {isAffiliated ? (
            <div className="bg-[#fbf9f6] rounded-lg p-3.5 border border-[#e8dfd5] flex items-start gap-3 text-xs text-[#6e5d50]">
              <Sparkles className="w-4 h-4 text-[#b88a56] shrink-0 mt-0.5" />
              <div>
                <p className="font-medium text-[#2b231e]">Vantaggio Referral Applicato:</p>
                <p className="text-[11px] text-[#78675a] mt-0.5">
                  Grazie al codice <strong>{currentUser.affiliatedPhotographerCode}</strong> fornito dal tuo fotografo, hai diritto al listino affiliati sui tuoi ordini.
                </p>
              </div>
            </div>
          ) : (
            <div className="bg-[#fbf6ee] rounded-lg p-4 border border-[#e8dac9] space-y-2">
              <div className="flex items-start gap-2.5">
                <Camera className="w-4 h-4 text-[#b88a56] shrink-0 mt-0.5" />
                <div>
                  <h4 className="text-xs font-semibold text-[#2b231e]">
                    Hai un codice referral fornito dal tuo fotografo?
                  </h4>
                  <p className="text-[11px] text-[#78675a] mt-0.5">
                    Inserisci il codice per collegare il tuo profilo allo studio fotografico di riferimento.
                  </p>
                </div>
              </div>

              <form onSubmit={handleApplyReferralCode} className="flex flex-col sm:flex-row items-center gap-2 pt-1">
                <input
                  type="text"
                  placeholder="Es. LUCE26, ROSSI26..."
                  value={promoCodeInput}
                  onChange={e => setPromoCodeInput(e.target.value)}
                  className="w-full sm:w-64 px-3 py-1.5 bg-white border border-[#d8cec4] rounded text-xs text-[#2b231e] font-mono uppercase focus:outline-none focus:border-[#b88a56]"
                />
                <button
                  type="submit"
                  className="w-full sm:w-auto px-4 py-1.5 bg-[#2b231e] hover:bg-[#42362f] text-[#f7f2ea] text-xs font-semibold rounded cursor-pointer transition-colors"
                >
                  Collega Studio Fotografo
                </button>
              </form>

              {codeSuccessMsg && (
                <div className="text-[11px] text-emerald-700 font-medium flex items-center gap-1 pt-1">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{codeSuccessMsg}</span>
                </div>
              )}
              {codeErrorMsg && (
                <div className="text-[11px] text-rose-600 font-medium flex items-center gap-1 pt-1">
                  <AlertCircle className="w-3.5 h-3.5" />
                  <span>{codeErrorMsg}</span>
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="bg-[#fbf6ee] rounded-xl border border-[#e8dac9] p-6 text-center space-y-3">
          <User className="w-8 h-8 text-[#b88a56] mx-auto opacity-80" />
          <h3 className="font-serif text-lg font-bold text-[#2b231e]">Accedi come Cliente Privato</h3>
          <button
            onClick={() => onOpenAuth && onOpenAuth('private_client')}
            className="px-4 py-2 bg-[#2b231e] hover:bg-[#42362f] text-white rounded text-xs font-semibold cursor-pointer shadow-xs"
          >
            Accedi o Registrati
          </button>
        </div>
      )}

      {/* Orders Header */}
      <div className="flex items-center justify-between border-b border-[#dfd6cb] pb-2">
        <div className="flex items-center gap-4 text-xs font-semibold">
          <div className="pb-2 border-b-2 border-[#b88a56] text-[#2b231e]">
            I Miei Ordini ({userOrders.length})
          </div>
        </div>
      </div>

      {/* Orders List */}
      {userOrders.length === 0 ? (
        <div className="bg-white rounded-xl border border-[#dfd6cb] p-12 text-center space-y-3">
          <Package className="w-10 h-10 text-[#b88a56] mx-auto opacity-70" />
          <h3 className="font-serif text-lg font-bold text-[#2b231e]">Nessun ordine trovato per il tuo profilo</h3>
          <button
            onClick={onStartNewOrder}
            className="mt-2 px-4 py-2 bg-[#b88a56] hover:bg-[#a67a47] text-white rounded text-xs font-semibold cursor-pointer shadow-xs"
          >
            Inizia la Configurazione
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {userOrders.map(order => {
            const layoutStat = inferOrderLayoutStatus(order);
            const canApproveDraft = order.layoutMode === 'bottega_liber' && layoutStat === 'bozza_inviata';
            const canRequestMod =
              !['cancelled', 'completed', 'shipped'].includes(order.status) &&
              order.modificationRequest?.status !== 'pending';
            const prioLabel =
              order.priority === 'urgent' ? 'Urgente' : order.priority === 'high' ? 'Alta' : 'Normale';

            return (
              <div
                key={order.id}
                className="bg-white rounded-xl border border-[#dfd6cb] p-5 shadow-xs space-y-4 hover:border-[#c4b5a5] transition-all"
              >
                {/* Order Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#eee7de] pb-3">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded bg-[#f7f2ea] flex items-center justify-center text-[#8c5a2b] font-mono font-bold text-xs shrink-0">
                      <FileText className="w-4 h-4" />
                    </div>
                    <div>
                      <span className="font-mono font-bold text-sm text-[#2b231e]">{order.orderNumber}</span>
                      <div className="text-[11px] text-[#78675a]">
                        Ordinato il {new Date(order.createdAt).toLocaleDateString('it-IT')} ore{' '}
                        {new Date(order.createdAt).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-1 rounded bg-[#fbf6ee] text-[#8c5a2b] border border-[#e6d7c3]">
                      <Zap className="w-3 h-3" />
                      Priorità: {prioLabel}
                      {order.prioritySurchargeAmount && order.prioritySurchargeAmount > 0
                        ? ` (+€${order.prioritySurchargeAmount.toFixed(2)})`
                        : ''}
                    </span>

                    <span
                      className={`text-[10px] font-bold px-2.5 py-1 rounded uppercase tracking-wider ${
                        order.status === 'cancelled'
                          ? 'bg-rose-50 text-rose-800 border border-rose-200'
                          : order.status === 'in_production'
                          ? 'bg-blue-50 text-blue-800 border border-blue-200'
                          : order.status === 'to_layout' || order.status === 'in_layout'
                          ? 'bg-purple-50 text-purple-800 border border-purple-200'
                          : order.status === 'ready'
                          ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                          : order.status === 'shipped'
                          ? 'bg-cyan-50 text-cyan-800 border border-cyan-200'
                          : 'bg-amber-50 text-amber-800 border border-amber-200'
                      }`}
                    >
                      {order.status === 'cancelled'
                        ? 'Annullato / Scaduto'
                        : order.status === 'to_layout' || order.status === 'in_layout'
                        ? getLayoutStatusLabel(layoutStat)
                        : order.status === 'in_production'
                        ? 'In Produzione'
                        : order.status === 'ready'
                        ? 'Pronto in Bottega'
                        : order.status === 'shipped'
                        ? 'Spedito'
                        : order.paymentStatus === 'paid'
                        ? 'Pagato · In verifica'
                        : 'In attesa di pagamento / verifica'}
                    </span>

                    <span className="font-serif font-bold text-base text-[#2b231e] tabular-nums">
                      €{order.totalAmount.toFixed(2)}
                    </span>
                  </div>
                </div>

                {/* Modification request banner */}
                {order.modificationRequest?.status === 'pending' && (
                  <div className="p-3 bg-amber-50 border border-amber-300 rounded-lg text-xs text-amber-900 flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <div>
                      <strong>Richiesta di modifica in corso (lavorazione sospesa in attesa verifica):</strong>{' '}
                      {order.modificationRequest.message}
                    </div>
                  </div>
                )}

                {/* Draft Approval Action / Banner */}
                {order.layoutMode === 'bottega_liber' && (
                  <div className="p-3.5 rounded-lg border border-[#e6d7c3] bg-[#fbf6ee] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                    <div>
                      <span className="font-bold text-[#2b231e] block">
                        Stato Impaginazione Bottega Liber: {getLayoutStatusLabel(layoutStat)}
                      </span>
                      {order.draftApproval ? (
                        <span className="text-[11px] text-emerald-700 font-semibold">
                          Bozza approvata il {new Date(order.draftApproval.approvedAt).toLocaleString('it-IT')} da {order.draftApproval.approvedByName}
                        </span>
                      ) : canApproveDraft ? (
                        <span className="text-[11px] text-[#78675a]">
                          La bozza è pronta! Controllala e clicca su Approva Bozza per avviare la produzione.
                        </span>
                      ) : (
                        <span className="text-[11px] text-[#78675a]">
                          I nostri grafici stanno preparando l&apos;impaginazione; riceverai un&apos;email appena la bozza sarà pronta.
                        </span>
                      )}
                    </div>

                    {canApproveDraft && (
                      <button
                        type="button"
                        disabled={busyOrderId === order.id}
                        onClick={() => void handleApproveDraft(order)}
                        className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-md text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0 disabled:opacity-50"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Approva Bozza</span>
                      </button>
                    )}
                  </div>
                )}

                {/* Order Specs Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                  <div>
                    <span className="text-[#8c7b6d] block mb-0.5 text-[11px] uppercase tracking-wider font-semibold">
                      Album Fotografico:
                    </span>
                    <span className="font-bold text-[#2b231e]">
                      Formato {order.album.formato} · Modello {order.album.modello}
                    </span>
                    <div className="text-[11px] text-[#78675a] mt-0.5">
                      {order.album.materiale} ({order.album.colore}) · Carta {order.album.tipologiaCarta} · {order.album.numeroInterni} Interni
                    </div>
                    {order.album.personalizzazioneCover && order.album.personalizzazioneCover !== 'Nessuna' && order.album.indicazioniPersonalizzazione && (
                      <div className="text-[11px] text-[#8c5a2b] italic mt-1 bg-[#fbf9f6] px-2 py-0.5 rounded border border-[#e8dfd5]">
                        Incisione: &quot;{order.album.indicazioniPersonalizzazione}&quot; ({order.album.personalizzazioneCover})
                      </div>
                    )}
                  </div>

                  <div>
                    <span className="text-[#8c7b6d] block mb-0.5 text-[11px] uppercase tracking-wider font-semibold">
                      Destinatario &amp; Spedizione:
                    </span>
                    <span className="font-semibold text-[#2b231e]">{order.customer.nomeCliente}</span>
                    <div className="text-[11px] text-[#78675a] mt-0.5">
                      {order.customer.indirizzo}, {order.customer.cap} {order.customer.citta} ({order.customer.provincia})
                    </div>
                    <div className="text-[11px] text-[#8c7b6d]">Tel: {order.customer.telefono}</div>
                  </div>

                  <div>
                    <span className="text-[#8c7b6d] block mb-0.5 text-[11px] uppercase tracking-wider font-semibold">
                      Dettagli di Servizio:
                    </span>
                    <div className="text-[11px] text-[#2b231e]">
                      <strong>Modalità:</strong>{' '}
                      {order.layoutMode === 'ready_file' ? 'File già impaginato' : 'Impaginazione a cura di Bottega Liber'}
                    </div>
                    {order.referralCode && (
                      <div className="text-[11px] text-emerald-800 font-medium mt-1">
                        Fotografo referente: <strong>{order.referralCode}</strong>
                      </div>
                    )}
                    {order.miniAlbum?.enabled && (
                      <div className="text-[11px] text-[#78675a] mt-0.5">
                        + {order.miniAlbum.quantity} Mini Album ({order.miniAlbum.formato})
                      </div>
                    )}
                    {order.packagings?.length > 0 && (
                      <div className="text-[11px] text-[#78675a] mt-0.5">
                        Confezione: {order.packagings.map(p => `${p.modello} ×${p.quantity}`).join(', ')}
                      </div>
                    )}
                    {(order.album?.printFiles?.length || 0) > 0 && (
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {order.album.printFiles.slice(0, 3).map(f => (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() => f.uploadId && void downloadUploadedFileFromServer(f.uploadId, f.name)}
                            className="text-[10px] px-1.5 py-0.5 rounded bg-[#f5efe7] border border-[#dfd6cb] text-[#6e5d50] hover:text-[#2b231e] cursor-pointer"
                            title={f.uploadId ? 'Scarica file caricato' : f.name}
                          >
                            {f.name}
                          </button>
                        ))}
                        {order.album.printFiles.length > 3 && (
                          <span className="text-[10px] text-[#8c7b6d]">
                            +{order.album.printFiles.length - 3} altri
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Cancellation banner if expired */}
                {order.status === 'cancelled' && order.cancellationReason && (
                  <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-900 flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    <div>
                      <strong>Ordine annullato:</strong> {order.cancellationReason}
                    </div>
                  </div>
                )}

                {/* Action Bar */}
                <div className="pt-3 border-t border-[#f0e8df] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-1.5 text-[11px] text-[#8c7b6d]">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Ordine registrato in sola lettura: per variazioni usa Richiedi modifica.</span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {order.paymentMethod === 'stripe' &&
                      (order.paymentStatus === 'awaiting_payment' || order.paymentStatus === 'failed') &&
                      order.status !== 'cancelled' && (
                        <button
                          type="button"
                          disabled={busyOrderId === order.id}
                          onClick={() => void handlePayWithStripe(order)}
                          className="px-3.5 py-1.5 bg-[#2b231e] hover:bg-[#42362f] text-white rounded text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                        >
                          <CreditCard className="w-3.5 h-3.5 text-[#d8b082]" />
                          <span>{busyOrderId === order.id ? 'Apertura...' : 'Paga ora con Stripe'}</span>
                        </button>
                      )}

                    {canRequestMod && (
                      <button
                        type="button"
                        onClick={() => {
                          setModModalOrder(order);
                          setModMessage('');
                        }}
                        className="px-3 py-1.5 bg-white hover:bg-amber-50 text-amber-800 border border-amber-300 rounded text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Richiedi modifica</span>
                      </button>
                    )}

                    <button
                      onClick={() => generateAndDownloadOrderPdf(order)}
                      className="px-3.5 py-1.5 bg-[#fbf6ee] hover:bg-[#f5efe7] text-[#8c5a2b] border border-[#d8cec4] rounded text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5 text-[#b88a56]" />
                      <span>Scarica PDF Riepilogo A4</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Richiedi modifica modal */}
      {modModalOrder && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-[#dfd6cb] max-w-md w-full p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-[#eee7de] pb-2">
              <h3 className="font-serif text-base font-bold text-[#2b231e]">
                Richiedi modifica · {modModalOrder.orderNumber}
              </h3>
              <button type="button" onClick={() => setModModalOrder(null)} className="cursor-pointer">
                <X className="w-4 h-4 text-[#78675a]" />
              </button>
            </div>
            <p className="text-xs text-[#6e5d50]">
              Descrivi la modifica richiesta. L&apos;ordine verrà segnalato immediatamente all&apos;amministrazione e sospeso in coda produzione fino alla verifica.
            </p>
            <form onSubmit={handleSubmitModification} className="space-y-3">
              <textarea
                rows={4}
                required
                value={modMessage}
                onChange={e => setModMessage(e.target.value)}
                placeholder="Es: Vorrei cambiare il colore copertina in Tortora o aggiornare i nomi incisi..."
                className="w-full px-3 py-2 bg-[#fbf9f6] border border-[#d8cec4] rounded text-xs text-[#2b231e]"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModModalOrder(null)}
                  className="px-3 py-1.5 border border-[#d8cec4] rounded text-xs font-semibold text-[#6e5d50] cursor-pointer"
                >
                  Annulla
                </button>
                <button
                  type="submit"
                  disabled={!modMessage.trim() || busyOrderId === modModalOrder.id}
                  className="px-4 py-1.5 bg-amber-700 hover:bg-amber-800 text-white rounded text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  Invia Richiesta Modifica
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
