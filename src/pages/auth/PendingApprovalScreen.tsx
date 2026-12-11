import React from 'react';
import { Clock, ShieldAlert, XCircle, Phone, Mail, LogOut } from 'lucide-react';
import { BrandLogo } from '../../components/brand/BrandLogo';
import { UserAccount } from '../../types';

interface PendingApprovalScreenProps {
  currentUser: UserAccount;
  onLogout: () => void;
  onRefreshStatus?: () => void;
}

export const PendingApprovalScreen: React.FC<PendingApprovalScreenProps> = ({
  currentUser,
  onLogout,
  onRefreshStatus
}) => {
  const isPhotographer = currentUser.role === 'photographer';
  const status = currentUser.approvalStatus;
  const isRejected = status === 'rejected';
  const isSuspended = status === 'suspended';

  return (
    <div className="min-h-[75vh] flex items-center justify-center py-12 px-4 sm:px-6">
      <div className="max-w-lg w-full bg-white rounded-2xl border border-[#dfd6cb] p-8 shadow-xl text-center space-y-6">
        {/* Brand Logo */}
        <div className="flex justify-center">
          <BrandLogo size="lg" showSubtitle={true} />
        </div>

        {/* Status Badge */}
        {isRejected ? (
          <div className="inline-flex items-center gap-2 px-3 py-1 bg-rose-50 border border-rose-200 text-rose-900 rounded-full text-xs font-semibold">
            <XCircle className="w-3.5 h-3.5 text-rose-700" />
            <span>Richiesta di Accesso Rifiutata</span>
          </div>
        ) : isSuspended ? (
          <div className="inline-flex items-center gap-2 px-3 py-1 bg-rose-50 border border-rose-200 text-rose-900 rounded-full text-xs font-semibold">
            <ShieldAlert className="w-3.5 h-3.5 text-rose-700" />
            <span>Account Temporaneamente Sospeso</span>
          </div>
        ) : (
          <div className="inline-flex items-center gap-2 px-3 py-1 bg-amber-50 border border-amber-200 text-amber-900 rounded-full text-xs font-semibold">
            <Clock className="w-3.5 h-3.5 text-amber-700 animate-pulse" />
            <span>Richiesta in Attesa di Approvazione Bottega Liber</span>
          </div>
        )}

        <div className="space-y-2">
          <h2 className="font-serif text-2xl font-bold text-[#2b231e]">
            {isRejected
              ? `Richiesta non approvata, ${currentUser.name}`
              : isSuspended
              ? `Accesso sospeso per ${currentUser.name}`
              : `Benvenuto, ${currentUser.name}`}
          </h2>

          {isRejected ? (
            <p className="text-xs text-[#78675a] leading-relaxed">
              La tua richiesta di accesso all'area riservata di Bottega Liber non è stata approvata in questa fase. Puoi contattare il nostro atelier per ulteriori verifiche o chiarimenti.
            </p>
          ) : isSuspended ? (
            <p className="text-xs text-[#78675a] leading-relaxed">
              Il tuo profilo è stato momentaneamente sospeso dalla direzione di Bottega Liber. Contatta l'atelier per verificare lo stato della tua abilitazione.
            </p>
          ) : (
            <p className="text-xs text-[#78675a] leading-relaxed">
              I prezzi e il catalogo d'ordine di Bottega Liber non sono pubblici. Essendo un atelier d'arte, la nostra direzione esamina ogni richiesta per assegnare il <strong>listino prezzi su misura</strong> e le condizioni dedicate per {isPhotographer ? 'il tuo studio fotografico' : 'il tuo progetto fotografico'}.
            </p>
          )}
        </div>

        {/* Dedicated rejection reason box */}
        {isRejected && currentUser.rejectionReason && (
          <div className="bg-rose-50 border border-rose-200 rounded-xl p-4 text-xs text-left space-y-1">
            <div className="font-semibold text-rose-900 uppercase tracking-wider text-[10px]">
              Motivazione comunicata da Bottega Liber:
            </div>
            <p className="text-rose-800 leading-relaxed">{currentUser.rejectionReason}</p>
          </div>
        )}

        {/* User Summary Box */}
        <div className="bg-[#fbf9f6] rounded-xl border border-[#e8dfd5] p-4 text-xs text-left space-y-2">
          <div className="font-semibold text-[#2b231e] border-b border-[#eee7de] pb-1 uppercase tracking-wider text-[10px]">
            Riepilogo Dati Trasmessi:
          </div>
          <div className="grid grid-cols-2 gap-2 text-[#6e5d50]">
            <div>
              <span className="text-[#8c7b6d] block text-[10px]">Profilo:</span>
              <strong className="text-[#2b231e]">{isPhotographer ? 'Fotografo / Studio' : 'Cliente Privato'}</strong>
            </div>
            <div>
              <span className="text-[#8c7b6d] block text-[10px]">Email Registrata:</span>
              <span className="text-[#2b231e]">{currentUser.email}</span>
            </div>
            <div>
              <span className="text-[#8c7b6d] block text-[10px]">Telefono:</span>
              <span className="text-[#2b231e]">{currentUser.phone || 'Non indicato'}</span>
            </div>
            <div>
              <span className="text-[#8c7b6d] block text-[10px]">Codice Referral Indicato:</span>
              <span className="font-mono text-[#8c5a2b] font-bold">{currentUser.affiliatedPhotographerCode || 'Nessuno (Diretto)'}</span>
            </div>
          </div>
        </div>

        {/* Contact Note */}
        <div className="text-[11px] text-[#8c7b6d] space-y-1">
          <p>Hai urgenza o desideri concordare un campionario personalizzato?</p>
          <div className="flex items-center justify-center gap-4 text-[#8c5a2b] font-medium pt-1">
            <span className="flex items-center gap-1">
              <Phone className="w-3 h-3" /> +39 080 1234567
            </span>
            <span>·</span>
            <span className="flex items-center gap-1">
              <Mail className="w-3 h-3" /> bottegaliber@gmail.com
            </span>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
          {onRefreshStatus && (
            <button
              onClick={onRefreshStatus}
              className="w-full sm:w-auto px-4 py-2 bg-[#b88a56] hover:bg-[#a67a47] text-white rounded text-xs font-semibold cursor-pointer transition-colors shadow-xs"
            >
              Verifica Stato Approvazione
            </button>
          )}

          <button
            onClick={onLogout}
            className="w-full sm:w-auto px-4 py-2 bg-white hover:bg-[#f5efe7] text-[#6e5d50] border border-[#d8cec4] rounded text-xs font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Esci dall'Account</span>
          </button>
        </div>
      </div>
    </div>
  );
};
