import type { BillItem, CashRegisterSession, ServiceOrder, WorkshopConfig } from '../../types';

/** Props compartilhadas pelo módulo financeiro. */
export interface FinancialManagerProps {
  orders: ServiceOrder[];
  config: WorkshopConfig;
  bills: BillItem[];
  onUpdateBills: (bills: BillItem[]) => void;
  cashSession: CashRegisterSession | null;
  onUpdateCashSession: (session: CashRegisterSession | null) => void;
}
