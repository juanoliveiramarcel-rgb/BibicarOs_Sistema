import React, { useEffect, useState } from 'react';
import { setSecretPromptListener, type SecretPromptRequest } from '../utils/secretPrompt';

/**
 * Janela de senha usada pelos backups. Montada uma única vez, fora do ErrorBoundary,
 * para continuar funcionando inclusive na tela de recuperação de falhas.
 */
export const SecretPromptHost: React.FC = () => {
  const [request, setRequest] = useState<SecretPromptRequest | null>(null);

  useEffect(() => {
    setSecretPromptListener((next) => setRequest(next));
    return () => setSecretPromptListener(null);
  }, []);

  if (!request) return null;

  return <SecretPromptDialog key={Date.now()} request={request} onDone={() => setRequest(null)} />;
};

const SecretPromptDialog: React.FC<{ request: SecretPromptRequest; onDone: () => void }> = ({
  request,
  onDone,
}) => {
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [error, setError] = useState<string | null>(null);

  const finish = (result: Parameters<SecretPromptRequest['resolve']>[0]) => {
    request.resolve(result);
    onDone();
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const min = request.minLength ?? 1;
    if (password.length < min) {
      setError(`A senha precisa ter pelo menos ${min} caracteres.`);
      return;
    }
    if (request.confirm && password !== repeat) {
      setError('As senhas não conferem.');
      return;
    }
    finish({ kind: 'password', value: password });
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4" role="dialog" aria-modal="true">
      <form
        onSubmit={submit}
        className="w-full max-w-md rounded-2xl border border-slate-700 bg-slate-900 p-6 text-slate-100 shadow-2xl space-y-4"
      >
        <h2 className="text-lg font-semibold">{request.title}</h2>
        {request.description && <p className="text-sm text-slate-300">{request.description}</p>}

        <div className="space-y-2">
          <label className="block text-xs font-medium uppercase tracking-wide text-slate-400" htmlFor="secret-prompt-input">
            Senha
          </label>
          <input
            id="secret-prompt-input"
            type="password"
            autoFocus
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full rounded-lg border border-slate-600 bg-slate-800 px-3 py-2 text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
          />
          {request.confirm && (
            <>
              <label className="block text-xs font-medium uppercase tracking-wide text-slate-400" htmlFor="secret-prompt-repeat">
                Repita a senha
              </label>
              <input
                id="secret-prompt-repeat"
                type="password"
                autoComplete="new-password"
                value={repeat}
                onChange={(e) => setRepeat(e.target.value)}
                className="w-full rounded-lg border border-slate-600 bg-slate-800 px-3 py-2 text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
            </>
          )}
          {error && <p className="text-sm text-red-400">{error}</p>}
        </div>

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={() => finish(null)}
            className="rounded-lg border border-slate-600 px-4 py-2 text-sm text-slate-200 hover:bg-slate-800"
          >
            Cancelar
          </button>
          {request.allowPlain && (
            <button
              type="button"
              onClick={() => finish({ kind: 'plain' })}
              className="rounded-lg border border-amber-700 px-4 py-2 text-sm text-amber-300 hover:bg-amber-950/40"
            >
              Exportar sem senha
            </button>
          )}
          <button type="submit" className="rounded-lg bg-sky-600 px-4 py-2 text-sm font-medium text-white hover:bg-sky-500">
            {request.submitLabel ?? 'Confirmar'}
          </button>
        </div>
      </form>
    </div>
  );
};
