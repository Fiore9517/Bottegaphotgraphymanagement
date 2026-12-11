import React, { useState, useEffect } from 'react';
import {
  Camera,
  User,
  ShieldCheck,
  Lock,
  ArrowRight,
  KeyRound,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertTriangle
} from 'lucide-react';
import { UserAccount, UserRole } from '../../types';
import { INITIAL_USERS, getStoredUsers, loginUser, setCurrentUser } from '../../lib/store';
import {
  AuthBootstrapStatus,
  bootstrapFirstAdminOnServer,
  fetchCurrentAuthProfile,
  registerProfileOnServer
} from '../../lib/apiClient';
import {
  getSupabaseClient,
  isDemoLoginEnabled,
  isSupabaseClientConfigured
} from '../../lib/supabaseClient';
import { BrandLogo } from '../../components/brand/BrandLogo';

export type AuthModalView = 'login' | 'register' | 'forgot_password' | 'recovery' | 'bootstrap_admin';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onLoginSuccess: (user: UserAccount) => void;
  initialRole?: UserRole;
  initialIsRegister?: boolean;
  initialView?: AuthModalView;
  prefilledReferralCode?: string;
  bootstrapStatus?: AuthBootstrapStatus | null;
  onBootstrapCompleted?: () => void;
}

function mapSupabaseAuthError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes('invalid login credentials')) {
    return 'Email o password non corretti.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Indirizzo email non ancora confermato. Controlla la tua casella di posta.';
  }
  if (lower.includes('user already registered')) {
    return 'Esiste già un account registrato con questa email. Effettua il login oppure reimposta la password.';
  }
  if (lower.includes('rate limit') || lower.includes('too many requests')) {
    return 'Troppi tentativi ravvicinati. Attendi qualche minuto prima di riprovare.';
  }
  return message || 'Errore di autenticazione.';
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  onLoginSuccess,
  initialRole = 'private_client',
  initialIsRegister = false,
  initialView,
  prefilledReferralCode = '',
  bootstrapStatus,
  onBootstrapCompleted
}) => {
  const [selectedRole, setSelectedRole] = useState<UserRole>(initialRole);
  const [view, setView] = useState<AuthModalView>(
    initialView || (initialIsRegister ? 'register' : 'login')
  );

  // Form states
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [studioName, setStudioName] = useState('');
  const [referralCode, setReferralCode] = useState(prefilledReferralCode);
  const [bootstrapSecret, setBootstrapSecret] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const supabaseReady = isSupabaseClientConfigured();
  const showDevDemoTools = isDemoLoginEnabled();

  useEffect(() => {
    setSelectedRole(initialRole);
    setView(initialView || (initialIsRegister && initialRole !== 'admin' ? 'register' : 'login'));
    if (prefilledReferralCode) setReferralCode(prefilledReferralCode);
    setErrorMsg('');
    setSuccessMsg('');
    setPassword('');
    setConfirmPassword('');
    setBootstrapSecret('');
  }, [initialRole, initialIsRegister, initialView, prefilledReferralCode, isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    const supabase = getSupabaseClient();
    if (!supabase || !supabaseReady) {
      setErrorMsg(
        'Autenticazione Supabase non ancora configurata (.env). Inserisci VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY.'
      );
      return;
    }

    setIsSubmitting(true);
    try {
      // 1. BOOTSTRAP FIRST ADMIN
      if (view === 'bootstrap_admin') {
        if (!name.trim() || !email.trim() || password.length < 10 || !bootstrapSecret.trim()) {
          setErrorMsg('Compila tutti i campi. La password Admin richiede almeno 10 caratteri.');
          return;
        }
        const created = await bootstrapFirstAdminOnServer({
          email: email.trim(),
          name: name.trim(),
          password,
          bootstrapSecret: bootstrapSecret.trim()
        });
        if (!created.ok) {
          setErrorMsg(created.error || 'Attivazione primo Admin non riuscita.');
          return;
        }
        const { data: loginData, error: loginErr } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password
        });
        if (loginErr || !loginData.session?.access_token) {
          setSuccessMsg('Primo account Admin creato. Ora puoi accedere con email e password.');
          setView('login');
          onBootstrapCompleted?.();
          return;
        }
        const me = await fetchCurrentAuthProfile(loginData.session.access_token);
        if (me.ok && me.user) {
          setCurrentUser(me.user);
          onBootstrapCompleted?.();
          onLoginSuccess(me.user);
          onClose();
        }
        return;
      }

      // 2. PASSWORD RECOVERY UPDATE
      if (view === 'recovery') {
        if (password.length < 8) {
          setErrorMsg('La nuova password deve contenere almeno 8 caratteri.');
          return;
        }
        if (password !== confirmPassword) {
          setErrorMsg('Le due password non coincidonono.');
          return;
        }
        const { error: updErr } = await supabase.auth.updateUser({ password });
        if (updErr) {
          setErrorMsg(mapSupabaseAuthError(updErr.message));
          return;
        }
        const me = await fetchCurrentAuthProfile();
        if (me.ok && me.user) {
          setCurrentUser(me.user);
          onLoginSuccess(me.user);
          onClose();
        } else {
          setSuccessMsg('Password aggiornata con successo. Ora puoi accedere con le nuove credenziali.');
          setView('login');
        }
        return;
      }

      // 3. FORGOT PASSWORD EMAIL
      if (view === 'forgot_password') {
        if (!email.trim()) {
          setErrorMsg('Inserisci il tuo indirizzo email.');
          return;
        }
        const { error: resetErr } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: window.location.origin
        });
        if (resetErr) {
          setErrorMsg(mapSupabaseAuthError(resetErr.message));
          return;
        }
        setSuccessMsg(
          'Se l’indirizzo email è registrato, riceverai a breve un link per reimpostare la password.'
        );
        return;
      }

      // 4. REGISTER NEW CLIENT OR PHOTOGRAPHER
      if (view === 'register') {
        if (!email.trim() || !name.trim()) {
          setErrorMsg('Compila i campi obbligatori (Nome e Email).');
          return;
        }
        if (password.length < 8) {
          setErrorMsg('La password deve contenere almeno 8 caratteri.');
          return;
        }
        if (selectedRole === 'photographer' && !studioName.trim()) {
          setErrorMsg('Inserisci il nome dello Studio Fotografico.');
          return;
        }
        const regRole: 'private_client' | 'photographer' =
          selectedRole === 'photographer' ? 'photographer' : 'private_client';

        const { data: signUpData, error: signUpErr } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            emailRedirectTo: window.location.origin,
            data: {
              name: name.trim(),
              role: regRole,
              phone: phone.trim() || undefined,
              referralCode: referralCode.trim().toUpperCase() || undefined,
              photographerStudioName: studioName.trim() || undefined
            }
          }
        });

        if (signUpErr) {
          setErrorMsg(mapSupabaseAuthError(signUpErr.message));
          return;
        }

        const accessToken = signUpData.session?.access_token;
        if (accessToken) {
          const profRes = await registerProfileOnServer(
            {
              name: name.trim(),
              role: regRole,
              phone: phone.trim() || undefined,
              referralCode: referralCode.trim().toUpperCase() || undefined,
              photographerStudioName: studioName.trim() || undefined
            },
            accessToken
          );
          if (!profRes.ok || !profRes.user) {
            setErrorMsg(profRes.error || 'Errore completamento profilo su database.');
            return;
          }
          setCurrentUser(profRes.user);
          onLoginSuccess(profRes.user);
          onClose();
        } else {
          setSuccessMsg(
            'Registrazione inviata! Controlla la tua casella email e clicca sul link di conferma per completare l’attivazione.'
          );
          setPassword('');
          setView('login');
        }
        return;
      }

      // 5. STANDARD LOGIN (EMAIL + PASSWORD)
      if (!email.trim() || !password) {
        setErrorMsg('Inserisci email e password.');
        return;
      }
      const { data: loginData, error: loginErr } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password
      });
      if (loginErr || !loginData.session?.access_token) {
        setErrorMsg(mapSupabaseAuthError(loginErr?.message || 'Credenziali non valide.'));
        return;
      }

      let me = await fetchCurrentAuthProfile(loginData.session.access_token);
      if (!me.ok && me.code === 'PROFILE_MISSING') {
        const meta = (loginData.user?.user_metadata || {}) as Record<string, any>;
        const inferredRole: 'private_client' | 'photographer' =
          meta.role === 'photographer' ? 'photographer' : 'private_client';
        const profRes = await registerProfileOnServer(
          {
            name: String(meta.name || email.trim().split('@')[0]),
            role: inferredRole,
            phone: meta.phone ? String(meta.phone) : undefined,
            referralCode: meta.referralCode ? String(meta.referralCode) : undefined,
            photographerStudioName: meta.photographerStudioName
              ? String(meta.photographerStudioName)
              : undefined
          },
          loginData.session.access_token
        );
        if (profRes.ok && profRes.user) {
          me = { ok: true, user: profRes.user };
        }
      }

      if (!me.ok || !me.user) {
        setErrorMsg(me.error || 'Profilo utente non trovato nel database.');
        return;
      }

      setCurrentUser(me.user);
      onLoginSuccess(me.user);
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  // Strictly available ONLY when DEV + VITE_ENABLE_DEMO_LOGIN === 'true'
  const handleDevDemoLogin = (demoUser: UserAccount) => {
    if (!showDevDemoTools) return;
    const found = loginUser(demoUser.email);
    const active = found || demoUser;
    setCurrentUser(active);
    onLoginSuccess(active);
    onClose();
  };

  const allStoredUsers = showDevDemoTools ? getStoredUsers() : [];

  return (
    <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl max-w-lg w-full border border-[#dfd6cb] shadow-2xl overflow-hidden my-8">
        {/* Brand Header */}
        <div className="bg-[#faf8f5] p-5 border-b border-[#dfd6cb] text-center space-y-1">
          <BrandLogo size="md" showSubtitle={false} />
          <p className="text-[11px] text-[#78675a] max-w-xs mx-auto pt-1">
            Accesso riservato all'atelier artigianale di legatoria e album d'autore.
          </p>
        </div>

        {/* Role Selector Tabs (hidden during password recovery) */}
        {view !== 'recovery' && (
          <div className="grid grid-cols-3 border-b border-[#dfd6cb] bg-[#fbf9f6] text-xs font-semibold">
            <button
              type="button"
              onClick={() => {
                setSelectedRole('private_client');
                if (view === 'bootstrap_admin') setView('login');
                setErrorMsg('');
                setSuccessMsg('');
              }}
              className={`py-3 px-2 flex flex-col items-center gap-1 transition-colors cursor-pointer border-b-2 ${
                selectedRole === 'private_client'
                  ? 'border-[#b88a56] bg-white text-[#2b231e]'
                  : 'border-transparent text-[#78675a] hover:text-[#2b231e]'
              }`}
            >
              <User className="w-4 h-4 text-[#b88a56]" />
              <span>Cliente Privato</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setSelectedRole('photographer');
                if (view === 'bootstrap_admin') setView('login');
                setErrorMsg('');
                setSuccessMsg('');
              }}
              className={`py-3 px-2 flex flex-col items-center gap-1 transition-colors cursor-pointer border-b-2 ${
                selectedRole === 'photographer'
                  ? 'border-[#b88a56] bg-white text-[#2b231e]'
                  : 'border-transparent text-[#78675a] hover:text-[#2b231e]'
              }`}
            >
              <Camera className="w-4 h-4 text-[#b88a56]" />
              <span>Studio Fotografo</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setSelectedRole('admin');
                if (view === 'register') setView('login');
                setErrorMsg('');
                setSuccessMsg('');
              }}
              className={`py-3 px-2 flex flex-col items-center gap-1 transition-colors cursor-pointer border-b-2 ${
                selectedRole === 'admin'
                  ? 'border-[#b88a56] bg-white text-[#2b231e]'
                  : 'border-transparent text-[#78675a] hover:text-[#2b231e]'
              }`}
            >
              <ShieldCheck className="w-4 h-4 text-[#b88a56]" />
              <span>Admin Bottega</span>
            </button>
          </div>
        )}

        {/* Modal Body */}
        <div className="p-6 space-y-5">
          {!supabaseReady && (
            <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <div className="space-y-0.5 text-[11px] leading-relaxed">
                <strong>Configurazione Supabase in attesa</strong>
                <p>
                  Imposta <code className="font-mono">VITE_SUPABASE_URL</code> e{' '}
                  <code className="font-mono">VITE_SUPABASE_ANON_KEY</code> nelle variabili d’ambiente per abilitare l’accesso reale con email e password.
                </p>
              </div>
            </div>
          )}

          {/* Notice: No public prices, approval required */}
          {view === 'register' && selectedRole !== 'admin' && (
            <div className="p-3 bg-[#fbf6ee] rounded-xl border border-[#e8dac9] text-xs space-y-1">
              <div className="font-semibold text-[#8c5a2b] flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5" />
                <span>Prezzi non pubblici · Approvazione da Bottega Liber</span>
              </div>
              <p className="text-[11px] text-[#78675a] leading-relaxed">
                Dopo l'invio della richiesta, Bottega Liber esaminerà il tuo profilo per assegnare il listino prezzi su misura e le condizioni commerciali dedicate.
              </p>
            </div>
          )}

          {view === 'forgot_password' && (
            <div className="p-3 bg-[#fbf9f6] rounded-xl border border-[#e8dfd5] text-xs space-y-1">
              <div className="font-semibold text-[#2b231e] flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5 text-[#b88a56]" />
                <span>Reimposta la tua password</span>
              </div>
              <p className="text-[11px] text-[#78675a]">
                Inserisci l'indirizzo email del tuo account per ricevere il link sicuro di ripristino password.
              </p>
            </div>
          )}

          {view === 'recovery' && (
            <div className="p-3 bg-[#fbf6ee] rounded-xl border border-[#e8dac9] text-xs space-y-1">
              <div className="font-semibold text-[#8c5a2b] flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5" />
                <span>Imposta Nuova Password</span>
              </div>
              <p className="text-[11px] text-[#78675a]">
                Scegli una nuova password personale di almeno 8 caratteri per il tuo account Bottega Liber.
              </p>
            </div>
          )}

          {view === 'bootstrap_admin' && (
            <div className="p-3 bg-[#fbf6ee] rounded-xl border border-[#e8dac9] text-xs space-y-1">
              <div className="font-semibold text-[#8c5a2b] flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Attivazione Sicura Primo Amministratore</span>
              </div>
              <p className="text-[11px] text-[#78675a]">
                Procedura valida una sola volta: inserisci il codice segreto configurato in{' '}
                <code className="font-mono">ADMIN_BOOTSTRAP_SECRET</code> sul server.
              </p>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4 text-xs">
            {(view === 'register' || view === 'bootstrap_admin') && (
              <div>
                <label className="block text-xs font-semibold text-[#2b231e] mb-1">
                  {selectedRole === 'photographer'
                    ? 'Nome del Titolare / Referente *'
                    : view === 'bootstrap_admin'
                    ? 'Nome Amministratore *'
                    : 'Nome e Cognome *'}
                </label>
                <input
                  type="text"
                  required
                  placeholder={selectedRole === 'photographer' ? 'Es. Matteo Marini' : 'Es. Giulia Moretti'}
                  value={name}
                  onChange={e => setName(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-[#d8cec4] rounded-lg text-xs text-[#2b231e] focus:outline-none focus:border-[#b88a56]"
                />
              </div>
            )}

            {view === 'register' && selectedRole === 'photographer' && (
              <div>
                <label className="block text-xs font-semibold text-[#2b231e] mb-1">
                  Nome dello Studio Fotografico *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Es. Studio Luce & Ombre Fotografia"
                  value={studioName}
                  onChange={e => setStudioName(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-[#d8cec4] rounded-lg text-xs text-[#2b231e] focus:outline-none focus:border-[#b88a56]"
                />
              </div>
            )}

            {view !== 'recovery' && (
              <div>
                <label className="block text-xs font-semibold text-[#2b231e] mb-1">
                  Indirizzo Email *
                </label>
                <input
                  type="email"
                  required
                  autoComplete="email"
                  placeholder={selectedRole === 'admin' ? 'admin@bottegaliber.it' : 'tuaemail@esempio.com'}
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-[#d8cec4] rounded-lg text-xs text-[#2b231e] focus:outline-none focus:border-[#b88a56]"
                />
              </div>
            )}

            {(view === 'login' || view === 'register' || view === 'recovery' || view === 'bootstrap_admin') && (
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-[#2b231e]">
                    {view === 'recovery' ? 'Nuova Password *' : 'Password *'}
                  </label>
                  {view === 'login' && (
                    <button
                      type="button"
                      onClick={() => {
                        setView('forgot_password');
                        setErrorMsg('');
                        setSuccessMsg('');
                      }}
                      className="text-[11px] text-[#8c5a2b] hover:text-[#2b231e] underline cursor-pointer"
                    >
                      Password dimenticata?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={view === 'bootstrap_admin' ? 10 : view === 'login' ? 1 : 8}
                    autoComplete={view === 'login' ? 'current-password' : 'new-password'}
                    placeholder={
                      view === 'bootstrap_admin'
                        ? 'Minimo 10 caratteri sicuri'
                        : view === 'login'
                        ? 'Inserisci la tua password'
                        : 'Minimo 8 caratteri'
                    }
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    className="w-full px-3 py-2 pr-9 bg-white border border-[#d8cec4] rounded-lg text-xs text-[#2b231e] focus:outline-none focus:border-[#b88a56]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(v => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#8c7b6d] hover:text-[#2b231e] cursor-pointer"
                    tabIndex={-1}
                  >
                    {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
            )}

            {view === 'recovery' && (
              <div>
                <label className="block text-xs font-semibold text-[#2b231e] mb-1">
                  Conferma Nuova Password *
                </label>
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  autoComplete="new-password"
                  placeholder="Ripeti la nuova password"
                  value={confirmPassword}
                  onChange={e => setConfirmPassword(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-[#d8cec4] rounded-lg text-xs text-[#2b231e] focus:outline-none focus:border-[#b88a56]"
                />
              </div>
            )}

            {view === 'bootstrap_admin' && (
              <div>
                <label className="block text-xs font-semibold text-[#2b231e] mb-1">
                  Codice Segreto Bootstrap Server *
                </label>
                <input
                  type="password"
                  required
                  placeholder="Valore di ADMIN_BOOTSTRAP_SECRET"
                  value={bootstrapSecret}
                  onChange={e => setBootstrapSecret(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-[#d8cec4] rounded-lg font-mono text-xs text-[#2b231e] focus:outline-none focus:border-[#b88a56]"
                />
              </div>
            )}

            {view === 'register' && (
              <div>
                <label className="block text-xs font-semibold text-[#2b231e] mb-1">
                  Recapito Telefonico / WhatsApp
                </label>
                <input
                  type="tel"
                  placeholder="+39 340 1234567"
                  value={phone}
                  onChange={e => setPhone(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-[#d8cec4] rounded-lg text-xs text-[#2b231e] focus:outline-none focus:border-[#b88a56]"
                />
              </div>
            )}

            {view === 'register' && selectedRole === 'private_client' && (
              <div>
                <label className="block text-xs font-semibold text-[#2b231e] mb-1">
                  Codice Fotografo Referente (Opzionale)
                </label>
                <input
                  type="text"
                  placeholder="Es. LUCE26, ROSSI26..."
                  value={referralCode}
                  onChange={e => setReferralCode(e.target.value.toUpperCase())}
                  className="w-full px-3 py-2 bg-white border border-[#d8cec4] rounded-lg font-mono uppercase text-xs text-[#2b231e] focus:outline-none focus:border-[#b88a56]"
                />
                <span className="text-[10px] text-[#8c7b6d] mt-0.5 block">
                  Se inserito, Bottega Liber collegherà il tuo profilo al fotografo partner.
                </span>
              </div>
            )}

            {errorMsg && (
              <div className="p-2.5 bg-rose-50 border border-rose-200 text-rose-700 rounded-lg text-xs font-medium">
                {errorMsg}
              </div>
            )}

            {successMsg && (
              <div className="p-2.5 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg text-xs font-medium flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>{successMsg}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full py-2.5 bg-[#2b231e] hover:bg-[#42362f] disabled:opacity-60 text-white rounded-lg text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors shadow-xs"
            >
              <span>
                {isSubmitting
                  ? 'Verifica in corso...'
                  : view === 'register'
                  ? 'Invia Richiesta di Registrazione'
                  : view === 'forgot_password'
                  ? 'Invia Link di Ripristino'
                  : view === 'recovery'
                  ? 'Salva Nuova Password'
                  : view === 'bootstrap_admin'
                  ? 'Attiva Primo Account Admin'
                  : "Accedi all'Area Riservata"}
              </span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </form>

          {/* Navigation links between login / register / forgot_password / bootstrap */}
          <div className="text-center pt-1 border-t border-[#eee7de] space-y-1.5">
            {view === 'forgot_password' && (
              <button
                type="button"
                onClick={() => {
                  setView('login');
                  setErrorMsg('');
                  setSuccessMsg('');
                }}
                className="text-xs text-[#8c5a2b] hover:text-[#2b231e] font-semibold underline cursor-pointer block mx-auto"
              >
                Torna al login con email e password
              </button>
            )}

            {selectedRole !== 'admin' && view !== 'forgot_password' && view !== 'recovery' && (
              view === 'register' ? (
                <button
                  type="button"
                  onClick={() => {
                    setView('login');
                    setErrorMsg('');
                    setSuccessMsg('');
                  }}
                  className="text-xs text-[#8c5a2b] hover:text-[#2b231e] font-semibold underline cursor-pointer"
                >
                  Hai già un account registrato? Accedi qui
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setView('register');
                    setErrorMsg('');
                    setSuccessMsg('');
                  }}
                  className="text-xs text-[#8c5a2b] hover:text-[#2b231e] font-semibold underline cursor-pointer"
                >
                  Non hai ancora un account? Richiedi l'accesso qui
                </button>
              )
            )}

            {selectedRole === 'admin' && bootstrapStatus?.needsBootstrap && view !== 'bootstrap_admin' && (
              <button
                type="button"
                onClick={() => {
                  setView('bootstrap_admin');
                  setErrorMsg('');
                  setSuccessMsg('');
                }}
                className="text-xs text-[#8c5a2b] hover:text-[#2b231e] font-semibold underline cursor-pointer"
              >
                Prima installazione? Attiva il primo account Admin
              </button>
            )}

            {selectedRole === 'admin' && view === 'bootstrap_admin' && (
              <button
                type="button"
                onClick={() => {
                  setView('login');
                  setErrorMsg('');
                  setSuccessMsg('');
                }}
                className="text-xs text-[#8c5a2b] hover:text-[#2b231e] font-semibold underline cursor-pointer"
              >
                Torna al login Admin
              </button>
            )}
          </div>

          {/* Fast Demo Testing Switcher - STRICTLY DEV-ONLY via VITE_ENABLE_DEMO_LOGIN=true */}
          {showDevDemoTools && (
            <div className="bg-[#fbf9f6] rounded-xl border border-[#e8dfd5] p-3.5 space-y-2">
              <div className="flex items-center justify-between text-[11px] font-semibold text-[#8c7b6d] border-b border-[#eee7de] pb-1">
                <span>Profili Demo Solo Sviluppo (VITE_ENABLE_DEMO_LOGIN)</span>
                <span className="text-[10px] text-amber-700 font-normal">Modalità dev locale</span>
              </div>

              <div className="grid grid-cols-1 gap-1.5 text-xs">
                <button
                  type="button"
                  onClick={() => handleDevDemoLogin(allStoredUsers.find(u => u.role === 'admin') || INITIAL_USERS[0])}
                  className="w-full px-2.5 py-1.5 bg-white hover:bg-[#f0e8df] border border-[#d8cec4] rounded flex items-center justify-between text-left cursor-pointer transition-colors"
                >
                  <div>
                    <strong className="text-[#2b231e] block text-[11px]">Admin Bottega Liber (Dev)</strong>
                    <span className="text-[10px] text-[#78675a]">Centro di controllo completo · Approvazioni & Prezzi</span>
                  </div>
                  <span className="text-[10px] bg-[#2b231e] text-white px-2 py-0.5 rounded font-mono">Admin</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    handleDevDemoLogin(
                      allStoredUsers.find(u => u.role === 'production_operator') ||
                        INITIAL_USERS.find(u => u.role === 'production_operator') ||
                        INITIAL_USERS[1]
                    )
                  }
                  className="w-full px-2.5 py-1.5 bg-white hover:bg-[#f0e8df] border border-[#d8cec4] rounded flex items-center justify-between text-left cursor-pointer transition-colors"
                >
                  <div>
                    <strong className="text-[#2b231e] block text-[11px]">Operatore Produzione (Dev)</strong>
                    <span className="text-[10px] text-[#78675a]">Coda lavorazione & schede A4 (zero prezzi)</span>
                  </div>
                  <span className="text-[10px] bg-indigo-100 text-indigo-900 border border-indigo-300 px-2 py-0.5 rounded font-semibold">Produzione</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleDevDemoLogin(allStoredUsers.find(u => u.id === 'user-photo-1') || INITIAL_USERS[1])}
                  className="w-full px-2.5 py-1.5 bg-white hover:bg-[#f0e8df] border border-[#d8cec4] rounded flex items-center justify-between text-left cursor-pointer transition-colors"
                >
                  <div>
                    <strong className="text-[#2b231e] block text-[11px]">Fotografo Approvato (Dev)</strong>
                    <span className="text-[10px] text-[#78675a]">Dashboard B2B · Listino -25% · Referral LUCE26</span>
                  </div>
                  <span className="text-[10px] bg-emerald-100 text-emerald-800 border border-emerald-300 px-2 py-0.5 rounded font-semibold">Fotografo</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleDevDemoLogin(allStoredUsers.find(u => u.id === 'user-client-1') || INITIAL_USERS[3])}
                  className="w-full px-2.5 py-1.5 bg-white hover:bg-[#f0e8df] border border-[#d8cec4] rounded flex items-center justify-between text-left cursor-pointer transition-colors"
                >
                  <div>
                    <strong className="text-[#2b231e] block text-[11px]">Cliente Privato Approvato (Dev)</strong>
                    <span className="text-[10px] text-[#78675a]">Configuratore · Listino Assegnato -10%</span>
                  </div>
                  <span className="text-[10px] bg-blue-100 text-blue-800 border border-blue-300 px-2 py-0.5 rounded font-semibold">Cliente</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="bg-[#faf8f5] px-6 py-3 border-t border-[#dfd6cb] flex justify-between items-center text-xs">
          <span className="text-[11px] text-[#8c7b6d]">Bottega Liber Artigianale</span>
          <button
            type="button"
            onClick={onClose}
            className="text-xs text-[#78675a] hover:text-[#2b231e] underline cursor-pointer"
          >
            Chiudi
          </button>
        </div>
      </div>
    </div>
  );
};
