import type {
  BillItem,
  CashRegisterSession,
  CatalogPartItem,
  CatalogServiceItem,
  InventoryItem,
  MechanicProfile,
  ServiceOrder,
  WorkshopConfig,
} from '../types';

/** Estado da aplicação que entra no backup completo. */
export interface BackupSnapshot {
  config: WorkshopConfig;
  orders: ServiceOrder[];
  inventory: InventoryItem[];
  cashSession: CashRegisterSession | null;
  bills: BillItem[];
  mechanics: MechanicProfile[];
  catalogServices: CatalogServiceItem[];
  catalogParts: CatalogPartItem[];
}

/** Setters que recebem os dados restaurados de um backup. */
export interface RestoreSetters {
  setConfig: (v: WorkshopConfig) => void;
  setOrders: (v: ServiceOrder[]) => void;
  setInventory: (v: InventoryItem[]) => void;
  setCashSession: (v: CashRegisterSession | null) => void;
  setBills: (v: BillItem[]) => void;
  setMechanics: (v: MechanicProfile[]) => void;
  setCatalogServices: (v: CatalogServiceItem[]) => void;
  setCatalogParts: (v: CatalogPartItem[]) => void;
}

/** Monta o backup completo no formato 2.0 (cada módulo como string JSON). */
export function buildFullBackup(s: BackupSnapshot, exportDate: string = new Date().toISOString()) {
  return {
    app: 'Bibicar OS',
    exportDate,
    version: '2.0',
    data: {
      bibicar_config: JSON.stringify(s.config),
      bibicar_os_data: JSON.stringify(s.orders),
      bibicar_inventory: JSON.stringify(s.inventory),
      bibicar_cash_register: s.cashSession ? JSON.stringify(s.cashSession) : null,
      bibicar_bills: JSON.stringify(s.bills),
      bibicar_mechanics: JSON.stringify(s.mechanics),
      bibicar_catalog_services: JSON.stringify(s.catalogServices),
      bibicar_catalog_parts: JSON.stringify(s.catalogParts),
    },
  };
}

/**
 * Aplica no estado somente os módulos presentes no backup validado.
 * O caixa é tratado de outra forma: a chave ausente não mexe na sessão, mas `null` a fecha.
 */
export function applyRestoredData(parsed: Record<string, unknown>, set: RestoreSetters): void {
  if (parsed.bibicar_config) set.setConfig(parsed.bibicar_config as WorkshopConfig);
  if (parsed.bibicar_os_data) set.setOrders(parsed.bibicar_os_data as ServiceOrder[]);
  if (parsed.bibicar_inventory) set.setInventory(parsed.bibicar_inventory as InventoryItem[]);
  if ('bibicar_cash_register' in parsed) {
    set.setCashSession((parsed.bibicar_cash_register as CashRegisterSession | null) ?? null);
  }
  if (parsed.bibicar_bills) set.setBills(parsed.bibicar_bills as BillItem[]);
  if (parsed.bibicar_mechanics) set.setMechanics(parsed.bibicar_mechanics as MechanicProfile[]);
  if (parsed.bibicar_catalog_services) {
    set.setCatalogServices(parsed.bibicar_catalog_services as CatalogServiceItem[]);
  }
  if (parsed.bibicar_catalog_parts) set.setCatalogParts(parsed.bibicar_catalog_parts as CatalogPartItem[]);
}
