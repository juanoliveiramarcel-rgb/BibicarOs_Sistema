/**
 * backupCrypto.ts
 * Cifragem dos arquivos de backup (.json) com senha escolhida na exportação.
 * Usa PBKDF2-SHA256 + AES-256-GCM. A senha do backup é independente do PIN de acesso.
 */

import {
  PBKDF2_ITERATIONS,
  SALT_BYTES,
  aesDecrypt,
  aesEncrypt,
  deriveAesKey,
  fromBase64,
  randomBytes,
  toBase64,
} from './crypto';

export const ENCRYPTED_BACKUP_FORMAT = 'bibicar-encrypted-v1';
export const BACKUP_MIN_PASSWORD_LENGTH = 8;

export interface EncryptedBackupEnvelope {
  app: 'Bibicar OS';
  format: typeof ENCRYPTED_BACKUP_FORMAT;
  exportDate: string;
  kdf: { name: 'PBKDF2'; hash: 'SHA-256'; iterations: number; salt: string };
  cipher: { name: 'AES-GCM'; iv: string };
  data: string; // base64 do texto cifrado
}

export function isEncryptedBackupEnvelope(value: unknown): value is EncryptedBackupEnvelope {
  if (!value || typeof value !== 'object') return false;
  const v = value as Partial<EncryptedBackupEnvelope>;
  return v.format === ENCRYPTED_BACKUP_FORMAT && typeof v.data === 'string' && !!v.kdf && !!v.cipher;
}

/** Indica se o texto bruto de um arquivo é um backup cifrado (sem parsear o conteúdo completo). */
export function isEncryptedBackupText(raw: string): boolean {
  return raw.includes(`"format"`) && raw.includes(ENCRYPTED_BACKUP_FORMAT);
}

export async function encryptBackupText(
  plainJson: string,
  password: string,
  exportDate = new Date().toISOString()
): Promise<EncryptedBackupEnvelope> {
  if (password.length < BACKUP_MIN_PASSWORD_LENGTH) {
    throw new Error(`A senha do backup precisa ter pelo menos ${BACKUP_MIN_PASSWORD_LENGTH} caracteres.`);
  }
  const salt = randomBytes(SALT_BYTES);
  const key = await deriveAesKey(password, salt, PBKDF2_ITERATIONS);
  const { iv, ct } = await aesEncrypt(key, plainJson, ENCRYPTED_BACKUP_FORMAT);
  return {
    app: 'Bibicar OS',
    format: ENCRYPTED_BACKUP_FORMAT,
    exportDate,
    kdf: { name: 'PBKDF2', hash: 'SHA-256', iterations: PBKDF2_ITERATIONS, salt: toBase64(salt) },
    cipher: { name: 'AES-GCM', iv: toBase64(iv) },
    data: toBase64(ct),
  };
}

/** Decifra um envelope. Lança erro genérico se a senha estiver errada ou o arquivo corrompido. */
export async function decryptBackupText(envelope: EncryptedBackupEnvelope, password: string): Promise<string> {
  try {
    const key = await deriveAesKey(password, fromBase64(envelope.kdf.salt), envelope.kdf.iterations);
    return await aesDecrypt(
      key,
      fromBase64(envelope.cipher.iv),
      fromBase64(envelope.data),
      ENCRYPTED_BACKUP_FORMAT
    );
  } catch {
    throw new Error('Senha incorreta ou arquivo de backup corrompido.');
  }
}

/** Faz o parse de um arquivo cifrado. Lança erro se o conteúdo não for um envelope válido. */
export function parseEncryptedBackup(raw: string): EncryptedBackupEnvelope {
  const parsed: unknown = JSON.parse(raw);
  if (!isEncryptedBackupEnvelope(parsed)) {
    throw new Error('Arquivo de backup cifrado inválido.');
  }
  return parsed;
}
