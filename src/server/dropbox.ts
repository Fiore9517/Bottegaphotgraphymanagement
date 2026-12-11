import fs from 'fs';
import path from 'path';

export const DROPBOX_CHUNK_BYTES = 4 * 1024 * 1024; // 4 MiB (4,194,304 bytes), always << 150 MiB cap

interface DropboxTokenCache {
  accessToken: string;
  expiresAtMs: number;
}

let cachedToken: DropboxTokenCache | null = null;

function getDropboxEnv() {
  const appKey = (process.env.DROPBOX_APP_KEY || '').trim();
  const appSecret = (process.env.DROPBOX_APP_SECRET || '').trim();
  const refreshToken = (process.env.DROPBOX_REFRESH_TOKEN || '').trim();
  const staticAccessToken = (process.env.DROPBOX_ACCESS_TOKEN || '').trim();
  const rootFolder = (process.env.DROPBOX_ROOT_FOLDER || '/BottegaLiber').trim().replace(/\/+$/, '') || '/BottegaLiber';
  return { appKey, appSecret, refreshToken, staticAccessToken, rootFolder };
}

export function isDropboxConfigured(): boolean {
  const { appKey, appSecret, refreshToken, staticAccessToken } = getDropboxEnv();
  return Boolean((appKey && appSecret && refreshToken) || staticAccessToken);
}

/**
 * Exchanges the long-lived OAuth2 refresh token for a short-lived Dropbox access token
 * using Bottega Liber's dedicated app credentials. Cached in server memory with a 60s margin.
 */
export async function getDropboxAccessToken(): Promise<string | null> {
  const { appKey, appSecret, refreshToken, staticAccessToken } = getDropboxEnv();

  if (appKey && appSecret && refreshToken) {
    const now = Date.now();
    if (cachedToken && cachedToken.expiresAtMs > now + 60_000) {
      return cachedToken.accessToken;
    }

    const body = new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: refreshToken,
      client_id: appKey,
      client_secret: appSecret
    });

    const tokenRes = await fetch('https://api.dropboxapi.com/oauth2/token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      body: body.toString()
    });

    if (!tokenRes.ok) {
      const errTxt = await tokenRes.text().catch(() => '');
      throw new Error(`Dropbox OAuth2 refresh failed (${tokenRes.status}): ${errTxt.slice(0, 180)}`);
    }

    const json = (await tokenRes.json()) as { access_token?: string; expires_in?: number };
    if (!json.access_token) {
      throw new Error('Dropbox OAuth2 token response missing access_token');
    }

    const ttlSec = Math.max(120, Number(json.expires_in || 14400));
    cachedToken = {
      accessToken: json.access_token,
      expiresAtMs: now + ttlSec * 1000
    };
    return cachedToken.accessToken;
  }

  return staticAccessToken || null;
}

function normalizeDropboxDestPath(relativeDestPath: string): string {
  const { rootFolder } = getDropboxEnv();
  const safeSegments = relativeDestPath
    .split('/')
    .map(seg => seg.trim())
    .filter(seg => seg && seg !== '.' && seg !== '..')
    .map(seg => seg.replace(/[\\:*?"<>|]/g, '_'));
  const normalizedRoot = rootFolder.startsWith('/') ? rootFolder : `/${rootFolder}`;
  return `${normalizedRoot}/${safeSegments.join('/')}`;
}

async function createOrGetDropboxSharedLink(accessToken: string, dropboxPath: string): Promise<string | undefined> {
  try {
    const createRes = await fetch('https://api.dropboxapi.com/2/sharing/create_shared_link_with_settings', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        path: dropboxPath,
        settings: { requested_visibility: 'public' }
      })
    });
    if (createRes.ok) {
      const json = (await createRes.json()) as { url?: string };
      return json.url;
    }

    const errText = await createRes.text().catch(() => '');
    if (errText.includes('shared_link_already_exists')) {
      const listRes = await fetch('https://api.dropboxapi.com/2/sharing/list_shared_links', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          path: dropboxPath,
          direct_only: true
        })
      });
      if (listRes.ok) {
        const listJson = (await listRes.json()) as { links?: Array<{ url?: string }> };
        return listJson.links?.[0]?.url;
      }
    }
  } catch {
    // Sharing scope is optional; upload itself already succeeded.
  }
  return undefined;
}

export interface DropboxUploadResult {
  ok: boolean;
  configured: boolean;
  dropboxPath?: string;
  dropboxUrl?: string;
  uploadedBytes?: number;
  error?: string;
}

/**
 * Streams a local temporary file to Dropbox using Upload Sessions in strict 4 MiB chunks
 * (4,194,304 bytes), never loading the entire file into RAM and never exceeding 150 MiB/request.
 */
