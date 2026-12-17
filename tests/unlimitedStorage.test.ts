import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  clearMemoryCache,
  getAuthoritativeItem,
  isDesktopApp,
  type BibicarDesktopBridge,
  type DiskStorageInfo,
} from '../src/utils/diskStorage';
import {
  getStorageMetrics,
  getUnlimitedStorageMetrics,
  safeGetItem,
  safeRemoveItem,
  safeSetItem,
} from '../src/utils/safeStorage';
import {
  collectSyncBackupModules,
  restoreBackupUnlimited,
  validateAndParseBackup,
} from '../src/utils/backupValidator';

const FIVE_MB = 5 * 1024 * 1024;

function createLimitedLocalStorage(maxBytes = FIVE_MB) {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    getItem(key: string) {
      return map.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      if (value.length > maxBytes) {
        const err = new Error('QuotaExceededError: localStorage limit exceeded');
        err.name = 'QuotaExceededError';
        throw err;
      }
      map.set(key, value);
    },
    removeItem(key: string) {
      map.delete(key);
    },
    clear() {
      map.clear();
    },
    _store: map,
  };
}

interface MockIndexedDbOptions {
  delayMs?: number;
  failPutError?: Error | null;
  failDeleteError?: Error | null;
  abortOnPut?: boolean;
}

function createMockIndexedDB(options: MockIndexedDbOptions = {}) {
  const storeMap = new Map<string, string>();
  const config = { ...options };

  const mockIndexedDB = {
    _store: storeMap,
    setOptions(next: MockIndexedDbOptions) {
      Object.assign(config, next);
    },
    open() {
      const openReq: Record<string, unknown> = {
        result: null,
        error: null,
        onupgradeneeded: null,
        onsuccess: null,
        onerror: null,
      };

      const fakeDb = {
        objectStoreNames: {
          contains: () => true,
        },
        createObjectStore: () => ({}),
        close: () => undefined,
        transaction: () => {
          const tx: Record<string, unknown> = {
            error: null,
            oncomplete: null,
            onerror: null,
            onabort: null,
          };

          const finishTx = (err: Error | null, abort = false) => {
            setTimeout(() => {
              if (err) {
                tx.error = err;
                if (abort && typeof tx.onabort === 'function') {
                  (tx.onabort as () => void)();
                } else if (typeof tx.onerror === 'function') {
                  (tx.onerror as () => void)();
                }
              } else if (typeof tx.oncomplete === 'function') {
                (tx.oncomplete as () => void)();
              }
            }, config.delayMs ?? 0);
          };

          tx.objectStore = () => ({
            put: (value: string, key: string) => {
              const req: Record<string, unknown> = { error: null, onerror: null, onsuccess: null };
              if (config.failPutError) {
                const err = config.failPutError;
                req.error = err;
                finishTx(err, Boolean(config.abortOnPut));
              } else {
                storeMap.set(key, value);
                finishTx(null);
              }
              return req;
            },
            delete: (key: string) => {
              if (config.failDeleteError) {
                finishTx(config.failDeleteError);
              } else {
                storeMap.delete(key);
                finishTx(null);
              }
              return {};
            },
            get: (key: string) => {
              const req: Record<string, unknown> = { result: storeMap.get(key) ?? undefined, error: null, onsuccess: null, onerror: null };
              setTimeout(() => {
                if (typeof req.onsuccess === 'function') {
                  (req.onsuccess as () => void)();
                }
              }, 0);
              return req;
            },
            openCursor: () => {
              const entries = Array.from(storeMap.entries());
              let idx = 0;
              const req: Record<string, unknown> = { result: null, onsuccess: null, onerror: null };
              const step = () => {
                if (idx < entries.length) {
                  const [k, v] = entries[idx++];
                  req.result = { key: k, value: v, continue: step };
                } else {
                  req.result = null;
                }
                if (typeof req.onsuccess === 'function') {
                  (req.onsuccess as () => void)();
                }
              };
              setTimeout(step, 0);
              return req;
            },
          });

          return tx;
        },
      };

      setTimeout(() => {
        openReq.result = fakeDb;
        if (typeof openReq.onupgradeneeded === 'function') {
          (openReq.onupgradeneeded as () => void)();
        }
        if (typeof openReq.onsuccess === 'function') {
          (openReq.onsuccess as () => void)();
        }
      }, 0);

      return openReq;
    },
  };

  return mockIndexedDB;
}

