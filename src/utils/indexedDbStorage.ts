/**
 * indexedDbStorage.ts
 * Camada de persistência offline em IndexedDB para complementar o localStorage (~5 MB),
 * permitindo recuperação automática caso o localStorage seja limpo ou atinja o limite de cota,
 * além de registrar a data do último backup manual exportado pelo usuário.
 */

import { diskSetItem, getAuthoritativeItem, setMemoryItem } from './diskStorage';
import { decodeVaultValue, encodeVaultValue } from './vault';

const DB_NAME = 'bibicar_os_db';
const DB_VERSION = 1;
const STORE_NAME = 'app_data';

export const BACKUP_TIMESTAMP_KEY = 'bibicar_last_backup_at';

export interface IdbOperationResult {
  success: boolean;
  isQuotaError?: boolean;
  error?: unknown;
}

function hasIndexedDB(): boolean {
  return typeof indexedDB !== 'undefined';
}

function isIdbQuotaError(err: unknown): boolean {
  if (!err) return false;
  if (typeof DOMException !== 'undefined' && err instanceof DOMException) {
    return (
      err.code === 22 ||
      err.code === 1014 ||
      err.name === 'QuotaExceededError' ||
      err.name === 'NS_ERROR_DOM_QUOTA_REACHED'
    );
  }
  const errorObj = err as { name?: string; message?: string; code?: string | number };
  return (
    errorObj.code === 'ENOSPC' ||
    errorObj.name === 'QuotaExceededError' ||
    errorObj.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    (typeof errorObj.message === 'string' && errorObj.message.toLowerCase().includes('quota'))
  );
}

async function openDatabaseDetailed(): Promise<{ db: IDBDatabase | null; error?: unknown }> {
  if (!hasIndexedDB()) {
    return { db: null, error: new Error('IndexedDB indisponível neste ambiente.') };
  }

  return new Promise((resolve) => {
    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };

      request.onsuccess = () => resolve({ db: request.result });
      request.onerror = () => {
        console.warn('[Bibicar IndexedDB] Não foi possível abrir o banco offline:', request.error);
        resolve({
          db: null,
          error: request.error || new Error('Falha ao abrir banco IndexedDB.'),
        });
      };
    } catch (err) {
      console.warn('[Bibicar IndexedDB] IndexedDB indisponível neste ambiente:', err);
      resolve({ db: null, error: err });
    }
  });
}

export async function idbSetItemDetailed(key: string, plainValue: string): Promise<IdbOperationResult> {
  // Com o cofre ligado, o valor é cifrado antes de tocar o banco. Cofre bloqueado = falha, nunca texto puro.
  let value: string;
  try {
    value = await encodeVaultValue(key, plainValue);
  } catch (err) {
    return { success: false, error: err };
  }

  const { db, error: openError } = await openDatabaseDetailed();
  if (!db) {
    return {
      success: false,
      isQuotaError: isIdbQuotaError(openError),
      error: openError || new Error('IndexedDB indisponível.'),
    };
  }

  return new Promise((resolve) => {
    let settled = false;
    const finish = (result: IdbOperationResult) => {
      if (settled) return;
      settled = true;
      try {
        db.close();
      } catch {
        // ignore close error
      }
      resolve(result);
    };

    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(value, key);

      req.onerror = () => {
        const err = req.error || tx.error || new Error(`Erro ao gravar '${key}' no IndexedDB.`);
        console.warn(`[Bibicar IndexedDB] Erro na requisição de gravação '${key}':`, err);
      };

      tx.oncomplete = () => {
        finish({ success: true });
      };

      tx.onerror = () => {
        const err = tx.error || req.error || new Error(`Erro de transação ao salvar '${key}' no IndexedDB.`);
        console.warn(`[Bibicar IndexedDB] Erro ao salvar '${key}':`, err);
        finish({
          success: false,
          isQuotaError: isIdbQuotaError(err),
          error: err,
        });
      };

      tx.onabort = () => {
        const err = tx.error || req.error || new Error(`Transação abortada ao salvar '${key}' no IndexedDB.`);
        console.warn(`[Bibicar IndexedDB] Transação abortada ao salvar '${key}':`, err);
        finish({
          success: false,
          isQuotaError: isIdbQuotaError(err),
          error: err,
        });
      };
    } catch (err) {
      console.warn(`[Bibicar IndexedDB] Falha na transação de gravação '${key}':`, err);
      finish({
        success: false,
        isQuotaError: isIdbQuotaError(err),
        error: err,
      });
    }
  });
}

export async function idbSetItem(key: string, value: string): Promise<boolean> {
  const res = await idbSetItemDetailed(key, value);
  return res.success;
}

export async function idbGetItem(key: string): Promise<string | null> {
  const { db } = await openDatabaseDetailed();
  if (!db) return null;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(key);

      req.onsuccess = () => {
        db.close();
        const raw = typeof req.result === 'string' ? req.result : null;
        if (raw === null) {
          resolve(null);
        } else {
          decodeVaultValue(key, raw).then(resolve);
        }
      };
      req.onerror = () => {
        console.warn(`[Bibicar IndexedDB] Erro ao ler '${key}':`, req.error);
        db.close();
        resolve(null);
      };
    } catch (err) {
      console.warn(`[Bibicar IndexedDB] Falha na leitura de '${key}':`, err);
      db.close();
      resolve(null);
    }
  });
}

