import {
  diskGetAll,
  diskSyncAll,
  getAuthoritativeItem,
  isDesktopApp,
  removeMemoryItem,
  setMemoryItem,
} from './diskStorage';
import { idbGetAllKeys, idbSyncAllFromMap } from './indexedDbStorage';
import { safeRemoveItem, safeSetItem, type SafeWriteResult } from './safeStorage';
import { writeLocalCache } from './vault';

/**
 * Lista restrita de chaves permitidas para importação/restauração de backup.
 * Impede poluição de armazenamento ou sobrescrita de chaves arbitrárias.
 */
export const ALLOWED_BACKUP_KEYS = [
  'bibicar_config',
  'bibicar_os_data',
  'bibicar_inventory',
  'bibicar_cash_register',
  'bibicar_bills',
  'bibicar_mechanics',
  'bibicar_catalog_services',
  'bibicar_catalog_parts',
] as const;

export type AllowedBackupKey = (typeof ALLOWED_BACKUP_KEYS)[number];

const ALLOWED_KEY_SET = new Set<string>(ALLOWED_BACKUP_KEYS);
const DANGEROUS_KEYS = new Set<string>(['__proto__', 'constructor', 'prototype']);

export interface StorageAdapter {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => SafeWriteResult | Promise<SafeWriteResult>;
  removeItem: (key: string) => void | SafeWriteResult | Promise<void | SafeWriteResult>;
}

const defaultStorageAdapter: StorageAdapter = {
  getItem: (key: string) => getAuthoritativeItem(key),
  setItem: (key: string, value: string) => safeSetItem(key, value),
  removeItem: (key: string) => safeRemoveItem(key),
};

