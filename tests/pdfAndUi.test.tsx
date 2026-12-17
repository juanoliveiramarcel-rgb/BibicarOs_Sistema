import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import type { ServiceOrder, WorkshopConfig } from '../src/types';
import { generateServiceOrderPdfDoc, sanitizePdfText } from '../src/utils/pdfGenerator';
import { VaultGate } from '../src/components/VaultGate';
import { createVaultMeta, writeVaultMeta, setActiveVaultKey } from '../src/utils/vault';

const order: ServiceOrder = {
  id: 'os-1',
  numeroOS: '00042',
  tipoDoc: 'ORDEM DE SERVIÇO',
  statusOS: 'EM ANDAMENTO',
  cliente: { nome: 'João da Silva', documento: '529.982.247-25', telefone: '(21) 99999-0000', email: 'joao@example.com', endereco: 'Rua A, 10' },
  veiculo: { marca: 'FIAT', modelo: 'Uno', matricula: 'ABC1D23', ano: '2020', cor: 'Prata', kmEntrada: '50000', kmSaida: '', dataEntrada: '2025-05-10', dataSaida: '' },
  servicos: [{ id: 's-1', descricao: 'Troca de óleo', valor: 120 }],
  pecas: [{ id: 'p-1', descricao: 'Filtro de óleo', unidade: 'UN', qtd: 1, preco: 45 }],
  pagamento: { forma: 'PIX', prazo: 'À VISTA', desconto: 0, observacoes: '' },
  createdAt: '2025-05-10T10:00:00Z',
  updatedAt: '2025-05-10T10:00:00Z',
} as ServiceOrder;

const config = {
  nome: 'Oficina Teste', razaoSocial: 'Oficina Teste LTDA', cnpj: '', inscricaoEstadual: '',
  endereco: 'Av. Central, 1', telefone: '(21) 3333-4444', whatsapp: '', email: 'contato@example.com',
  termoGarantia: 'Garantia de 90 dias.', prazoValidadeOrcamentoDias: 10, prazoGarantiaDias: 90,
} as WorkshopConfig;

describe('PDF da ordem de serviço', () => {
  it('gera um PDF não vazio com os dados da OS', () => {
    const doc = generateServiceOrderPdfDoc(order, config);
    const bytes = doc.output('arraybuffer');
    assert.ok(bytes.byteLength > 2000, 'PDF muito pequeno');
    const header = new TextDecoder().decode(new Uint8Array(bytes).slice(0, 5));
    assert.equal(header, '%PDF-');
  });

  it('sanitizePdfText remove caracteres de controle e aceita valores vazios', () => {
    assert.equal(sanitizePdfText(null), '');
    assert.equal(sanitizePdfText(undefined), '');
    assert.equal(sanitizePdfText(42), '42');
    assert.equal(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(sanitizePdfText('a\u0001b')), false);
  });
});

describe('tela de bloqueio (renderização)', () => {
  afterEach(() => {
    setActiveVaultKey(null);
    delete (globalThis as Record<string, unknown>).localStorage;
  });

  function installStorage(): void {
    const map = new Map<string, string>();
    (globalThis as Record<string, unknown>).localStorage = {
      get length() { return map.size; },
      key: (i: number) => Array.from(map.keys())[i] ?? null,
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => void map.set(k, String(v)),
      removeItem: (k: string) => void map.delete(k),
    };
  }

  it('sem senha de acesso, mostra o app direto', () => {
    installStorage();
    const html = renderToStaticMarkup(<VaultGate><p>conteúdo do app</p></VaultGate>);
    assert.match(html, /conteúdo do app/);
    assert.doesNotMatch(html, /Desbloquear/);
  });

  it('com senha de acesso ativa, mostra a tela de desbloqueio e não o app', async () => {
    installStorage();
    const { meta } = await createVaultMeta('senha-forte-1');
    writeVaultMeta(meta);
    const html = renderToStaticMarkup(<VaultGate><p>dados sensíveis</p></VaultGate>);
    assert.match(html, /Desbloquear/);
    assert.doesNotMatch(html, /dados sensíveis/);
  });
});

describe('aviso de alterações não gravadas (renderização)', () => {
  it('aparece com o nome da seção quando a gravação falha e some depois de gravar', async () => {
    const { UnsavedDataBanner } = await import('../src/components/UnsavedDataBanner');
    const { safeSetItem } = await import('../src/utils/safeStorage');
    const { clearMemoryCache } = await import('../src/utils/diskStorage');

    const store = new Map<string, string>();
    let failing = true;
    (globalThis as Record<string, unknown>).localStorage = {
      get length() { return store.size; },
      key: (i: number) => Array.from(store.keys())[i] ?? null,
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        if (failing) {
          const err = new Error('QuotaExceededError');
          err.name = 'QuotaExceededError';
          throw err;
        }
        store.set(k, String(v));
      },
      removeItem: (k: string) => void store.delete(k),
    };
    delete (globalThis as Record<string, unknown>).indexedDB;
    clearMemoryCache();

    try {
      await safeSetItem('bibicar_inventory', '[]');
      const html = renderToStaticMarkup(<UnsavedDataBanner />);
      assert.match(html, /Alterações não gravadas/);
      assert.match(html, /Estoque/);

      failing = false;
      await safeSetItem('bibicar_inventory', '[]');
      assert.equal(renderToStaticMarkup(<UnsavedDataBanner />), '');
    } finally {
      clearMemoryCache();
      delete (globalThis as Record<string, unknown>).localStorage;
    }
  });
});
