import React, { useState, useEffect, useCallback } from 'react';
import { UserRole, PhotographerProfile, UserAccount } from './types';
import { Navbar } from './components/layout/Navbar';
import { OrderConfiguratorPage } from './pages/OrderConfiguratorPage';
import { PhotographerDashboard } from './pages/photographer/PhotographerDashboard';
import { ClientOrdersPage } from './pages/client/ClientOrdersPage';
import { BackofficeDashboard } from './pages/backoffice/BackofficeDashboard';
import { PublicShowcase } from './pages/public/PublicShowcase';
import { PendingApprovalScreen } from './pages/auth/PendingApprovalScreen';
import { AuthModal, AuthModalView } from './pages/auth/AuthModal';
import { BrandLogo } from './components/brand/BrandLogo';
import {
  setCurrentRole as saveRole,
  setCurrentUser as saveInMemoryStoreUser,
  logoutUser,
  getActiveReferralCode,
  findPhotographerByReferral,
  getStoredPhotographers,
  getStoredUsers,
  hydrateOrdersFromServer,
  hydratePriceListsFromServer,
  hydrateAdminWorkspaceFromServer
} from './lib/store';
import { hydrateCatalogFromServer } from './lib/catalogStore';
import {
  AuthBootstrapStatus,
  fetchAuthBootstrapStatus,
  fetchCurrentAuthProfile,
  fetchConfiguredCatalogFromServer,
  fetchMyOrdersFromServer,
  fetchAdminWorkspaceFromServer,
  logoutViaServer,
  registerProfileOnServer
} from './lib/apiClient';
import { getSupabaseClient, isDemoLoginEnabled } from './lib/supabaseClient';

