import React, { useState } from 'react';
import {
  UserCheck,
  Camera,
  ShieldCheck,
  CheckCircle
} from 'lucide-react';
import { UserAccount, PhotographerProfile, ClientPriceList } from '../../types';
import {
  getStoredUsers,
  getStoredPhotographers,
  getStoredPriceLists,
  approveUserClient,
  approvePhotographerStudio,
  rejectOrSuspendUser
} from '../../lib/store';
import { adminUpdateUserApprovalOnServer } from '../../lib/apiClient';
import { getCurrentSupabaseAccessToken } from '../../lib/supabaseClient';

interface AdminApprovalsTabProps {
  onDataChanged?: () => void;
}

export const AdminApprovalsTab: React.FC<AdminApprovalsTabProps> = ({ onDataChanged }) => {
  const [users, setUsers] = useState<UserAccount[]>(getStoredUsers());
  const [photographers, setPhotographers] = useState<PhotographerProfile[]>(getStoredPhotographers());
  const priceLists = getStoredPriceLists().filter(pl => pl.status === 'active');

  const [clientConfig, setClientConfig] = useState<
    Record<
      string,
      {
        priceListId: string;
        priceListCode: ClientPriceList;
        discountType: 'percentage' | 'fixed';
        discountValue: number;
      }
    >
  >({});

  const [photoConfig, setPhotoConfig] = useState<
    Record<
      string,
      {
        referralCode: string;
        priceListId: string;
        discount: number;
        commission: number;
        deferred: boolean;
      }
    >
  >({});

  const [successToast, setSuccessToast] = useState<string | null>(null);
  const [rejectingUserId, setRejectingUserId] = useState<string | null>(null);
  const [rejectionReasonDraft, setRejectionReasonDraft] = useState<string>('');

  const refreshAll = () => {
    setUsers(getStoredUsers());
    setPhotographers(getStoredPhotographers());
    if (onDataChanged) onDataChanged();
  };

  const pendingClients = users.filter(u => u.role === 'private_client' && u.approvalStatus === 'pending');
  const pendingPhotos = photographers.filter(p => p.statoApprovazione === 'pending');
  const approvedClients = users.filter(u => u.role === 'private_client' && u.approvalStatus === 'approved');
  const approvedPhotos = photographers.filter(p => p.statoApprovazione === 'approved');

  const showNotification = (msg: string) => {
    setSuccessToast(msg);
    setTimeout(() => setSuccessToast(null), 4000);
  };

  const handleApproveClient = async (user: UserAccount) => {
    const defaultPl =
      priceLists.find(p =>
        user.affiliatedPhotographerCode ? p.code === 'affiliated_client' : p.code === 'standard_public'
      ) || priceLists[0];

    const cfg = clientConfig[user.id] || {
      priceListId: defaultPl?.id || 'plist-standard',
      priceListCode: defaultPl?.code || (user.affiliatedPhotographerCode ? 'affiliated_client' : 'standard_public'),
      discountType: 'percentage' as const,
      discountValue: user.affiliatedPhotographerCode ? 10 : 0
    };

    approveUserClient(
      user.id,
      cfg.priceListCode,
      cfg.discountType === 'percentage' ? cfg.discountValue : 0,
      cfg.priceListId,
      cfg.discountType,
      cfg.discountValue
    );

    const token = await getCurrentSupabaseAccessToken();
    if (token) {
      await adminUpdateUserApprovalOnServer(user.id, {
        status: 'approved',
        assignedPriceListId: cfg.priceListId,
        priceListCode: cfg.priceListCode,
        manualDiscountType: cfg.discountType,
        manualDiscountValue: cfg.discountValue
      });
    }

    refreshAll();
    showNotification(
      `Cliente "${user.name}" approvato con listino "${cfg.priceListCode}" (sconto ${
        cfg.discountType === 'fixed' ? `€${cfg.discountValue}` : `${cfg.discountValue}%`
      }).`
    );
  };

  const handleApprovePhotographer = async (photo: PhotographerProfile) => {
    const defaultB2b = priceLists.find(p => p.targetRole === 'photographer') || priceLists[0];
    const cfg = photoConfig[photo.id] || {
      referralCode: photo.referralCode,
      priceListId: defaultB2b?.id || 'plist-b2b-base',
      discount: photo.scontoPercentuale || 25,
      commission: photo.provvigionePercentuale || 15,
      deferred: photo.pagamentoDifferitoAbilitato || false
    };

    approvePhotographerStudio(
      photo.id,
      cfg.referralCode,
      cfg.discount,
      cfg.commission,
      cfg.deferred,
      cfg.priceListId
    );

    const token = await getCurrentSupabaseAccessToken();
    if (token) {
      const matchedUser = users.find(
        u => u.photographerProfileId === photo.id || u.email.toLowerCase() === photo.email.toLowerCase()
      );
      if (matchedUser) {
        await adminUpdateUserApprovalOnServer(matchedUser.id, {
          status: 'approved',
          assignedPriceListId: cfg.priceListId,
          priceListCode: 'photographer_b2b',
          referralCode: cfg.referralCode,
          discountPercent: cfg.discount,
          commissionPercent: cfg.commission,
          deferredPayment: cfg.deferred
        });
      }
    }

    refreshAll();
    showNotification(
      `Studio "${photo.nomeStudio}" approvato con referral "${cfg.referralCode}", sconto ${cfg.discount}% e provvigione ${cfg.commission}%.`
    );
  };

  const handleRejectClient = async (userId: string, name: string, reason?: string) => {
    rejectOrSuspendUser(userId, 'rejected', reason);
    const token = await getCurrentSupabaseAccessToken();
    if (token) {
      await adminUpdateUserApprovalOnServer(userId, {
        status: 'rejected',
        rejectionReason: reason?.trim() || undefined
      });
    }
    setRejectingUserId(null);
    setRejectionReasonDraft('');
    refreshAll();
    showNotification(`Richiesta di "${name}" contrassegnata come rifiutata.`);
  };

  return (
    <div className="space-y-8">
      {successToast && (
        <div className="p-3 bg-emerald-50 border border-emerald-300 text-emerald-900 rounded-lg text-xs font-semibold flex items-center gap-2 shadow-xs">
          <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{successToast}</span>
        </div>
      )}

      {/* Header */}
      <div className="bg-[#fbf6ee] p-5 rounded-xl border border-[#e8dac9] space-y-2">
        <div className="flex items-center gap-2 text-[#8c5a2b] font-semibold text-xs uppercase tracking-wider">
          <ShieldCheck className="w-4 h-4" />
          <span>Controllo Accessi & Assegnazione Manuale Listini / Provvigioni</span>
        </div>
        <h3 className="font-serif text-lg font-bold text-[#2b231e]">
          Approvazione Iscrizioni Clienti & Fotografi
        </h3>
        <p className="text-xs text-[#78675a] leading-relaxed max-w-4xl">
          Nessun prezzo è pubblico: ogni nuovo iscritto resta in attesa finché Bottega Liber non approva l'account assegnando listino personalizzato, sconto (% o €) e provvigione manuale.
        </p>
      </div>

      {/* SECTION 1: PENDING CLIENTS */}
      <div className="bg-white rounded-xl border border-[#dfd6cb] shadow-xs overflow-hidden space-y-4">
        <div className="p-4 border-b border-[#e8dfd5] flex items-center justify-between bg-[#fbf9f6]">
          <div className="flex items-center gap-2">
            <UserCheck className="w-5 h-5 text-[#b88a56]" />
            <div>
              <h4 className="font-serif text-base font-bold text-[#2b231e] flex items-center gap-2">
                <span>Richieste Clienti Privati in Attesa</span>
                <span
                  className={`text-xs px-2 py-0.5 rounded-full font-sans font-bold ${
                    pendingClients.length > 0
                      ? 'bg-amber-100 text-amber-800 border border-amber-300'
                      : 'bg-gray-100 text-gray-600'
                  }`}
                >
                  {pendingClients.length} in attesa
                </span>
              </h4>
            </div>
          </div>
        </div>

        {pendingClients.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#8c7b6d] space-y-1">
            <CheckCircle className="w-6 h-6 text-emerald-500 mx-auto" />
            <p className="font-medium text-[#2b231e]">Nessuna richiesta cliente in attesa</p>
          </div>
        ) : (
          <div className="divide-y divide-[#eee7de]">
            {pendingClients.map(user => {
              const defaultPl =
                priceLists.find(p =>
                  user.affiliatedPhotographerCode ? p.code === 'affiliated_client' : p.code === 'standard_public'
                ) || priceLists[0];

              const currentCfg = clientConfig[user.id] || {
                priceListId: defaultPl?.id || 'plist-standard',
                priceListCode: defaultPl?.code || 'standard_public',
                discountType: 'percentage' as const,
                discountValue: user.affiliatedPhotographerCode ? 10 : 0
              };

              return (
                <div
                  key={user.id}
                  className="p-5 flex flex-col xl:flex-row xl:items-center justify-between gap-4 hover:bg-[#faf8f5]"
                >
                  <div className="space-y-1.5 flex-1">
                    <div className="flex items-center gap-2">
                      <strong className="text-sm text-[#2b231e] font-serif">{user.name}</strong>
                      <span className="text-[10px] bg-amber-50 text-amber-800 border border-amber-200 px-2 py-0.5 rounded font-semibold">
                        In attesa approvazione
                      </span>
                    </div>
                    <div className="text-xs text-[#78675a] flex flex-wrap gap-x-4 gap-y-1">
                      <span><strong>Email:</strong> {user.email}</span>
                      <span><strong>Tel:</strong> {user.phone || 'Non indicato'}</span>
                      <span>
                        <strong>Referral:</strong>{' '}
                        {user.affiliatedPhotographerCode ? (
                          <span className="font-mono font-bold text-[#8c5a2b] bg-[#fbf6ee] px-1.5 py-0.5 rounded">
                            {user.affiliatedPhotographerCode}
                          </span>
                        ) : (
                          'Diretto'
                        )}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 bg-[#fbf9f6] p-3 rounded-lg border border-[#e8dfd5] text-xs">
                    <div>
                      <label className="block text-[10px] uppercase font-bold text-[#8c7b6d] mb-1">
                        Listino da Assegnare:
                      </label>
                      <select
                        value={currentCfg.priceListId}
                        onChange={e => {
                          const selected = priceLists.find(p => p.id === e.target.value);
                          setClientConfig(prev => ({
                            ...prev,
                            [user.id]: {
                              priceListId: e.target.value,
                              priceListCode: selected?.code || 'standard_public',
                              discountType: selected?.discountType || 'percentage',
                              discountValue: selected?.discountValue ?? 0
                            }
                          }));
                        }}
                        className="px-2.5 py-1.5 bg-white border border-[#d8cec4] rounded text-xs font-semibold text-[#2b231e]"
                      >
                        {priceLists.map(pl => (
                          <option key={pl.id} value={pl.id}>{pl.name}</option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[10px] uppercase font-bold text-[#8c7b6d] mb-1">
                        Tipo Sconto:
                      </label>
                      <select
                        value={currentCfg.discountType}
                        onChange={e =>
                          setClientConfig(prev => ({
                            ...prev,
                            [user.id]: { ...currentCfg, discountType: e.target.value as any }
                          }))
                        }
                        className="px-2 py-1.5 bg-white border border-[#d8cec4] rounded text-xs font-semibold"
                      >
                        <option value="percentage">%</option>
                        <option value="fixed">€</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[10px] uppercase font-bold text-[#8c7b6d] mb-1">
                        Valore Sconto:
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.5"
                        value={currentCfg.discountValue}
                        onChange={e =>
                          setClientConfig(prev => ({
                            ...prev,
                            [user.id]: { ...currentCfg, discountValue: parseFloat(e.target.value) || 0 }
                          }))
                        }
                        className="w-20 px-2 py-1.5 bg-white border border-[#d8cec4] rounded text-xs text-center font-bold text-[#2b231e]"
                      />
                    </div>

                    <div className="flex items-center gap-2 pt-4">
                      <button
                        type="button"
                        onClick={() => void handleApproveClient(user)}
                        className="px-4 py-1.5 bg-[#b88a56] hover:bg-[#a67a47] text-white rounded text-xs font-semibold cursor-pointer shadow-xs"
                      >
                        Approva & Attiva
                      </button>
                      {rejectingUserId === user.id ? (
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            placeholder="Motivo rifiuto (opzionale)"
                            value={rejectionReasonDraft}
                            onChange={e => setRejectionReasonDraft(e.target.value)}
                            className="w-40 px-2 py-1.5 bg-white border border-rose-300 rounded text-xs"
                          />
                          <button
                            type="button"
                            onClick={() => void handleRejectClient(user.id, user.name, rejectionReasonDraft)}
                            className="px-2.5 py-1.5 bg-rose-700 hover:bg-rose-800 text-white rounded text-xs font-semibold cursor-pointer"
                          >
                            Conferma
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setRejectingUserId(null);
                              setRejectionReasonDraft('');
                            }}
                            className="px-2 py-1.5 text-xs text-[#78675a] hover:bg-[#ede5dc] rounded border border-[#d8cec4] cursor-pointer"
                          >
                            Annulla
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setRejectingUserId(user.id);
                            setRejectionReasonDraft('');
                          }}
                          className="px-3 py-1.5 text-xs text-[#78675a] hover:bg-[#ede5dc] rounded border border-[#d8cec4] cursor-pointer"
                        >
                          Rifiuta
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* SECTION 2: PENDING PHOTOGRAPHERS */}
      <div className="bg-white rounded-xl border border-[#dfd6cb] shadow-xs overflow-hidden space-y-4">
        <div className="p-4 border-b border-[#e8dfd5] flex items-center justify-between bg-[#fbf9f6]">
          <div className="flex items-center gap-2">
            <Camera className="w-5 h-5 text-[#b88a56]" />
            <div>
              <h4 className="font-serif text-base font-bold text-[#2b231e] flex items-center gap-2">
                <span>Richieste Fotografi B2B in Attesa</span>
                <span
                  className={`text-xs px-2 py-0.5 rounded-full font-sans font-bold ${
                    pendingPhotos.length > 0
                      ? 'bg-amber-100 text-amber-800 border border-amber-300'
                      : 'bg-gray-100 text-gray-600'
                  }`}
                >
                  {pendingPhotos.length} in attesa
                </span>
              </h4>
            </div>
          </div>
        </div>

        {pendingPhotos.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#8c7b6d] space-y-1">
            <CheckCircle className="w-6 h-6 text-emerald-500 mx-auto" />
            <p className="font-medium text-[#2b231e]">Nessuno studio fotografico in attesa</p>
          </div>
        ) : (
          <div className="divide-y divide-[#eee7de]">
            {pendingPhotos.map(photo => {
              const defaultB2b = priceLists.find(p => p.targetRole === 'photographer') || priceLists[0];
              const currentCfg = photoConfig[photo.id] || {
                referralCode: photo.referralCode,
                priceListId: defaultB2b?.id || 'plist-b2b-base',
                discount: photo.scontoPercentuale || 25,
                commission: photo.provvigionePercentuale || 15,
                deferred: photo.pagamentoDifferitoAbilitato || false
              };

              return (
                <div
                  key={photo.id}
                  className="p-5 flex flex-col xl:flex-row xl:items-center justify-between gap-4 hover:bg-[#faf8f5]"
                >
                  <div className="space-y-1.5 flex-1">
                    <strong className="text-sm text-[#2b231e] font-serif">{photo.nomeStudio}</strong>
                    <div className="text-xs text-[#78675a] flex flex-wrap gap-x-4 gap-y-1">
                      <span><strong>Titolare:</strong> {photo.titolare}</span>
                      <span><strong>Email:</strong> {photo.email}</span>
                      <span><strong>Tel:</strong> {photo.telefono}</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 bg-[#fbf9f6] p-3 rounded-lg border border-[#e8dfd5] text-xs">
                    <div>
                      <label className="block text-[10px] uppercase font-bold text-[#8c7b6d] mb-1">Referral:</label>
                      <input
                        type="text"
                        value={currentCfg.referralCode}
                        onChange={e =>
                          setPhotoConfig(prev => ({
                            ...prev,
                            [photo.id]: { ...currentCfg, referralCode: e.target.value.toUpperCase() }
                          }))
                        }
                        className="w-24 px-2 py-1.5 bg-white border border-[#d8cec4] rounded text-xs font-mono font-bold"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] uppercase font-bold text-[#8c7b6d] mb-1">Listino:</label>
                      <select
                        value={currentCfg.priceListId}
                        onChange={e =>
                          setPhotoConfig(prev => ({
                            ...prev,
                            [photo.id]: { ...currentCfg, priceListId: e.target.value }
                          }))
                        }
                        className="px-2 py-1.5 bg-white border border-[#d8cec4] rounded text-xs font-semibold"
                      >
                        {priceLists.map(pl => (
                          <option key={pl.id} value={pl.id}>{pl.name}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] uppercase font-bold text-[#8c7b6d] mb-1">Sconto (%):</label>
                      <input
                        type="number"
                        min="0"
                        max="70"
                        value={currentCfg.discount}
                        onChange={e =>
                          setPhotoConfig(prev => ({
                            ...prev,
                            [photo.id]: { ...currentCfg, discount: parseFloat(e.target.value) || 0 }
                          }))
                        }
                        className="w-16 px-2 py-1.5 bg-white border border-[#d8cec4] rounded text-xs text-center font-bold"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] uppercase font-bold text-[#8c7b6d] mb-1">Provv. (%):</label>
                      <input
                        type="number"
                        min="0"
                        max="50"
                        value={currentCfg.commission}
                        onChange={e =>
                          setPhotoConfig(prev => ({
                            ...prev,
                            [photo.id]: { ...currentCfg, commission: parseFloat(e.target.value) || 0 }
                          }))
                        }
                        className="w-16 px-2 py-1.5 bg-white border border-[#d8cec4] rounded text-xs text-center font-bold text-emerald-800"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] uppercase font-bold text-[#8c7b6d] mb-1">Differito:</label>
                      <select
                        value={currentCfg.deferred ? 'yes' : 'no'}
                        onChange={e =>
                          setPhotoConfig(prev => ({
                            ...prev,
                            [photo.id]: { ...currentCfg, deferred: e.target.value === 'yes' }
                          }))
                        }
                        className="px-2 py-1.5 bg-white border border-[#d8cec4] rounded text-xs font-semibold"
                      >
                        <option value="no">Standard</option>
                        <option value="yes">30 giorni</option>
                      </select>
                    </div>
                    <div className="pt-4">
                      <button
                        type="button"
                        onClick={() => handleApprovePhotographer(photo)}
                        className="px-4 py-1.5 bg-[#2b231e] hover:bg-[#42362f] text-[#f7f2ea] rounded text-xs font-semibold cursor-pointer"
                      >
                        Approva Convenzione
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* SECTION 3: SUMMARY */}
      <div className="bg-white rounded-xl border border-[#dfd6cb] p-5 text-xs text-[#78675a]">
        Account attivi: <strong className="text-[#2b231e]">{approvedClients.length}</strong> clienti privati ·{' '}
        <strong className="text-[#2b231e]">{approvedPhotos.length}</strong> fotografi B2B. Usa le schede <strong>Fotografi</strong> e{' '}
        <strong>Clienti</strong> per modificare in ogni momento sconti e provvigioni manuali.
      </div>
    </div>
  );
};
