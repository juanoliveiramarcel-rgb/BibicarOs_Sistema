import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { deriveAesKey, aesEncrypt, aesDecrypt, randomBytes } from '../src/utils/crypto';
import {
  AUTOLOCK_KEY,
  VAULT_ENCRYPTED_PREFIX,
  VAULT_META_KEY,
  getAutoLockMinutes,
  isInactive,
  setAutoLockMinutes,
  createVaultMeta,
  decodeVaultValue,
  encodeVaultValue,
  isVaultEnabled,
  isVaultUnlocked,
  openVaultWithPin,
  setActiveVaultKey,
  validatePin,
  writeLocalCache,
  writeVaultMeta,
} from '../src/utils/vault';
import {
  BACKUP_MIN_PASSWORD_LENGTH,
  decryptBackupText,
  encryptBackupText,
  isEncryptedBackupText,
  parseEncryptedBackup,
} from '../src/utils/backupCrypto';

// localStorage mínimo em memória (Node não tem localStorage)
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

describe('crypto: AES-GCM e PBKDF2', () => {
  it('cifra e decifra com a mesma chave', async () => {
    const key = await deriveAesKey('senha-teste-123', randomBytes(16), 1000);
    const { iv, ct } = await aesEncrypt(key, 'Maria Silva', 'contexto');
    assert.equal(await aesDecrypt(key, iv, ct, 'contexto'), 'Maria Silva');
  });

  it('falha com contexto (aad) diferente: um valor não pode ser movido para outra chave', async () => {
    const key = await deriveAesKey('senha-teste-123', randomBytes(16), 1000);
    const { iv, ct } = await aesEncrypt(key, 'dados', 'bibicar_os_data');
    await assert.rejects(aesDecrypt(key, iv, ct, 'bibicar_config'));
  });

  it('falha com senha errada', async () => {
    const salt = randomBytes(16);
    const good = await deriveAesKey('senha-certa-1', salt, 1000);
    const bad = await deriveAesKey('senha-errada', salt, 1000);
    const { iv, ct } = await aesEncrypt(good, 'segredo');
    await assert.rejects(aesDecrypt(bad, iv, ct));
  });

  it('cada cifragem usa IV novo', async () => {
    const key = await deriveAesKey('senha-teste-123', randomBytes(16), 1000);
    const a = await aesEncrypt(key, 'mesmo texto');
    const b = await aesEncrypt(key, 'mesmo texto');
    assert.notDeepEqual(Buffer.from(a.iv), Buffer.from(b.iv));
    assert.notDeepEqual(Buffer.from(a.ct), Buffer.from(b.ct));
  });
});

describe('vault: PIN e cifragem de valores', () => {
  let storage: Map<string, string>;

  beforeEach(() => {
    storage = installLocalStorage();
    setActiveVaultKey(null);
  });

  afterEach(() => {
    setActiveVaultKey(null);
    delete (globalThis as Record<string, unknown>).localStorage;
  });

  it('validatePin exige o mínimo de caracteres', () => {
    assert.ok(validatePin('12345'));
    assert.equal(validatePin('123456'), null);
  });

  it('PIN correto abre o cofre; PIN errado não', async () => {
    const { meta } = await createVaultMeta('pin-correto');
    assert.ok(await openVaultWithPin(meta, 'pin-correto'));
    assert.equal(await openVaultWithPin(meta, 'pin-errado'), null);
  });

  it('sem cofre ativo, nada é cifrado e o valor passa direto', async () => {
    assert.equal(isVaultEnabled(), false);
    assert.equal(isVaultUnlocked(), true);
    assert.equal(await encodeVaultValue('bibicar_config', '{"a":1}'), '{"a":1}');
  });

  it('com cofre ativo e desbloqueado: grava cifrado e lê de volta', async () => {
    const { meta, key } = await createVaultMeta('pin-correto');
    writeVaultMeta(meta);
    setActiveVaultKey(key);

    const stored = await encodeVaultValue('bibicar_os_data', '[{"nome":"Maria Silva"}]');
    assert.ok(stored.startsWith(VAULT_ENCRYPTED_PREFIX));
    assert.equal(stored.includes('Maria'), false);
    assert.equal(await decodeVaultValue('bibicar_os_data', stored), '[{"nome":"Maria Silva"}]');
  });

  it('com cofre ativo e bloqueado: gravar falha (nunca grava texto puro) e ler devolve null', async () => {
    const { meta, key } = await createVaultMeta('pin-correto');
    writeVaultMeta(meta);
    setActiveVaultKey(key);
    const stored = await encodeVaultValue('bibicar_config', '{}');

    setActiveVaultKey(null);
    assert.equal(isVaultUnlocked(), false);
    await assert.rejects(encodeVaultValue('bibicar_config', '{}'), /Cofre bloqueado/);
    assert.equal(await decodeVaultValue('bibicar_config', stored), null);
  });

  it('valor legado em texto puro continua legível e é tratado como texto', async () => {
    const { meta, key } = await createVaultMeta('pin-correto');
    writeVaultMeta(meta);
    setActiveVaultKey(key);
    assert.equal(await decodeVaultValue('bibicar_config', '{"legado":true}'), '{"legado":true}');
  });

  it('valor cifrado não pode ser copiado para outra chave (aad)', async () => {
    const { meta, key } = await createVaultMeta('pin-correto');
    writeVaultMeta(meta);
    setActiveVaultKey(key);
    const stored = await encodeVaultValue('bibicar_os_data', 'secreto');
    assert.equal(await decodeVaultValue('bibicar_bills', stored), null);
  });

  it('valor adulterado é ignorado, não lança erro', async () => {
    const { meta, key } = await createVaultMeta('pin-correto');
    writeVaultMeta(meta);
    setActiveVaultKey(key);
    const stored = await encodeVaultValue('bibicar_os_data', 'x');
    const tampered = stored.slice(0, -4) + (stored.endsWith('AAAA') ? 'BBBB' : 'AAAA');
    assert.equal(await decodeVaultValue('bibicar_os_data', tampered), null);
  });

  it('writeLocalCache não grava dados em texto puro quando o cofre está ligado', async () => {
    writeLocalCache('bibicar_config', '{"ok":1}');
    assert.equal(storage.get('bibicar_config'), '{"ok":1}');

    const { meta } = await createVaultMeta('pin-correto');
    writeVaultMeta(meta);
    writeLocalCache('bibicar_bills', '[]');
    assert.equal(storage.has('bibicar_bills'), false);
    assert.ok(storage.has(VAULT_META_KEY));
  });
});