function isPlainObject(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

function parseModuleValue(rawValue: unknown): { ok: true; value: unknown; serialized: string } | { ok: false; error: string } {
  if (rawValue === null || rawValue === undefined) {
    return { ok: true, value: null, serialized: 'null' };
  }

  if (typeof rawValue === 'string') {
    const trimmed = rawValue.trim();
    if (!trimmed) {
      return { ok: false, error: 'Conteúdo vazio.' };
    }
    try {
      const parsed = JSON.parse(trimmed);
      return { ok: true, value: parsed, serialized: JSON.stringify(parsed) };
    } catch {
      return { ok: false, error: 'JSON interno malformado.' };
    }
  }

  if (typeof rawValue === 'object') {
    return { ok: true, value: rawValue, serialized: JSON.stringify(rawValue) };
  }

  return { ok: false, error: 'Tipo de dado inesperado para módulo de backup.' };
}

function validateModuleSchema(key: AllowedBackupKey, parsedValue: unknown): string | null {
  switch (key) {
    case 'bibicar_config':
      if (!isPlainObject(parsedValue)) {
        return 'O módulo de configurações (bibicar_config) deve ser um objeto JSON válido.';
      }
      return null;

    case 'bibicar_os_data':
      if (!Array.isArray(parsedValue)) {
        return 'O módulo de Ordens de Serviço (bibicar_os_data) deve ser uma lista.';
      }
      if (!parsedValue.every((item) => isPlainObject(item) && (typeof item.id === 'string' || typeof item.numeroOS === 'string'))) {
        return 'Uma ou mais Ordens de Serviço possuem estrutura inválida.';
      }
      return null;

    case 'bibicar_inventory':
      if (!Array.isArray(parsedValue)) {
        return 'O módulo de estoque (bibicar_inventory) deve ser uma lista.';
      }
      if (!parsedValue.every((item) => isPlainObject(item) && typeof item.descricao === 'string')) {
        return 'Um ou mais itens do estoque possuem estrutura inválida.';
      }
      return null;

    case 'bibicar_cash_register':
      if (parsedValue !== null && (!isPlainObject(parsedValue) || !Array.isArray(parsedValue.movimentacoes))) {
        return 'O módulo de caixa diário (bibicar_cash_register) possui estrutura inválida.';
      }
      return null;

    case 'bibicar_bills':
      if (!Array.isArray(parsedValue)) {
        return 'O módulo de contas a pagar/receber (bibicar_bills) deve ser uma lista.';
      }
      if (!parsedValue.every((item) => isPlainObject(item) && typeof item.descricao === 'string')) {
        return 'Uma ou mais contas financeiras possuem estrutura inválida.';
      }
      return null;

    case 'bibicar_mechanics':
      if (!Array.isArray(parsedValue)) {
        return 'O módulo de mecânicos (bibicar_mechanics) deve ser uma lista.';
      }
      if (!parsedValue.every((item) => isPlainObject(item) && typeof item.nome === 'string')) {
        return 'Um ou mais cadastros de mecânicos possuem estrutura inválida.';
      }
      return null;

    case 'bibicar_catalog_services':
    case 'bibicar_catalog_parts':
      if (!Array.isArray(parsedValue) || !parsedValue.every((item) => isPlainObject(item))) {
        return `O catálogo (${key}) possui estrutura inválida.`;
      }
      return null;

    default:
      return 'Chave não reconhecida.';
  }
}

export interface ValidatedBackupResult {
  valid: true;
  format: 'v2' | 'legacy_orders';
  modules: Partial<Record<AllowedBackupKey, string | null>>;
  parsedData: Partial<Record<AllowedBackupKey, unknown>>;
  ignoredKeys: string[];
  restoredModulesCount: number;
}

export interface InvalidBackupResult {
  valid: false;
  error: string;
}

/**
 * Valida integralmente um JSON de backup antes de qualquer escrita em armazenamento.
 */
export function validateAndParseBackup(rawJson: string): ValidatedBackupResult | InvalidBackupResult {
  if (!rawJson || !rawJson.trim()) {
    return { valid: false, error: 'O arquivo de backup está vazio.' };
  }

  let parsedRoot: unknown;
  try {
    parsedRoot = JSON.parse(rawJson);
  } catch {
    return { valid: false, error: 'O arquivo selecionado não é um JSON válido ou está corrompido.' };
  }

  // Formato legado: array direto de Ordens de Serviço
  if (Array.isArray(parsedRoot)) {
    const schemaErr = validateModuleSchema('bibicar_os_data', parsedRoot);
    if (schemaErr) {
      return { valid: false, error: schemaErr };
    }
    const serialized = JSON.stringify(parsedRoot);
    return {
      valid: true,
      format: 'legacy_orders',
      modules: { bibicar_os_data: serialized },
      parsedData: { bibicar_os_data: parsedRoot },
      ignoredKeys: [],
      restoredModulesCount: 1,
    };
  }

  // Formato completo v2.0: { app: 'Bibicar OS', data: { ... } }
  if (!isPlainObject(parsedRoot) || !isPlainObject(parsedRoot.data)) {
    return {
      valid: false,
      error: 'Estrutura de backup não reconhecida. Selecione um arquivo .json gerado pelo Bibicar OS.',
    };
  }

  const rawData = parsedRoot.data;
  const modules: Partial<Record<AllowedBackupKey, string | null>> = {};
  const parsedData: Partial<Record<AllowedBackupKey, unknown>> = {};
  const ignoredKeys: string[] = [];
  let restoredModulesCount = 0;

  for (const [key, rawVal] of Object.entries(rawData)) {
    if (DANGEROUS_KEYS.has(key) || !ALLOWED_KEY_SET.has(key)) {
      ignoredKeys.push(key);
      continue;
    }

    const typedKey = key as AllowedBackupKey;

    if (rawVal === null || rawVal === undefined) {
      if (typedKey === 'bibicar_cash_register') {
        modules[typedKey] = null;
        parsedData[typedKey] = null;
        restoredModulesCount++;
      }
      continue;
    }

    const parsedModule = parseModuleValue(rawVal);
    if (!parsedModule.ok) {
      return {
        valid: false,
        error: `Módulo '${typedKey}' corrompido no backup: ${parsedModule.error}`,
      };
    }

    const schemaErr = validateModuleSchema(typedKey, parsedModule.value);
    if (schemaErr) {
      return { valid: false, error: schemaErr };
    }

    if (parsedModule.value === null && typedKey === 'bibicar_cash_register') {
      modules[typedKey] = null;
      parsedData[typedKey] = null;
    } else {
      modules[typedKey] = parsedModule.serialized;
      parsedData[typedKey] = parsedModule.value;
    }
    restoredModulesCount++;
  }

  if (restoredModulesCount === 0) {
    return {
      valid: false,
      error: 'O arquivo de backup não contém nenhum módulo válido do Bibicar OS para restaurar.',
    };
  }

  return {
    valid: true,
    format: 'v2',
    modules,
    parsedData,
    ignoredKeys,
    restoredModulesCount,
  };
}

export interface AtomicRestoreResult {
  success: boolean;
  restoredModulesCount: number;
  rolledBack: boolean;
  error?: string;
  /** Desktop: dados gravados no disco, mas o espelho IndexedDB falhou (reconciliado na próxima inicialização). */
  mirrorPending?: boolean;
}

/**
 * Executa a gravação atômica de todos os módulos validados no armazenamento.
 * Caso qualquer chave falhe (ex: QuotaExceededError), realiza rollback completo para o estado anterior.
 */
export async function restoreBackupAtomically(
  validated: ValidatedBackupResult,
  adapter: StorageAdapter = defaultStorageAdapter
): Promise<AtomicRestoreResult> {
  const entries = Object.entries(validated.modules) as [AllowedBackupKey, string | null][];
  const previousSnapshot: Record<string, string | null> = {};

  for (const [key] of entries) {
    previousSnapshot[key] = adapter.getItem(key);
  }

  const writtenKeys: string[] = [];

  try {
    for (const [key, value] of entries) {
      if (value === null) {
        await adapter.removeItem(key);
        writtenKeys.push(key);
        continue;
      }

      const res = await adapter.setItem(key, value);
      if (!res.success) {
        // Rollback de todas as chaves já alteradas
        for (const prevKey of writtenKeys) {
          const prevVal = previousSnapshot[prevKey];
          if (prevVal === null) {
            await adapter.removeItem(prevKey);
          } else {
            await adapter.setItem(prevKey, prevVal);
          }
        }
        return {
          success: false,
          restoredModulesCount: 0,
          rolledBack: true,
          error: res.isQuotaError
            ? `Espaço em disco insuficiente ao gravar '${key}'. Nenhuma alteração parcial foi mantida.`
            : `Falha ao gravar o módulo '${key}'. Alterações revertidas com segurança.`,
        };
      }
      writtenKeys.push(key);
    }
  } catch (err) {
    for (const prevKey of writtenKeys) {
      const prevVal = previousSnapshot[prevKey];
      if (prevVal === null) {
        await adapter.removeItem(prevKey);
      } else {
        await adapter.setItem(prevKey, prevVal);
      }
    }
    return {
      success: false,
      restoredModulesCount: 0,
      rolledBack: true,
      error: `Erro inesperado durante a restauração: ${(err as Error).message}. Dados anteriores preservados.`,
    };
  }

  return {
    success: true,
    restoredModulesCount: validated.restoredModulesCount,
    rolledBack: false,
  };
}

/**
 * Restauração ilimitada e atômica diretamente no Disco (Electron) + IndexedDB,
 * permitindo backups maiores que 5 MB sem restrições do localStorage.
 */
export async function restoreBackupUnlimited(
  validated: ValidatedBackupResult
): Promise<AtomicRestoreResult> {
  const entries = Object.entries(validated.modules) as [AllowedBackupKey, string | null][];
  const diskBefore = isDesktopApp() ? await diskGetAll() : {};
  const idbBefore = await idbGetAllKeys();
  const previousSnapshot: Record<string, string | null> = {};

  for (const [key] of entries) {
    previousSnapshot[key] = diskBefore[key] ?? idbBefore[key] ?? getAuthoritativeItem(key);
  }

  // Se estiver no Electron, grava atomicamente direto nos arquivos em HD/SSD
  if (isDesktopApp()) {
    const diskRes = await diskSyncAll(validated.modules);
    if (!diskRes.success) {
      await diskSyncAll(previousSnapshot);
      return {
        success: false,
        restoredModulesCount: 0,
        rolledBack: true,
        error: diskRes.isDiskFull
          ? 'Espaço livre insuficiente no HD/SSD para restaurar este backup. Os dados anteriores foram mantidos.'
          : 'Não foi possível gravar o backup no disco do sistema. Os dados anteriores foram preservados.',
      };
    }
  }

  // Sincroniza IndexedDB (capacidade limitada apenas pelo disco)
  const idbOk = await idbSyncAllFromMap(validated.modules);
  if (!idbOk && !isDesktopApp() && typeof indexedDB !== 'undefined') {
    await idbSyncAllFromMap(previousSnapshot);
    return {
      success: false,
      restoredModulesCount: 0,
      rolledBack: true,
      error: 'Falha ao gravar no banco offline (IndexedDB). Os dados anteriores foram mantidos.',
    };
  }

  // No desktop, o disco é autoritativo: falha no espelho não desfaz a restauração,
  // mas precisa ser reconciliada (reconcileDesktopMirror, na inicialização).
  const mirrorPending = isDesktopApp() && !idbOk;
  if (mirrorPending) {
    console.warn('[Bibicar Storage] Backup gravado no disco; espelho IndexedDB pendente de reconciliação.');
  }

  // Atualiza cache em memória e localStorage best-effort (sem bloquear se passar de 5 MB)
  for (const [key, value] of entries) {
    if (value === null) {
      removeMemoryItem(key);
      try {
        if (typeof localStorage !== 'undefined') localStorage.removeItem(key);
      } catch {
        // ignora
      }
    } else {
      setMemoryItem(key, value);
      try {
        writeLocalCache(key, value);
      } catch {
        try {
          if (typeof localStorage !== 'undefined') localStorage.removeItem(key);
        } catch {
          // ignora
        }
      }
    }
  }

  return {
    success: true,
    restoredModulesCount: validated.restoredModulesCount,
    rolledBack: false,
    mirrorPending,
  };
}

/**
 * Coleta todos os módulos permitidos a partir do cache autoritativo em memória/localStorage
 * (incluindo módulos maiores que 5 MB).
 */
export function collectSyncBackupModules(): Record<AllowedBackupKey, string | null> {
  const data = {} as Record<AllowedBackupKey, string | null>;
  for (const key of ALLOWED_BACKUP_KEYS) {
    data[key] = getAuthoritativeItem(key);
  }
  return data;
}
