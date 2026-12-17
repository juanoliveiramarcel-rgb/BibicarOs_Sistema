import { useState, useEffect, useMemo } from 'react';
import {
  DEFAULT_WORKSHOP_CONFIG,
  INITIAL_ORDERS,
  INITIAL_INVENTORY,
} from './data/initialData';
import {
  OrderStatus,
  ServiceOrder,
  WorkshopConfig,
  InventoryItem,
  CashRegisterSession,
  BillItem,
  MechanicProfile,
  CatalogServiceItem,
  CatalogPartItem,
} from './types';
import { Header, AppActiveView } from './components/Header';
import { MetricsCards } from './components/MetricsCards';
import { FilterBar } from './components/FilterBar';
import { OrderTable } from './components/OrderTable';
import { OrderKanban } from './components/OrderKanban';
import { CustomerDirectory } from './components/CustomerDirectory';
import { InventoryManager } from './components/InventoryManager';
import { QuickCatalogManager } from './components/QuickCatalogManager';
import { MechanicCommissions } from './components/MechanicCommissions';
import { FinancialManager } from './components/FinancialManager';
import { ReportsManager } from './components/ReportsManager';
import { VehicleHistoryModal } from './components/VehicleHistoryModal';
import { OilStickerModal } from './components/OilStickerModal';
import { OrderModal } from './components/OrderModal';
import { SettingsModal } from './components/SettingsModal';
import { PrintDocument } from './components/PrintDocument';
import { BlankInspectionPrint } from './components/BlankInspectionPrint';
import { PdfPreviewModal } from './components/PdfPreviewModal';
import { NFeModal } from './components/NFeModal';
import { DialogModal } from './components/DialogModal';
import { CustomerImportModal } from './components/CustomerImportModal';
import { exportOrdersToExcel } from './utils/excel';
import {
  downloadServiceOrderPdf,
  downloadBlankInspectionPdf,
} from './utils/pdfGenerator';
import { getStoredMechanics, DEFAULT_MECHANICS } from './utils/mechanicsStorage';
import {
  CATALOG_PARTS_STORAGE_KEY,
  CATALOG_SERVICES_STORAGE_KEY,
  getInitialCatalogParts,
  getInitialCatalogServices,
} from './utils/catalogStorage';
import { safeSetItem, safeRemoveItem, reconcileDesktopMirror } from './utils/safeStorage';
import { usePersistedState } from './hooks/usePersistedState';
import { useBackupActions } from './hooks/useBackupActions';
import {
  diskGetAll,
  seedMemoryCache,
} from './utils/diskStorage';
import {
  idbGetAllKeys,
  BACKUP_TIMESTAMP_KEY,
} from './utils/indexedDbStorage';
import { generateId } from './utils/id';
import { writeLocalCache } from './utils/vault';
import { StorageAlertBanner } from './components/StorageAlertBanner';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Loader2 } from 'lucide-react';

// Funções de gravação usadas por usePersistedState (definidas fora do componente para manter a identidade estável)
const persistConfig = (v: WorkshopConfig) => safeSetItem('bibicar_config', JSON.stringify(v));
const persistOrders = (v: ServiceOrder[]) => safeSetItem('bibicar_os_data', JSON.stringify(v));
const persistInventory = (v: InventoryItem[]) => safeSetItem('bibicar_inventory', JSON.stringify(v));
const persistCashSession = (v: CashRegisterSession | null) =>
  v ? safeSetItem('bibicar_cash_register', JSON.stringify(v)) : safeRemoveItem('bibicar_cash_register');
const persistBills = (v: BillItem[]) => safeSetItem('bibicar_bills', JSON.stringify(v));
const persistMechanics = (v: MechanicProfile[]) => safeSetItem('bibicar_mechanics', JSON.stringify(v));
const persistCatalogServices = (v: CatalogServiceItem[]) => safeSetItem(CATALOG_SERVICES_STORAGE_KEY, JSON.stringify(v));
const persistCatalogParts = (v: CatalogPartItem[]) => safeSetItem(CATALOG_PARTS_STORAGE_KEY, JSON.stringify(v));