describe('backup cifrado por senha', () => {
  const sample = JSON.stringify({ app: 'Bibicar OS', data: { bibicar_config: '{"nome":"Oficina Teste"}' } });

  it('encrypt -> decrypt devolve o mesmo JSON', async () => {
    const envelope = await encryptBackupText(sample, 'senha-backup-1');
    assert.equal(await decryptBackupText(envelope, 'senha-backup-1'), sample);
  });

  it('o arquivo cifrado não contém dados em texto puro', async () => {
    const envelope = await encryptBackupText(sample, 'senha-backup-1');
    const file = JSON.stringify(envelope);
    assert.equal(file.includes('Oficina Teste'), false);
    assert.equal(file.includes('bibicar_config'), false);
  });

  it('senha errada gera erro genérico', async () => {
    const envelope = await encryptBackupText(sample, 'senha-backup-1');
    await assert.rejects(decryptBackupText(envelope, 'senha-errada-2'), /Senha incorreta/);
  });

  it('recusa senha menor que o mínimo', async () => {
    await assert.rejects(
      encryptBackupText(sample, 'curta'.slice(0, BACKUP_MIN_PASSWORD_LENGTH - 1)),
      /pelo menos/
    );
  });

  it('detecta arquivo cifrado e rejeita JSON que não é envelope', async () => {
    const envelope = await encryptBackupText(sample, 'senha-backup-1');
    const raw = JSON.stringify(envelope);
    assert.equal(isEncryptedBackupText(raw), true);
    assert.equal(isEncryptedBackupText(sample), false);
    assert.equal(parseEncryptedBackup(raw).format, envelope.format);
    assert.throws(() => parseEncryptedBackup(sample), /inválido/);
  });
});

describe('bloqueio automático por inatividade', () => {
  afterEach(() => {
    delete (globalThis as Record<string, unknown>).localStorage;
  });

  it('isInactive: só dispara depois do tempo configurado e nunca com tempo 0', () => {
    const t0 = 1_000_000;
    assert.equal(isInactive(t0, t0 + 14 * 60_000, 15), false);
    assert.equal(isInactive(t0, t0 + 15 * 60_000, 15), true);
    assert.equal(isInactive(t0, t0 + 999 * 60_000, 0), false);
  });

  it('preferência padrão é 15 minutos; valores inválidos voltam ao padrão', () => {
    installLocalStorage();
    assert.equal(getAutoLockMinutes(), 15);
    localStorage.setItem(AUTOLOCK_KEY, '7');
    assert.equal(getAutoLockMinutes(), 15);
    setAutoLockMinutes(0);
    assert.equal(getAutoLockMinutes(), 0);
    assert.throws(() => setAutoLockMinutes(3), /inválido/);
  });
});
