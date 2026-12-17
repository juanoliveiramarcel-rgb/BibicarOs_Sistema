import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  sanitizeNonNegative,
  clampPercentage,
  toCents,
  fromCents,
  calculateOrderTotalsCents,
  calculateServiceCommission,
  calculateCashRegisterSummary,
  calculateBillsSummary,
} from '../src/utils/financialCalculations';
import type { BillItem, CashRegisterSession } from '../src/types';

describe('financialCalculations', () => {
  it('elimina imprecisões clássicas de ponto flutuante (0.1 + 0.2 e quantidades fracionadas)', () => {
    const totals = calculateOrderTotalsCents({
      servicos: [{ valor: 0.1 }, { valor: 0.2 }],
      pecas: [
        { qtd: 1.5, preco: 19.99 },
        { qtd: 3, preco: 33.33 },
      ],
      pagamento: { desconto: 0.05 },
    });

    assert.equal(totals.totalServicos, 0.3);
    assert.equal(totals.totalPecas, 129.98);
    assert.equal(totals.subtotalBruto, 130.28);
    assert.equal(totals.desconto, 0.05);
    assert.equal(totals.totalGeral, 130.23);
  });

  it('impede totais negativos quando desconto excede subtotal bruto e sanitiza valores negativos', () => {
    const totals = calculateOrderTotalsCents({
      servicos: [{ valor: -150 }, { valor: 100 }],
      pecas: [{ qtd: -2, preco: 50 }, { qtd: 2, preco: -10 }],
      pagamento: { desconto: 500 },
    });

    assert.equal(totals.totalServicos, 100);
    assert.equal(totals.totalPecas, 0);
    assert.equal(totals.subtotalBruto, 100);
    assert.equal(totals.desconto, 500);
    assert.equal(totals.totalGeral, 0);
  });

  it('calcula comissão com precisão em centavos e limita taxa percentual entre 0% e 100%', () => {
    assert.equal(calculateServiceCommission(100, 30), 30);
    assert.equal(calculateServiceCommission(19.99, 33.33), 6.66);
    assert.equal(calculateServiceCommission(-50, 30), 0);
    assert.equal(calculateServiceCommission(200, 150), 200);
    assert.equal(calculateServiceCommission(200, -10), 0);
    assert.equal(clampPercentage(125), 100);
    assert.equal(clampPercentage(-5), 0);
    assert.equal(sanitizeNonNegative(NaN, 10), 10);
    assert.equal(fromCents(toCents(123.45)), 123.45);
  });

  it('calcula resumo de caixa diário e contas a pagar/receber sem deriva de centavos', () => {
    const cashSession: CashRegisterSession = {
      id: 'cx-1',
      abertoEm: '2025-05-01T08:00:00Z',
      saldoInicial: 100.1,
      status: 'ABERTO',
      operadorAbertura: 'Admin',
      movimentacoes: [
        {
          id: 'm-1',
          dataHora: '2025-05-01T10:00:00Z',
          tipo: 'ENTRADA',
          categoria: 'ORDEM DE SERVIÇO',
          descricao: 'OS #1',
          valor: 0.2,
          formaPagamento: 'DINHEIRO',
        },
        {
          id: 'm-2',
          dataHora: '2025-05-01T11:00:00Z',
          tipo: 'SANGRIA',
          categoria: 'SANGRIA',
          descricao: 'Retirada',
          valor: 20.05,
          formaPagamento: 'DINHEIRO',
        },
        {
          id: 'm-3',
          dataHora: '2025-05-01T12:00:00Z',
          tipo: 'ENTRADA',
          categoria: 'ORDEM DE SERVIÇO',
          descricao: 'OS #2',
          valor: 250.35,
          formaPagamento: 'PIX',
        },
      ],
    };

    const summary = calculateCashRegisterSummary(cashSession);
    assert.equal(summary.totalEntradas, 250.55);
    assert.equal(summary.totalSaidas, 20.05);
    assert.equal(summary.totalSangrias, 20.05);
    assert.equal(summary.saldoDinheiroEsperado, 80.25);
    assert.equal(summary.saldoTotalCaixa, 330.6);

    const bills: BillItem[] = [
      {
        id: 'b-1',
        tipo: 'PAGAR',
        descricao: 'Aluguel',
        categoria: 'Fixas',
        valor: 1200.1,
        dataVencimento: '2025-05-10',
        status: 'PENDENTE',
        entidade: 'Imobiliária',
      },
      {
        id: 'b-2',
        tipo: 'RECEBER',
        descricao: 'Faturado Frota',
        categoria: 'Serviços',
        valor: 1500.3,
        dataVencimento: '2025-05-15',
        status: 'VENCIDO',
        entidade: 'Empresa X',
      },
      {
        id: 'b-3',
        tipo: 'PAGAR',
        descricao: 'Internet',
        categoria: 'Fixas',
        valor: 99.9,
        dataVencimento: '2025-05-02',
        status: 'PAGO',
        entidade: 'Provedor',
      },
    ];

    const billsSummary = calculateBillsSummary(bills);
    assert.equal(billsSummary.totalAPagarPendente, 1200.1);
    assert.equal(billsSummary.totalAReceberPendente, 1500.3);
    assert.equal(billsSummary.totalVencido, 1500.3);
    assert.equal(billsSummary.saldoPrevisto, 300.2);
  });
});
