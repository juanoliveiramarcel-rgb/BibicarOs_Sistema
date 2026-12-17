import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { clearMemoryCache, getAuthoritativeItem } from '../src/utils/diskStorage';
import {
  computeMirrorDiff,
  getUnsavedKeys,
  safeRemoveItem,
  safeSetItem,
} from '../src/utils/safeStorage';

// Módulo CommonJS puro (sem dependência do Electron), importado via require.
const require = createRequire(import.meta.url);
const electronStorage = require('../electron-storage.cjs') as {
  MAGIC: Buffer;
  getEncryptionStatus: (safeStorage: unknown) => string;
  isEncryptedBuffer: (buf: Buffer) => boolean;
  createEncryptedFileStore: (opts: {
    dir: string;
    safeStorage: FakeSafeStorage;
    isValidKey: (key: string) => boolean;
  }) => any;
};

// ---------- Substituto do safeStorage do Electron (reversível, só para teste) ----------
interface FakeSafeStorage {
  available: boolean;
  backend?: string;
  isEncryptionAvailable: () => boolean;
  getSelectedStorageBackend: () => string;
  encryptString: (text: string) => Buffer;
  decryptString: (buf: Buffer) => string;
}

function createFakeSafeStorage(overrides: Partial<FakeSafeStorage> = {}): FakeSafeStorage {
  const fake: FakeSafeStorage = {
    available: true,
    backend: 'gnome_libsecret',
    isEncryptionAvailable() {
      return fake.available;
    },
    getSelectedStorageBackend() {
      return fake.backend ?? 'gnome_libsecret';
    },
    encryptString(text: string) {
      // XOR simples: suficiente para provar que o conteúdo não aparece em texto puro
      const out = Buffer.from(text, 'utf8');
      for (let i = 0; i < out.length; i++) out[i] ^= 0x5a;
      return out;
    },
    decryptString(buf: Buffer) {
      const out = Buffer.from(buf);
      for (let i = 0; i < out.length; i++) out[i] ^= 0x5a;
      return out.toString('utf8');
    },
    ...overrides,
  };
  return fake;
}

const isValidKey = (key: string) => typeof key === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(key);

