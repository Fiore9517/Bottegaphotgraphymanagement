/**
 * IndexedDB store for resumable chunked upload checkpoints.
 * Never uses localStorage (5 MB cap) and NEVER stores full File/Blob contents—only
 * lightweight metadata (uploadId, file fingerprint, expectedBytes, chunkSize).
 */

export interface UploadResumeCheckpoint {
  fingerprint: string;
  uploadId: string;
  fileName: string;
  expectedBytes: number;
  chunkSize: number;
  updatedAt: number;
}

const DB_NAME = 'bottega_liber_uploads_v1';
const STORE_NAME = 'upload_checkpoints';
const DB_VERSION = 1;
const CHECKPOINT_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

export function buildUploadFingerprint(
  file: File,
  scope: 'album' | 'photo_group',
  groupId?: string
): string {
  return `${scope}:${groupId || 'album'}:${file.name}:${file.size}:${file.lastModified}`;
}

function openResumeDb(): Promise<IDBDatabase | null> {
  return new Promise(resolve => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      resolve(null);
      return;
    }
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'fingerprint' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function getUploadCheckpoint(
  fingerprint: string
): Promise<UploadResumeCheckpoint | null> {
  const db = await openResumeDb();
  if (!db) return null;
  return new Promise(resolve => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(fingerprint);
      req.onsuccess = () => {
        const row = req.result as UploadResumeCheckpoint | undefined;
        if (!row) {
          resolve(null);
          return;
        }
        if (Date.now() - row.updatedAt > CHECKPOINT_TTL_MS) {
          void deleteUploadCheckpoint(fingerprint);
          resolve(null);
          return;
        }
        resolve(row);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveUploadCheckpoint(checkpoint: UploadResumeCheckpoint): Promise<void> {
  const db = await openResumeDb();
  if (!db) return;
  return new Promise(resolve => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(checkpoint);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function deleteUploadCheckpoint(fingerprint: string): Promise<void> {
  const db = await openResumeDb();
  if (!db) return;
  return new Promise(resolve => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.delete(fingerprint);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function deleteUploadCheckpointByUploadId(uploadId: string): Promise<void> {
  const db = await openResumeDb();
  if (!db) return;
  return new Promise(resolve => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const cursorReq = store.openCursor();
      cursorReq.onsuccess = () => {
        const cursor = cursorReq.result;
        if (!cursor) return;
        const val = cursor.value as UploadResumeCheckpoint;
        if (val?.uploadId === uploadId) {
          cursor.delete();
        }
        cursor.continue();
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}
