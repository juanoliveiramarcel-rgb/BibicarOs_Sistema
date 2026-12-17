'use strict';
/**
 * electron-storage.cjs
 * Armazenamento em disco do Bibicar OS (Electron) com cifragem em repouso.
 *
 * - Cada chave é gravada como `<chave>.enc`, cifrada com o `safeStorage` do Electron
 *   (chave guardada no cofre do sistema operacional).
 * - Arquivos legados `<chave>.json` (texto puro) são migrados automaticamente
 *   para `.enc` na inicialização, somente quando a cifragem está disponível.
 * - Se a cifragem não estiver disponível (ou o backend do Linux for `basic_text`),
 *   o app continua funcionando em texto puro e informa o status ao usuário.
 *   Nesse caso, nunca sobrescreve um `.enc` existente com texto puro.
 *
 * Este módulo não importa o 'electron' diretamente: o `safeStorage` é injetado,
 * o que permite testá-lo com um substituto.
 */

const fs = require('fs');
const path = require('path');

const MAGIC = Buffer.from('BBOS1\n', 'utf8');
const ENC_EXT = '.enc';
const LEGACY_EXT = '.json';

/**
 * 'ok'          -> cifragem disponível e segura
 * 'weak'        -> backend do Linux sem cofre real (basic_text): não cifra
 * 'unavailable' -> cifragem indisponível neste sistema
 */
function getEncryptionStatus(safeStorage) {
  try {
    if (!safeStorage || typeof safeStorage.isEncryptionAvailable !== 'function') return 'unavailable';
    if (!safeStorage.isEncryptionAvailable()) return 'unavailable';
    if (typeof safeStorage.getSelectedStorageBackend === 'function') {
      const backend = safeStorage.getSelectedStorageBackend();
      if (backend === 'basic_text') return 'weak';
      if (backend === 'unknown') return 'unavailable';
    }
    return 'ok';
  } catch {
    return 'unavailable';
  }
}

function isEncryptedBuffer(buf) {
  return Buffer.isBuffer(buf) && buf.length > MAGIC.length && buf.subarray(0, MAGIC.length).equals(MAGIC);
}

function encodeContent(safeStorage, text) {
  return Buffer.concat([MAGIC, safeStorage.encryptString(text)]);
}

function decodeContent(safeStorage, buf) {
  if (!isEncryptedBuffer(buf)) {
    throw new Error('Formato de arquivo cifrado inválido.');
  }
  return safeStorage.decryptString(buf.subarray(MAGIC.length));
}

function writeAtomicFile(filePath, content) {
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, content);
  fs.renameSync(tmpPath, filePath);
}

function unlinkIfExists(filePath) {
  if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
}

/**
 * Cria o armazenamento de um diretório.
 * @param {{ dir: string, safeStorage: any, isValidKey: (key: string) => boolean }} options
 */
function createEncryptedFileStore({ dir, safeStorage, isValidKey }) {
  const status = getEncryptionStatus(safeStorage);
  const canEncrypt = status === 'ok';

  const encPath = (key) => path.join(dir, key + ENC_EXT);
  const legacyPath = (key) => path.join(dir, key + LEGACY_EXT);

  function assertKey(key) {
    if (!isValidKey(key)) {
      throw new Error(`Chave de armazenamento inválida: ${String(key)}`);
    }
  }

  function listKeys() {
    const keys = new Set();
    for (const file of fs.readdirSync(dir)) {
      if (file.endsWith(ENC_EXT)) keys.add(file.slice(0, -ENC_EXT.length));
      else if (file.endsWith(LEGACY_EXT)) keys.add(file.slice(0, -LEGACY_EXT.length));
    }
    return [...keys].filter((k) => isValidKey(k));
  }

  /** Lê uma chave. Retorna null se não existir. Lança erro se o arquivo cifrado não puder ser aberto. */
  function readKey(key) {
    assertKey(key);
    if (fs.existsSync(encPath(key))) {
      return decodeContent(safeStorage, fs.readFileSync(encPath(key)));
    }
    if (fs.existsSync(legacyPath(key))) {
      return fs.readFileSync(legacyPath(key), 'utf8');
    }
    return null;
  }

  /** Grava uma chave, cifrando quando possível. */
  function writeKey(key, text) {
    assertKey(key);
    if (canEncrypt) {
      writeAtomicFile(encPath(key), encodeContent(safeStorage, text));
      unlinkIfExists(legacyPath(key));
      return;
    }
    // Sem cifragem: nunca substitui dados cifrados por texto puro (evita perda silenciosa)
    if (fs.existsSync(encPath(key))) {
      throw new Error(
        'Os dados desta chave estão cifrados, mas a cifragem do sistema não está disponível. Gravação cancelada para preservar os dados.'
      );
    }
    writeAtomicFile(legacyPath(key), text);
  }

  function removeKey(key) {
    assertKey(key);
    unlinkIfExists(encPath(key));
    unlinkIfExists(legacyPath(key));
  }

  /** Converte arquivos legados em texto puro para o formato cifrado. Retorna quantos foram migrados. */
  function migrateLegacyFiles() {
    if (!canEncrypt) return { migrated: 0, errors: [] };
    let migrated = 0;
    const errors = [];
    for (const file of fs.readdirSync(dir)) {
      if (!file.endsWith(LEGACY_EXT)) continue;
      const key = file.slice(0, -LEGACY_EXT.length);
      if (!isValidKey(key)) continue;
      try {
        const text = fs.readFileSync(legacyPath(key), 'utf8');
        writeKey(key, text); // grava .enc e remove o .json
        migrated++;
      } catch (err) {
        errors.push({ key, error: err instanceof Error ? err.message : String(err) });
      }
    }
    return { migrated, errors };
  }

  /** Mede o tamanho em disco de cada chave (considerando o arquivo que existe). */
  function measureKeys() {
    const items = [];
    for (const key of listKeys()) {
      const file = fs.existsSync(encPath(key)) ? encPath(key) : legacyPath(key);
      try {
        items.push({ key, bytes: fs.statSync(file).size, encrypted: file === encPath(key) });
      } catch {
        // arquivo inacessível: ignora
      }
    }
    return items;
  }

  return {
    status,
    canEncrypt,
    listKeys,
    readKey,
    writeKey,
    removeKey,
    migrateLegacyFiles,
    measureKeys,
  };
}

module.exports = {
  MAGIC,
  getEncryptionStatus,
  isEncryptedBuffer,
  createEncryptedFileStore,
};
