import 'fake-indexeddb/auto';
import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  idbGetAllKeys,
  idbGetAllKeysRaw,
  idbSetItemDetailed,
  idbSyncAllFromMap,
} from '../src/utils/indexedDbStorage';
import { disableVault, enableVault, unlockVault } from '../src/utils/vaultService';
import {
  VAULT_ENCRYPTED_PREFIX,
  isVaultEnabled,
  setActiveVaultKey,
  writeVaultMeta,
} from '../src/utils/vault';

// Teste de integração: IndexedDB em memória (fake-indexeddb) + localStorage em memória.
function installLocalStorage(): Map<string, string> {
  const map = new Map<string, string>();
  (globalThis as Record<string, unknown>).localStorage = {
    get length() {
      return map.size;
    },
    key: (i: number) => Array.from(map.keys())[i] ?? null,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, String(v)),
    removeItem: (k: string) => void map.delete(k),
  };
  return map;
}

function deleteDb(): Promise<void> {
  return new Promise((resolve) => {
    const req = indexedDB.deleteDatabase('bibicar_os_db');
    req.onsuccess = () => resolve();
    req.onerror = () => resolve();
    req.onblocked = () => resolve();
  });
}

const PIN = 'senha-forte-1';
const CLIENT_NAME = 'Maria Silva';

describe('vaultService com IndexedDB real (em memória)', () => {
  let storage: Map<string, string>;

  beforeEach(async () => {
    await deleteDb();
    storage = installLocalStorage();
    setActiveVaultKey(null);
    writeVaultMeta(null);
  });

  afterEach(() => {
    setActiveVaultKey(null);
    writeVaultMeta(null);
    delete (globalThis as Record<string, unknown>).localStorage;
  });

  it('ativar cifra os dados existentes e remove a cópia do localStorage', async () => {
    await idbSetItemDetailed('bibicar_os_data', JSON.stringify([{ cliente: { nome: CLIENT_NAME } }]));
    storage.set('bibicar_os_data', 'cópia em texto puro');

    const res = await enableVault(PIN);
    assert.equal(res.success, true, res.error);
    assert.equal(isVaultEnabled(), true);

    const raw = await idbGetAllKeysRaw();
    assert.ok(raw.bibicar_os_data.startsWith(VAULT_ENCRYPTED_PREFIX));
    assert.equal(raw.bibicar_os_data.includes(CLIENT_NAME), false);
    assert.equal(storage.has('bibicar_os_data'), false);

    const decoded = await idbGetAllKeys();
    assert.equal(decoded.bibicar_os_data, JSON.stringify([{ cliente: { nome: CLIENT_NAME } }]));
  });

  it('após "recarregar" (cofre bloqueado), os dados não são lidos; o PIN certo libera tudo', async () => {
    await idbSetItemDetailed('bibicar_config', '{"nome":"Oficina"}');
    await enableVault(PIN);

    setActiveVaultKey(null); // simula recarga da página
    assert.deepEqual(await idbGetAllKeys(), {});

    const wrong = await unlockVault('senha-errada');
    assert.equal(wrong.success, false);
    assert.match(wrong.error ?? '', /incorreta/);
    assert.deepEqual(await idbGetAllKeys(), {});

    const right = await unlockVault(PIN);
    assert.equal(right.success, true);
    assert.equal((await idbGetAllKeys()).bibicar_config, '{"nome":"Oficina"}');
  });

  it('sobras em texto puro são cifradas no próximo desbloqueio', async () => {
    await enableVault(PIN);
    // Simula uma ativação interrompida: valor em texto puro dentro do banco
    await idbSyncAllFromMap({ bibicar_inventory: '[{"descricao":"Pastilha"}]' }, { raw: true });
    assert.equal((await idbGetAllKeysRaw()).bibicar_inventory.startsWith(VAULT_ENCRYPTED_PREFIX), false);

    setActiveVaultKey(null);
    assert.equal((await unlockVault(PIN)).success, true);

    const raw = await idbGetAllKeysRaw();
    assert.equal(raw.bibicar_inventory.startsWith(VAULT_ENCRYPTED_PREFIX), true);
    assert.equal((await idbGetAllKeys()).bibicar_inventory, '[{"descricao":"Pastilha"}]');
  });

  it('gravar com o cofre bloqueado falha e não deixa texto puro no banco', async () => {
    await enableVault(PIN);
    setActiveVaultKey(null);

    const res = await idbSetItemDetailed('bibicar_bills', '[{"valor":500}]');
    assert.equal(res.success, false);
    assert.equal((await idbGetAllKeysRaw()).bibicar_bills, undefined);
  });

  it('desativar devolve os dados em texto puro e remove o cofre', async () => {
    await idbSetItemDetailed('bibicar_os_data', JSON.stringify([{ nome: CLIENT_NAME }]));
    await enableVault(PIN);

    const res = await disableVault(PIN);
    assert.equal(res.success, true, res.error);
    assert.equal(isVaultEnabled(), false);

    const raw = await idbGetAllKeysRaw();
    assert.equal(raw.bibicar_os_data, JSON.stringify([{ nome: CLIENT_NAME }]));
  });

  it('desativar com PIN errado não altera nada', async () => {
    await idbSetItemDetailed('bibicar_os_data', '[1]');
    await enableVault(PIN);
    const before = (await idbGetAllKeysRaw()).bibicar_os_data;

    const res = await disableVault('senha-errada');
    assert.equal(res.success, false);
    assert.equal(isVaultEnabled(), true);
    assert.equal((await idbGetAllKeysRaw()).bibicar_os_data, before);
  });

  it('ativar com senha curta é recusado sem tocar nos dados', async () => {
    await idbSetItemDetailed('bibicar_os_data', '[1]');
    const res = await enableVault('123');
    assert.equal(res.success, false);
    assert.equal(isVaultEnabled(), false);
    assert.equal((await idbGetAllKeysRaw()).bibicar_os_data, '[1]');
  });
});
