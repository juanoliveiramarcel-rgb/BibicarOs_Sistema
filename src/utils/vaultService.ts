/**
 * vaultService.ts
 * Operações do cofre do navegador: ativar, desbloquear e desativar a senha de acesso.
 * Coordena o vault.ts (chaves) com o IndexedDB (dados) e remove cópias em texto puro do localStorage.
 */

import { ALLOWED_BACKUP_KEYS } from './backupValidator';
import { idbGetAllKeys, idbGetAllKeysRaw, idbSyncAllFromMap } from './indexedDbStorage';
import {
  VAULT_ENCRYPTED_PREFIX,
  createVaultMeta,
  getVaultMeta,
  openVaultWithPin,
  setActiveVaultKey,
  validatePin,
  writeVaultMeta,
} from './vault';

export interface VaultResult {
  success: boolean;
  error?: string;
}

const PLAINTEXT_CACHE_KEYS: string[] = [...ALLOWED_BACKUP_KEYS, 'bibicar_os_data'];

function clearPlaintextLocalCache(): void {
  try {
    for (const key of PLAINTEXT_CACHE_KEYS) localStorage.removeItem(key);
  } catch {
    // ignora: cache é best-effort
  }
}

/**
 * Cifra nos próximos desbloqueios qualquer valor que ainda esteja em texto puro no IndexedDB.
 * Cobre o caso de uma ativação interrompida.
 */
async function encryptLeftoverPlaintext(): Promise<void> {
  const raw = await idbGetAllKeysRaw();
  const leftovers: Record<string, string> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (!value.startsWith(VAULT_ENCRYPTED_PREFIX)) leftovers[key] = value;
  }
  if (Object.keys(leftovers).length > 0) {
    await idbSyncAllFromMap(leftovers);
  }
}

/** Ativa a senha de acesso e cifra os dados existentes. */
export async function enableVault(pin: string): Promise<VaultResult> {
  if (getVaultMeta()) return { success: false, error: 'A senha de acesso já está ativada.' };
  const pinError = validatePin(pin);
  if (pinError) return { success: false, error: pinError };

  try {
    const plainData = await idbGetAllKeys(); // ainda sem cofre: lê em texto puro
    const { meta, key } = await createVaultMeta(pin);

    writeVaultMeta(meta);
    setActiveVaultKey(key);

    const ok = await idbSyncAllFromMap(plainData); // cifra ao gravar (transação única: tudo ou nada)
    if (!ok) {
      writeVaultMeta(null);
      setActiveVaultKey(null);
      return { success: false, error: 'Não foi possível cifrar os dados. Nada foi alterado.' };
    }

    clearPlaintextLocalCache();
    return { success: true };
  } catch (err) {
    writeVaultMeta(null);
    setActiveVaultKey(null);
    return { success: false, error: err instanceof Error ? err.message : 'Falha ao ativar a senha de acesso.' };
  }
}

/** Desbloqueia o cofre com o PIN. Também cifra qualquer resto em texto puro. */
export async function unlockVault(pin: string): Promise<VaultResult> {
  const meta = getVaultMeta();
  if (!meta) return { success: true };

  const key = await openVaultWithPin(meta, pin);
  if (!key) return { success: false, error: 'Senha de acesso incorreta.' };

  setActiveVaultKey(key);
  try {
    await encryptLeftoverPlaintext();
  } catch (err) {
    console.warn('[Bibicar Vault] Falha ao cifrar resíduos em texto puro:', err);
  }
  clearPlaintextLocalCache();
  return { success: true };
}

/**
 * Desativa a senha de acesso: grava os dados em texto puro e só então remove o cofre.
 * Se a gravação falhar, o cofre permanece ativo e nada se perde.
 */
export async function disableVault(pin: string): Promise<VaultResult> {
  const meta = getVaultMeta();
  if (!meta) return { success: true };

  const key = await openVaultWithPin(meta, pin);
  if (!key) return { success: false, error: 'Senha de acesso incorreta.' };

  setActiveVaultKey(key);
  try {
    const plainData = await idbGetAllKeys();
    const ok = await idbSyncAllFromMap(plainData, { raw: true });
    if (!ok) return { success: false, error: 'Não foi possível gravar os dados sem cifra. Nada foi alterado.' };

    writeVaultMeta(null);
    setActiveVaultKey(null);
    return { success: true };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : 'Falha ao desativar a senha de acesso.' };
  }
}
