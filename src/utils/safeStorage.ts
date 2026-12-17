/**
 * safeStorage.ts
 * Persistência assíncrona resiliente e medição de armazenamento baseada no espaço real do HD/SSD
 * (Electron Disk + IndexedDB), sem o limite artificial de 5 MB do localStorage.
 * Aguarda a conclusão real das gravações em disco/IndexedDB antes de reportar sucesso.
 */

import {
  diskGetAll,
  diskGetInfo,
  diskRemoveItem,
  diskSetItem,
  getAllMemoryEntries,
  getAuthoritativeItem,
  isDesktopApp,
  removeMemoryItem,
  setMemoryItem,
} from './diskStorage';
import { writeLocalCache } from './vault';
import {
  idbGetAllKeys,
  idbRemoveItemDetailed,
  idbSetItemDetailed,
  idbSyncAllFromMap,
  type IdbOperationResult,
} from './indexedDbStorage';

export interface StorageKeyMetric {
  key: string;
  bytes: number;
  kb: number;
  percent: number;
}

export interface StorageMetrics {
  usedBytes: number;
  usedKB: number;
  usedMB: number;
  freeBytes: number | null;
  freeGB: number | null;
  totalBytes: number | null;
  totalGB: number | null;
  percentageUsed: number;
  storageBackend: 'electron-disk' | 'indexeddb';
  dataPath?: string;
  keyBreakdown: StorageKeyMetric[];
  isNearLimit: boolean;
  isCritical: boolean;
}

export interface SafeWriteResult {
  success: boolean;
  isQuotaError?: boolean;
  error?: unknown;
}

const NEAR_LIMIT_FREE_BYTES = 250 * 1024 * 1024; // Alerta apenas se restar menos de 250 MB livres no HD/SSD
const CRITICAL_FREE_BYTES = 50 * 1024 * 1024; // Crítico apenas se restar menos de 50 MB livres no HD/SSD

let cachedQuotaBytes: number | null = null;
let cachedFreeBytes: number | null = null;

// Fila por chave para evitar condições de corrida em gravações consecutivas da mesma coleção
const keyOperationQueue = new Map<string, Promise<unknown>>();

// Chaves cuja última gravação/remoção falhou. O valor continua em memória (backup de emergência),
// mas a interface precisa avisar que ele NÃO está salvo de forma durável.
const unsavedKeys = new Set<string>();

export const UNSAVED_CHANGED_EVENT = 'bibicar:unsaved-changed';

function trackUnsaved(key: string, result: SafeWriteResult): SafeWriteResult {
  const before = unsavedKeys.has(key);
  if (result.success) unsavedKeys.delete(key);
  else unsavedKeys.add(key);
  if (before !== unsavedKeys.has(key) && typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(new CustomEvent(UNSAVED_CHANGED_EVENT, { detail: { keys: getUnsavedKeys() } }));
  }
  return result;
}

/** Chaves com alteração não confirmada pelo armazenamento persistente. */
export function getUnsavedKeys(): string[] {
  return [...unsavedKeys];
}

/**
 * Calcula quais entradas devem ser copiadas do disco (autoritativo no desktop) para o espelho IndexedDB.
 * Nunca remove itens do espelho: um item que existe só no IndexedDB pode ser a única cópia
 * de uma gravação em que o disco falhou.
 */
export function computeMirrorDiff(
  diskEntries: Record<string, string>,
  idbEntries: Record<string, string>
): Record<string, string> {
  const diff: Record<string, string> = {};
  for (const [key, value] of Object.entries(diskEntries)) {
    if (!Object.prototype.hasOwnProperty.call(idbEntries, key) || idbEntries[key] !== value) {
      diff[key] = value;
    }
  }
  return diff;
}

/**
 * Reconcilia o espelho IndexedDB com o disco na inicialização do desktop.
 * Corrige divergências deixadas por falhas silenciosas do espelho.
 */
