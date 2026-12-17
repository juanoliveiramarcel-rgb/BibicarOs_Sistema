import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { WorkshopConfig, CashRegisterSession, BillItem } from '../src/types';
import { buildFullBackup, applyRestoredData, type BackupSnapshot } from '../src/utils/backupPayload';

const config = { nome: 'Oficina A' } as unknown as WorkshopConfig;
const session = { id: 'c1', status: 'ABERTO' } as unknown as CashRegisterSession;
const bill = { id: 'b1', valor: 10 } as unknown as BillItem;
const snapshot: BackupSnapshot = {
  config, orders: [], inventory: [], cashSession: session, bills: [bill],
  mechanics: [], catalogServices: [], catalogParts: [],
};

function recorder() {
  const calls: Record<string, unknown[]> = {};
  const rec = (name: string) => (v: unknown) => { (calls[name] ??= []).push(v); };
  return {
    calls,
    set: {
      setConfig: rec('config'), setOrders: rec('orders'), setInventory: rec('inventory'),
      setCashSession: rec('cash'), setBills: rec('bills'), setMechanics: rec('mechanics'),
      setCatalogServices: rec('catalogServices'), setCatalogParts: rec('catalogParts'),
    },
  };
}

describe('buildFullBackup', () => {
  it('uses the 2.0 envelope and stores every module as a JSON string', () => {
    const b = buildFullBackup(snapshot, '2026-01-01T00:00:00.000Z');
    assert.equal(b.app, 'Bibicar OS');
    assert.equal(b.version, '2.0');
    assert.equal(b.exportDate, '2026-01-01T00:00:00.000Z');
    assert.equal(b.data.bibicar_config, JSON.stringify(config));
    assert.equal(b.data.bibicar_bills, JSON.stringify([bill]));
    assert.equal(b.data.bibicar_cash_register, JSON.stringify(session));
  });

  it('stores a null cash session when no session is open', () => {
    const b = buildFullBackup({ ...snapshot, cashSession: null });
    assert.equal(b.data.bibicar_cash_register, null);
  });
});

describe('applyRestoredData', () => {
  it('round-trips a backup back into the same values', () => {
    const b = buildFullBackup(snapshot);
    const parsed: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(b.data)) parsed[k] = v === null ? null : JSON.parse(v as string);
    const r = recorder();
    applyRestoredData(parsed, r.set);
    assert.deepEqual(r.calls.config, [config]);
    assert.deepEqual(r.calls.cash, [session]);
    assert.deepEqual(r.calls.bills, [[bill]]);
  });

  it('leaves modules alone when the backup does not contain them', () => {
    const r = recorder();
    applyRestoredData({ bibicar_orders_only: [] }, r.set);
    assert.deepEqual(Object.keys(r.calls), []);
  });

  it('closes the cash session when the backup explicitly stores null', () => {
    const r = recorder();
    applyRestoredData({ bibicar_cash_register: null }, r.set);
    assert.deepEqual(r.calls.cash, [null]);
  });

  it('does not touch the cash session when the key is absent', () => {
    const r = recorder();
    applyRestoredData({ bibicar_config: config }, r.set);
    assert.equal(r.calls.cash, undefined);
  });
});