// ---------- Fase 1 (desktop): armazenamento cifrado ----------
describe('electron-storage: cifragem em repouso no desktop', () => {
  let dir: string;

  beforeEach(() => {
    dir = mkdtempSync(path.join(tmpdir(), 'bibicar-enc-'));
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it('grava cifrado: o conteúdo não aparece em texto puro no disco', () => {
    const store = electronStorage.createEncryptedFileStore({ dir, safeStorage: createFakeSafeStorage(), isValidKey });
    const secret = '[{"cliente":{"nome":"Maria Silva","documento":"123.456.789-00"}}]';
    store.writeKey('bibicar_os_data', secret);

    const raw = readFileSync(path.join(dir, 'bibicar_os_data.enc'));
    assert.equal(electronStorage.isEncryptedBuffer(raw), true);
    assert.equal(raw.includes(Buffer.from('Maria Silva')), false);
    assert.equal(raw.includes(Buffer.from('123.456.789-00')), false);
    assert.equal(existsSync(path.join(dir, 'bibicar_os_data.json')), false);

    assert.equal(store.readKey('bibicar_os_data'), secret);
  });

  it('migra arquivo .json legado para .enc e remove o texto puro', () => {
    const legacy = '[{"id":"os-1","numeroOS":"00001"}]';
    writeFileSync(path.join(dir, 'bibicar_os_data.json'), legacy, 'utf8');

    const store = electronStorage.createEncryptedFileStore({ dir, safeStorage: createFakeSafeStorage(), isValidKey });
    const result = store.migrateLegacyFiles();

    assert.equal(result.migrated, 1);
    assert.deepEqual(result.errors, []);
    assert.equal(existsSync(path.join(dir, 'bibicar_os_data.json')), false);
    assert.equal(store.readKey('bibicar_os_data'), legacy);
  });

  it('migração é idempotente: segunda execução não altera nada', () => {
    writeFileSync(path.join(dir, 'bibicar_config.json'), '{"nome":"Oficina"}', 'utf8');
    const store = electronStorage.createEncryptedFileStore({ dir, safeStorage: createFakeSafeStorage(), isValidKey });
    store.migrateLegacyFiles();
    const second = store.migrateLegacyFiles();
    assert.equal(second.migrated, 0);
    assert.equal(store.readKey('bibicar_config'), '{"nome":"Oficina"}');
  });

  it('sem cifragem disponível: mantém texto puro e não migra', () => {
    writeFileSync(path.join(dir, 'bibicar_config.json'), '{"nome":"Oficina"}', 'utf8');
    const fake = createFakeSafeStorage({ available: false });
    const store = electronStorage.createEncryptedFileStore({ dir, safeStorage: fake, isValidKey });

    assert.equal(store.status, 'unavailable');
    assert.equal(store.migrateLegacyFiles().migrated, 0);
    assert.equal(existsSync(path.join(dir, 'bibicar_config.json')), true);

    store.writeKey('bibicar_config', '{"nome":"Nova"}');
    assert.equal(readFileSync(path.join(dir, 'bibicar_config.json'), 'utf8'), '{"nome":"Nova"}');
  });

  it('backend basic_text do Linux é tratado como fraco e não cifra', () => {
    const fake = createFakeSafeStorage({ backend: 'basic_text' });
    assert.equal(electronStorage.getEncryptionStatus(fake), 'weak');
    const store = electronStorage.createEncryptedFileStore({ dir, safeStorage: fake, isValidKey });
    store.writeKey('bibicar_config', '{}');
    assert.equal(existsSync(path.join(dir, 'bibicar_config.json')), true);
  });

  it('nunca sobrescreve dado cifrado com texto puro quando a cifragem falta', () => {
    const cifrado = createFakeSafeStorage();
    const storeOk = electronStorage.createEncryptedFileStore({ dir, safeStorage: cifrado, isValidKey });
    storeOk.writeKey('bibicar_os_data', '[{"id":"original"}]');

    const storeSem = electronStorage.createEncryptedFileStore({
      dir,
      safeStorage: createFakeSafeStorage({ available: false }),
      isValidKey,
    });
    assert.throws(() => storeSem.writeKey('bibicar_os_data', '[]'), /cifrados/);
    assert.equal(storeOk.readKey('bibicar_os_data'), '[{"id":"original"}]');
  });

  it('rejeita chaves inválidas (anti path traversal)', () => {
    const store = electronStorage.createEncryptedFileStore({ dir, safeStorage: createFakeSafeStorage(), isValidKey });
    assert.throws(() => store.writeKey('../../etc/passwd', 'x'), /inválida/);
    assert.throws(() => store.readKey('a/b'), /inválida/);
    assert.throws(() => store.removeKey('..'), /inválida/);
  });

  it('remoção apaga tanto .enc quanto .json da chave', () => {
    writeFileSync(path.join(dir, 'bibicar_bills.json'), '[]', 'utf8');
    const store = electronStorage.createEncryptedFileStore({ dir, safeStorage: createFakeSafeStorage(), isValidKey });
    store.writeKey('bibicar_bills', '[1]');
    store.removeKey('bibicar_bills');
    assert.deepEqual(readdirSync(dir), []);
  });

  it('listKeys ignora arquivos temporários e chaves inválidas', () => {
    const store = electronStorage.createEncryptedFileStore({ dir, safeStorage: createFakeSafeStorage(), isValidKey });
    store.writeKey('bibicar_config', '{}');
    writeFileSync(path.join(dir, 'bibicar_config.enc.123.tmp'), 'lixo', 'utf8');
    writeFileSync(path.join(dir, 'nome com espaço.json'), '{}', 'utf8');
    assert.deepEqual(store.listKeys(), ['bibicar_config']);
  });
});

// ---------- Fase 2: consistência da persistência ----------
describe('Fase 2: espelho e chaves não salvas', () => {
  it('computeMirrorDiff copia do disco o que falta ou diverge', () => {
    const disk = { a: '1', b: '2', c: '3' };
    const idb = { a: '1', b: 'antigo' };
    assert.deepEqual(computeMirrorDiff(disk, idb), { b: '2', c: '3' });
  });

  it('computeMirrorDiff nunca remove itens que existem só no espelho', () => {
    // Pode ser a única cópia de uma gravação em que o disco falhou
    const disk = { a: '1' };
    const idb = { a: '1', so_no_idb: 'precioso' };
    assert.deepEqual(computeMirrorDiff(disk, idb), {});
  });

  it('computeMirrorDiff não confunde chaves herdadas do prototype', () => {
    const diff = computeMirrorDiff({ constructor: 'x' }, {});
    assert.deepEqual(diff, { constructor: 'x' });
  });
});

describe('Fase 2: safeSetItem registra chaves não salvas (sem apagar a memória)', () => {
  const originalLocalStorage = (globalThis as Record<string, unknown>).localStorage;
  const originalIndexedDB = (globalThis as Record<string, unknown>).indexedDB;
  const originalWindow = (globalThis as Record<string, unknown>).window;
  let store: Map<string, string>;
  let failWrites: boolean;

  beforeEach(() => {
    clearMemoryCache();
    store = new Map();
    failWrites = false;
    (globalThis as Record<string, unknown>).localStorage = {
      get length() {
        return store.size;
      },
      key: (i: number) => Array.from(store.keys())[i] ?? null,
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        if (failWrites) {
          const err = new Error('QuotaExceededError');
          err.name = 'QuotaExceededError';
          throw err;
        }
        store.set(k, v);
      },
      removeItem: (k: string) => {
        store.delete(k);
      },
    };
    delete (globalThis as Record<string, unknown>).indexedDB; // sem IDB: cai no ramo do localStorage
    delete (globalThis as Record<string, unknown>).window;
  });

  afterEach(() => {
    clearMemoryCache();
    const restore = (name: string, value: unknown) => {
      if (value !== undefined) (globalThis as Record<string, unknown>)[name] = value;
      else delete (globalThis as Record<string, unknown>)[name];
    };
    restore('localStorage', originalLocalStorage);
    restore('indexedDB', originalIndexedDB);
    restore('window', originalWindow);
  });

  it('falha marca a chave como não salva; sucesso posterior limpa a marca', async () => {
    failWrites = true;
    const failed = await safeSetItem('bibicar_bills', '[{"descricao":"Aluguel"}]');
    assert.equal(failed.success, false);
    assert.ok(getUnsavedKeys().includes('bibicar_bills'));

    // O valor continua em memória para backup de emergência (comportamento preservado)
    assert.equal(getAuthoritativeItem('bibicar_bills'), '[{"descricao":"Aluguel"}]');

    failWrites = false;
    const ok = await safeSetItem('bibicar_bills', '[]');
    assert.equal(ok.success, true);
    assert.equal(getUnsavedKeys().includes('bibicar_bills'), false);
  });

  it('remoção bem-sucedida também limpa a marca de não salvo', async () => {
    failWrites = true;
    await safeSetItem('bibicar_bills', '[1]');
    failWrites = false;
    const res = await safeRemoveItem('bibicar_bills');
    assert.equal(res.success, true);
    assert.equal(getUnsavedKeys().includes('bibicar_bills'), false);
  });
});

describe('aviso de alterações não gravadas', () => {
  it('dispara o evento ao entrar e ao sair do estado não salvo, sem disparar à toa', async () => {
    const events: string[][] = [];
    (globalThis as Record<string, unknown>).window = {
      dispatchEvent: (ev: Event) => {
        if (ev.type === 'bibicar:unsaved-changed') events.push((ev as CustomEvent).detail.keys);
        return true;
      },
    };
    (globalThis as Record<string, unknown>).localStorage = {
      getItem: () => null,
      setItem: () => {
        const err = new Error('QuotaExceededError');
        err.name = 'QuotaExceededError';
        throw err;
      },
      removeItem: () => undefined,
      key: () => null,
      length: 0,
    };
    delete (globalThis as Record<string, unknown>).indexedDB;

    try {
      clearMemoryCache();
      await safeSetItem('bibicar_inventory', '[1]');
      await safeSetItem('bibicar_inventory', '[2]'); // já estava não salvo: sem novo evento
      assert.deepEqual(events, [['bibicar_inventory']]);
    } finally {
      delete (globalThis as Record<string, unknown>).window;
      delete (globalThis as Record<string, unknown>).localStorage;
      clearMemoryCache();
    }
  });
});