export async function reconcileDesktopMirror(): Promise<{ reconciled: number }> {
  if (!isDesktopApp() || typeof indexedDB === 'undefined') return { reconciled: 0 };
  const [diskEntries, idbEntries] = await Promise.all([diskGetAll(), idbGetAllKeys()]);
  const diff = computeMirrorDiff(diskEntries, idbEntries);
  const count = Object.keys(diff).length;
  if (count === 0) return { reconciled: 0 };

  const ok = await idbSyncAllFromMap(diff);
  if (!ok) {
    console.warn('[Bibicar Storage] Não foi possível reconciliar o espelho IndexedDB com o disco.');
    return { reconciled: 0 };
  }
  return { reconciled: count };
}

function enqueueKeyOperation<T>(key: string, task: () => Promise<T>): Promise<T> {
  const previous = keyOperationQueue.get(key) ?? Promise.resolve();
  const next = previous.catch(() => undefined).then(task);
  const tracked = next.finally(() => {
    if (keyOperationQueue.get(key) === tracked) {
      keyOperationQueue.delete(key);
    }
  });
  keyOperationQueue.set(key, tracked);
  return next;
}

async function notifyStorageError(
  key: string,
  isQuotaError: boolean,
  error: unknown
): Promise<void> {
  if (typeof window === 'undefined' || typeof window.dispatchEvent !== 'function') {
    return;
  }

  let metrics: StorageMetrics | undefined;
  try {
    metrics = await getUnlimitedStorageMetrics();
  } catch {
    metrics = getStorageMetrics();
  }

  const errorMessage =
    error instanceof Error
      ? error.message
      : typeof error === 'string'
      ? error
      : 'Falha ao persistir dados no armazenamento local.';

  window.dispatchEvent(
    new CustomEvent('bibicar:storage-error', {
      detail: {
        key,
        isDiskFull: isQuotaError,
        isQuotaError,
        metrics,
        error: errorMessage,
      },
    })
  );
}

function buildKeyBreakdownFromEntries(entries: Record<string, string>): {
  usedBytes: number;
  breakdown: StorageKeyMetric[];
} {
  let usedBytes = 0;
  const breakdown: StorageKeyMetric[] = [];

  for (const [key, value] of Object.entries(entries)) {
    if (typeof value !== 'string') continue;
    const keyBytes = new Blob([value]).size;
    usedBytes += keyBytes;
    breakdown.push({
      key,
      bytes: keyBytes,
      kb: Math.round((keyBytes / 1024) * 10) / 10,
      percent: 0,
    });
  }

  breakdown.sort((a, b) => b.bytes - a.bytes);
  for (const item of breakdown) {
    item.percent = usedBytes > 0 ? Math.round((item.bytes / usedBytes) * 1000) / 10 : 0;
  }

  return { usedBytes, breakdown };
}

function collectSyncEntries(): Record<string, string> {
  const merged: Record<string, string> = {};

  try {
    if (typeof localStorage !== 'undefined') {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key) continue;
        const val = localStorage.getItem(key);
        if (val !== null) merged[key] = val;
      }
    }
  } catch {
    // ignore
  }

  // Sobrescreve com cache autoritativo em memória (que aceita payloads > 5 MB)
  for (const [k, v] of Object.entries(getAllMemoryEntries())) {
    merged[k] = v;
  }

  return merged;
}

function computeStatusFlags(
  usedBytes: number,
  freeBytes: number | null,
  totalBytes: number | null
): { percentageUsed: number; isNearLimit: boolean; isCritical: boolean } {
  const percentageUsed =
    totalBytes && totalBytes > 0
      ? Math.min(100, Math.round((usedBytes / totalBytes) * 10000) / 100)
      : 0;

  if (freeBytes !== null) {
    const isCritical = freeBytes < CRITICAL_FREE_BYTES || (totalBytes ? (totalBytes - freeBytes) / totalBytes >= 0.97 : false);
    const isNearLimit = !isCritical && (freeBytes < NEAR_LIMIT_FREE_BYTES || (totalBytes ? (totalBytes - freeBytes) / totalBytes >= 0.92 : false));
    return { percentageUsed, isNearLimit, isCritical };
  }

  return { percentageUsed, isNearLimit: false, isCritical: false };
}

