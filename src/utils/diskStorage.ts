/**
 * diskStorage.ts
 * Camada de armazenamento ilimitada em disco (HD/SSD) para o Bibicar OS instalado
 * no sistema operacional (Electron) e cache autoritativo em memória sem limite de 5 MB.
 */

export interface DiskKeyMetric {
  key: string;
  bytes: number;
  kb: number;
  percent: number;
}

export interface DiskStorageInfo {
  usedBytes: number;
  freeBytes: number | null;
  totalBytes: number | null;
  dataPath: string;
  keyBreakdown: DiskKeyMetric[];
  /** 'ok': dados cifrados; 'weak' | 'unavailable': gravados sem cifragem. */
  encryption?: 'ok' | 'weak' | 'unavailable';
}

export interface BibicarDesktopBridge {
  isDesktop: boolean;
  getAll: () => Promise<Record<string, string>>;
  setItem: (
    key: string,
    value: string
  ) => Promise<{ success: boolean; isDiskFull?: boolean; error?: string }>;
  removeItem: (key: string) => Promise<boolean>;
  syncAll: (
    entries: Record<string, string | null>
  ) => Promise<{ success: boolean; isDiskFull?: boolean; error?: string }>;
  getDiskInfo: () => Promise<DiskStorageInfo>;
}

declare global {
  interface Window {
    bibicarDesktop?: BibicarDesktopBridge;
  }
}

const memoryDataStore = new Map<string, string>();

export function isDesktopApp(): boolean {
  return typeof window !== 'undefined' && Boolean(window.bibicarDesktop?.isDesktop);
}

export function setMemoryItem(key: string, value: string): void {
  memoryDataStore.set(key, value);
}

export function getMemoryItem(key: string): string | null {
  return memoryDataStore.get(key) ?? null;
}

export function removeMemoryItem(key: string): void {
  memoryDataStore.delete(key);
}

export function getAllMemoryEntries(): Record<string, string> {
  return Object.fromEntries(memoryDataStore.entries());
}

export function seedMemoryCache(entries: Record<string, string>): void {
  for (const [k, v] of Object.entries(entries)) {
    if (typeof v === 'string') {
      memoryDataStore.set(k, v);
    }
  }
}

export function clearMemoryCache(): void {
  memoryDataStore.clear();
}

/**
 * Lê o valor mais atualizado de uma chave (memória -> localStorage).
 */
export function getAuthoritativeItem(key: string): string | null {
  const fromMem = memoryDataStore.get(key);
  if (typeof fromMem === 'string') return fromMem;

  try {
    if (typeof localStorage !== 'undefined') {
      return localStorage.getItem(key);
    }
  } catch {
    // ignore
  }
  return null;
}

export async function diskGetAll(): Promise<Record<string, string>> {
  if (!isDesktopApp()) return {};
  try {
    const data = await window.bibicarDesktop!.getAll();
    if (data && typeof data === 'object') {
      seedMemoryCache(data);
      return data;
    }
  } catch (err) {
    console.warn('[Bibicar Disk] Falha ao carregar dados do disco:', err);
  }
  return {};
}

export async function diskSetItem(
  key: string,
  value: string
): Promise<{ success: boolean; isDiskFull?: boolean; error?: unknown }> {
  if (!isDesktopApp()) return { success: true };
  try {
    return await window.bibicarDesktop!.setItem(key, value);
  } catch (err) {
    console.warn(`[Bibicar Disk] Erro IPC ao gravar '${key}':`, err);
    return { success: false, error: err };
  }
}

export async function diskRemoveItem(key: string): Promise<boolean> {
  if (!isDesktopApp()) return true;
  try {
    return await window.bibicarDesktop!.removeItem(key);
  } catch (err) {
    console.warn(`[Bibicar Disk] Erro IPC ao remover '${key}':`, err);
    return false;
  }
}

export async function diskSyncAll(
  entries: Record<string, string | null>
): Promise<{ success: boolean; isDiskFull?: boolean; error?: unknown }> {
  if (!isDesktopApp()) return { success: true };
  try {
    return await window.bibicarDesktop!.syncAll(entries);
  } catch (err) {
    console.warn('[Bibicar Disk] Erro IPC ao sincronizar dados no disco:', err);
    return { success: false, error: err };
  }
}

export async function diskGetInfo(): Promise<DiskStorageInfo | null> {
  if (!isDesktopApp()) return null;
  try {
    return await window.bibicarDesktop!.getDiskInfo();
  } catch (err) {
    console.warn('[Bibicar Disk] Erro ao consultar espaço disponível em disco:', err);
    return null;
  }
}
