import { BillItem, CashRegisterSession } from '../types';

/**
 * Converte um valor numérico arbitrário para número finito não-negativo (>= 0).
 */
export function sanitizeNonNegative(value: unknown, fallback = 0): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return Math.max(0, fallback);
  return Math.max(0, num);
}

/**
 * Limita uma porcentagem ao intervalo válido [0, 100].
 */
export function clampPercentage(value: unknown, fallback = 0): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return Math.min(100, Math.max(0, fallback));
  return Math.min(100, Math.max(0, num));
}

/**
 * Converte um valor monetário não-negativo para centavos inteiros.
 */
export function toCents(value: unknown): number {
  const safe = sanitizeNonNegative(value, 0);
  return Math.round((safe + Number.EPSILON) * 100);
}

/**
 * Converte um valor monetário com sinal (positivo ou negativo) para centavos inteiros.
 */
export function toSignedCents(value: unknown): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.round((num + (num >= 0 ? Number.EPSILON : -Number.EPSILON)) * 100);
}

/**
 * Converte centavos inteiros de volta para valor decimal em reais.
 */
export function fromCents(cents: number): number {
  if (!Number.isFinite(cents)) return 0;
  return Math.round(cents) / 100;
}

/**
 * Arredonda um valor monetário para 2 casas decimais evitando imprecisão de ponto flutuante.
 */
export function roundCurrency(value: number): number {
  return fromCents(toSignedCents(value));
}

/**
 * Calcula totais de uma Ordem de Serviço em centavos inteiros para evitar erros de arredondamento.
 */
export function calculateOrderTotalsCents(order: {
  servicos?: { valor?: number }[];
  pecas?: { qtd?: number; preco?: number }[];
  pagamento?: { desconto?: number };
}) {
  const totalServicosCents = (order.servicos || []).reduce(
    (acc, s) => acc + toCents(s.valor),
    0
  );

  const totalPecasCents = (order.pecas || []).reduce((acc, p) => {
    const qtd = sanitizeNonNegative(p.qtd, 0);
    const precoCents = toCents(p.preco);
    return acc + Math.round(qtd * precoCents);
  }, 0);

  const descontoCents = toCents(order.pagamento?.desconto);
  const subtotalBrutoCents = totalServicosCents + totalPecasCents;
  const totalGeralCents = Math.max(0, subtotalBrutoCents - descontoCents);

  return {
    totalServicos: fromCents(totalServicosCents),
    totalPecas: fromCents(totalPecasCents),
    subtotalBruto: fromCents(subtotalBrutoCents),
    desconto: fromCents(descontoCents),
    totalGeral: fromCents(totalGeralCents),
  };
}

/**
 * Calcula a comissão de um serviço em centavos inteiros, garantindo valores >= 0 e taxa em [0, 100].
 */
export function calculateServiceCommission(valorServico: number, taxaPercentual: number): number {
  const valorCents = toCents(valorServico);
  const taxa = clampPercentage(taxaPercentual);
  const comissaoCents = Math.round((valorCents * taxa) / 100);
  return fromCents(comissaoCents);
}

/**
 * Calcula o resumo financeiro da sessão do caixa diário usando aritmética de centavos inteiros.
 */
export function calculateCashRegisterSummary(cashSession: CashRegisterSession | null) {
  const movements = cashSession?.movimentacoes || [];
  const saldoInicialCents = toCents(cashSession?.saldoInicial);

  const totalEntradasCents = movements
    .filter((m) => m.tipo === 'ENTRADA' || m.tipo === 'SUPRIMENTO')
    .reduce((acc, m) => acc + toCents(m.valor), 0);

  const totalSaidasCents = movements
    .filter((m) => m.tipo === 'SAIDA' || m.tipo === 'SANGRIA')
    .reduce((acc, m) => acc + toCents(m.valor), 0);

  const totalSangriasCents = movements
    .filter((m) => m.tipo === 'SANGRIA')
    .reduce((acc, m) => acc + toCents(m.valor), 0);

  const dinheiroEntradasCents = movements
    .filter((m) => (m.tipo === 'ENTRADA' || m.tipo === 'SUPRIMENTO') && m.formaPagamento === 'DINHEIRO')
    .reduce((acc, m) => acc + toCents(m.valor), 0);

  const dinheiroSaidasCents = movements
    .filter((m) => (m.tipo === 'SAIDA' || m.tipo === 'SANGRIA') && m.formaPagamento === 'DINHEIRO')
    .reduce((acc, m) => acc + toCents(m.valor), 0);

  return {
    saldoInicial: fromCents(saldoInicialCents),
    totalEntradas: fromCents(totalEntradasCents),
    totalSaidas: fromCents(totalSaidasCents),
    totalSangrias: fromCents(totalSangriasCents),
    dinheiroEntradas: fromCents(dinheiroEntradasCents),
    dinheiroSaidas: fromCents(dinheiroSaidasCents),
    saldoDinheiroEsperado: fromCents(saldoInicialCents + dinheiroEntradasCents - dinheiroSaidasCents),
    saldoTotalCaixa: fromCents(saldoInicialCents + totalEntradasCents - totalSaidasCents),
  };
}

/**
 * Calcula os totalizadores de contas a pagar/receber em centavos inteiros.
 */
export function calculateBillsSummary(bills: BillItem[]) {
  const totalAPagarPendenteCents = bills
    .filter((b) => b.tipo === 'PAGAR' && (b.status === 'PENDENTE' || b.status === 'VENCIDO'))
    .reduce((acc, b) => acc + toCents(b.valor), 0);

  const totalAReceberPendenteCents = bills
    .filter((b) => b.tipo === 'RECEBER' && (b.status === 'PENDENTE' || b.status === 'VENCIDO'))
    .reduce((acc, b) => acc + toCents(b.valor), 0);

  const totalVencidoCents = bills
    .filter((b) => b.status === 'VENCIDO')
    .reduce((acc, b) => acc + toCents(b.valor), 0);

  return {
    totalAPagarPendente: fromCents(totalAPagarPendenteCents),
    totalAReceberPendente: fromCents(totalAReceberPendenteCents),
    totalVencido: fromCents(totalVencidoCents),
    saldoPrevisto: fromCents(totalAReceberPendenteCents - totalAPagarPendenteCents),
  };
}