/**
 * Detecta se uma exceção é QuotaExceededError / ENOSPC.
 */
export function isQuotaExceededError(err: unknown): boolean {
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

/**
 * Retorna métricas síncronas imediatas (usando disco/cache já medido, sem limite de 5 MB).
 */
export function getStorageMetrics(): StorageMetrics {
  const entries = collectSyncEntries();
  const { usedBytes, breakdown } = buildKeyBreakdownFromEntries(entries);
  const usedKB = Math.round((usedBytes / 1024) * 10) / 10;
  const usedMB = Math.round((usedBytes / (1024 * 1024)) * 100) / 100;

  const { percentageUsed, isNearLimit, isCritical } = computeStatusFlags(
    usedBytes,
    cachedFreeBytes,
    cachedQuotaBytes
  );

  return {
    usedBytes,
    usedKB,
    usedMB,
    freeBytes: cachedFreeBytes,
    freeGB: cachedFreeBytes !== null ? Math.round((cachedFreeBytes / (1024 * 1024 * 1024)) * 10) / 10 : null,
    totalBytes: cachedQuotaBytes,
    totalGB: cachedQuotaBytes !== null ? Math.round((cachedQuotaBytes / (1024 * 1024 * 1024)) * 10) / 10 : null,
    percentageUsed,
    storageBackend: isDesktopApp() ? 'electron-disk' : 'indexeddb',
    keyBreakdown: breakdown,
    isNearLimit,
    isCritical,
  };
}

/**
 * Consulta o espaço real disponível no HD/SSD (Electron fs.statfsSync ou StorageManager API).
 */
export async function getUnlimitedStorageMetrics(): Promise<StorageMetrics> {
  if (isDesktopApp()) {
    const diskInfo = await diskGetInfo();
    if (diskInfo) {
      cachedFreeBytes = diskInfo.freeBytes;
      cachedQuotaBytes = diskInfo.totalBytes;
      const usedBytes = diskInfo.usedBytes;
      const usedKB = Math.round((usedBytes / 1024) * 10) / 10;
      const usedMB = Math.round((usedBytes / (1024 * 1024)) * 100) / 100;
      const { percentageUsed, isNearLimit, isCritical } = computeStatusFlags(
        usedBytes,
        diskInfo.freeBytes,
        diskInfo.totalBytes
      );

      return {
        usedBytes,
        usedKB,
        usedMB,
        freeBytes: diskInfo.freeBytes,
        freeGB:
          diskInfo.freeBytes !== null
            ? Math.round((diskInfo.freeBytes / (1024 * 1024 * 1024)) * 10) / 10
            : null,
        totalBytes: diskInfo.totalBytes,
        totalGB:
          diskInfo.totalBytes !== null
            ? Math.round((diskInfo.totalBytes / (1024 * 1024 * 1024)) * 10) / 10
            : null,
        percentageUsed,
        storageBackend: 'electron-disk',
        dataPath: diskInfo.dataPath,
        keyBreakdown: diskInfo.keyBreakdown,
        isNearLimit,
        isCritical,
      };
    }
  }

  // Browser / PWA: combina IndexedDB + cache em memória e consulta cota real do HD via navigator.storage.estimate()
  const syncEntries = collectSyncEntries();
  const idbEntries = await idbGetAllKeys();
  const merged = { ...syncEntries, ...idbEntries };
  const { usedBytes, breakdown } = buildKeyBreakdownFromEntries(merged);

  let totalBytes: number | null = cachedQuotaBytes;
  let freeBytes: number | null = cachedFreeBytes;

  try {
    if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
      const est = await navigator.storage.estimate();
      if (typeof est.quota === 'number' && est.quota > 0) {
        totalBytes = est.quota;
        const browserUsage = typeof est.usage === 'number' ? est.usage : usedBytes;
        freeBytes = Math.max(0, est.quota - browserUsage);
        cachedQuotaBytes = totalBytes;
        cachedFreeBytes = freeBytes;
      }
    }
  } catch (err) {
    console.warn('[Bibicar Storage] navigator.storage.estimate indisponível:', err);
  }

  const usedKB = Math.round((usedBytes / 1024) * 10) / 10;
  const usedMB = Math.round((usedBytes / (1024 * 1024)) * 100) / 100;
  const { percentageUsed, isNearLimit, isCritical } = computeStatusFlags(
    usedBytes,
    freeBytes,
    totalBytes
  );

  return {
    usedBytes,
    usedKB,
    usedMB,
    freeBytes,
    freeGB: freeBytes !== null ? Math.round((freeBytes / (1024 * 1024 * 1024)) * 10) / 10 : null,
    totalBytes,
    totalGB: totalBytes !== null ? Math.round((totalBytes / (1024 * 1024 * 1024)) * 10) / 10 : null,
    percentageUsed,
    storageBackend: 'indexeddb',
    keyBreakdown: breakdown,
    isNearLimit,
    isCritical,
  };
}