export default function App() {
  const [isStorageHydrated, setIsStorageHydrated] = useState(false);

  // Workshop Configuration State
  const [config, setConfig] = usePersistedState<WorkshopConfig>(() => {
    try {
      const saved = localStorage.getItem('bibicar_config');
      return saved ? JSON.parse(saved) : DEFAULT_WORKSHOP_CONFIG;
    } catch (e) {
      console.warn('[Bibicar OS] Falha ao carregar configurações do localStorage. Usando padrão.', e);
      return DEFAULT_WORKSHOP_CONFIG;
    }
  }, isStorageHydrated, persistConfig, 'configurações');

  // Orders State
  const [orders, setOrders] = usePersistedState<ServiceOrder[]>(() => {
    try {
      const saved = localStorage.getItem('bibicar_os_data');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
      return INITIAL_ORDERS;
    } catch (e) {
      console.warn('[Bibicar OS] Falha ao carregar ordens de serviço do localStorage.', e);
      return INITIAL_ORDERS;
    }
  }, isStorageHydrated, persistOrders, 'ordens de serviço');

  // Hidrata dados do Disco Nativo (Electron HD/SSD) e IndexedDB na inicialização
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [diskData, idbData] = await Promise.all([diskGetAll(), idbGetAllKeys()]);
        if (!active) return;

        // Prioridade: Disco Nativo (Electron) > IndexedDB > localStorage
        const merged: Record<string, string> = { ...idbData, ...diskData };
        seedMemoryCache(merged);

        // Desktop: o disco é autoritativo; corrige divergências do espelho IndexedDB (sem bloquear a tela)
        reconcileDesktopMirror().catch((err) =>
          console.warn('[Bibicar OS] Falha ao reconciliar espelho IndexedDB:', err)
        );

        const tryCacheLocal = (k: string, val: string) => {
          try {
            writeLocalCache(k, val);
          } catch {
            try {
              localStorage.removeItem(k);
            } catch {
              // ignore
            }
          }
        };

        if (merged.bibicar_config) {
          const parsed = JSON.parse(merged.bibicar_config);
          if (parsed && typeof parsed === 'object') {
            tryCacheLocal('bibicar_config', merged.bibicar_config);
            setConfig(parsed);
          }
        }
        if (merged.bibicar_os_data) {
          const parsed = JSON.parse(merged.bibicar_os_data);
          if (Array.isArray(parsed)) {
            tryCacheLocal('bibicar_os_data', merged.bibicar_os_data);
            setOrders(parsed);
          }
        }
        if (merged.bibicar_inventory) {
          const parsed = JSON.parse(merged.bibicar_inventory);
          if (Array.isArray(parsed) && parsed.length > 0) {
            tryCacheLocal('bibicar_inventory', merged.bibicar_inventory);
            setInventory(parsed);
          }
        }
        if (merged.bibicar_cash_register) {
          const parsed = JSON.parse(merged.bibicar_cash_register);
          if (parsed && typeof parsed === 'object') {
            tryCacheLocal('bibicar_cash_register', merged.bibicar_cash_register);
            setCashSession(parsed);
          }
        }
        if (merged.bibicar_bills) {
          const parsed = JSON.parse(merged.bibicar_bills);
          if (Array.isArray(parsed)) {
            tryCacheLocal('bibicar_bills', merged.bibicar_bills);
            setBills(parsed);
          }
        }
        if (merged.bibicar_mechanics) {
          const parsed = JSON.parse(merged.bibicar_mechanics);
          if (Array.isArray(parsed)) {
            tryCacheLocal('bibicar_mechanics', merged.bibicar_mechanics);
            setMechanics(parsed);
          }
        }
        if (merged.bibicar_catalog_services) {
          const parsed = JSON.parse(merged.bibicar_catalog_services);
          if (Array.isArray(parsed)) {
            tryCacheLocal('bibicar_catalog_services', merged.bibicar_catalog_services);
            setCatalogServices(parsed);
          }
        }
        if (merged.bibicar_catalog_parts) {
          const parsed = JSON.parse(merged.bibicar_catalog_parts);
          if (Array.isArray(parsed)) {
            tryCacheLocal('bibicar_catalog_parts', merged.bibicar_catalog_parts);
            setCatalogParts(parsed);
          }
        }
        if (merged[BACKUP_TIMESTAMP_KEY]) {
          tryCacheLocal(BACKUP_TIMESTAMP_KEY, merged[BACKUP_TIMESTAMP_KEY]);
        }
      } catch (err) {
        console.warn('[Bibicar OS] Falha ao hidratar dados locais (Disco/IndexedDB):', err);
      } finally {
        if (active) setIsStorageHydrated(true);
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  // Inventory State
  const [inventory, setInventory] = usePersistedState<InventoryItem[]>(() => {
    try {
      const saved = localStorage.getItem('bibicar_inventory');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
      return INITIAL_INVENTORY;
    } catch (e) {
      console.warn('[Bibicar OS] Falha ao carregar estoque do localStorage.', e);
      return INITIAL_INVENTORY;
    }
  }, isStorageHydrated, persistInventory, 'estoque');

  // Cash Register State (Fluxo de Caixa)
  const [cashSession, setCashSession] = usePersistedState<CashRegisterSession | null>(() => {
    try {
      const saved = localStorage.getItem('bibicar_cash_register');
      return saved ? JSON.parse(saved) : null;
    } catch (e) {
      console.warn('[Bibicar OS] Falha ao carregar sessão de caixa do localStorage.', e);
      return null;
    }
  }, isStorageHydrated, persistCashSession, 'sessão de caixa');

  // Bills State (Contas a Pagar e Receber)
  const [bills, setBills] = usePersistedState<BillItem[]>(() => {
    try {
      const saved = localStorage.getItem('bibicar_bills');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
      return [];
    } catch (e) {
      console.warn('[Bibicar OS] Falha ao carregar contas a pagar/receber do localStorage.', e);
      return [];
    }
  }, isStorageHydrated, persistBills, 'contas financeiras');

  // Mechanics State (Equipe & Comissões Centralizadas)
  const [mechanics, setMechanics] = usePersistedState<MechanicProfile[]>(() => {
    try {
      return getStoredMechanics();
    } catch (e) {
      console.warn('[Bibicar OS] Falha ao inicializar cadastro de mecânicos.', e);
      return DEFAULT_MECHANICS;
    }
  }, isStorageHydrated, persistMechanics, 'mecânicos');

  // Quick Catalog State (Serviços e Peças para preenchimento rápido nas OS)
  const [catalogServices, setCatalogServices] = usePersistedState<CatalogServiceItem[]>(
    () => getInitialCatalogServices(),
    isStorageHydrated,
    persistCatalogServices,
    'catálogo de serviços',
  );
  const [catalogParts, setCatalogParts] = usePersistedState<CatalogPartItem[]>(
    () => getInitialCatalogParts(),
    isStorageHydrated,
    persistCatalogParts,
    'catálogo de peças',
  );

  // Monitoramento preventivo de exceções globais e rejeições assíncronas
  useEffect(() => {
    const handleGlobalError = (event: ErrorEvent) => {
      console.warn('[Bibicar OS Uncaught Handler] Exceção capturada:', event.error || event.message);
    };

    const handleUnhandledRejection = (event: PromiseRejectionEvent) => {
      console.warn('[Bibicar OS Unhandled Promise] Rejeição assíncrona capturada:', event.reason);
    };

    window.addEventListener('error', handleGlobalError);
    window.addEventListener('unhandledrejection', handleUnhandledRejection);

    return () => {
      window.removeEventListener('error', handleGlobalError);
      window.removeEventListener('unhandledrejection', handleUnhandledRejection);
    };
  }, []);

  // View state
  const [activeView, setActiveView] = useState<AppActiveView>('table');

  // Modals state
  const [isOrderModalOpen, setIsOrderModalOpen] = useState(false);
  const [editingOrder, setEditingOrder] = useState<ServiceOrder | null>(null);
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false);

  // Customer & OS History Import Modal State
  const [isCustomerImportOpen, setIsCustomerImportOpen] = useState(false);
  const [pendingImportFile, setPendingImportFile] = useState<File | null>(null);

  // Vehicle History Modal State
  const [isVehicleHistoryOpen, setIsVehicleHistoryOpen] = useState(false);
  const [selectedHistoryPlate, setSelectedHistoryPlate] = useState<string>('');

  // Oil Sticker Modal State
  const [isOilStickerOpen, setIsOilStickerOpen] = useState(false);
  const [oilStickerOrder, setOilStickerOrder] = useState<ServiceOrder | null>(null);

  // NF-e Fiscal Emission Modal State
  const [isNFeModalOpen, setIsNFeModalOpen] = useState(false);
  const [selectedNFeOrder, setSelectedNFeOrder] = useState<ServiceOrder | null>(null);

  // Printing & PDF Preview State
  const [printMode, setPrintMode] = useState<'order' | 'inspection_blank'>('order');
  const [orderToPrint, setOrderToPrint] = useState<ServiceOrder | null>(null);
  const [isPdfPreviewOpen, setIsPdfPreviewOpen] = useState(false);
  const [pdfPreviewOrder, setPdfPreviewOrder] = useState<ServiceOrder | null>(null);
  const [pdfPreviewMode, setPdfPreviewMode] = useState<'order' | 'inspection_blank'>('order');

  // PDF Generation Background Indicator State
  const [pdfGenerating, setPdfGenerating] = useState(false);
  const [pdfStatusMessage, setPdfStatusMessage] = useState('');

  // Dialog / Alert State
  const [dialog, setDialog] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    type: 'info' | 'success' | 'error' | 'confirm';
    onConfirm?: () => void;
  }>({
    isOpen: false,
    title: '',
    message: '',
    type: 'info',
  });

  // Filters State
  const [searchTerm, setSearchTerm] = useState('');
  const [tipoDocFilter, setTipoDocFilter] = useState('TODOS');
  const [statusFilter, setStatusFilter] = useState('TODOS');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  // 1. Otimização de Performance: Lógica de filtragem memoizada com useMemo
  const filteredOrders = useMemo(() => {
    const q = searchTerm.toLowerCase().trim();

    return orders.filter((item) => {
      // Status filter
      if (statusFilter !== 'TODOS' && item.statusOS !== statusFilter) {
        return false;
      }

      // Document Type filter
      const itemTipo = item.tipoDoc || 'ORDEM DE SERVIÇO';
      if (tipoDocFilter !== 'TODOS' && itemTipo !== tipoDocFilter) {
        return false;
      }

      // Date range filter
      const itemDate = item.veiculo?.dataEntrada;
      if (startDate && itemDate && itemDate < startDate) {
        return false;
      }
      if (endDate && itemDate && itemDate > endDate) {
        return false;
      }

      // Text search
      if (!q) return true;

      const fullText = [
        item.numeroOS,
        item.cliente?.nome,
        item.cliente?.documento,
        item.cliente?.telefone,
        item.veiculo?.marca,
        item.veiculo?.modelo,
        item.veiculo?.matricula,
        item.statusOS,
        ...(item.servicos || []).map((s) => s.descricao),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      return fullText.includes(q);
    });
  }, [orders, statusFilter, tipoDocFilter, startDate, endDate, searchTerm]);

  const handleClearFilters = () => {
    setSearchTerm('');
    setTipoDocFilter('TODOS');
    setStatusFilter('TODOS');
    setStartDate('');
    setEndDate('');
  };

  // Order Operations
  const handleNewOrder = () => {
    setEditingOrder(null);
    setIsOrderModalOpen(true);
  };

  const handleEditOrder = (order: ServiceOrder) => {
    setEditingOrder(order);
    setIsOrderModalOpen(true);
  };

  const handleDuplicateOrder = (order: ServiceOrder) => {
    const copy: ServiceOrder = {
      ...order,
      id: generateId('os'),
      numeroOS: (orders.length + 1).toString().padStart(5, '0'),
      tipoDoc: 'ORDEM DE SERVIÇO',
      statusOS: 'ORÇAMENTO',
      nfeEmitida: false,
      nfeDados: undefined,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    setEditingOrder(copy);
    setIsOrderModalOpen(true);
  };

  const handleDeleteOrder = (id: string) => {
    const target = orders.find((o) => o.id === id);
    setDialog({
      isOpen: true,
      title: 'Excluir Registro',
      message: `Tem certeza que deseja excluir a Ordem de Serviço #${target?.numeroOS || ''}? Esta ação não pode ser desfeita.`,
      type: 'confirm',
      onConfirm: () => {
        setOrders((prev) => prev.filter((o) => o.id !== id));
      },
    });
  };

  const handleSaveOrder = (savedOrder: ServiceOrder) => {
    setOrders((prev) => {
      const idx = prev.findIndex((o) => o.id === savedOrder.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = savedOrder;
        return copy;
      }
      return [savedOrder, ...prev];
    });
    setIsOrderModalOpen(false);
  };

  // PDF & Print Actions
  const handleDownloadOrderPdf = async (order: ServiceOrder) => {
    setPdfGenerating(true);
    setPdfStatusMessage(`Baixando PDF da OS #${order.numeroOS}...`);

    const ok = await downloadServiceOrderPdf(order, config);
    setPdfGenerating(false);

    if (ok) {
      const cleanClient = (order.cliente?.nome || 'cliente').replace(/[^a-zA-Z0-9]/g, '_');
      const fileName = `OS_${order.numeroOS || '000'}_${cleanClient}.pdf`;
      setDialog({
        isOpen: true,
        title: 'PDF Baixado com Sucesso!',
        message: `O arquivo ${fileName} foi salvo no seu dispositivo. Você já pode imprimi-lo ou anexá-lo diretamente no WhatsApp.`,
        type: 'success',
      });
    } else {
      setDialog({
        isOpen: true,
        title: 'Falha no PDF',
        message: 'Não foi possível gerar o arquivo PDF. Tente usar a opção de Impressão.',
        type: 'error',
      });
    }
  };

  const handleDownloadBlankInspectionPdf = async (order?: ServiceOrder | null) => {
    setPdfGenerating(true);
    setPdfStatusMessage('Baixando PDF da Ficha de Vistoria...');

    const ok = await downloadBlankInspectionPdf(order || null, config);
    setPdfGenerating(false);

    if (ok) {
      const fileName = `Ficha_Vistoria_${order?.numeroOS ? `OS_${order.numeroOS}` : 'Oficina'}.pdf`;
      setDialog({
        isOpen: true,
        title: 'Ficha de Vistoria Baixada!',
        message: `O arquivo ${fileName} foi salvo no seu dispositivo pronto para impressão.`,
        type: 'success',
      });
    } else {
      setDialog({
        isOpen: true,
        title: 'Falha no PDF',
        message: 'Não foi possível gerar o arquivo PDF da vistoria.',
        type: 'error',
      });
    }
  };

  const handlePrintOrder = (order: ServiceOrder) => {
    setOrderToPrint(order);
    setPrintMode('order');
    setPdfPreviewOrder(order);
    setPdfPreviewMode('order');
    setIsPdfPreviewOpen(true);
  };

  const handlePrintBlankInspection = (order?: ServiceOrder | null) => {
    setOrderToPrint(order || null);
    setPrintMode('inspection_blank');
    setPdfPreviewOrder(order || null);
    setPdfPreviewMode('inspection_blank');
    setIsPdfPreviewOpen(true);
  };

  const handleSaveAndPrint = (order: ServiceOrder) => {
    handleSaveOrder(order);
    handlePrintOrder(order);
  };

  const handleUpdateStatus = (orderId: string, newStatus: OrderStatus) => {
    setOrders((prev) =>
      prev.map((o) => (o.id === orderId ? { ...o, statusOS: newStatus, updatedAt: new Date().toISOString() } : o))
    );
  };

  // Customer Directory Helper
  const handleNewOrderForCustomer = (clientName: string, vehiclePlate?: string) => {
    const existing = orders.find(
      (o) =>
        o.cliente?.nome?.trim().toLowerCase() === clientName.trim().toLowerCase() &&
        (!vehiclePlate || o.veiculo?.matricula === vehiclePlate)
    );

    if (existing) {
      handleDuplicateOrder(existing);
    } else {
      handleNewOrder();
    }
  };

  const handleFilterByCustomer = (clientName: string) => {
    setSearchTerm(clientName);
    setActiveView('table');
  };

  const handleOpenVehicleHistory = (plate: string) => {
    if (!plate) return;
    setSelectedHistoryPlate(plate);
    setIsVehicleHistoryOpen(true);
  };

  // Excel & Backup Actions
  const handleExportExcel = async () => {
    if (orders.length === 0) {
      setDialog({
        isOpen: true,
        title: 'Sem Dados',
        message: 'Não há registros para exportar.',
        type: 'info',
      });
      return;
    }
    try {
      await exportOrdersToExcel(
        filteredOrders.length > 0 ? filteredOrders : orders,
        `bibicar_ordens_servico_${new Date().toISOString().split('T')[0]}.xlsx`
      );
    } catch (err) {
      console.error('[Bibicar Excel] Erro ao exportar planilha:', err);
      setDialog({
        isOpen: true,
        title: 'Erro na Exportação',
        message: 'Não foi possível gerar o arquivo Excel (.xlsx).',
        type: 'error',
      });
    }
  };

  const handleImportExcel = (file: File) => {
    setPendingImportFile(file);
    setIsCustomerImportOpen(true);
  };

  const handleConfirmCustomerImport = (
    importedOrders: ServiceOrder[],
    summary: {
      uniqueCustomersCount: number;
      historicalOrdersCount: number;
      customerOnlyCount: number;
    }
  ) => {
    setOrders((prev) => [...importedOrders, ...prev]);
    setIsCustomerImportOpen(false);
    setPendingImportFile(null);
    setDialog({
      isOpen: true,
      title: 'Importação Concluída!',
      message: `${summary.uniqueCustomersCount} cliente(s), ${summary.historicalOrdersCount} ordem(ns) de serviço do histórico e ${summary.customerOnlyCount} cadastro(s) simples foram importados com sucesso.`,
      type: 'success',
    });
  };

  const { handleExportBackup, handleImportBackup } = useBackupActions({
    config, orders, inventory, cashSession, bills, mechanics, catalogServices, catalogParts,
    setConfig, setOrders, setInventory, setCashSession, setBills, setMechanics,
    setCatalogServices, setCatalogParts, setDialog,
  });

  return (
    <div className="min-h-screen bg-slate-100/70 text-slate-800 flex flex-col font-sans">
      {/* Storage Quota Protection & Emergency Recovery Banner */}
      <StorageAlertBanner onOpenSettings={() => setIsSettingsModalOpen(true)} />

      {/* Header Bar */}
      <Header
        config={config}
        activeView={activeView}
        setActiveView={setActiveView}
        onNewOrder={handleNewOrder}
        onExportExcel={handleExportExcel}
        onImportExcel={handleImportExcel}
        onExportBackup={handleExportBackup}
        onImportBackup={handleImportBackup}
        onOpenSettings={() => setIsSettingsModalOpen(true)}
      />

      {/* Main Content Viewport */}
      <main className="max-w-7xl w-full mx-auto p-4 sm:p-6 flex-1 no-print">
        <ErrorBoundary fallbackTitle="Falha no Módulo Selecionado">
          {/* KPI Dashboard */}
          <MetricsCards
          orders={orders}
          onFilterStatus={(st) => {
            setStatusFilter(st);
            setActiveView('table');
          }}
        />

        {/* View 1: Table List */}
        {activeView === 'table' && (
          <div className="space-y-4">
            <FilterBar
              searchTerm={searchTerm}
              setSearchTerm={setSearchTerm}
              tipoDocFilter={tipoDocFilter}
              setTipoDocFilter={setTipoDocFilter}
              statusFilter={statusFilter}
              setStatusFilter={setStatusFilter}
              startDate={startDate}
              setStartDate={setStartDate}
              endDate={endDate}
              setEndDate={setEndDate}
              onClearFilters={handleClearFilters}
              totalFiltered={filteredOrders.length}
              totalOverall={orders.length}
            />

            <OrderTable
              orders={filteredOrders}
              config={config}
              onEdit={handleEditOrder}
              onPrint={handlePrintOrder}
              onDownloadPdf={handleDownloadOrderPdf}
              onDuplicate={handleDuplicateOrder}
              onDelete={handleDeleteOrder}
              onNewOrder={handleNewOrder}
              onOpenOilSticker={(order) => {
                setOilStickerOrder(order);
                setIsOilStickerOpen(true);
              }}
              onOpenVehicleHistory={handleOpenVehicleHistory}
              onOpenNFeModal={(order) => {
                setSelectedNFeOrder(order);
                setIsNFeModalOpen(true);
              }}
            />
          </div>
        )}

        {/* View 2: Workshop Kanban */}
        {activeView === 'kanban' && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 mb-2 bg-white p-3.5 rounded-xl border border-slate-200">
              <div>
                <h2 className="font-extrabold text-sm text-slate-800">
                  Quadro de Fluxo da Oficina (Pátio & Elevador)
                </h2>
                <p className="text-xs text-slate-500">
                  Acompanhe em tempo real a evolução de cada veículo desde o orçamento até a entrega
                </p>
              </div>
              <span className="text-xs font-mono font-bold text-slate-600 bg-slate-100 px-2.5 py-1 rounded-md">
                {orders.length} veículo(s) no sistema
              </span>
            </div>

            <OrderKanban
              orders={orders}
              config={config}
              onUpdateStatus={handleUpdateStatus}
              onEdit={handleEditOrder}
              onPrint={handlePrintOrder}
              onDownloadPdf={handleDownloadOrderPdf}
              onOpenOilSticker={(order) => {
                setOilStickerOrder(order);
                setIsOilStickerOpen(true);
              }}
              onOpenVehicleHistory={handleOpenVehicleHistory}
            />
          </div>
        )}

        {/* View 3: Customer & Fleet Directory */}
        {activeView === 'customers' && (
          <CustomerDirectory
            orders={orders}
            onNewOrderForCustomer={handleNewOrderForCustomer}
            onFilterByCustomer={handleFilterByCustomer}
            onOpenVehicleHistory={handleOpenVehicleHistory}
            onOpenImportModal={() => {
              setPendingImportFile(null);
              setIsCustomerImportOpen(true);
            }}
            onEditOrder={handleEditOrder}
            onPrintOrder={handlePrintOrder}
          />
        )}

        {/* View 4: Inventory & Parts Stock */}
        {activeView === 'inventory' && (
          <InventoryManager
            items={inventory}
            onUpdateItems={setInventory}
          />
        )}

        {/* View 4.5: Quick Catalog (Serviços & Peças Rápidas) */}
        {activeView === 'catalog' && (
          <QuickCatalogManager
            catalogServices={catalogServices}
            setCatalogServices={setCatalogServices}
            catalogParts={catalogParts}
            setCatalogParts={setCatalogParts}
          />
        )}

        {/* View 5: Financial Manager (Caixa Diário, Contas a Pagar/Receber & Comissões) */}
        {activeView === 'financial' && (
          <FinancialManager
            orders={orders}
            config={config}
            bills={bills}
            onUpdateBills={setBills}
            cashSession={cashSession}
            onUpdateCashSession={setCashSession}
          />
        )}

        {/* View 6: Strategic Reports & CRM (Curva ABC, Faturamento, Aniversariantes) */}
        {activeView === 'reports' && (
          <ReportsManager
            orders={orders}
            config={config}
            inventory={inventory}
            bills={bills}
          />
        )}

        {/* View 7: Direct Mechanic Commissions Tab */}
        {activeView === 'commissions' && (
          <MechanicCommissions
            orders={orders}
            config={config}
            mechanics={mechanics}
            onUpdateMechanics={setMechanics}
          />
        )}
        </ErrorBoundary>
      </main>

      {/* Interactive PDF Document Preview & Print Modal */}
      {isPdfPreviewOpen && (
        <PdfPreviewModal
          isOpen={isPdfPreviewOpen}
          onClose={() => setIsPdfPreviewOpen(false)}
          order={pdfPreviewOrder}
          config={config}
          mode={pdfPreviewMode}
        />
      )}

      {/* Printable Document for Browser @media print */}
      {printMode === 'order' && orderToPrint ? (
        <PrintDocument order={orderToPrint} config={config} id="printArea" />
      ) : orderToPrint ? (
        <BlankInspectionPrint order={orderToPrint} config={config} id="blankPrintArea" />
      ) : null}

      {/* Vehicle Timeline / Complete Health Records Modal */}
      {isVehicleHistoryOpen && selectedHistoryPlate && (
        <VehicleHistoryModal
          isOpen={isVehicleHistoryOpen}
          onClose={() => setIsVehicleHistoryOpen(false)}
          plate={selectedHistoryPlate}
          orders={orders}
          config={config}
          onNewOrderForPlate={(baseOrder) => {
            setIsVehicleHistoryOpen(false);
            handleDuplicateOrder(baseOrder);
          }}
        />
      )}

      {/* Windshield Oil Change Sticker Modal */}
      {isOilStickerOpen && oilStickerOrder && (
        <OilStickerModal
          isOpen={isOilStickerOpen}
          onClose={() => setIsOilStickerOpen(false)}
          order={oilStickerOrder}
          config={config}
        />
      )}

      {/* Create / Edit Modal */}
      {isOrderModalOpen && (
        <OrderModal
          isOpen={isOrderModalOpen}
          onClose={() => setIsOrderModalOpen(false)}
          onSave={handleSaveOrder}
          onSaveAndPrint={handleSaveAndPrint}
          onDownloadPdf={handleDownloadOrderPdf}
          onPrintBlankInspection={handlePrintBlankInspection}
          onDownloadBlankInspectionPdf={handleDownloadBlankInspectionPdf}
          initialOrder={editingOrder}
          existingOrders={orders}
          config={config}
          catalogServices={catalogServices}
          setCatalogServices={setCatalogServices}
          catalogParts={catalogParts}
          setCatalogParts={setCatalogParts}
        />
      )}

      {/* Workshop Settings Modal */}
      {isSettingsModalOpen && (
        <SettingsModal
          isOpen={isSettingsModalOpen}
          onClose={() => setIsSettingsModalOpen(false)}
          config={config}
          onSaveConfig={setConfig}
        />
      )}

      {/* NF-e Fiscal Emission & DANFE Document Modal */}
      {isNFeModalOpen && selectedNFeOrder && (
        <NFeModal
          isOpen={isNFeModalOpen}
          onClose={() => setIsNFeModalOpen(false)}
          order={selectedNFeOrder}
          config={config}
          onSaveOrder={handleSaveOrder}
        />
      )}

      {/* Customer & OS History Import Modal */}
      {isCustomerImportOpen && (
        <CustomerImportModal
          isOpen={isCustomerImportOpen}
          onClose={() => {
            setIsCustomerImportOpen(false);
            setPendingImportFile(null);
          }}
          existingOrders={orders}
          initialFile={pendingImportFile}
          onConfirmImport={handleConfirmCustomerImport}
        />
      )}

      {/* Custom Dialog / Confirmation Modal */}
      {dialog.isOpen && (
        <DialogModal
          isOpen={dialog.isOpen}
          title={dialog.title}
          message={dialog.message}
          type={dialog.type}
          onCancel={() => setDialog({ ...dialog, isOpen: false })}
          onConfirm={dialog.onConfirm}
        />
      )}

      {/* PDF Generation Loading Indicator */}
      {pdfGenerating && (
        <div className="fixed inset-0 z-[9999] bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl p-6 max-w-sm w-full text-center space-y-3 animate-in fade-in zoom-in-95">
            <div className="w-12 h-12 mx-auto rounded-full bg-red-50 text-red-600 flex items-center justify-center">
              <Loader2 className="w-6 h-6 animate-spin" />
            </div>
            <h3 className="font-extrabold text-slate-900 text-base">Preparando PDF Oficial</h3>
            <p className="text-xs text-slate-500">{pdfStatusMessage || 'Processando layout de alta resolução...'}</p>
          </div>
        </div>
      )}
    </div>
  );
}
