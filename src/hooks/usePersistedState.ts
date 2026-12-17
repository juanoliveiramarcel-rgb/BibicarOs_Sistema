import { useEffect, useState, type Dispatch, type SetStateAction } from 'react';
import type { SafeWriteResult } from '../utils/safeStorage';

/**
 * Estado React gravado no armazenamento sempre que muda.
 *
 * A gravação só começa depois da hidratação inicial (`hydrated`), para não
 * sobrescrever dados salvos com o valor padrão durante o carregamento.
 * Falhas são registradas no console com `label`, sem bloquear a tela.
 *
 * `persist` deve ser uma função estável (definida fora do componente).
 */
export function usePersistedState<T>(
  initial: () => T,
  hydrated: boolean,
  persist: (value: T) => Promise<SafeWriteResult>,
  label: string,
): [T, Dispatch<SetStateAction<T>>] {
  const [value, setValue] = useState<T>(initial);

  useEffect(() => {
    if (!hydrated) return;
    let active = true;
    void persist(value).then((res) => {
      if (active && !res.success) {
        console.error(`[Bibicar OS] Falha ao persistir ${label}:`, res.error);
      }
    });
    return () => {
      active = false;
    };
  }, [value, hydrated]);

  return [value, setValue];
}