/**
 * Grava dados de forma ilimitada e assíncrona no disco (Electron Disk / IndexedDB),
 * aguardando o resultado real das gravações antes de retornar sucesso ou erro.
 * Mantém o cache em memória atualizado imediatamente para responsividade e backup de emergência,
 * e o localStorage apenas como cache rápido best-effort.
 */
export async function safeSetItem(
  key: string,
  value: string
): Promise<SafeWriteResult> {
  // 1. Atualiza imediatamente o cache em memória (ilimitado) para leituras síncronas e backup de emergência
  setMemoryItem(key, value);

  const result = await enqueueKeyOperation(key, async () => {
    // 2. Cache rápido best-effort no localStorage: se exceder o buffer de ~5 MB do navegador,
    // remove apenas a cópia desatualizada em cache do localStorage.
    let localStorageOk = false;
    let localStorageErr: unknown;
    try {
      if (typeof localStorage !== 'undefined') {
        writeLocalCache(key, value);
        localStorageOk = true;
      }
    } catch (err) {
      localStorageErr = err;
      try {
        if (typeof localStorage !== 'undefined') {
          localStorage.removeItem(key);
        }
      } catch {
        // ignora
      }
    }

    const hasIdb = typeof indexedDB !== 'undefined';

    // 3. No Electron Desktop, a gravação nativa em disco (HD/SSD) é a camada autoritativa
    if (isDesktopApp()) {
      const [diskRes, idbRes] = await Promise.all([
        diskSetItem(key, value),
        hasIdb ? idbSetItemDetailed(key, value) : Promise.resolve<IdbOperationResult>({ success: true }),
      ]);

      if (hasIdb && !idbRes.success) {
        console.warn(`[Bibicar Storage] Espelho IndexedDB falhou ao gravar '${key}':`, idbRes.error);
      }

      if (!diskRes.success) {
        const isQuota = Boolean(diskRes.isDiskFull) || isQuotaExceededError(diskRes.error);
        const failureError = diskRes.error ?? new Error(`Falha ao gravar '${key}' no disco do sistema.`);
        console.error(`[Bibicar Storage] Erro real ao gravar '${key}' no disco Electron:`, failureError);
        await notifyStorageError(key, isQuota, failureError);
        return {
          success: false,
          isQuotaError: isQuota,
          error: failureError,
        };
      }

      return { success: true };
    }

    // 4. No navegador / PWA, o IndexedDB é a camada autoritativa sem limite de 5 MB
    if (hasIdb) {
      const idbRes = await idbSetItemDetailed(key, value);
      if (!idbRes.success) {
        const isQuota = Boolean(idbRes.isQuotaError) || isQuotaExceededError(idbRes.error);
        const failureError = idbRes.error ?? new Error(`Falha ao gravar '${key}' no IndexedDB.`);
        console.error(`[Bibicar Storage] Erro real ao gravar '${key}' no IndexedDB:`, failureError);
        await notifyStorageError(key, isQuota, failureError);
        return {
          success: false,
          isQuotaError: isQuota,
          error: failureError,
        };
      }

      return { success: true };
    }

    // 5. Ambiente somente com localStorage (ex: fallback sem IndexedDB)
    if (typeof localStorage !== 'undefined') {
      if (localStorageOk) {
        return { success: true };
      }
      const isQuota = isQuotaExceededError(localStorageErr);
      console.error(`[Bibicar Storage] Falha ao gravar '${key}' no localStorage (sem IndexedDB):`, localStorageErr);
      await notifyStorageError(key, isQuota, localStorageErr);
      return {
        success: false,
        isQuotaError: isQuota,
        error: localStorageErr,
      };
    }

    const noBackendError = new Error('Nenhum backend de armazenamento persistente disponível.');
    console.error(`[Bibicar Storage] Falha ao gravar '${key}':`, noBackendError);
    await notifyStorageError(key, false, noBackendError);
    return {
      success: false,
      isQuotaError: false,
      error: noBackendError,
    };
  });

  return trackUnsaved(key, result);
}