describe('unlimitedStorage (persistência assíncrona sem limite de 5 MB / armazenamento em HD/SSD)', () => {
  const originalLocalStorage = (globalThis as Record<string, unknown>).localStorage;
  const originalIndexedDB = (globalThis as Record<string, unknown>).indexedDB;
  const originalWindow = (globalThis as Record<string, unknown>).window;

  beforeEach(() => {
    clearMemoryCache();
    (globalThis as Record<string, unknown>).localStorage = createLimitedLocalStorage(FIVE_MB);
    (globalThis as Record<string, unknown>).indexedDB = createMockIndexedDB();
    delete (globalThis as Record<string, unknown>).window;
  });

  afterEach(() => {
    clearMemoryCache();
    if (originalLocalStorage !== undefined) {
      (globalThis as Record<string, unknown>).localStorage = originalLocalStorage;
    } else {
      delete (globalThis as Record<string, unknown>).localStorage;
    }
    if (originalIndexedDB !== undefined) {
      (globalThis as Record<string, unknown>).indexedDB = originalIndexedDB;
    } else {
      delete (globalThis as Record<string, unknown>).indexedDB;
    }
    if (originalWindow !== undefined) {
      (globalThis as Record<string, unknown>).window = originalWindow;
    } else {
      delete (globalThis as Record<string, unknown>).window;
    }
  });

  it('persiste e recupera payloads maiores que 6 MB no IndexedDB mesmo quando o localStorage bloqueia > 5 MB', async () => {
    const idbMock = (globalThis as Record<string, unknown>).indexedDB as ReturnType<typeof createMockIndexedDB>;
    const bigPhoto = 'data:image/jpeg;base64,' + 'A'.repeat(6_500_000);
    const orders = [
      {
        id: 'os-heavy-1',
        numeroOS: '00999',
        cliente: { nome: 'Oficina Teste HD' },
        fotos: [bigPhoto],
      },
    ];

    const serialized = JSON.stringify(orders);
    assert.ok(serialized.length > 6 * 1024 * 1024);

    // Pre-seed com chave antiga no localStorage para confirmar remoção de cache obsoleto
    (globalThis.localStorage as Storage).setItem('bibicar_os_data', '[]');

    const result = await safeSetItem('bibicar_os_data', serialized);
    assert.equal(result.success, true);

    // O dado deve ter sido efetivamente gravado no IndexedDB e removido do cache localStorage
    assert.equal(idbMock._store.get('bibicar_os_data')?.length, serialized.length);
    assert.equal((globalThis.localStorage as Storage).getItem('bibicar_os_data'), null);

    // Cache autoritativo e safeGetItem devolvem integralmente o conteúdo > 6 MB
    assert.equal(getAuthoritativeItem('bibicar_os_data')?.length, serialized.length);
    const restoredOrders = safeGetItem<typeof orders>('bibicar_os_data', []);
    assert.equal(restoredOrders.length, 1);
    assert.equal(restoredOrders[0].fotos[0].length, bigPhoto.length);

    const metrics = getStorageMetrics();
    assert.ok(metrics.usedMB > 6);
    assert.equal(metrics.isNearLimit, false);
    assert.equal(metrics.isCritical, false);

    const removeRes = await safeRemoveItem('bibicar_os_data');
    assert.equal(removeRes.success, true);
    assert.equal(idbMock._store.has('bibicar_os_data'), false);
    assert.equal(getAuthoritativeItem('bibicar_os_data'), null);
  });

  it('aguarda conclusão real do IndexedDB e reporta falha quando a gravação falha (sem retornar sucesso falso)', async () => {
    const quotaErr = new Error('QuotaExceededError: IndexedDB storage full');
    quotaErr.name = 'QuotaExceededError';

    const idbMock = createMockIndexedDB({
      delayMs: 25,
      failPutError: quotaErr,
      abortOnPut: true,
    });
    (globalThis as Record<string, unknown>).indexedDB = idbMock;

    const dispatchedEvents: CustomEvent[] = [];
    (globalThis as Record<string, unknown>).window = {
      dispatchEvent: (ev: Event) => {
        dispatchedEvents.push(ev as CustomEvent);
        return true;
      },
    };

    const startedAt = Date.now();
    const result = await safeSetItem('bibicar_os_data', JSON.stringify([{ id: 'os-fail' }]));
    const elapsedMs = Date.now() - startedAt;

    assert.ok(elapsedMs >= 20, `safeSetItem deveria aguardar o IndexedDB assíncrono (levou ${elapsedMs}ms)`);
    assert.equal(result.success, false);
    assert.equal(result.isQuotaError, true);
    assert.equal(idbMock._store.has('bibicar_os_data'), false);

    // Evento de erro deve ter sido emitido para o StorageAlertBanner
    const storageEvent = dispatchedEvents.find((e) => e.type === 'bibicar:storage-error');
    assert.ok(storageEvent);
    assert.equal(storageEvent.detail.key, 'bibicar_os_data');
    assert.equal(storageEvent.detail.isDiskFull, true);

    // Dados permanecem no cache em memória para permitir Backup de Emergência sem perda
    assert.ok(getAuthoritativeItem('bibicar_os_data'));
  });

  it('retorna falha quando não há IndexedDB e o localStorage também rejeita por cota', async () => {
    delete (globalThis as Record<string, unknown>).indexedDB;
    const hugePayload = 'X'.repeat(6_000_000);

    const res = await safeSetItem('bibicar_os_data', hugePayload);
    assert.equal(res.success, false);
    assert.equal(res.isQuotaError, true);
  });

  it('aguarda gravação e remoção no disco nativo do Electron e propaga erros reais de disco', async () => {
    const diskMap = new Map<string, string>();
    const dispatchedEvents: CustomEvent[] = [];
    let diskErrorMode: 'none' | 'enospc' | 'eacces' = 'none';
    let failRemove = false;

    const mockBridge: BibicarDesktopBridge = {
      isDesktop: true,
      getAll: async () => Object.fromEntries(diskMap.entries()),
      setItem: async (key: string, value: string) => {
        await new Promise((r) => setTimeout(r, 25));
        if (diskErrorMode === 'enospc') {
          return { success: false, isDiskFull: true, error: 'ENOSPC: no space left on device' };
        }
        if (diskErrorMode === 'eacces') {
          return { success: false, isDiskFull: false, error: 'EACCES: permission denied' };
        }
        diskMap.set(key, value);
        return { success: true };
      },
      removeItem: async (key: string) => {
        await new Promise((r) => setTimeout(r, 15));
        if (failRemove) return false;
        diskMap.delete(key);
        return true;
      },
      syncAll: async () => ({ success: true }),
      getDiskInfo: async () => ({
        dataPath: '/tmp/bibicar-data',
        usedBytes: 1024,
        freeBytes: 50 * 1024 * 1024 * 1024,
        totalBytes: 256 * 1024 * 1024 * 1024,
        keyBreakdown: [],
      }),
    };

    (globalThis as Record<string, unknown>).window = {
      bibicarDesktop: mockBridge,
      dispatchEvent: (ev: Event) => {
        dispatchedEvents.push(ev as CustomEvent);
        return true;
      },
    };

    // 1. Gravação bem-sucedida aguarda conclusão real no disco
    const t0 = Date.now();
    const okRes = await safeSetItem('bibicar_config', JSON.stringify({ nome: 'Oficina Disco' }));
    assert.ok(Date.now() - t0 >= 20);
    assert.equal(okRes.success, true);
    assert.equal(JSON.parse(diskMap.get('bibicar_config') ?? '{}').nome, 'Oficina Disco');

    // 2. Erro ENOSPC não retorna sucesso e sinaliza cota/disco cheio
    diskErrorMode = 'enospc';
    const fullRes = await safeSetItem('bibicar_os_data', '[{"id":"os-1"}]');
    assert.equal(fullRes.success, false);
    assert.equal(fullRes.isQuotaError, true);

    // 3. Erro de permissão (não-cota) também falha e notifica UI
    diskErrorMode = 'eacces';
    const permRes = await safeSetItem('bibicar_bills', '[]');
    assert.equal(permRes.success, false);
    assert.equal(permRes.isQuotaError, false);
    const lastErrEvent = [...dispatchedEvents].reverse().find((e) => e.type === 'bibicar:storage-error');
    assert.equal(lastErrEvent?.detail?.key, 'bibicar_bills');
    assert.equal(lastErrEvent?.detail?.isDiskFull, false);

    // 4. Remoção com falha retorna success: false
    failRemove = true;
    const remFail = await safeRemoveItem('bibicar_config');
    assert.equal(remFail.success, false);
  });

  it('valida e restaura backup completo acima de 6 MB via restoreBackupUnlimited e collectSyncBackupModules', async () => {
    const largeNotes = 'X'.repeat(6_200_000);
    const backupPayload = JSON.stringify({
      app: 'Bibicar OS',
      version: '2.0',
      data: {
        bibicar_config: { nome: 'Auto Center SSD' },
        bibicar_os_data: [{ id: 'os-1', numeroOS: '00001', observacoes: largeNotes }],
        bibicar_mechanics: [{ id: 'mec-1', nome: 'João', comissaoTaxa: 30 }],
      },
    });

    const validation = validateAndParseBackup(backupPayload);
    assert.equal(validation.valid, true);
    if (!validation.valid) return;

    const restoreResult = await restoreBackupUnlimited(validation);
    assert.equal(restoreResult.success, true);
    assert.equal(restoreResult.rolledBack, false);
    assert.equal(restoreResult.restoredModulesCount, 3);

    const collected = collectSyncBackupModules();
    assert.ok(collected.bibicar_os_data);
    assert.ok((collected.bibicar_os_data?.length ?? 0) > 6_200_000);
    assert.equal(JSON.parse(collected.bibicar_config ?? '{}').nome, 'Auto Center SSD');
  });

  it('utiliza disco nativo do Electron (HD/SSD) quando disponível e faz rollback em caso de disco cheio (ENOSPC)', async () => {
    const diskMap = new Map<string, string>([
      ['bibicar_config', JSON.stringify({ nome: 'Configuração Anterior' })],
      ['bibicar_os_data', JSON.stringify([{ id: 'os-old', numeroOS: '00001' }])],
    ]);
    let failDiskWithFull = false;

    const mockBridge: BibicarDesktopBridge = {
      isDesktop: true,
      getAll: async (): Promise<Record<string, string>> => Object.fromEntries(diskMap.entries()),
      setItem: async (key: string, value: string) => {
        if (failDiskWithFull) {
          return { success: false, isDiskFull: true, error: 'ENOSPC' };
        }
        diskMap.set(key, value);
        return { success: true };
      },
      removeItem: async (key: string) => {
        diskMap.delete(key);
        return true;
      },
      syncAll: async (entries: Record<string, string | null>) => {
        if (failDiskWithFull) {
          return { success: false, isDiskFull: true, error: 'ENOSPC' };
        }
        for (const [k, v] of Object.entries(entries)) {
          if (v === null) diskMap.delete(k);
          else diskMap.set(k, v);
        }
        return { success: true };
      },
      getDiskInfo: async (): Promise<DiskStorageInfo> => ({
        dataPath: '/tmp/bibicar-data',
        usedBytes: 8 * 1024 * 1024,
        freeBytes: 120 * 1024 * 1024 * 1024,
        totalBytes: 256 * 1024 * 1024 * 1024,
        keyBreakdown: [{ key: 'bibicar_os_data', bytes: 8 * 1024 * 1024, kb: 8192, percent: 100 }],
      }),
    };

    (globalThis as Record<string, unknown>).window = { bibicarDesktop: mockBridge };
    assert.equal(isDesktopApp(), true);

    const diskMetrics = await getUnlimitedStorageMetrics();
    assert.equal(diskMetrics.storageBackend, 'electron-disk');
    assert.equal(diskMetrics.freeGB, 120);
    assert.equal(diskMetrics.totalGB, 256);
    assert.equal(diskMetrics.dataPath, '/tmp/bibicar-data');
    assert.equal(diskMetrics.isNearLimit, false);
    assert.equal(diskMetrics.isCritical, false);

    // Simula disco cheio durante restauração e verifica rollback preservando os dados no disco
    const newBackup = validateAndParseBackup(
      JSON.stringify({
        app: 'Bibicar OS',
        data: {
          bibicar_config: { nome: 'Nova Config' },
          bibicar_os_data: [{ id: 'os-new', numeroOS: '00002' }],
        },
      })
    );
    assert.equal(newBackup.valid, true);
    if (!newBackup.valid) return;

    failDiskWithFull = true;
    const failedRestore = await restoreBackupUnlimited(newBackup);
    assert.equal(failedRestore.success, false);
    assert.equal(failedRestore.rolledBack, true);
    assert.match(failedRestore.error ?? '', /HD\/SSD/i);

    // Agora libera o disco e valida restauração bem-sucedida > 6 MB no disco nativo
    failDiskWithFull = false;
    const bigBackup = validateAndParseBackup(
      JSON.stringify({
        app: 'Bibicar OS',
        data: {
          bibicar_config: { nome: 'Oficina SSD Nativo' },
          bibicar_os_data: [{ id: 'os-big', numeroOS: '00500', obs: 'Z'.repeat(6_000_000) }],
        },
      })
    );
    assert.equal(bigBackup.valid, true);
    if (!bigBackup.valid) return;

    const okRestore = await restoreBackupUnlimited(bigBackup);
    assert.equal(okRestore.success, true);
    assert.ok((diskMap.get('bibicar_os_data')?.length ?? 0) > 6_000_000);
    assert.equal(JSON.parse(diskMap.get('bibicar_config') ?? '{}').nome, 'Oficina SSD Nativo');
  });
});
