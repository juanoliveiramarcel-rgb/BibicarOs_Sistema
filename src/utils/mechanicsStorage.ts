import { MechanicProfile } from '../types';
import { clampPercentage } from './financialCalculations';
import { generateId } from './id';
import { safeSetItem, type SafeWriteResult } from './safeStorage';
import { getAuthoritativeItem } from './diskStorage';

export type { MechanicProfile };

const STORAGE_KEY = 'bibicar_mechanics';
export const MECHANICS_UPDATED_EVENT = 'bibicar_mechanics_changed';

export const DEFAULT_MECHANICS: MechanicProfile[] = [
  {
    id: 'mec-1',
    nome: 'Beto',
    comissaoTaxa: 30,
    telefone: '(11) 98765-4321',
    especialidade: 'Mecânica Geral, Freios & Suspensão',
    chavePix: 'beto.mecanico@bibicar.com.br',
    ativo: true,
    dataCadastro: '2024-01-10',
  },
  {
    id: 'mec-2',
    nome: 'Marcos',
    comissaoTaxa: 30,
    telefone: '(11) 97654-3210',
    especialidade: 'Injeção Eletrônica, Motor & Câmbio',
    chavePix: '11976543210',
    ativo: true,
    dataCadastro: '2024-01-15',
  },
];

function persistDefaultMechanics(): void {
  void safeSetItem(STORAGE_KEY, JSON.stringify(DEFAULT_MECHANICS)).then((res) => {
    if (!res.success) {
      console.error('[Bibicar OS] Falha ao inicializar lista padrão de mecânicos:', res.error);
    }
  });
}

export function getStoredMechanics(): MechanicProfile[] {
  try {
    const raw = getAuthoritativeItem(STORAGE_KEY);
    if (!raw) {
      persistDefaultMechanics();
      return DEFAULT_MECHANICS;
    }
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed;
    }
    persistDefaultMechanics();
    return DEFAULT_MECHANICS;
  } catch (err) {
    console.warn('Erro ao ler mecânicos do armazenamento:', err);
    return DEFAULT_MECHANICS;
  }
}

export async function saveStoredMechanics(mechanics: MechanicProfile[]): Promise<SafeWriteResult> {
  const serialized = JSON.stringify(mechanics);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(MECHANICS_UPDATED_EVENT, { detail: mechanics }));
  }
  const res = await safeSetItem(STORAGE_KEY, serialized);
  if (!res.success) {
    console.error('[Bibicar OS] Falha real ao salvar mecânicos:', res.error);
  }
  return res;
}

export function addStoredMechanic(
  data: Omit<MechanicProfile, 'id' | 'dataCadastro'>
): MechanicProfile {
  const current = getStoredMechanics();
  const newMechanic: MechanicProfile = {
    ...data,
    comissaoTaxa: clampPercentage(data.comissaoTaxa, 30),
    id: generateId('mec'),
    dataCadastro: new Date().toISOString().split('T')[0],
  };

  const updated = [...current, newMechanic];
  void saveStoredMechanics(updated);
  return newMechanic;
}

export function updateStoredMechanic(
  id: string,
  updates: Partial<Omit<MechanicProfile, 'id'>>
): MechanicProfile[] {
  const current = getStoredMechanics();
  const safeUpdates =
    updates.comissaoTaxa !== undefined
      ? { ...updates, comissaoTaxa: clampPercentage(updates.comissaoTaxa, 30) }
      : updates;
  const updated = current.map((m) => (m.id === id ? { ...m, ...safeUpdates } : m));
  void saveStoredMechanics(updated);
  return updated;
}

export function deleteStoredMechanic(id: string): MechanicProfile[] {
  const current = getStoredMechanics();
  const updated = current.filter((m) => m.id !== id);
  void saveStoredMechanics(updated);
  return updated;
}
