import React from 'react';
import {
  X,
  User,
  Car,
  Calendar,
  Wrench,
  Package,
  Printer,
  Plus,
  Phone,
  Mail,
  MapPin,
  Edit3,
  ExternalLink,
  Gauge,
} from 'lucide-react';
import { ServiceOrder } from '../types';
import { calculateOrderTotals, formatCurrency, formatDate } from '../utils/formatters';

interface CustomerHistoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  customerName: string;
  orders: ServiceOrder[];
  onNewOrderForCustomer: (clientName: string, vehiclePlate?: string) => void;
  onFilterInOrdersTable: (clientName: string) => void;
  onEditOrder?: (order: ServiceOrder) => void;
  onPrintOrder?: (order: ServiceOrder) => void;
}

export const CustomerHistoryModal: React.FC<CustomerHistoryModalProps> = ({
  isOpen,
  onClose,
  customerName,
  orders,
  onNewOrderForCustomer,
  onFilterInOrdersTable,
  onEditOrder,
  onPrintOrder,
}) => {
  if (!isOpen || !customerName) return null;

  const targetKey = customerName.trim().toLowerCase();
  const customerOrders = orders
    .filter((o) => o.cliente?.nome?.trim().toLowerCase() === targetKey)
    .sort((a, b) => {
      const dateA = a.veiculo?.dataEntrada || a.createdAt || '';
      const dateB = b.veiculo?.dataEntrada || b.createdAt || '';
      return dateB.localeCompare(dateA);
    });

  const baseClient = customerOrders.find((o) => o.cliente?.nome)?.cliente;
  const documento = customerOrders.find((o) => o.cliente?.documento)?.cliente.documento || '';
  const telefone = customerOrders.find((o) => o.cliente?.telefone)?.cliente.telefone || '';
  const email = customerOrders.find((o) => o.cliente?.email)?.cliente.email || '';
  const endereco = customerOrders.find((o) => o.cliente?.endereco)?.cliente.endereco || '';

  const vehiclesMap = new Map<string, { marca: string; modelo: string; matricula: string; ano?: string }>();
  customerOrders.forEach((o) => {
    const v = o.veiculo;
    if (!v || (!v.modelo && !v.matricula)) return;
    const key = (v.matricula || v.modelo).trim().toLowerCase();
    if (!vehiclesMap.has(key)) {
      vehiclesMap.set(key, {
        marca: v.marca || '',
        modelo: v.modelo || '',
        matricula: v.matricula || '',
        ano: v.ano || '',
      });
    }
  });
  const vehicles = Array.from(vehiclesMap.values());

  const serviceOrdersOnly = customerOrders.filter((o) => o.tipoDoc !== 'CADASTRO DE CLIENTE');
  const totalInvested = customerOrders.reduce(
    (acc, o) => acc + calculateOrderTotals(o).totalGeral,
    0
  );

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex justify-center items-start overflow-y-auto p-3 sm:p-6 no-print">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl my-4 overflow-hidden border border-slate-200 animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="bg-slate-900 text-white px-6 py-4 flex justify-between items-center gap-3">
          <div className="flex items-center gap-3">
            <div className="bg-red-600 text-white p-2.5 rounded-xl font-bold">
              <User className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-extrabold text-base sm:text-lg leading-tight">
                Histórico Completo do Cliente — {baseClient?.nome || customerName}
              </h3>
              <p className="text-xs text-slate-400">
                Todas as Ordens de Serviço, Orçamentos e veículos vinculados a este cadastro
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5 max-h-[calc(100vh-160px)] overflow-y-auto">
          {/* Customer Info & Stats */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
            <div className="space-y-1 text-xs text-slate-600">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                {documento && (
                  <span className="font-mono text-slate-800 font-semibold">
                    CPF/CNPJ: {documento}
                  </span>
                )}
                {telefone && (
                  <span className="flex items-center gap-1 font-mono text-slate-800">
                    <Phone className="w-3.5 h-3.5 text-slate-400" />
                    {telefone}
                  </span>
                )}
                {email && (
                  <span className="flex items-center gap-1">
                    <Mail className="w-3.5 h-3.5 text-slate-400" />
                    {email}
                  </span>
                )}
              </div>
              {endereco && (
                <p className="flex items-center gap-1 text-slate-500">
                  <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span>{endereco}</span>
                </p>
              )}

              {vehicles.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  {vehicles.map((v, idx) => (
                    <span
                      key={idx}
                      className="inline-flex items-center gap-1 bg-white border border-slate-200 px-2 py-0.5 rounded text-[11px] font-medium text-slate-700"
                    >
                      <Car className="w-3 h-3 text-red-600" />
                      <span>
                        {v.marca} {v.modelo}
                      </span>
                      {v.matricula && <strong className="font-mono">{v.matricula}</strong>}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <div className="text-right pr-2 border-r border-slate-200">
                <span className="text-[10px] font-bold uppercase text-slate-400 block">
                  Total Histórico ({serviceOrdersOnly.length} OS)
                </span>
                <span className="text-lg font-black text-red-600 font-mono">
                  {formatCurrency(totalInvested)}
                </span>
              </div>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onNewOrderForCustomer(customerName, vehicles[0]?.matricula);
                }}
                className="bg-red-600 hover:bg-red-700 text-white px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Nova OS</span>
              </button>
            </div>
          </div>

          {/* Orders Timeline */}
          <div className="space-y-3">
            <div className="flex justify-between items-center border-b border-slate-200 pb-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                Registros & Ordens de Serviço ({customerOrders.length})
              </h4>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onFilterInOrdersTable(customerName);
                }}
                className="text-xs font-semibold text-red-600 hover:text-red-700 flex items-center gap-1"
              >
                <span>Abrir na Lista de OS</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </button>
            </div>

            {customerOrders.map((order) => {
              const totals = calculateOrderTotals(order);
              return (
                <div
                  key={order.id}
                  className="bg-white rounded-xl border border-slate-200 p-4 shadow-2xs space-y-2.5"
                >
                  <div className="flex flex-wrap justify-between items-center gap-2 border-b border-slate-100 pb-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-bold text-sm text-slate-900">
                        {order.tipoDoc === 'CADASTRO DE CLIENTE'
                          ? `Cadastro #${order.numeroOS}`
                          : `OS #${order.numeroOS}`}
                      </span>
                      <span className="text-[11px] px-2 py-0.5 rounded font-semibold bg-slate-100 text-slate-700">
                        {order.statusOS}
                      </span>
                      {(order.veiculo?.modelo || order.veiculo?.matricula) && (
                        <span className="text-[11px] font-medium text-slate-600 bg-slate-50 border border-slate-200 px-2 py-0.5 rounded">
                          {order.veiculo.marca} {order.veiculo.modelo}{' '}
                          {order.veiculo.matricula ? `· ${order.veiculo.matricula}` : ''}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-3 text-xs">
                      <span className="flex items-center gap-1 text-slate-500">
                        <Calendar className="w-3.5 h-3.5 text-slate-400" />
                        {formatDate(order.veiculo?.dataEntrada)}
                      </span>
                      {order.veiculo?.kmEntrada && (
                        <span className="flex items-center gap-1 font-mono font-bold text-slate-700 bg-slate-100 px-2 py-0.5 rounded">
                          <Gauge className="w-3 h-3 text-slate-500" />
                          {order.veiculo.kmEntrada} km
                        </span>
                      )}
                      <span className="font-mono font-black text-sm text-slate-900">
                        {formatCurrency(totals.totalGeral)}
                      </span>
                    </div>
                  </div>

                  {order.servicos && order.servicos.length > 0 && (
                    <div className="space-y-1">
                      <span className="text-[10px] font-bold text-slate-500 uppercase flex items-center gap-1">
                        <Wrench className="w-3 h-3 text-red-600" />
                        <span>Serviços</span>
                      </span>
                      {order.servicos.map((s, idx) => (
                        <div
                          key={idx}
                          className="flex justify-between items-center text-xs bg-slate-50 px-2.5 py-1 rounded text-slate-700"
                        >
                          <span>{s.descricao}</span>
                          <span className="font-mono font-semibold text-slate-900">
                            {formatCurrency(s.valor)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {order.pecas && order.pecas.length > 0 && (
                    <div className="space-y-1">
                      <span className="text-[10px] font-bold text-slate-500 uppercase flex items-center gap-1">
                        <Package className="w-3 h-3 text-red-600" />
                        <span>Peças</span>
                      </span>
                      {order.pecas.map((p, idx) => (
                        <div
                          key={idx}
                          className="flex justify-between items-center text-xs bg-slate-50 px-2.5 py-1 rounded text-slate-700"
                        >
                          <span>
                            {p.qtd}x {p.descricao}
                          </span>
                          <span className="font-mono font-semibold text-slate-900">
                            {formatCurrency((p.qtd || 0) * (p.preco || 0))}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-wrap justify-between items-center gap-2 pt-1">
                    <span className="text-[11px] text-slate-500 truncate max-w-md">
                      {order.pagamento?.observacoes || ''}
                    </span>
                    <div className="flex items-center gap-2 ml-auto">
                      {onEditOrder && (
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onEditOrder(order);
                          }}
                          className="px-2.5 py-1 rounded border border-slate-300 text-slate-700 hover:bg-slate-100 text-[11px] font-semibold flex items-center gap-1"
                        >
                          <Edit3 className="w-3 h-3" />
                          <span>Editar / Ver OS</span>
                        </button>
                      )}
                      {onPrintOrder && (
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onPrintOrder(order);
                          }}
                          className="px-2.5 py-1 rounded border border-slate-300 text-slate-700 hover:bg-slate-100 text-[11px] font-semibold flex items-center gap-1"
                        >
                          <Printer className="w-3 h-3" />
                          <span>Imprimir / PDF</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer */}
        <div className="bg-slate-50 px-6 py-3.5 border-t border-slate-200 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="bg-slate-900 hover:bg-black text-white px-5 py-2 rounded-lg text-xs font-bold transition"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
};