/**
 * Recupera dados priorizando o cache autoritativo em memória / localStorage.
 */
export function safeGetItem<T>(key: string, fallback: T): T {
  try {
    const raw = getAuthoritativeItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch (err) {
    console.warn(`[Bibicar OS Storage] Falha ao recuperar chave '${key}', usando fallback:`, err);
    return fallback;
  }
}

/**
 * Remove com segurança uma chave em todas as camadas (memória, localStorage, IndexedDB e disco),
 * aguardando a conclusão real da remoção nos backends persistentes.
 */
export async function safeRemoveItem(key: string): Promise<SafeWriteResult> {
  removeMemoryItem(key);

  const result = await enqueueKeyOperation(key, async () => {
    let localStorageError: unknown;
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem(key);
      }
    } catch (err) {
      localStorageError = err;
      console.error(`[Bibicar OS Storage] Erro ao remover chave '${key}' do localStorage:`, err);
    }

    const hasIdb = typeof indexedDB !== 'undefined';

    if (isDesktopApp()) {
      const [diskOk, idbRes] = await Promise.all([
        diskRemoveItem(key),
        hasIdb ? idbRemoveItemDetailed(key) : Promise.resolve<IdbOperationResult>({ success: true }),
      ]);

      if (hasIdb && !idbRes.success) {
        console.warn(`[Bibicar Storage] Erro ao remover '${key}' do espelho IndexedDB:`, idbRes.error);
      }

      if (!diskOk) {
        const err = new Error(`Falha ao remover '${key}' do disco do sistema.`);
        console.error('[Bibicar Storage]', err);
        return { success: false, error: err };
      }

      return { success: true };
    }

    if (hasIdb) {
      const idbRes = await idbRemoveItemDetailed(key);
      if (!idbRes.success) {
        console.error(`[Bibicar Storage] Erro real ao remover '${key}' do IndexedDB:`, idbRes.error);
        return { success: false, error: idbRes.error };
      }
      return { success: true };
    }

    if (localStorageError) {
      return { success: false, error: localStorageError };
    }

    return { success: true };
  });

  return trackUnsaved(key, result);
}

/**
 * Exporta arquivo JSON de maneira híbrida compatível com Web e Electron desktop.
 */
export function downloadJsonFile(filename: string, data: object | string): void {
  const jsonString = typeof data === 'string' ? data : JSON.stringify(data, null, 2);
  const blob = new Blob([jsonString], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  setTimeout(() => {
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
  }, 1000);
}
