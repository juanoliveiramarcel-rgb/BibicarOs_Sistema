/**
 * secretPrompt.ts
 * Pedido de senha sob demanda, usado pela exportação e importação de backups.
 * A janela é renderizada por SecretPromptHost (components/SecretPromptModal.tsx), montado uma única vez no app.
 * Sem host montado, askSecret devolve null (equivale a cancelar).
 */

export interface SecretPromptOptions {
  title: string;
  description?: string;
  /** Pede a senha duas vezes (usado ao criar uma senha nova). */
  confirm?: boolean;
  minLength?: number;
  /** Mostra a opção de seguir sem senha (exportação de backup). */
  allowPlain?: boolean;
  submitLabel?: string;
}

export type SecretResult = { kind: 'password'; value: string } | { kind: 'plain' };

export interface SecretPromptRequest extends SecretPromptOptions {
  resolve: (result: SecretResult | null) => void;
}

type Listener = (request: SecretPromptRequest) => void;

let listener: Listener | null = null;

export function setSecretPromptListener(next: Listener | null): void {
  listener = next;
}

export function askSecret(options: SecretPromptOptions): Promise<SecretResult | null> {
  return new Promise((resolve) => {
    if (!listener) {
      resolve(null);
      return;
    }
    listener({ ...options, resolve });
  });
}