export default function App() {
  const [currentUser, setCurrentUser] = useState<UserAccount | null>(null);
  const [activeTab, setActiveTab] = useState<'configurator' | 'photographer' | 'client_orders' | 'backoffice'>('configurator');
  const [currentRole, setCurrentRole] = useState<UserRole>('private_client');
  const [referralCode, setReferralCode] = useState<string>('');
  const [referralPhotographer, setReferralPhotographer] = useState<PhotographerProfile | null>(null);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [authModalInitialRole, setAuthModalInitialRole] = useState<UserRole>('private_client');
  const [authModalIsRegister, setAuthModalIsRegister] = useState(false);
  const [authModalInitialView, setAuthModalInitialView] = useState<AuthModalView | undefined>(undefined);
  const [bootstrapStatus, setBootstrapStatus] = useState<AuthBootstrapStatus | null>(null);
  const [storeVersion, setStoreVersion] = useState<number>(0);
  const [stripeReturnNotice, setStripeReturnNotice] = useState<{
    type: 'success' | 'cancel';
    text: string;
  } | null>(null);

  // Photographers pool
  const photographers = getStoredPhotographers();
  const [currentPhotographer, setCurrentPhotographer] = useState<PhotographerProfile | null>(
    photographers[0] || null
  );

  const hydrateWorkspaceForUser = useCallback(
    async (user: UserAccount, accessToken?: string) => {
      if (user.approvalStatus !== 'approved') return;

      const [catalogRes, ordersRes, adminWs] = await Promise.all([
        fetchConfiguredCatalogFromServer(accessToken),
        fetchMyOrdersFromServer(accessToken),
        user.role === 'admin' ? fetchAdminWorkspaceFromServer(accessToken) : Promise.resolve(null)
      ]);

      if (catalogRes) {
        hydrateCatalogFromServer(catalogRes.catalog, catalogRes.pricingRules);
        hydratePriceListsFromServer(catalogRes.priceLists, catalogRes.assignedPriceList);
      }
      if (ordersRes) {
        hydrateOrdersFromServer(ordersRes);
      }
      if (adminWs) {
        hydrateAdminWorkspaceFromServer(adminWs);
      }

      if (user.role === 'photographer') {
        const matched = getStoredPhotographers().find(
          p => p.id === user.photographerProfileId || p.email.toLowerCase() === user.email.toLowerCase()
        );
        if (matched) {
          setCurrentPhotographer(matched);
        } else {
          setCurrentPhotographer({
            id: user.photographerProfileId || user.id,
            nomeStudio: user.affiliatedPhotographerStudio || user.name,
            titolare: user.name,
            email: user.email,
            telefono: user.phone || '',
            referralCode: user.affiliatedPhotographerCode || '',
            scontoPercentuale: user.assignedDiscountPercent ?? 25,
            provvigionePercentuale: 15,
            statoApprovazione: 'approved',
            pagamentoDifferitoAbilitato: false,
            assignedPriceListId: user.assignedPriceListId
          });
        }
      }

      setStoreVersion(v => v + 1);
    },
    []
  );

  const applyAuthenticatedUser = useCallback(
    (user: UserAccount, accessToken?: string) => {
      saveInMemoryStoreUser(user);
      setCurrentUser(user);
      setCurrentRole(user.role);
      saveRole(user.role);

      if (user.approvalStatus === 'approved') {
        if (user.role === 'photographer') {
          const allPhotos = getStoredPhotographers();
          const matched = allPhotos.find(
            p => p.id === user.photographerProfileId || p.email.toLowerCase() === user.email.toLowerCase()
          );
          if (matched) {
            setCurrentPhotographer(matched);
          } else {
            setCurrentPhotographer({
              id: user.photographerProfileId || user.id,
              nomeStudio: user.affiliatedPhotographerStudio || user.name,
              titolare: user.name,
              email: user.email,
              telefono: user.phone || '',
              referralCode: user.affiliatedPhotographerCode || '',
              scontoPercentuale: user.assignedDiscountPercent ?? 25,
              provvigionePercentuale: 15,
              statoApprovazione: 'approved',
              pagamentoDifferitoAbilitato: false,
              assignedPriceListId: user.assignedPriceListId
            });
          }
          setActiveTab('photographer');
        } else if (user.role === 'admin' || user.role === 'production_operator') {
          setActiveTab('backoffice');
        } else {
          if (user.affiliatedPhotographerCode) {
            setReferralCode(user.affiliatedPhotographerCode);
            const photo = findPhotographerByReferral(user.affiliatedPhotographerCode);
            if (photo) setReferralPhotographer(photo);
          }
          setActiveTab('configurator');
        }
        void hydrateWorkspaceForUser(user, accessToken);
      }
    },
    [hydrateWorkspaceForUser]
  );

  const syncSupabaseSession = useCallback(
    async (accessToken: string, userMetadata?: Record<string, any>) => {
      let res = await fetchCurrentAuthProfile(accessToken);
      if (!res.ok && res.code === 'PROFILE_MISSING' && userMetadata) {
        const inferredRole: 'private_client' | 'photographer' =
          userMetadata.role === 'photographer' ? 'photographer' : 'private_client';
        const profRes = await registerProfileOnServer(
          {
            name: String(userMetadata.name || 'Utente Bottega Liber'),
            role: inferredRole,
            phone: userMetadata.phone ? String(userMetadata.phone) : undefined,
            referralCode: userMetadata.referralCode ? String(userMetadata.referralCode) : undefined,
            photographerStudioName: userMetadata.photographerStudioName
              ? String(userMetadata.photographerStudioName)
              : undefined
          },
          accessToken
        );
        if (profRes.ok && profRes.user) {
          res = { ok: true, user: profRes.user };
        }
      }
      if (res.ok && res.user) {
        applyAuthenticatedUser(res.user, accessToken);
      }
    },
    [applyAuthenticatedUser]
  );

  // Initialize Supabase Auth listener & referral URL parameter (NO localStorage session restoration)
  useEffect(() => {
    const activeRef = getActiveReferralCode();
    if (activeRef) {
      setReferralCode(activeRef);
      const photo = findPhotographerByReferral(activeRef);
      if (photo) {
        setReferralPhotographer(photo);
      }
    }

    const params = new URLSearchParams(window.location.search);
    const stripeStatus = params.get('stripe_status');
    const stripeOrderNum = params.get('order_number') || '';
    if (stripeStatus === 'success' || stripeStatus === 'cancel') {
      setStripeReturnNotice(
        stripeStatus === 'success'
          ? {
              type: 'success',
              text: `Pagamento inviato su Stripe${stripeOrderNum ? ` per ordine ${stripeOrderNum}` : ''}. Lo stato passerà a "Pagato" appena ricevuta la conferma dal webhook Stripe.`
            }
          : {
              type: 'cancel',
              text: `Pagamento Stripe annullato${stripeOrderNum ? ` per ordine ${stripeOrderNum}` : ''}. Puoi riprendere il pagamento dalla tua area ordini.`
            }
      );
      params.delete('stripe_status');
      params.delete('order_id');
      params.delete('order_number');
      params.delete('session_id');
      const cleanedQuery = params.toString();
      const nextUrl = `${window.location.pathname}${cleanedQuery ? `?${cleanedQuery}` : ''}${window.location.hash}`;
      window.history.replaceState({}, document.title, nextUrl);
    }

    fetchAuthBootstrapStatus().then(status => {
      if (status) setBootstrapStatus(status);
    });

    const supabase = getSupabaseClient();
    if (!supabase) {
      return;
    }

    supabase.auth.getSession().then(({ data }) => {
      if (data.session?.access_token) {
        void syncSupabaseSession(
          data.session.access_token,
          data.session.user?.user_metadata as Record<string, any> | undefined
        );
      }
    });

    const { data: authListener } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') {
        setAuthModalInitialView('recovery');
        setIsAuthModalOpen(true);
        return;
      }
      if (event === 'SIGNED_OUT') {
        logoutUser();
        setCurrentUser(null);
        setCurrentRole('private_client');
        saveRole('private_client');
        setActiveTab('configurator');
        setStoreVersion(v => v + 1);
        return;
      }
      if ((event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') && session?.access_token) {
        void syncSupabaseSession(
          session.access_token,
          session.user?.user_metadata as Record<string, any> | undefined
        );
      }
    });

    return () => {
      authListener.subscription.unsubscribe();
    };
  }, [syncSupabaseSession]);

  // Enforce tab access control based on user role and approval
  useEffect(() => {
    if (!currentUser) return;

    if (currentUser.approvalStatus === 'approved') {
      if (currentUser.role === 'private_client') {
        if (activeTab !== 'configurator' && activeTab !== 'client_orders') {
          setActiveTab('configurator');
        }
      } else if (currentUser.role === 'photographer') {
        if (activeTab !== 'photographer' && activeTab !== 'configurator') {
          setActiveTab('photographer');
        }
      } else if (currentUser.role === 'admin') {
        if (activeTab !== 'backoffice' && activeTab !== 'configurator') {
          setActiveTab('backoffice');
        }
      } else if (currentUser.role === 'production_operator') {
        if (activeTab !== 'backoffice') {
          setActiveTab('backoffice');
        }
      }
    }
  }, [currentUser, activeTab]);

  const handleOpenAuth = (role?: UserRole, isRegister?: boolean) => {
    setAuthModalInitialView(undefined);
    setAuthModalInitialRole(role || (currentUser?.role ?? 'private_client'));
    setAuthModalIsRegister(Boolean(isRegister));
    setIsAuthModalOpen(true);
  };

  const handleLoginSuccess = (user: UserAccount) => {
    applyAuthenticatedUser(user);
  };

  const handleRefreshStatus = async () => {
    const supabase = getSupabaseClient();
    if (supabase) {
      const { data } = await supabase.auth.getSession();
      if (data.session?.access_token) {
        const res = await fetchCurrentAuthProfile(data.session.access_token);
        if (res.ok && res.user) {
          applyAuthenticatedUser(res.user, data.session.access_token);
          return;
        }
      }
    }

    if (isDemoLoginEnabled() && currentUser) {
      const users = getStoredUsers();
      const updated = users.find(u => u.id === currentUser.id);
      if (updated) {
        applyAuthenticatedUser(updated);
      }
    }
  };

  const handleLogout = () => {
    void logoutViaServer();
    logoutUser();
    setCurrentUser(null);
    setCurrentRole('private_client');
    saveRole('private_client');
    setActiveTab('configurator');
    setStoreVersion(v => v + 1);
  };

  return (
    <div className="min-h-screen bg-[#faf8f5] text-[#2c2724] flex flex-col font-sans selection:bg-[#c49a6c]/20 selection:text-[#2c2724]">
      {/* Navigation Header with Official Brand Logo & Strict RBAC */}
      <Navbar
        currentUser={currentUser}
        onOpenAuth={handleOpenAuth}
        onLogout={handleLogout}
        activeTab={activeTab}
        onNavigate={tab => setActiveTab(tab)}
        referralCode={currentUser?.affiliatedPhotographerCode || referralCode}
        photographerName={currentUser?.affiliatedPhotographerStudio || referralPhotographer?.nomeStudio}
      />

      {/* Main Content Area - Strict Routing Isolation */}
      <main className="flex-1">
        {stripeReturnNotice && (
          <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-4">
            <div
              className={`p-3.5 rounded-lg border text-xs font-semibold flex items-center justify-between gap-3 ${
                stripeReturnNotice.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-amber-50 border-amber-200 text-amber-800'
              }`}
            >
              <span>{stripeReturnNotice.text}</span>
              <button
                type="button"
                onClick={() => setStripeReturnNotice(null)}
                className="px-2 py-0.5 rounded hover:bg-black/5 cursor-pointer"
              >
                Chiudi
              </button>
            </div>
          </div>
        )}
        {!currentUser ? (
          /* 1. UNAUTHENTICATED VISITORS: Public Showcase with Zero Public Prices */
          <PublicShowcase onOpenAuth={handleOpenAuth} />
        ) : currentUser.approvalStatus === 'pending' ||
          currentUser.approvalStatus === 'rejected' ||
          currentUser.approvalStatus === 'suspended' ? (
          /* 2. PENDING, REJECTED OR SUSPENDED APPROVAL SCREEN */
          <PendingApprovalScreen
            currentUser={currentUser}
            onLogout={handleLogout}
            onRefreshStatus={() => void handleRefreshStatus()}
          />
        ) : currentUser.role === 'private_client' ? (
          /* 3. CLIENT AREA: Only Configurator & Client Orders */
          <>
            {activeTab === 'configurator' && (
              <OrderConfiguratorPage
                currentUser={currentUser}
                currentPhotographer={null}
                hydrationTick={storeVersion}
                onOrderCompleted={() => setActiveTab('client_orders')}
              />
            )}
            {activeTab === 'client_orders' && (
              <ClientOrdersPage
                currentUser={currentUser}
                hydrationTick={storeVersion}
                onStartNewOrder={() => setActiveTab('configurator')}
                onOpenAuth={handleOpenAuth}
                onUpdateCurrentUser={updated => setCurrentUser(updated)}
              />
            )}
          </>
        ) : currentUser.role === 'photographer' && currentPhotographer ? (
          /* 4. PHOTOGRAPHER B2B AREA: Only B2B Dashboard & Place Client Order */
          <>
            {activeTab === 'photographer' && (
              <PhotographerDashboard
                currentPhotographer={currentPhotographer}
                hydrationTick={storeVersion}
                onStartNewOrderForClient={() => setActiveTab('configurator')}
              />
            )}
            {activeTab === 'configurator' && (
              <OrderConfiguratorPage
                currentUser={currentUser}
                currentPhotographer={currentPhotographer}
                hydrationTick={storeVersion}
                onOrderCompleted={() => setActiveTab('photographer')}
              />
            )}
          </>
        ) : (currentUser.role === 'admin' || currentUser.role === 'production_operator') ? (
          /* 5. ADMIN & PRODUCTION WORKSPACE */
          <>
            {activeTab === 'backoffice' && (
              <BackofficeDashboard
                currentRole={currentUser.role}
                hydrationTick={storeVersion}
                onNavigateToConfigurator={() => setActiveTab('configurator')}
              />
            )}
            {activeTab === 'configurator' && currentUser.role === 'admin' && (
              <OrderConfiguratorPage
                currentUser={currentUser}
                currentPhotographer={null}
                hydrationTick={storeVersion}
                onOrderCompleted={() => setActiveTab('backoffice')}
              />
            )}
          </>
        ) : (
          <div className="p-12 text-center text-sm text-[#78675a]">
            Accesso non autorizzato. Effettua nuovamente il login.
          </div>
        )}
      </main>

      {/* Authentication Modal */}
      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => {
          setIsAuthModalOpen(false);
          setAuthModalInitialView(undefined);
        }}
        onLoginSuccess={handleLoginSuccess}
        initialRole={authModalInitialRole}
        initialIsRegister={authModalIsRegister}
        initialView={authModalInitialView}
        prefilledReferralCode={referralCode}
        bootstrapStatus={bootstrapStatus}
        onBootstrapCompleted={() => {
          fetchAuthBootstrapStatus().then(status => {
            if (status) setBootstrapStatus(status);
          });
        }}
      />

      {/* Artisanal Quiet Footer - Role Specific (No cross-role link exposure) */}
      <footer className="border-t border-[#e8dfd5] bg-[#f5efe7] text-[#78675a] py-8 text-xs mt-auto">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-4 text-center sm:text-left">
            <BrandLogo size="sm" showSubtitle={false} />
            <div className="space-y-0.5 border-l border-[#dfd6cb] pl-4 hidden md:block">
              <span className="font-serif font-bold text-xs text-[#2b231e] tracking-tight block">
                Bottega Liber
              </span>
              <p className="text-[10px] text-[#8c7b6d]">
                Legatoria d'arte & album fotografici artigianali fatti a mano in Italia.
              </p>
            </div>
          </div>

          {/* Contextual navigation links */}
          <div className="flex items-center gap-6 text-[11px]">
            {!currentUser ? (
              <>
                <button
                  onClick={() => handleOpenAuth('private_client', true)}
                  className="hover:text-[#2b231e] transition-colors cursor-pointer"
                >
                  Richiedi Accesso Privato
                </button>
                <button
                  onClick={() => handleOpenAuth('photographer', true)}
                  className="hover:text-[#2b231e] transition-colors cursor-pointer"
                >
                  Convenzione Fotografi B2B
                </button>
                <button
                  onClick={() => handleOpenAuth('private_client', false)}
                  className="hover:text-[#2b231e] transition-colors cursor-pointer font-semibold text-[#8c5a2b]"
                >
                  Area Riservata Accreditati
                </button>
              </>
            ) : currentUser.role === 'private_client' ? (
              <>
                <button
                  onClick={() => setActiveTab('configurator')}
                  className="hover:text-[#2b231e] transition-colors cursor-pointer"
                >
                  Configuratore Album
                </button>
                <button
                  onClick={() => setActiveTab('client_orders')}
                  className="hover:text-[#2b231e] transition-colors cursor-pointer"
                >
                  I Miei Ordini & Schede PDF
                </button>
                <span className="text-[#a8998b]">Assistenza Atelier: ordini@bottegaliber.it</span>
              </>
            ) : currentUser.role === 'photographer' ? (
              <>
                <button
                  onClick={() => setActiveTab('photographer')}
                  className="hover:text-[#2b231e] transition-colors cursor-pointer"
                >
                  Dashboard Studio B2B
                </button>
                <button
                  onClick={() => setActiveTab('configurator')}
                  className="hover:text-[#2b231e] transition-colors cursor-pointer"
                >
                  Invia Ordine per Cliente
                </button>
                <span className="text-[#a8998b]">Supporto B2B: b2b@bottegaliber.it</span>
              </>
            ) : currentUser.role === 'production_operator' ? (
              <button
                onClick={() => setActiveTab('backoffice')}
                className="hover:text-[#2b231e] transition-colors cursor-pointer font-semibold text-[#8c5a2b]"
              >
                Coda Lavorazione Laboratorio
              </button>
            ) : (
              <>
                <button
                  onClick={() => setActiveTab('backoffice')}
                  className="hover:text-[#2b231e] transition-colors cursor-pointer font-semibold text-[#8c5a2b]"
                >
                  Pannello Admin Bottega
                </button>
                <button
                  onClick={() => setActiveTab('configurator')}
                  className="hover:text-[#2b231e] transition-colors cursor-pointer"
                >
                  Simula Configurazione
                </button>
              </>
            )}
          </div>

          <div className="text-[11px] text-[#8c7b6d] text-center sm:text-right">
            © {new Date().getFullYear()} Bottega Liber. Tutti i diritti riservati.
          </div>
        </div>
      </footer>
    </div>
  );
}