export async function uploadFileViaDropboxSession(
  localFilePath: string,
  relativeDestPath: string,
  expectedBytes?: number
): Promise<DropboxUploadResult> {
  if (!isDropboxConfigured()) {
    return { ok: false, configured: false, error: 'Credenziali Dropbox non configurate.' };
  }

  let accessToken: string | null = null;
  try {
    accessToken = await getDropboxAccessToken();
  } catch (err: any) {
    return { ok: false, configured: true, error: String(err?.message || err) };
  }
  if (!accessToken) {
    return { ok: false, configured: false, error: 'Token Dropbox non disponibile.' };
  }

  const destPath = normalizeDropboxDestPath(relativeDestPath);
  const stat = await fs.promises.stat(localFilePath);
  const totalBytes = stat.size;
  if (typeof expectedBytes === 'number' && expectedBytes > 0 && totalBytes !== expectedBytes) {
    return {
      ok: false,
      configured: true,
      error: `Dimensione file locale incoerente prima di Dropbox: ${totalBytes} vs ${expectedBytes}.`
    };
  }

  const handle = await fs.promises.open(localFilePath, 'r');
  try {
    let offset = 0;
    let sessionId = '';
    const buf = Buffer.allocUnsafe(DROPBOX_CHUNK_BYTES);

    while (offset < totalBytes || (totalBytes === 0 && !sessionId)) {
      const toRead = Math.min(DROPBOX_CHUNK_BYTES, Math.max(0, totalBytes - offset));
      const { bytesRead } = await handle.read(buf, 0, toRead, offset);
      const chunk = buf.subarray(0, bytesRead);

      if (!sessionId) {
        const startRes = await fetch('https://content.dropboxapi.com/2/files/upload_session/start', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Dropbox-API-Arg': JSON.stringify({ close: false }),
            'Content-Type': 'application/octet-stream'
          },
          body: chunk
        });
        if (!startRes.ok) {
          const txt = await startRes.text().catch(() => '');
          return {
            ok: false,
            configured: true,
            error: `Dropbox upload_session/start HTTP ${startRes.status}: ${txt.slice(0, 180)}`
          };
        }
        const startJson = (await startRes.json()) as { session_id?: string };
        if (!startJson.session_id) {
          return { ok: false, configured: true, error: 'Dropbox session_id mancante.' };
        }
        sessionId = startJson.session_id;
      } else {
        const appendRes = await fetch('https://content.dropboxapi.com/2/files/upload_session/append_v2', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Dropbox-API-Arg': JSON.stringify({
              cursor: { session_id: sessionId, offset },
              close: false
            }),
            'Content-Type': 'application/octet-stream'
          },
          body: chunk
        });
        if (!appendRes.ok) {
          const txt = await appendRes.text().catch(() => '');
          return {
            ok: false,
            configured: true,
            error: `Dropbox upload_session/append_v2 HTTP ${appendRes.status}: ${txt.slice(0, 180)}`
          };
        }
      }

      offset += bytesRead;
      if (bytesRead === 0) break;
    }

    const finishRes = await fetch('https://content.dropboxapi.com/2/files/upload_session/finish', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Dropbox-API-Arg': JSON.stringify({
          cursor: { session_id: sessionId, offset },
          commit: {
            path: destPath,
            mode: 'add',
            autorename: true,
            mute: false
          }
        }),
        'Content-Type': 'application/octet-stream'
      },
      body: Buffer.alloc(0)
    });

    if (!finishRes.ok) {
      const txt = await finishRes.text().catch(() => '');
      return {
        ok: false,
        configured: true,
        error: `Dropbox upload_session/finish HTTP ${finishRes.status}: ${txt.slice(0, 180)}`
      };
    }

    const meta = (await finishRes.json()) as { path_display?: string; size?: number };
    const verifiedPath = meta.path_display || destPath;
    if (typeof meta.size === 'number' && meta.size !== totalBytes) {
      return {
        ok: false,
        configured: true,
        error: `Verifica dimensione Dropbox fallita (${meta.size} vs ${totalBytes}).`
      };
    }

    const sharedUrl = await createOrGetDropboxSharedLink(accessToken, verifiedPath);

    return {
      ok: true,
      configured: true,
      dropboxPath: verifiedPath,
      dropboxUrl: sharedUrl,
      uploadedBytes: meta.size ?? totalBytes
    };
  } catch (err: any) {
    return {
      ok: false,
      configured: true,
      error: String(err?.message || err)
    };
  } finally {
    await handle.close().catch(() => undefined);
  }
}

/**
 * Downloads a file from Dropbox API (/2/files/download) for authorized server-proxied downloads
 * after local temporary staging has been cleaned up.
 */
export async function downloadFromDropbox(dropboxPath: string): Promise<{
  ok: boolean;
  buffer?: Buffer;
  fileName?: string;
  error?: string;
}> {
  if (!isDropboxConfigured()) {
    return { ok: false, error: 'Dropbox non configurato.' };
  }
  try {
    const accessToken = await getDropboxAccessToken();
    if (!accessToken) {
      return { ok: false, error: 'Token Dropbox non disponibile.' };
    }
    const cleanPath = dropboxPath.startsWith('/') ? dropboxPath : `/${dropboxPath}`;
    const res = await fetch('https://content.dropboxapi.com/2/files/download', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Dropbox-API-Arg': JSON.stringify({ path: cleanPath })
      }
    });
    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      return { ok: false, error: `Dropbox download HTTP ${res.status}: ${txt.slice(0, 180)}` };
    }
    const arrayBuf = await res.arrayBuffer();
    return {
      ok: true,
      buffer: Buffer.from(arrayBuf),
      fileName: path.basename(cleanPath)
    };
  } catch (err: any) {
    return { ok: false, error: String(err?.message || err) };
  }
}

export async function deleteDropboxFile(dropboxPath: string): Promise<{ ok: boolean; error?: string }> {
  if (!isDropboxConfigured() || !dropboxPath) {
    return { ok: false, error: 'Dropbox non configurato o percorso mancante.' };
  }
  try {
    const accessToken = await getDropboxAccessToken();
    if (!accessToken) return { ok: false, error: 'Token Dropbox non disponibile.' };
    const cleanPath = dropboxPath.startsWith('/') ? dropboxPath : `/${dropboxPath}`;
    const res = await fetch('https://api.dropboxapi.com/2/files/delete_v2', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ path: cleanPath })
    });
    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      return { ok: false, error: `Dropbox delete HTTP ${res.status}: ${txt.slice(0, 160)}` };
    }
    return { ok: true };
  } catch (err: any) {
    return { ok: false, error: String(err?.message || err) };
  }
}
