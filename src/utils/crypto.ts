/**
 * crypto.ts
 * Primitivas criptográficas do Bibicar OS (Web Crypto API).
 * - Derivação de chave: PBKDF2-SHA256
 * - Cifragem: AES-256-GCM (com dados adicionais vinculados ao contexto, ex.: nome da chave)
 */

export const PBKDF2_ITERATIONS = 310_000;
export const SALT_BYTES = 16;
export const IV_BYTES = 12;

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

export function randomBytes(length: number): Uint8Array {
  const out = new Uint8Array(length);
  crypto.getRandomValues(out);
  return out;
}

export function toBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export function fromBase64(value: string): Uint8Array {
  const binary = atob(value);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

export async function deriveAesKey(
  password: string,
  salt: Uint8Array,
  iterations: number = PBKDF2_ITERATIONS
): Promise<CryptoKey> {
  const baseKey = await crypto.subtle.importKey(
    'raw',
    textEncoder.encode(password),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: salt as BufferSource, iterations, hash: 'SHA-256' },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export interface AesCiphertext {
  iv: Uint8Array;
  ct: Uint8Array;
}

/** Cifra texto com AES-GCM. `aad` liga o texto a um contexto (ex.: a chave do IndexedDB). */
export async function aesEncrypt(key: CryptoKey, plaintext: string, aad?: string): Promise<AesCiphertext> {
  const iv = randomBytes(IV_BYTES);
  const params: AesGcmParams = { name: 'AES-GCM', iv: iv as BufferSource };
  if (aad !== undefined) params.additionalData = textEncoder.encode(aad) as BufferSource;
  const ct = new Uint8Array(await crypto.subtle.encrypt(params, key, textEncoder.encode(plaintext)));
  return { iv, ct };
}

/** Decifra AES-GCM. Lança erro se a chave, o contexto (aad) ou os dados estiverem errados. */
export async function aesDecrypt(
  key: CryptoKey,
  iv: Uint8Array,
  ct: Uint8Array,
  aad?: string
): Promise<string> {
  const params: AesGcmParams = { name: 'AES-GCM', iv: iv as BufferSource };
  if (aad !== undefined) params.additionalData = textEncoder.encode(aad) as BufferSource;
  const plain = await crypto.subtle.decrypt(params, key, ct as BufferSource);
  return textDecoder.decode(plain);
}

export function concatBytes(a: Uint8Array, b: Uint8Array): Uint8Array {
  const out = new Uint8Array(a.length + b.length);
  out.set(a, 0);
  out.set(b, a.length);
  return out;
}
