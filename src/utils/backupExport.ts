/**
 * backupExport.ts
 * Exportação e importação de backups protegidos por senha.
 * Todo backup exportado pede uma senha, a menos que o usuário escolha explicitamente seguir sem ela.
 */

import { downloadJsonFile } from './safeStorage';
import { askSecret } from './secretPrompt';
import {
  BACKUP_MIN_PASSWORD_LENGTH,
  decryptBackupText,
  encryptBackupText,
  isEncryptedBackupText,
  parseEncryptedBackup,
} from './backupCrypto';

export class BackupCancelledError extends Error {
  constructor() {
    super('Operação cancelada pelo usuário.');
    this.name = 'BackupCancelledError';
  }
}

/**
 * Pede a senha do backup e grava o arquivo.
 * Retorna false se o usuário cancelar. Lança erro se a cifragem falhar.
 */
export async function exportBackupFile(filename: string, payload: object): Promise<boolean> {
  const answer = await askSecret({
    title: 'Proteger o backup com senha',
    description:
      `Escolha uma senha com pelo menos ${BACKUP_MIN_PASSWORD_LENGTH} caracteres. ` +
      'Ela será pedida para restaurar este backup. Se ela for esquecida, o backup não poderá ser aberto.',
    confirm: true,
    minLength: BACKUP_MIN_PASSWORD_LENGTH,
    allowPlain: true,
    submitLabel: 'Exportar cifrado',
  });

  if (!answer) return false;

  if (answer.kind === 'plain') {
    downloadJsonFile(filename, payload);
    return true;
  }

  const envelope = await encryptBackupText(JSON.stringify(payload), answer.value);
  downloadJsonFile(filename, envelope);
  return true;
}

/**
 * Devolve o JSON de um arquivo de backup pronto para validação.
 * Se o arquivo estiver cifrado, pede a senha (repete enquanto estiver errada, até o usuário cancelar).
 */
export async function resolveBackupContent(raw: string): Promise<string> {
  if (!isEncryptedBackupText(raw)) return raw;

  const envelope = parseEncryptedBackup(raw);
  let description = 'Este backup está protegido por senha. Informe a senha usada na exportação.';

  for (;;) {
    const answer = await askSecret({
      title: 'Senha do backup',
      description,
      submitLabel: 'Abrir backup',
    });
    if (!answer || answer.kind !== 'password') throw new BackupCancelledError();

    try {
      return await decryptBackupText(envelope, answer.value);
    } catch {
      description = 'Senha incorreta. Tente novamente ou cancele a importação.';
    }
  }
}
