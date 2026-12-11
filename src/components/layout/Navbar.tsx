import React from 'react';
import { Camera, ShieldCheck, User, Settings, LogIn, LogOut, CheckCircle2, Clock, Sparkles, BookOpen } from 'lucide-react';
import { UserRole, UserAccount } from '../../types';
import { BrandLogo } from '../brand/BrandLogo';

interface NavbarProps {
  currentUser: UserAccount | null;
  onOpenAuth: (role?: UserRole, isRegister?: boolean) => void;
  onLogout: () => void;
  activeTab: 'configurator' | 'photographer' | 'client_orders' | 'backoffice';
  onNavigate: (tab: 'configurator' | 'photographer' | 'client_orders' | 'backoffice') => void;
  referralCode?: string;
  photographerName?: string;
}

export const Navbar: React.FC<NavbarProps> = ({
  currentUser,
  onOpenAuth,
  onLogout,
  activeTab,
  onNavigate,
  referralCode,
  photographerName
}) => {
  const isApproved = currentUser?.approvalStatus === 'approved';
  const isPending = currentUser && currentUser.approvalStatus === 'pending';
  const isPhotographer = currentUser?.role === 'photographer';
  const isAdmin = currentUser?.role === 'admin';
  const isProduction = currentUser?.role === 'production_operator';
  const isClient = currentUser?.role === 'private_client';

  // Affiliation logic
  const discountPercent = currentUser?.assignedDiscountPercent ?? (currentUser?.priceList === 'affiliated_client' ? 10 : 0);
  const studioName = currentUser?.affiliatedPhotographerStudio || photographerName;
  const refCode = currentUser?.affiliatedPhotographerCode || referralCode;

  const handleLogoClick = () => {
    if (!currentUser) {
      // Unauthenticated visitor: stays on showcase
      return;
    }
    if (isPending) {
      // Pending screen
      return;
    }
    if (isAdmin || isProduction) {
      onNavigate('backoffice');
    } else if (isPhotographer) {
      onNavigate('photographer');
    } else {
      onNavigate('configurator');
    }
  };

  return (
    <header className="sticky top-0 z-40 bg-[#faf8f5]/95 backdrop-blur-md border-b border-[#e8dfd5] transition-all">
      {/* Top Banner: Contextual Status & Access Tier */}
      <div className="bg-[#2b231e] text-[#f7f2ea] text-xs py-1.5 px-4 border-b border-[#b88a56]/40">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-1 text-[11px]">
          <div className="flex items-center gap-2">
            {!currentUser ? (
              <span className="text-[#d8b082] font-medium flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[#d8b082]" />
                <span>Atelier di Album Artigianali · Accesso Esclusivo Riservato (Prezzi e ordini non pubblici)</span>
              </span>
            ) : isPending ? (
              <span className="text-amber-400 font-semibold flex items-center gap-1.5 animate-pulse">
                <Clock className="w-3.5 h-3.5" />
                <span>Account in Attesa di Approvazione Bottega Liber · Definizione listino su misura in corso</span>
              </span>
            ) : isPhotographer ? (
              <span className="text-[#d8b082] font-semibold flex items-center gap-1.5">
                <Camera className="w-3.5 h-3.5" />
                <span>Area Riservata Fotografi · Sconto B2B: -{currentUser.assignedDiscountPercent ?? 25}% · Referral: {currentUser.affiliatedPhotographerCode || 'ATTIVO'}</span>
              </span>
            ) : isAdmin ? (
              <span className="text-[#d8b082] font-semibold flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                <span>Pannello Direzionale · Amministrazione Bottega Liber</span>
              </span>
            ) : isProduction ? (
              <span className="text-[#d8b082] font-semibold flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-indigo-300" />
                <span>Area Laboratorio Produzione · Accesso Operativo Bottega Liber</span>
              </span>
            ) : refCode ? (
              <span className="text-[#d8b082] font-semibold flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                <span>Cliente Affiliato · Studio {studioName || refCode} · Listino Agevolato (-{discountPercent}%)</span>
              </span>
            ) : (
              <span className="text-[#e2d8cb] font-medium flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                <span>Cliente Privato Accreditato · Listino Assegnato Bottega Liber</span>
              </span>
            )}
          </div>

          <div className="flex items-center gap-3">
            {currentUser ? (
              <div className="flex items-center gap-2">
                <span className="text-[#e2d8cb]">
                  Connesso: <strong className="text-white font-medium">{currentUser.name}</strong> ({isAdmin ? 'Admin' : isProduction ? 'Produzione' : isPhotographer ? 'Fotografo' : 'Cliente'})
                </span>
                <button
                  type="button"
                  onClick={onLogout}
                  className="text-[11px] text-[#d8b082] hover:text-white underline cursor-pointer ml-1 font-medium"
                >
                  Esci
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onOpenAuth('private_client', false)}
                  className="text-[#d8b082] hover:text-white underline cursor-pointer"
                >
                  Accedi
                </button>
                <span className="text-[#78675a]">·</span>
                <button
                  type="button"
                  onClick={() => onOpenAuth('private_client', true)}
                  className="text-white font-semibold hover:text-[#d8b082] underline cursor-pointer"
                >
                  Registrati per richiedere listino
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Main navigation row */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-20 gap-4">
          
          {/* Brand Wordmark with Official Olive Branch */}
          <div className="flex items-center gap-3">
            <button
              onClick={handleLogoClick}
              className="text-left group cursor-pointer focus:outline-none flex items-center gap-2"
              title="Bottega Liber"
            >
              <BrandLogo size="sm" showSubtitle={true} />
            </button>
          </div>

          {/* Navigation Links according to user role - STRICT RBAC */}
          <nav className="flex items-center gap-1 sm:gap-2 text-sm font-medium">
            {!currentUser ? (
              /* Public Visitor - ZERO internal tabs shown, only public discovery */
              <div className="hidden md:flex items-center gap-3 text-xs text-[#78675a]">
                <span className="italic">Atelier di legatoria artigianale per matrimoni ed eventi d'autore</span>
              </div>
            ) : isPending ? (
              /* Pending Approval - Only informational indicator */
              <div className="flex items-center gap-2 px-3 py-1.5 bg-amber-50 border border-amber-200 text-amber-900 rounded-md text-xs font-semibold">
                <Clock className="w-3.5 h-3.5 text-amber-700 animate-pulse" />
                <span>Richiesta in Valutazione</span>
              </div>
            ) : isClient ? (
              /* STRICT CLIENT AREA: ONLY Configurator & My Orders */
              <>
                <button
                  onClick={() => onNavigate('configurator')}
                  className={`px-3.5 py-2 rounded-md transition-colors text-xs sm:text-sm whitespace-nowrap ${
                    activeTab === 'configurator'
                      ? 'bg-[#ede5dc] text-[#2b231e] font-semibold shadow-xs'
                      : 'text-[#6e5d50] hover:text-[#2b231e] hover:bg-[#f2ece4]'
                  }`}
                >
                  Configuratore Album
                </button>

                <button
                  onClick={() => onNavigate('client_orders')}
                  className={`px-3.5 py-2 rounded-md transition-colors text-xs sm:text-sm whitespace-nowrap ${
                    activeTab === 'client_orders'
                      ? 'bg-[#ede5dc] text-[#2b231e] font-semibold shadow-xs'
                      : 'text-[#6e5d50] hover:text-[#2b231e] hover:bg-[#f2ece4]'
                  }`}
                >
                  I Miei Ordini & Documenti
                </button>
              </>
            ) : isPhotographer ? (
              /* STRICT PHOTOGRAPHER AREA: ONLY Photographer Dashboard & Place Client Order */
              <>
                <button
                  onClick={() => onNavigate('photographer')}
                  className={`px-3.5 py-2 rounded-md transition-colors text-xs sm:text-sm whitespace-nowrap flex items-center gap-1.5 ${
                    activeTab === 'photographer'
                      ? 'bg-[#ede5dc] text-[#2b231e] font-semibold shadow-xs'
                      : 'text-[#6e5d50] hover:text-[#2b231e] hover:bg-[#f2ece4]'
                  }`}
                >
                  <Camera className="w-3.5 h-3.5 text-[#b88a56]" />
                  <span>Dashboard Studio B2B</span>
                </button>

                <button
                  onClick={() => onNavigate('configurator')}
                  className={`px-3.5 py-2 rounded-md transition-colors text-xs sm:text-sm whitespace-nowrap ${
                    activeTab === 'configurator'
                      ? 'bg-[#ede5dc] text-[#2b231e] font-semibold shadow-xs'
                      : 'text-[#6e5d50] hover:text-[#2b231e] hover:bg-[#f2ece4]'
                  }`}
                >
                  Invia Nuovo Ordine per Cliente
                </button>
              </>
            ) : isAdmin ? (
              /* STRICT ADMIN AREA: Backoffice & Test Configurator */
              <>
                <button
                  onClick={() => onNavigate('backoffice')}
                  className={`px-3.5 py-2 rounded-md transition-colors text-xs sm:text-sm whitespace-nowrap flex items-center gap-1.5 ${
                    activeTab === 'backoffice'
                      ? 'bg-[#2b231e] text-[#f7f2ea] font-medium shadow-xs'
                      : 'text-[#8c5a2b] bg-[#fbf6ee] hover:bg-[#f0e4d7]'
                  }`}
                >
                  <Settings className="w-3.5 h-3.5 text-[#b88a56]" />
                  <span>Pannello Admin Bottega</span>
                </button>

                <button
                  onClick={() => onNavigate('configurator')}
                  className={`px-3 py-2 rounded-md transition-colors text-xs sm:text-sm whitespace-nowrap ${
                    activeTab === 'configurator'
                      ? 'bg-[#ede5dc] text-[#2b231e] font-semibold'
                      : 'text-[#6e5d50] hover:text-[#2b231e] hover:bg-[#f2ece4]'
                  }`}
                >
                  Simula Configurazione
                </button>
              </>
            ) : isProduction ? (
              /* STRICT PRODUCTION OPERATOR AREA: Only Production Queue */
              <button
                onClick={() => onNavigate('backoffice')}
                className="px-3.5 py-2 rounded-md transition-colors text-xs sm:text-sm whitespace-nowrap flex items-center gap-1.5 bg-[#2b231e] text-[#f7f2ea] font-medium shadow-xs"
              >
                <BookOpen className="w-3.5 h-3.5 text-[#b88a56]" />
                <span>Coda Lavorazione Laboratorio</span>
              </button>
            ) : null}
          </nav>

          {/* User Auth Switcher / Profile button */}
          <div className="flex items-center gap-2">
            {!currentUser ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onOpenAuth('private_client', false)}
                  className="px-4 py-2 bg-[#2b231e] hover:bg-[#42362f] text-[#f7f2ea] rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
                >
                  <LogIn className="w-3.5 h-3.5 text-[#d8b082]" />
                  <span>Accedi</span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenAuth('private_client', true)}
                  className="hidden sm:flex px-4 py-2 bg-[#b88a56] hover:bg-[#a67a47] text-white rounded-md text-xs font-semibold items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
                >
                  <span>Registrati</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => onOpenAuth()}
                className="px-3 py-1.5 bg-[#f2ece4] hover:bg-[#e8dec0] border border-[#d8cec4] text-[#2b231e] rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                title="Cambia account per testare tutti i ruoli"
              >
                <User className="w-3.5 h-3.5 text-[#b88a56]" />
                <span className="hidden sm:inline">Cambia Account / Profilo</span>
                <span className="sm:hidden">Profilo</span>
              </button>
            )}
          </div>

        </div>
      </div>
    </header>
  );
};
