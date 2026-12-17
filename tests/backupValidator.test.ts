import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  validateAndParseBackup,
  restoreBackupAtomically,
  StorageAdapter,
} from '../src/utils/backupValidator';

function createMemoryAdapter(
  initial: Record<string, string> = {},
  failOnKey?: string
): { adapter: StorageAdapter; store: Map<string, string> } {
  const store = new Map<string, string>(Object.entries(initial));

  const adapter: StorageAdapter = {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => {
      if (failOnKey && key === failOnKey) {
        return { success: false, isQuotaError: true, error: new Error('QuotaExceededError') };
      }
      store.set(key, value);
      return { success: true };
    },
    removeItem: (key) => {
      store.delete(key);
    },
  };

  return { adapter, store };
}

describe('backupValidator', () => {
  it('valida backup completo v2.0 e ignora chaves fora da allowlist ou perigosas', () => {
    const payload = JSON.stringify({
      app: 'Bibicar OS',
      version: '2.0',
      data: {
        bibicar_config: JSON.stringify({ nome: 'Oficina Teste' }),
        bibicar_os_data: JSON.stringify([{ id: 'os-1', numeroOS: '00001' }]),
        bibicar_mechanics: [{ id: 'mec-1', nome: 'Carlos', comissaoTaxa: 35 }],
        chave_maliciosa: 'valor-indesejado',
        __proto__: { polluted: true },
      },
    });

    const result = validateAndParseBackup(payload);
    assert.equal(result.valid, true);
    if (result.valid) {
      assert.equal(result.format, 'v2');
      assert.equal(result.restoredModulesCount, 3);
      assert.ok(result.modules.bibicar_config);
      assert.ok(result.modules.bibicar_os_data);
      assert.ok(result.modules.bibicar_mechanics);
      assert.ok(result.ignoredKeys.includes('chave_maliciosa'));
      assert.equal(Object.prototype.hasOwnProperty.call(result.modules, 'chave_maliciosa'), false);
    }
  });

  it('suporta formato legado de array de Ordens de Serviço', () => {
    const legacy = JSON.stringify([{ id: 'os-10', numeroOS: '00010' }]);
    const result = validateAndParseBackup(legacy);
    assert.equal(result.valid, true);
    if (result.valid) {
      assert.equal(result.format, 'legacy_orders');
      assert.equal(result.restoredModulesCount, 1);
    }
  });

  it('rejeita JSON inválido, arquivo vazio ou schema de módulo corrompido', () => {
    assert.equal(validateAndParseBackup('').valid, false);
    assert.equal(validateAndParseBackup('{json quebrado').valid, false);

    const invalidOrders = JSON.stringify({
      app: 'Bibicar OS',
      data: {
        bibicar_os_data: { errado: true },
      },
    });
    const res = validateAndParseBackup(invalidOrders);
    assert.equal(res.valid, false);
  });

  it('realiza rollback atômico completo caso ocorra QuotaExceededError no meio da restauração', async () => {
    const backupJson = JSON.stringify({
      app: 'Bibicar OS',
      data: {
        bibicar_config: { nome: 'Nova Oficina' },
        bibicar_os_data: [{ id: 'os-new', numeroOS: '00099' }],
        bibicar_inventory: [{ id: 'inv-new', descricao: 'Filtro Novo' }],
      },
    });

    const validated = validateAndParseBackup(backupJson);
    assert.equal(validated.valid, true);
    if (!validated.valid) return;

    const { adapter, store } = createMemoryAdapter(
      {
        bibicar_config: JSON.stringify({ nome: 'Oficina Original' }),
        bibicar_os_data: JSON.stringify([{ id: 'os-old', numeroOS: '00001' }]),
      },
      'bibicar_inventory'
    );

    const restoreRes = await restoreBackupAtomically(validated, adapter);
    assert.equal(restoreRes.success, false);
    assert.equal(restoreRes.rolledBack, true);

    // Garante que as chaves previamente alteradas foram revertidas ao estado original
    assert.equal(store.get('bibicar_config'), JSON.stringify({ nome: 'Oficina Original' }));
    assert.equal(store.get('bibicar_os_data'), JSON.stringify([{ id: 'os-old', numeroOS: '00001' }]));
    assert.equal(store.has('bibicar_inventory'), false);
  });
});
