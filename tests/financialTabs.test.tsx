import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import type { BillItem, CashRegisterSession, ServiceOrder, WorkshopConfig } from '../src/types';
import { FinancialManager } from '../src/components/FinancialManager';
import { CashTab } from '../src/components/financial/CashTab';
import { BillsTab } from '../src/components/financial/BillsTab';
import { CommissionsTab } from '../src/components/financial/CommissionsTab';
import { getBillStatus, withBillStatus } from '../src/components/financial/billsLogic';

// Smoke tests for the FinancialManager split (Fase 5). They guard that every
// tab still renders with the same props the parent passes down.
const config = {} as WorkshopConfig;
const noCash = null as CashRegisterSession | null;
const overdue: BillItem = {
  id: 'b1', tipo: 'PAGAR', descricao: 'Aluguel', categoria: 'Fixa', valor: 1000,
  dataVencimento: '2000-01-01', status: 'PENDENTE', entidade: 'Imobiliária', docNumero: '1',
} as unknown as BillItem;
const common = {
  orders: [],
  config,
  onUpdateBills: () => {},
  onUpdateCashSession: () => {},
};

describe('financial bills logic', () => {
  it('marks past-due pending bills as VENCIDO and keeps PAGO/CANCELADO', () => {
    assert.equal(getBillStatus(overdue, '2026-01-01'), 'VENCIDO');
    assert.equal(getBillStatus({ ...overdue, status: 'PAGO' } as BillItem, '2026-01-01'), 'PAGO');
    assert.equal(getBillStatus({ ...overdue, status: 'CANCELADO' } as BillItem, '2026-01-01'), 'CANCELADO');
  });

  it('withBillStatus does not mutate the input list', () => {
    const list = [overdue];
    const res = withBillStatus(list, '2026-01-01');
    assert.equal(res[0].status, 'VENCIDO');
    assert.equal(list[0].status, 'PENDENTE');
  });
});

describe('commission rate is a free percentage', () => {
  const order = {
    id: 'os-c', statusOS: 'CONCLUÍDO', servicos: [{ valor: 1000, mecanico: 'Ana' }],
  } as unknown as ServiceOrder;

  it('uses the typed rate in the value and in the rate column', () => {
    const html25 = renderToStaticMarkup(
      <CommissionsTab {...common} orders={[order]} bills={[]} cashSession={noCash}
        comissaoTaxa={25} onChangeComissaoTaxa={() => {}} />,
    );
    assert.match(html25, /R\$\s?250,00/);
    assert.match(html25, />25%</);
  });

  it('recalculates when the typed rate changes', () => {
    const html = renderToStaticMarkup(
      <CommissionsTab {...common} orders={[order]} bills={[]} cashSession={noCash}
        comissaoTaxa={12.5} onChangeComissaoTaxa={() => {}} />,
    );
    assert.match(html, /R\$\s?125,00/);
  });
});

describe('FinancialManager tabs render', () => {
  it('parent renders the caixa tab with the header and no cash session', () => {
    const html = renderToStaticMarkup(
      <FinancialManager {...common} bills={[]} cashSession={noCash} />,
    );
    assert.match(html, /Fluxo de Caixa Diário/);
    assert.match(html, /Caixa Atual:/);
    assert.match(html, /FECHADO/);
  });

  it('header shows the overdue badge when a bill is past due', () => {
    const html = renderToStaticMarkup(
      <FinancialManager {...common} bills={[overdue]} cashSession={noCash} />,
    );
    assert.match(html, /Contas a Pagar &amp; Receber|Contas a Pagar & Receber/);
    assert.match(html, />1</);
  });

  it('each tab renders on its own', () => {
    const cash = renderToStaticMarkup(<CashTab {...common} bills={[]} cashSession={noCash} />);
    const bills = renderToStaticMarkup(<BillsTab {...common} bills={[overdue]} cashSession={noCash} />);
    const comm = renderToStaticMarkup(
      <CommissionsTab {...common} bills={[]} cashSession={noCash} comissaoTaxa={40} onChangeComissaoTaxa={() => {}} />,
    );
    assert.ok(cash.length > 0);
    assert.ok(bills.length > 0);
    assert.ok(comm.length > 0);
  });
});
