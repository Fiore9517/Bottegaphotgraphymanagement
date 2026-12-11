import React, { useEffect, useState } from 'react';
import {
  Settings,
  CheckCircle2,
  CreditCard,
  Percent,
  Mail,
  ShieldCheck,
  Archive,
  RefreshCw,
  Download,
  History,
  Cloud
} from 'lucide-react';
import {
  AdminAuditEntry,
  BackupRecord,
  EmailLogEntry,
  EmailSettingsConfig,
  EmailTemplateKey
} from '../../types';
import {
  downloadAdminBackupZip,
  fetchAdminAuditLogs,
  fetchAdminBackups,
  fetchAdminEmailLogs,
  fetchAdminEmailSettings,
  fetchAdminSystemSettings,
  runAdminExpireUnpaidOrders,
  runAdminManualBackup,
  saveAdminEmailSettings,
  saveAdminSystemSettings
} from '../../lib/apiClient';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const AdminSettingsTab: React.FC = () => {
  const [vatRate, setVatRate] = useState(22);
  const [defaultCommission, setDefaultCommission] = useState(15);
  const [defaultAffiliateDiscount, setDefaultAffiliateDiscount] = useState(10);
  const [stripeEnabled, setStripeEnabled] = useState(true);
  const [bankTransferEnabled, setBankTransferEnabled] = useState(true);
  const [deferredPhotographerEnabled, setDeferredPhotographerEnabled] = useState(true);
  const [unpaidOrderExpiryDays, setUnpaidOrderExpiryDays] = useState(7);
  const [unpaidFilesRetentionPolicy, setUnpaidFilesRetentionPolicy] = useState<
    'archive_then_delete_after_30d' | 'delete_immediately_on_cancel'
  >('archive_then_delete_after_30d');
  const [stripeConfigured, setStripeConfigured] = useState(false);
  const [stripeWebhookConfigured, setStripeWebhookConfigured] = useState(false);
  const [stripeTestMode, setStripeTestMode] = useState(true);
  const [expiryRunNotice, setExpiryRunNotice] = useState<string | null>(null);
  const [isSaved, setIsSaved] = useState(false);

  const [emailSettings, setEmailSettings] = useState<EmailSettingsConfig | null>(null);
  const [dropboxConfigured, setDropboxConfigured] = useState(false);
  const [emailSaving, setEmailSaving] = useState(false);
  const [emailSavedMsg, setEmailSavedMsg] = useState<string | null>(null);

  const [emailLogs, setEmailLogs] = useState<EmailLogEntry[]>([]);
  const [auditLogs, setAuditLogs] = useState<AdminAuditEntry[]>([]);
  const [backups, setBackups] = useState<BackupRecord[]>([]);
  const [runningBackup, setRunningBackup] = useState(false);

  const loadServerAdminData = async () => {
    const [esRes, sysRes, eLogs, aLogs, bList] = await Promise.all([
      fetchAdminEmailSettings(),
      fetchAdminSystemSettings(),
      fetchAdminEmailLogs(),
      fetchAdminAuditLogs(),
      fetchAdminBackups()
    ]);
    if (esRes.emailSettings) setEmailSettings(esRes.emailSettings);
    setDropboxConfigured(esRes.dropboxConfigured);
    if (sysRes?.settings) {
      setVatRate(sysRes.settings.taxRatePercent);
      setDeferredPhotographerEnabled(sysRes.settings.deferredPhotographerEnabled);
      setUnpaidOrderExpiryDays(sysRes.settings.unpaidOrderExpiryDays);
      setUnpaidFilesRetentionPolicy(sysRes.settings.unpaidFilesRetentionPolicy);
    }
    if (sysRes?.integrations) {
      setStripeConfigured(sysRes.integrations.stripeConfigured);
      setStripeWebhookConfigured(sysRes.integrations.stripeWebhookConfigured);
      setStripeTestMode(sysRes.integrations.stripeTestMode);
    }
    setEmailLogs(eLogs);
    setAuditLogs(aLogs);
    setBackups(bList);
  };

  useEffect(() => {
    void loadServerAdminData();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await saveAdminSystemSettings({
      taxRatePercent: vatRate,
      deferredPhotographerEnabled,
      unpaidOrderExpiryDays,
      unpaidFilesRetentionPolicy
    });
    if (res.ok) {
      setIsSaved(true);
      setTimeout(() => setIsSaved(false), 2500);
      void loadServerAdminData();
    }
  };

  const handleRunExpireUnpaid = async () => {
    const res = await runAdminExpireUnpaidOrders();
    if (res.ok) {
      setExpiryRunNotice(
        `Verifica completata: ${res.cancelledCount} ordini online non pagati annullati (scadenza ${res.expiryDays ?? unpaidOrderExpiryDays} giorni).`
      );
      setTimeout(() => setExpiryRunNotice(null), 5000);
      void loadServerAdminData();
    }
  };

  const handleSaveEmailConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!emailSettings) return;
    setEmailSaving(true);
    const saved = await saveAdminEmailSettings(emailSettings);
    setEmailSaving(false);
    if (saved) {
      setEmailSettings(saved);
      setEmailSavedMsg('Impostazioni email e template salvate sul server.');
      setTimeout(() => setEmailSavedMsg(null), 3000);
      void loadServerAdminData();
    }
  };

  const handleCreateManualBackup = async () => {
    setRunningBackup(true);
    try {
      const created = await runAdminManualBackup();
      if (created) {
        setBackups(prev => [created, ...prev]);
      }
    } finally {
      setRunningBackup(false);
    }
  };

  const updateTemplateField = (
    key: EmailTemplateKey,
    patch: Partial<EmailSettingsConfig['templates'][EmailTemplateKey]>
  ) => {
    if (!emailSettings) return;
    setEmailSettings({
      ...emailSettings,
      templates: {
        ...emailSettings.templates,
        [key]: {
          ...emailSettings.templates[key],
          ...patch
        }
      }
    });
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-xl border border-[#dfd6cb] shadow-xs overflow-hidden space-y-6 p-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#e8dfd5] pb-4">
          <div>
            <h2 className="font-serif text-xl font-bold text-[#2b231e] flex items-center gap-2">
              <Settings className="w-5 h-5 text-[#b88a56]" />
              <span>Impostazioni Generali, Email Automatiche, Audit &amp; Backup</span>
            </h2>
            <p className="text-xs text-[#78675a] mt-0.5">
              Parametri fiscali, pagamenti, provider email API, archiviazione Dropbox, registro modifiche e backup ZIP.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span
              className={`px-2.5 py-1 rounded border font-semibold flex items-center gap-1.5 ${
                stripeConfigured && stripeWebhookConfigured
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : 'bg-amber-50 text-amber-800 border-amber-200'
              }`}
            >
              <CreditCard className="w-3.5 h-3.5" />
              <span>
                {stripeConfigured && stripeWebhookConfigured
                  ? `Stripe Attivo (${stripeTestMode ? 'Test' : 'Live'})`
                  : 'Stripe: In attesa chiavi API'}
              </span>
            </span>
            <span
              className={`px-2.5 py-1 rounded border font-semibold flex items-center gap-1.5 ${
                dropboxConfigured
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : 'bg-amber-50 text-amber-800 border-amber-200'
              }`}
            >
              <Cloud className="w-3.5 h-3.5" />
              <span>{dropboxConfigured ? 'Dropbox API Attivo' : 'Dropbox: Staging Locale Server'}</span>
            </span>
          </div>
        </div>

        <form onSubmit={handleSave} className="space-y-6 text-xs">
          {/* Fiscal & Tax */}
          <div className="border border-[#e8dfd5] rounded-xl p-5 bg-[#fbf9f6] space-y-4">
            <h3 className="font-serif text-sm font-bold text-[#2b231e] flex items-center gap-1.5">
              <Percent className="w-4 h-4 text-[#b88a56]" />
              <span>Parametri Fiscali &amp; Referral Standard</span>
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="font-semibold text-[#2b231e] block mb-1">Aliquota IVA (%)</label>
                <input
                  type="number"
                  value={vatRate}
                  onChange={e => setVatRate(parseInt(e.target.value) || 0)}
                  className="w-full bg-white border border-[#d8cec4] rounded px-3 py-1.5 font-mono text-[#2b231e]"
                />
                <span className="text-[10px] text-[#8c7b6d] mt-0.5 block">Standard Italia (22%)</span>
              </div>

              <div>
                <label className="font-semibold text-[#2b231e] block mb-1">Provvigione Fotografo Base (%)</label>
                <input
                  type="number"
                  value={defaultCommission}
                  onChange={e => setDefaultCommission(parseInt(e.target.value) || 0)}
                  className="w-full bg-white border border-[#d8cec4] rounded px-3 py-1.5 font-mono text-[#2b231e]"
                />
                <span className="text-[10px] text-[#8c7b6d] mt-0.5 block">Applicata a nuovi fotografi</span>
              </div>

              <div>
                <label className="font-semibold text-[#2b231e] block mb-1">Sconto Cliente Affiliato (%)</label>
                <input
                  type="number"
                  value={defaultAffiliateDiscount}
                  onChange={e => setDefaultAffiliateDiscount(parseInt(e.target.value) || 0)}
                  className="w-full bg-white border border-[#d8cec4] rounded px-3 py-1.5 font-mono text-[#2b231e]"
                />
                <span className="text-[10px] text-[#8c7b6d] mt-0.5 block">Sconto con codice referral</span>
              </div>
            </div>
          </div>

          {/* Payment Gateways */}
          <div className="border border-[#e8dfd5] rounded-xl p-5 bg-[#fbf9f6] space-y-4">
            <h3 className="font-serif text-sm font-bold text-[#2b231e] flex items-center gap-1.5">
              <CreditCard className="w-4 h-4 text-[#b88a56]" />
              <span>Metodi di Pagamento Abilitati</span>
            </h3>

            <div className="space-y-3">
              <label className="flex items-center gap-3 p-3 bg-white rounded-lg border border-[#dfd6cb] cursor-pointer">
                <input
                  type="checkbox"
                  checked={stripeEnabled}
                  onChange={e => setStripeEnabled(e.target.checked)}
                  className="w-4 h-4 text-[#b88a56] accent-[#b88a56]"
                />
                <div>
                  <span className="font-semibold text-[#2b231e] block">Pagamento Online Carta / Stripe</span>
                  <span className="text-[11px] text-[#78675a]">Abilita carte di credito, debito e pagamenti immediati per clienti privati.</span>
                </div>
              </label>

              <label className="flex items-center gap-3 p-3 bg-white rounded-lg border border-[#dfd6cb] cursor-pointer">
                <input
                  type="checkbox"
                  checked={bankTransferEnabled}
                  onChange={e => setBankTransferEnabled(e.target.checked)}
                  className="w-4 h-4 text-[#b88a56] accent-[#b88a56]"
                />
                <div>
                  <span className="font-semibold text-[#2b231e] block">Bonifico Bancario Anticipato</span>
                  <span className="text-[11px] text-[#78675a]">Invio coordinate IBAN Bottega Liber con conferma d&apos;ordine.</span>
                </div>
              </label>

              <label className="flex items-center gap-3 p-3 bg-white rounded-lg border border-[#dfd6cb] cursor-pointer">
                <input
                  type="checkbox"
                  checked={deferredPhotographerEnabled}
                  onChange={e => setDeferredPhotographerEnabled(e.target.checked)}
                  className="w-4 h-4 text-[#b88a56] accent-[#b88a56]"
                />
                <div>
                  <span className="font-semibold text-[#2b231e] block">Pagamento Differito a 30 Giorni per Fotografi Accreditati</span>
                  <span className="text-[11px] text-[#78675a]">Fatturazione riepilogativa fine mese con saldo dilazionato a 30 giorni.</span>
                </div>
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[#e8dfd5]">
                <div>
                  <label className="font-semibold text-[#2b231e] block mb-1">
                    Scadenza Ordini Online Non Pagati (giorni)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={90}
                    value={unpaidOrderExpiryDays}
                    onChange={e => setUnpaidOrderExpiryDays(Math.max(1, Math.min(90, parseInt(e.target.value, 10) || 7)))}
                    className="w-full bg-white border border-[#d8cec4] rounded px-3 py-1.5 font-mono text-[#2b231e]"
                  />
                  <span className="text-[10px] text-[#8c7b6d] mt-0.5 block">
                    Dopo questo periodo gli ordini Stripe/PayPal non pagati passano ad annullato (bonifico e differito restano confermati manualmente).
                  </span>
                </div>

                <div>
                  <label className="font-semibold text-[#2b231e] block mb-1">
                    Gestione File su Ordini Scaduti
                  </label>
                  <select
                    value={unpaidFilesRetentionPolicy}
                    onChange={e =>
                      setUnpaidFilesRetentionPolicy(
                        e.target.value === 'delete_immediately_on_cancel'
                          ? 'delete_immediately_on_cancel'
                          : 'archive_then_delete_after_30d'
                      )
                    }
                    className="w-full bg-white border border-[#d8cec4] rounded px-3 py-1.5 font-semibold text-[#2b231e]"
                  >
                    <option value="archive_then_delete_after_30d">
                      Rimuovi temp e archivia su Dropbox (pulizia dopo 30 gg)
                    </option>
                    <option value="delete_immediately_on_cancel">
                      Elimina subito file temporanei e su Dropbox all&apos;annullamento
                    </option>
                  </select>
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            <div className="flex items-center gap-3">
              {isSaved && (
                <span className="text-emerald-700 font-semibold flex items-center gap-1.5 text-xs">
                  <CheckCircle2 className="w-4 h-4" /> Impostazioni salvate!
                </span>
              )}
              {expiryRunNotice && (
                <span className="text-[#8c5a2b] font-semibold text-xs">{expiryRunNotice}</span>
              )}
            </div>
            <div className="flex items-center gap-2 ml-auto">
              <button
                type="button"
                onClick={() => void handleRunExpireUnpaid()}
                className="px-4 py-2 bg-[#fbf6ee] hover:bg-[#f0e4d7] text-[#8c5a2b] border border-[#d8cec4] text-xs font-semibold rounded cursor-pointer transition-colors"
              >
                Verifica Scadenze Ordini Ora
              </button>
              <button
                type="submit"
                className="px-5 py-2 bg-[#2b231e] hover:bg-[#42362f] text-[#f7f2ea] text-xs font-semibold rounded cursor-pointer transition-colors"
              >
                Salva Parametri Pagamento
              </button>
            </div>
          </div>
        </form>
      </div>

      {/* Email Provider & Templates */}
      {emailSettings && (
        <form
          onSubmit={handleSaveEmailConfig}
          className="bg-white rounded-xl border border-[#dfd6cb] shadow-xs p-6 space-y-5 text-xs"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#e8dfd5] pb-4">
            <div>
              <h3 className="font-serif text-lg font-bold text-[#2b231e] flex items-center gap-2">
                <Mail className="w-5 h-5 text-[#b88a56]" />
                <span>Email Automatiche (Resend / SendGrid) &amp; Template</span>
              </h3>
              <p className="text-[11px] text-[#78675a] mt-0.5">
                La chiave API rimane esclusivamente lato server (variabile <code>EMAIL_API_KEY</code>). Segnaposti supportati: <code>{'{{orderNumber}}'}</code>, <code>{'{{customerName}}'}</code>, <code>{'{{totalAmount}}'}</code>, <code>{'{{priority}}'}</code>.
              </p>
            </div>
            <span
              className={`px-2.5 py-1 rounded border text-[11px] font-semibold ${
                emailSettings.apiKeyConfigured
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : 'bg-amber-50 text-amber-800 border-amber-200'
              }`}
            >
              {emailSettings.apiKeyConfigured
                ? 'EMAIL_API_KEY configurata su server'
                : 'EMAIL_API_KEY assente (modalità log locale)'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 bg-[#fbf9f6] p-4 rounded-xl border border-[#e8dfd5]">
            <div>
              <label className="font-semibold block mb-1">Provider Invio Email</label>
              <select
                value={emailSettings.provider}
                onChange={e =>
                  setEmailSettings({
                    ...emailSettings,
                    provider: e.target.value as EmailSettingsConfig['provider']
                  })
                }
                className="w-full bg-white border border-[#d8cec4] rounded px-3 py-1.5 font-semibold"
              >
                <option value="resend">Resend API</option>
                <option value="sendgrid">SendGrid API</option>
                <option value="log_only">Solo registro locale (test)</option>
              </select>
            </div>
            <div>
              <label className="font-semibold block mb-1">Nome Mittente</label>
              <input
                type="text"
                value={emailSettings.fromName}
                onChange={e => setEmailSettings({ ...emailSettings, fromName: e.target.value })}
                className="w-full bg-white border border-[#d8cec4] rounded px-3 py-1.5"
              />
            </div>
            <div>
              <label className="font-semibold block mb-1">Email Mittente</label>
              <input
                type="email"
                value={emailSettings.fromEmail}
                onChange={e => setEmailSettings({ ...emailSettings, fromEmail: e.target.value })}
                className="w-full bg-white border border-[#d8cec4] rounded px-3 py-1.5"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {(['order_confirmation', 'draft_ready', 'order_shipped'] as EmailTemplateKey[]).map(key => {
              const tpl = emailSettings.templates[key];
              return (
                <div key={key} className="bg-[#fbf9f6] rounded-xl border border-[#e8dfd5] p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[#2b231e]">{tpl.label}</span>
                    <label className="flex items-center gap-1.5 cursor-pointer text-[11px]">
                      <input
                        type="checkbox"
                        checked={tpl.enabled}
                        onChange={e => updateTemplateField(key, { enabled: e.target.checked })}
                        className="accent-[#b88a56]"
                      />
                      <span>Attivo</span>
                    </label>
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold uppercase text-[#8c7b6d] mb-0.5">Oggetto</label>
                    <input
                      type="text"
                      value={tpl.subject}
                      onChange={e => updateTemplateField(key, { subject: e.target.value })}
                      className="w-full bg-white border border-[#d8cec4] rounded px-2.5 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold uppercase text-[#8c7b6d] mb-0.5">Testo Messaggio</label>
                    <textarea
                      rows={4}
                      value={tpl.body}
                      onChange={e => updateTemplateField(key, { body: e.target.value })}
                      className="w-full bg-white border border-[#d8cec4] rounded px-2.5 py-1.5"
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-between">
            {emailSavedMsg && (
              <span className="text-emerald-700 font-semibold flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" />
                <span>{emailSavedMsg}</span>
              </span>
            )}
            <button
              type="submit"
              disabled={emailSaving}
              className="ml-auto px-5 py-2 bg-[#b88a56] hover:bg-[#a67a47] text-white font-semibold rounded cursor-pointer disabled:opacity-50"
            >
              {emailSaving ? 'Salvataggio...' : 'Salva Configurazione Email'}
            </button>
          </div>
        </form>
      )}

      {/* Backup Giornaliero & Export ZIP Manuale */}
      <div className="bg-white rounded-xl border border-[#dfd6cb] shadow-xs p-6 space-y-4 text-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#e8dfd5] pb-4">
          <div>
            <h3 className="font-serif text-lg font-bold text-[#2b231e] flex items-center gap-2">
              <Archive className="w-5 h-5 text-[#b88a56]" />
              <span>Backup Giornaliero Locale &amp; Export ZIP Manuale</span>
            </h3>
            <p className="text-[11px] text-[#78675a] mt-0.5">
              Il sistema esegue automaticamente un backup locale ogni 24 ore (ordini, catalogo, listini, utenti e file caricati). Puoi generare e scaricare un archivio ZIP completo in qualsiasi momento.
            </p>
          </div>
          <button
            type="button"
            disabled={runningBackup}
            onClick={() => void handleCreateManualBackup()}
            className="px-4 py-2 bg-[#2b231e] hover:bg-[#42362f] text-white rounded font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
          >
            <Archive className="w-4 h-4 text-[#d8b082]" />
            <span>{runningBackup ? 'Generazione ZIP...' : 'Crea Backup ZIP Ora'}</span>
          </button>
        </div>

        <div className="overflow-x-auto border border-[#e8dfd5] rounded-xl">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#f7f2ea] text-[#78675a] uppercase font-semibold">
              <tr>
                <th className="py-2 px-3">Archivio</th>
                <th className="py-2 px-3">Tipo</th>
                <th className="py-2 px-3">Data</th>
                <th className="py-2 px-3">Contenuto</th>
                <th className="py-2 px-3">Dimensione</th>
                <th className="py-2 px-3 text-right">Download</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#eee7de]">
              {backups.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-[#8c7b6d]">
                    Nessun backup generato finora.
                  </td>
                </tr>
              ) : (
                backups.map(b => (
                  <tr key={b.id} className="hover:bg-[#faf8f5]">
                    <td className="py-2.5 px-3 font-mono font-semibold text-[#2b231e]">{b.fileName}</td>
                    <td className="py-2.5 px-3">
                      <span className="px-2 py-0.5 rounded bg-[#f5efe7] border border-[#e2d8cb] text-[10px] font-semibold">
                        {b.kind === 'daily_auto' ? 'Automatico Giornaliero' : 'Manuale ZIP'}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-[#78675a]">
                      {new Date(b.createdAt).toLocaleString('it-IT')}
                    </td>
                    <td className="py-2.5 px-3 text-[#2b231e]">
                      {b.ordersCount} ordini · {b.filesCount} file
                    </td>
                    <td className="py-2.5 px-3 font-mono">{formatBytes(b.sizeBytes)}</td>
                    <td className="py-2.5 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => void downloadAdminBackupZip(b.id, b.fileName)}
                        className="px-2.5 py-1 bg-[#fbf6ee] hover:bg-[#f0e4d7] border border-[#d8cec4] text-[#8c5a2b] rounded font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Scarica ZIP</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Email Logs & Immutable Admin Audit Log */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
        <div className="bg-white rounded-xl border border-[#dfd6cb] shadow-xs p-5 space-y-3">
          <div className="flex items-center justify-between border-b border-[#e8dfd5] pb-3">
            <h3 className="font-serif text-base font-bold text-[#2b231e] flex items-center gap-2">
              <Mail className="w-4 h-4 text-[#b88a56]" />
              <span>Registro Email Inviate ({emailLogs.length})</span>
            </h3>
            <button
              type="button"
              onClick={() => void loadServerAdminData()}
              className="px-2 py-1 border border-[#d8cec4] rounded text-[11px] flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" /> Aggiorna
            </button>
          </div>
          <div className="max-h-72 overflow-y-auto divide-y divide-[#eee7de]">
            {emailLogs.length === 0 ? (
              <div className="py-6 text-center text-[#8c7b6d]">Nessuna email registrata.</div>
            ) : (
              emailLogs.map(log => (
                <div key={log.id} className="py-2.5 space-y-0.5">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[#2b231e]">{log.subject}</span>
                    <span
                      className={`text-[10px] px-1.5 py-0.5 rounded font-semibold ${
                        log.status === 'sent'
                          ? 'bg-emerald-50 text-emerald-800'
                          : log.status === 'error'
                          ? 'bg-rose-50 text-rose-800'
                          : 'bg-amber-50 text-amber-800'
                      }`}
                    >
                      {log.status}
                    </span>
                  </div>
                  <div className="text-[11px] text-[#78675a]">
                    A: <strong>{log.to}</strong> · {log.provider} {log.hasPdfAttachment ? '· Allegato PDF A4' : ''}
                  </div>
                  <div className="text-[10px] text-[#8c7b6d]">
                    {new Date(log.timestamp).toLocaleString('it-IT')} {log.detail ? `· ${log.detail}` : ''}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-[#dfd6cb] shadow-xs p-5 space-y-3">
          <div className="flex items-center justify-between border-b border-[#e8dfd5] pb-3">
            <h3 className="font-serif text-base font-bold text-[#2b231e] flex items-center gap-2">
              <History className="w-4 h-4 text-[#b88a56]" />
              <span>Registro Modifiche Admin Immutabile ({auditLogs.length})</span>
            </h3>
            <span className="text-[10px] px-2 py-0.5 bg-stone-100 rounded border border-stone-200 flex items-center gap-1">
              <ShieldCheck className="w-3 h-3" /> Solo Admin
            </span>
          </div>
          <div className="max-h-72 overflow-y-auto divide-y divide-[#eee7de]">
            {auditLogs.length === 0 ? (
              <div className="py-6 text-center text-[#8c7b6d]">Nessuna modifica registrata.</div>
            ) : (
              auditLogs.map(entry => (
                <div key={entry.id} className="py-2.5 space-y-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#2b231e]">{entry.summary}</span>
                    <span className="text-[10px] font-mono text-[#8c7b6d] shrink-0">{entry.entityType}</span>
                  </div>
                  <div className="text-[11px] text-[#78675a]">
                    Operatore: <strong>{entry.actorName}</strong> ({entry.actorEmail})
                  </div>
                  <div className="text-[10px] text-[#8c7b6d]">
                    {new Date(entry.timestamp).toLocaleString('it-IT')}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