export async function idbRemoveItemDetailed(key: string): Promise<IdbOperationResult> {
  const { db, error: openError } = await openDatabaseDetailed();
  if (!db) {
    return {
      success: false,
      error: openError || new Error('IndexedDB indisponível.'),
    };
  }

  return new Promise((resolve) => {
    let settled = false;
    const finish = (result: IdbOperationResult) => {
      if (settled) return;
      settled = true;
      try {
        db.close();
      } catch {
        // ignore
      }
      resolve(result);
    };

    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.delete(key);

      tx.oncomplete = () => finish({ success: true });
      tx.onerror = () => {
        const err = tx.error || new Error(`Erro ao remover '${key}' do IndexedDB.`);
        finish({ success: false, error: err });
      };
      tx.onabort = () => {
        const err = tx.error || new Error(`Remoção de '${key}' abortada no IndexedDB.`);
        finish({ success: false, error: err });
      };
    } catch (err) {
      finish({ success: false, error: err });
    }
  });
}

export async function idbRemoveItem(key: string): Promise<boolean> {
  const res = await idbRemoveItemDetailed(key);
  return res.success;
}

/** Lê todas as chaves como estão gravadas (cifradas, se o cofre estiver ligado). Uso interno e migração. */
export async function idbGetAllKeysRaw(): Promise<Record<string, string>> {
  return readAllRawFromIdb();
}

/** Lê todas as chaves já decifradas. Itens que não podem ser decifrados são ignorados. */
export async function idbGetAllKeys(): Promise<Record<string, string>> {
  const raw = await readAllRawFromIdb();
  const decoded: Record<string, string> = {};
  for (const [key, stored] of Object.entries(raw)) {
    const value = await decodeVaultValue(key, stored);
    if (value !== null) decoded[key] = value;
  }
  return decoded;
}

async function readAllRawFromIdb(): Promise<Record<string, string>> {
  const { db } = await openDatabaseDetailed();
  if (!db) return {};

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const result: Record<string, string> = {};
      const cursorReq = store.openCursor();

      cursorReq.onsuccess = () => {
        const cursor = cursorReq.result;
        if (cursor) {
          if (typeof cursor.key === 'string' && typeof cursor.value === 'string') {
            result[cursor.key] = cursor.value;
          }
          cursor.continue();
        } else {
          db.close();
          resolve(result);
        }
      };

      cursorReq.onerror = () => {
        db.close();
        resolve({});
      };
    } catch {
      db.close();
      resolve({});
    }
  });
}

export async function idbSyncAllFromMap(
  entries: Record<string, string | null>,
  options: { raw?: boolean } = {}
): Promise<boolean> {
  // Cifra antes da transação (a transação do IndexedDB não aguenta await no meio).
  // `raw: true` grava exatamente o que foi recebido (usado ao desativar o cofre).
  let prepared: Record<string, string | null>;
  try {
    prepared = {};
    for (const [k, v] of Object.entries(entries)) {
      prepared[k] = v === null || options.raw ? v : await encodeVaultValue(k, v);
    }
  } catch (err) {
    console.warn('[Bibicar IndexedDB] Falha ao preparar gravação em lote:', err);
    return false;
  }

  const { db } = await openDatabaseDetailed();
  if (!db) return false;

  return new Promise((resolve) => {
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      try {
        db.close();
      } catch {
        // ignore
      }
      resolve(ok);
    };

    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      for (const [k, v] of Object.entries(prepared)) {
        if (v === null) {
          store.delete(k);
        } else {
          store.put(v, k);
        }
      }
      tx.oncomplete = () => finish(true);
      tx.onerror = () => finish(false);
      tx.onabort = () => finish(false);
    } catch {
      finish(false);
    }
  });
}

/**
 * Registra a data/hora em que o usuário exportou um backup manual (.json).
 */
export async function recordBackupExport(isoTimestamp = new Date().toISOString()): Promise<string> {
  setMemoryItem(BACKUP_TIMESTAMP_KEY, isoTimestamp);
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(BACKUP_TIMESTAMP_KEY, isoTimestamp);
    }
  } catch (err) {
    console.warn('[Bibicar Backup] Não foi possível atualizar cache do último backup no localStorage:', err);
  }

  const [idbRes, diskRes] = await Promise.all([
    hasIndexedDB()
      ? idbSetItemDetailed(BACKUP_TIMESTAMP_KEY, isoTimestamp)
      : Promise.resolve<IdbOperationResult>({ success: true }),
    diskSetItem(BACKUP_TIMESTAMP_KEY, isoTimestamp),
  ]);

  if (!idbRes.success) {
    console.warn('[Bibicar Backup] Falha ao gravar data do último backup no IndexedDB:', idbRes.error);
  }
  if (!diskRes.success) {
    console.warn('[Bibicar Backup] Falha ao gravar data do último backup no disco:', diskRes.error);
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('bibicar:backup-updated', { detail: { timestamp: isoTimestamp } }));
  }

  return isoTimestamp;
}

export function getLastBackupDate(): string | null {
  try {
    return getAuthoritativeItem(BACKUP_TIMESTAMP_KEY);
  } catch {
    return null;
  }
}

export function getDaysSinceLastBackup(now = new Date()): number | null {
  const last = getLastBackupDate();
  if (!last) return null;
  const parsed = new Date(last);
  if (isNaN(parsed.getTime())) return null;
  const diffMs = Math.max(0, now.getTime() - parsed.getTime());
  return Math.floor(diffMs / (1000 * 60 * 60 * 24));
}
