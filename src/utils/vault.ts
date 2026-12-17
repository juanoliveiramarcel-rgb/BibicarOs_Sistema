/**
 * vault.ts
 * Cofre opcional do navegador (PWA): protege os dados do IndexedDB com uma senha de acesso (PIN).
 *
 * - Desligado por padrão. Quando ligado, os metadados (salt, verificador) ficam no localStorage
 *   e a chave AES só existe na memória, depois do desbloqueio.
 * - Valores cifrados são gravados com o prefixo `BBOS-E1:`. Valores sem o prefixo (legado em
 *   texto puro) continuam legíveis e são cifrados no próximo desbloqueio.
 * - Não é usado no desktop (Electron), que cifra com o cofre do sistema operacional.
 */

import {
  PBKDF2_ITERATIONS,
  SALT_BYTES,
  aesDecrypt,
  aesEncrypt,
  concatBytes,
  deriveAesKey,
  fromBase64,
  randomBytes,
  toBase64,
  IV_BYTES,
} from './crypto';

export const VAULT_META_KEY = 'bibicar_vault_meta';
export const VAULT_ENCRYPTED_PREFIX = 'BBOS-E1:';
export const VAULT_MIN_PIN_LENGTH = 6;
const VERIFIER_PLAINTEXT = 'bibicar-vault-ok';

export interface VaultMeta {
  v: 1;
  salt: string; // base64
  iterations: number;
  verifier: string; // base64(iv || ciphertext) do texto de verificação
}

let activeKey: CryptoKey | null = null;

function readMeta(): VaultMeta | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(VAULT_META_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as VaultMeta;
    return parsed && parsed.v === 1 ? parsed : null;
  } catch {
    return null;
  }
}

export function writeVaultMeta(meta: VaultMeta | null): void {
  if (typeof localStorage === 'undefined') throw new Error('localStorage indisponível.');
  if (meta === null) localStorage.removeItem(VAULT_META_KEY);
  else localStorage.setItem(VAULT_META_KEY, JSON.stringify(meta));
}

export function getVaultMeta(): VaultMeta | null {
  return readMeta();
}

export function isVaultEnabled(): boolean {
  return readMeta() !== null;
}

export function isVaultUnlocked(): boolean {
  return !isVaultEnabled() || activeKey !== null;
}

export function setActiveVaultKey(key: CryptoKey | null): void {
  activeKey = key;
}

export function hasActiveVaultKey(): boolean {
  return activeKey !== null;
}

export function validatePin(pin: string): string | null {
  if (typeof pin !== 'string' || pin.length < VAULT_MIN_PIN_LENGTH) {
    return `A senha de acesso precisa ter pelo menos ${VAULT_MIN_PIN_LENGTH} caracteres.`;
  }
  return null;
}

/** Cria os metadados de um novo cofre e a chave correspondente. */
export async function createVaultMeta(pin: string): Promise<{ meta: VaultMeta; key: CryptoKey }> {
  const salt = randomBytes(SALT_BYTES);
  const key = await deriveAesKey(pin, salt, PBKDF2_ITERATIONS);
  const { iv, ct } = await aesEncrypt(key, VERIFIER_PLAINTEXT);
  return {
    meta: {
      v: 1,
      salt: toBase64(salt),
      iterations: PBKDF2_ITERATIONS,
      verifier: toBase64(concatBytes(iv, ct)),
    },
    key,
  };
}

/** Verifica o PIN contra os metadados. Retorna a chave se estiver correto, ou null. */
export async function openVaultWithPin(meta: VaultMeta, pin: string): Promise<CryptoKey | null> {
  try {
    const key = await deriveAesKey(pin, fromBase64(meta.salt), meta.iterations);
    const combined = fromBase64(meta.verifier);
    const iv = combined.subarray(0, IV_BYTES);
    const ct = combined.subarray(IV_BYTES);
    const plain = await aesDecrypt(key, iv, ct);
    return plain === VERIFIER_PLAINTEXT ? key : null;
  } catch {
    return null;
  }
}

/** Cifra um valor para o IndexedDB. Com o cofre bloqueado, falha em vez de gravar em texto puro. */
export async function encodeVaultValue(storageKey: string, value: string): Promise<string> {
  if (!isVaultEnabled()) return value;
  if (!activeKey) throw new Error('Cofre bloqueado: não é possível gravar dados protegidos.');
  const { iv, ct } = await aesEncrypt(activeKey, value, storageKey);
  return VAULT_ENCRYPTED_PREFIX + toBase64(concatBytes(iv, ct));
}

/**
 * Decifra um valor lido do IndexedDB.
 * - Valor sem prefixo: legado em texto puro, retorna como está.
 * - Valor cifrado com o cofre bloqueado ou corrompido: retorna null (o item é ignorado).
 */
export async function decodeVaultValue(storageKey: string, stored: string): Promise<string | null> {
  if (!stored.startsWith(VAULT_ENCRYPTED_PREFIX)) return stored;
  if (!activeKey) return null;
  try {
    const combined = fromBase64(stored.slice(VAULT_ENCRYPTED_PREFIX.length));
    const iv = combined.subarray(0, IV_BYTES);
    const ct = combined.subarray(IV_BYTES);
    return await aesDecrypt(activeKey, iv, ct, storageKey);
  } catch {
    console.warn(`[Bibicar Vault] Não foi possível decifrar '${storageKey}'.`);
    return null;
  }
}

/** Cache best-effort no localStorage. Com o cofre ligado, não grava dados em texto puro ali. */
export function writeLocalCache(key: string, value: string): boolean {
  if (isVaultEnabled()) return false;
  if (typeof localStorage === 'undefined') return false;
  localStorage.setItem(key, value);
  return true;
}

// ---------- Bloqueio automático por inatividade ----------
// Preferência não secreta: fica fora do cofre. Só tem efeito com a senha de acesso ativa.
export const AUTOLOCK_KEY = 'bibicar_vault_autolock_min';
export const AUTOLOCK_DEFAULT_MINUTES = 15;
export const AUTOLOCK_OPTIONS = [0, 5, 15, 30] as const; // 0 = nunca
export const AUTOLOCK_CHANGED_EVENT = 'bibicar:autolock-changed';

export function getAutoLockMinutes(): number {
  try {
    if (typeof localStorage === 'undefined') return AUTOLOCK_DEFAULT_MINUTES;
    const raw = localStorage.getItem(AUTOLOCK_KEY);
    if (raw === null) return AUTOLOCK_DEFAULT_MINUTES;
    const value = Number(raw);
    return (AUTOLOCK_OPTIONS as readonly number[]).includes(value) ? value : AUTOLOCK_DEFAULT_MINUTES;
  } catch {
    return AUTOLOCK_DEFAULT_MINUTES;
  }
}

export function setAutoLockMinutes(minutes: number): void {
  if (!(AUTOLOCK_OPTIONS as readonly number[]).includes(minutes)) {
    throw new Error('Tempo de bloqueio inválido.');
  }
  localStorage.setItem(AUTOLOCK_KEY, String(minutes));
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(AUTOLOCK_CHANGED_EVENT));
}

/** Verdadeiro quando passou do tempo configurado sem atividade. Tempo 0 nunca bloqueia. */
export function isInactive(lastActivityMs: number, nowMs: number, minutes: number): boolean {
  if (minutes <= 0) return false;
  return nowMs - lastActivityMs >= minutes * 60_000;
}
