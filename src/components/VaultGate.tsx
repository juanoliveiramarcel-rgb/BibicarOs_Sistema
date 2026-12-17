import React, { useEffect, useRef, useState } from 'react';
import {
  AUTOLOCK_CHANGED_EVENT,
  getAutoLockMinutes,
  isInactive,
  isVaultEnabled,
  isVaultUnlocked,
} from '../utils/vault';
import { unlockVault } from '../utils/vaultService';

const ACTIVITY_EVENTS = ['pointerdown', 'keydown', 'touchstart', 'scroll'] as const;
const INACTIVITY_CHECK_MS = 15_000;

/**
 * Envolve o app. Se a senha de acesso estiver ativa e o cofre ainda não foi aberto nesta sessão,
 * mostra a tela de desbloqueio em vez do app. Sem a senha ativa, não faz nada.
 */
export const VaultGate: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [unlocked, setUnlocked] = useState<boolean>(() => !isVaultEnabled() || isVaultUnlocked());
  const [autoLockMinutes, setAutoLockMinutes] = useState<number>(() => getAutoLockMinutes());
  const lastActivity = useRef<number>(Date.now());

  // Bloqueio por inatividade: recarregar a página apaga os dados da memória.
  useEffect(() => {
    const onChange = () => setAutoLockMinutes(getAutoLockMinutes());
    window.addEventListener(AUTOLOCK_CHANGED_EVENT, onChange);
    return () => window.removeEventListener(AUTOLOCK_CHANGED_EVENT, onChange);
  }, []);

  useEffect(() => {
    if (!unlocked || !isVaultEnabled() || autoLockMinutes <= 0) return;
    lastActivity.current = Date.now();
    const mark = () => {
      lastActivity.current = Date.now();
    };
    ACTIVITY_EVENTS.forEach((ev) => window.addEventListener(ev, mark, { passive: true }));
    const timer = window.setInterval(() => {
      if (isInactive(lastActivity.current, Date.now(), autoLockMinutes)) {
        window.location.reload();
      }
    }, INACTIVITY_CHECK_MS);
    return () => {
      ACTIVITY_EVENTS.forEach((ev) => window.removeEventListener(ev, mark));
      window.clearInterval(timer);
    };
  }, [unlocked, autoLockMinutes]);

  if (unlocked) return <>{children}</>;
  return <LockScreen onUnlocked={() => setUnlocked(true)} />;
};

const LockScreen: React.FC<{ onUnlocked: () => void }> = ({ onUnlocked }) => {
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    const result = await unlockVault(pin);
    setBusy(false);
    if (result.success) {
      onUnlocked();
    } else {
      setError(result.error ?? 'Não foi possível desbloquear.');
      setPin('');
    }
  };

  // Recuperação sem a senha: a única saída é apagar os dados deste navegador.
  const resetBrowserData = async () => {
    const confirmed = window.confirm(
      'Esquecer a senha apaga TODOS os dados deste navegador (ordens, clientes, caixa, estoque). ' +
        'Só continue se tiver um backup exportado e a senha do backup. Apagar agora?'
    );
    if (!confirmed) return;
    try {
      localStorage.clear();
    } catch {
      // ignora
    }
    await new Promise<void>((resolve) => {
      const req = indexedDB.deleteDatabase('bibicar_os_db');
      req.onsuccess = () => resolve();
      req.onerror = () => resolve();
      req.onblocked = () => resolve();
    });
    window.location.reload();
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-950 p-4 text-slate-100 font-sans">
      <form onSubmit={submit} className="w-full max-w-sm space-y-5 rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-2xl">
        <div className="space-y-1 text-center">
          <h1 className="text-xl font-semibold">Bibicar OS</h1>
          <p className="text-sm text-slate-400">Informe a senha de acesso para abrir os dados.</p>
        </div>

        <input
          type="password"
          autoFocus
          autoComplete="current-password"
          aria-label="Senha de acesso"
          value={pin}
          onChange={(e) => setPin(e.target.value)}
          disabled={busy}
          className="w-full rounded-lg border border-slate-600 bg-slate-800 px-3 py-2 text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
        />

        {error && <p role="alert" className="text-sm text-red-400">{error}</p>}

        <button
          type="submit"
          disabled={busy || pin.length === 0}
          className="w-full rounded-lg bg-sky-600 py-2 font-medium text-white hover:bg-sky-500 disabled:opacity-50"
        >
          {busy ? 'Verificando…' : 'Desbloquear'}
        </button>

        <button type="button" onClick={resetBrowserData} className="w-full text-xs text-slate-500 underline hover:text-red-400">
          Esqueci a senha (apaga os dados deste navegador)
        </button>
      </form>
    </div>
  );
};
