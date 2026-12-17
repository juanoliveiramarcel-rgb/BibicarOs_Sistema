import { BillItem, BillStatus } from '../../types';

/** Data de hoje (AAAA-MM-DD), usada para decidir se uma conta está vencida. */
export const todayIsoDate = (): string => new Date().toISOString().split('T')[0];

/** Status efetivo: PAGO e CANCELADO são definitivos; o resto vence pela data. */
export function getBillStatus(bill: BillItem, todayStr: string = todayIsoDate()): BillStatus {
  if (bill.status === 'PAGO' || bill.status === 'CANCELADO') return bill.status;
  if (bill.dataVencimento < todayStr) return 'VENCIDO';
  return 'PENDENTE';
}

/** Contas com o status efetivo calculado. Não altera a lista original. */
export function withBillStatus(bills: BillItem[], todayStr: string = todayIsoDate()): (BillItem & { status: BillStatus })[] {
  return bills.map((b) => ({ ...b, status: getBillStatus(b, todayStr) }));
}
