import React, { useState } from 'react';
import { AlertCircle, Plus, CheckCircle2, Trash2, Receipt, Search, X } from 'lucide-react';
import { BillItem, BillStatus, BillType, CashMovement } from '../../types';
import { formatCurrency, formatDate } from '../../utils/formatters';
import { calculateBillsSummary, sanitizeNonNegative } from '../../utils/financialCalculations';
import { generateId } from '../../utils/id';
import { FinancialManagerProps } from './types';
import { todayIsoDate, withBillStatus } from './billsLogic';

/** Aba Contas: a pagar e a receber. */
export const BillsTab: React.FC<FinancialManagerProps> = (props) => {
  const {
    bills,
    onUpdateBills,
    cashSession,
    onUpdateCashSession,
  } = props;
  // Modals state for Bills
  const [showAddBillModal, setShowAddBillModal] = useState(false);
  const [billTipo, setBillTipo] = useState<BillType>('PAGAR');
  const [billDescricao, setBillDescricao] = useState('');
  const [billCategoria, setBillCategoria] = useState('Fornecedor/Peças');
  const [billValor, setBillValor] = useState<number>(0);
  const [billVencimento, setBillVencimento] = useState(new Date().toISOString().split('T')[0]);
  const [billEntidade, setBillEntidade] = useState('');
  const [billDocNumero, setBillDocNumero] = useState('');
  const [billObs, setBillObs] = useState('');

  const [billFilter, setBillFilter] = useState<'TODAS' | 'PAGAR' | 'RECEBER' | 'VENCIDAS' | 'PAGAS'>('TODAS');
  const [billSearch, setBillSearch] = useState('');

  // Commissions state

  const isCashOpen = cashSession && cashSession.status === 'ABERTO';
  // BILLS (CONTAS A PAGAR E RECEBER) CALCULATIONS
  // ----------------------------------------------------

  const todayStr = todayIsoDate();
  const activeBills = withBillStatus(bills, todayStr);

  const {
    totalAPagarPendente,
    totalAReceberPendente,
    totalVencido,
  } = calculateBillsSummary(activeBills);

  const handleAddBill = (e: React.FormEvent) => {
    e.preventDefault();
    const safeValor = sanitizeNonNegative(billValor, 0);
    if (!billDescricao.trim() || safeValor <= 0) return;

    const newBill: BillItem = {
      id: generateId('bill'),
      tipo: billTipo,
      descricao: billDescricao.trim().toUpperCase(),
      categoria: billCategoria,
      valor: safeValor,
      dataVencimento: billVencimento,
      status: 'PENDENTE',
      entidade: billEntidade.trim().toUpperCase() || 'DIVERSOS',
      documentoNumero: billDocNumero.trim(),
      observacoes: billObs.trim(),
    };

    onUpdateBills([newBill, ...bills]);
    setShowAddBillModal(false);
    setBillDescricao('');
    setBillValor(0);
    setBillEntidade('');
    setBillDocNumero('');
    setBillObs('');
  };

  const handlePayBill = (billId: string) => {
    const bill = bills.find((b) => b.id === billId);
    if (!bill) return;

    const isPaying = bill.tipo === 'PAGAR';
    const confirmMsg = isPaying
      ? `Confirmar o pagamento de ${formatCurrency(bill.valor)} para "${bill.entidade}"?`
      : `Confirmar o recebimento de ${formatCurrency(bill.valor)} de "${bill.entidade}"?`;

    if (!window.confirm(confirmMsg)) return;

    const updated = bills.map((b) =>
      b.id === billId
        ? {
            ...b,
            status: 'PAGO' as BillStatus,
            dataPagamento: new Date().toISOString().split('T')[0],
          }
        : b
    );
    onUpdateBills(updated);

    // Optionally integrate directly into Cash Register if open!
    if (isCashOpen && cashSession) {
      const mov: CashMovement = {
        id: generateId('mov'),
        tipo: isPaying ? 'SAIDA' : 'ENTRADA',
        descricao: `${isPaying ? 'PAGAMENTO' : 'RECEBIMENTO'}: ${bill.descricao} (${bill.entidade})`,
        valor: sanitizeNonNegative(bill.valor, 0),
        formaPagamento: 'DINHEIRO',
        categoria: bill.categoria,
        dataHora: new Date().toISOString(),
        operador: cashSession.operadorAbertura,
        referenciaId: bill.id,
      };
      onUpdateCashSession({
        ...cashSession,
        movimentacoes: [mov, ...cashSession.movimentacoes],
      });
    }
  };

  const handleDeleteBill = (billId: string) => {
    if (window.confirm('Deseja excluir este lançamento financeiro?')) {
      onUpdateBills(bills.filter((b) => b.id !== billId));
    }
  };

  const filteredBills = activeBills.filter((b) => {
    const matchSearch =
      b.descricao.toLowerCase().includes(billSearch.toLowerCase()) ||
      b.entidade.toLowerCase().includes(billSearch.toLowerCase()) ||
      (b.documentoNumero || '').toLowerCase().includes(billSearch.toLowerCase());

    if (!matchSearch) return false;

    if (billFilter === 'PAGAR') return b.tipo === 'PAGAR' && b.status !== 'PAGO';
    if (billFilter === 'RECEBER') return b.tipo === 'RECEBER' && b.status !== 'PAGO';
    if (billFilter === 'VENCIDAS') return b.status === 'VENCIDO';
    if (billFilter === 'PAGAS') return b.status === 'PAGO';
    return true;
  });

  return (
    <>
        <div className="space-y-4">
          {/* Metric Cards for Bills */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div className="bg-white p-4 rounded-xl border border-slate-200/90 shadow-2xs">
              <span className="text-[11px] font-bold text-slate-500 uppercase block">A Pagar (Pendente)</span>
              <span className="text-xl font-extrabold text-red-600 font-mono">
                {formatCurrency(totalAPagarPendente)}
              </span>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200/90 shadow-2xs">
              <span className="text-[11px] font-bold text-slate-500 uppercase block">A Receber (Pendente)</span>
              <span className="text-xl font-extrabold text-emerald-700 font-mono">
                {formatCurrency(totalAReceberPendente)}
              </span>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200/90 shadow-2xs">
              <span className="text-[11px] font-bold text-amber-700 uppercase block flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5 text-amber-600" /> Títulos Vencidos
              </span>
              <span className="text-xl font-extrabold text-amber-700 font-mono">
                {formatCurrency(totalVencido)}
              </span>
            </div>

            <div className="bg-slate-900 text-white p-4 rounded-xl shadow-xs">
              <span className="text-[11px] font-bold text-slate-300 uppercase block">Saldo Previsto</span>
              <span className="text-xl font-black text-white font-mono">
                {formatCurrency(totalAReceberPendente - totalAPagarPendente)}
              </span>
            </div>
          </div>

          {/* Action and Filter Bar */}
          <div className="bg-white p-4 rounded-xl border border-slate-200 flex flex-col sm:flex-row justify-between items-center gap-3">
            <div className="relative w-full sm:max-w-md">
              <input
                type="text"
                value={billSearch}
                onChange={(e) => setBillSearch(e.target.value)}
                placeholder="Buscar por descrição, fornecedor ou documento..."
                className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-red-500/20"
              />
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
            </div>

            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-end">
              <div className="flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200 text-xs">
                {(['TODAS', 'PAGAR', 'RECEBER', 'VENCIDAS', 'PAGAS'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setBillFilter(mode)}
                    className={`px-2.5 py-1 rounded-md font-semibold transition ${
                      billFilter === mode
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {mode === 'TODAS'
                      ? 'Todas'
                      : mode === 'PAGAR'
                      ? 'A Pagar'
                      : mode === 'RECEBER'
                      ? 'A Receber'
                      : mode === 'VENCIDAS'
                      ? 'Vencidas'
                      : 'Pagas'}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setShowAddBillModal(true)}
                className="bg-red-600 hover:bg-red-700 text-white px-3.5 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 shadow-sm active:scale-95"
              >
                <Plus className="w-4 h-4" />
                <span>Nova Despesa / Conta</span>
              </button>
            </div>
          </div>

          {/* Bills Table */}
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-2xs">
            {filteredBills.length === 0 ? (
              <div className="p-8 text-center text-slate-400 text-xs">
                Nenhuma conta encontrada com os filtros selecionados.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs text-slate-600">
                  <thead className="bg-slate-50 text-slate-700 font-bold border-b border-slate-200">
                    <tr>
                      <th className="py-3 px-3">Tipo</th>
                      <th className="py-3 px-4">Descrição da Conta / Despesa</th>
                      <th className="py-3 px-3">Categoria</th>
                      <th className="py-3 px-4">Fornecedor / Favorecido</th>
                      <th className="py-3 px-3 text-center">Vencimento</th>
                      <th className="py-3 px-3 text-center">Status</th>
                      <th className="py-3 px-4 text-right">Valor</th>
                      <th className="py-3 px-3 text-center">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredBills.map((b) => {
                      const isPagar = b.tipo === 'PAGAR';
                      const isPaid = b.status === 'PAGO';
                      const isVencido = b.status === 'VENCIDO';

                      return (
                        <tr key={b.id} className="hover:bg-slate-50/80 transition">
                          <td className="py-3 px-3">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                isPagar ? 'bg-red-50 text-red-700 border border-red-200' : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              }`}
                            >
                              {isPagar ? 'A PAGAR' : 'A RECEBER'}
                            </span>
                          </td>
                          <td className="py-3 px-4 font-bold text-slate-900">
                            {b.descricao}
                            {b.documentoNumero && (
                              <span className="text-[10px] text-slate-400 font-normal block font-mono">
                                Doc: {b.documentoNumero}
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-3 text-slate-600">
                            <span className="bg-slate-100 px-2 py-0.5 rounded text-[11px] font-medium">
                              {b.categoria}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-slate-800 font-semibold">
                            {b.entidade}
                          </td>
                          <td className="py-3 px-3 text-center font-mono text-slate-700">
                            {formatDate(b.dataVencimento)}
                          </td>
                          <td className="py-3 px-3 text-center">
                            {isPaid ? (
                              <span className="bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full text-[10px] font-bold inline-flex items-center gap-1">
                                <CheckCircle2 className="w-3 h-3 text-emerald-600" /> Pago
                              </span>
                            ) : isVencido ? (
                              <span className="bg-red-100 text-red-800 px-2 py-0.5 rounded-full text-[10px] font-bold inline-flex items-center gap-1">
                                <AlertCircle className="w-3 h-3 text-red-600" /> Vencido
                              </span>
                            ) : (
                              <span className="bg-slate-100 text-slate-700 px-2 py-0.5 rounded-full text-[10px] font-medium">
                                Pendente
                              </span>
                            )}
                          </td>
                          <td
                            className={`py-3 px-4 text-right font-mono font-bold text-sm ${
                              isPagar ? 'text-red-600' : 'text-emerald-700'
                            }`}
                          >
                            {formatCurrency(b.valor)}
                          </td>
                          <td className="py-3 px-3 text-center">
                            <div className="flex items-center justify-center gap-1">
                              {!isPaid && (
                                <button
                                  type="button"
                                  onClick={() => handlePayBill(b.id)}
                                  className="px-2 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-[11px] font-bold transition flex items-center gap-1"
                                  title={isPagar ? 'Dar Baixa / Pagar' : 'Dar Baixa / Receber'}
                                >
                                  <CheckCircle2 className="w-3 h-3" />
                                  <span>{isPagar ? 'Pagar' : 'Receber'}</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleDeleteBill(b.id)}
                                className="p-1 text-slate-400 hover:text-red-600 transition"
                                title="Excluir Lançamento"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      {showAddBillModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex justify-center items-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full border border-slate-200 p-5 space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex justify-between items-center border-b border-slate-100 pb-2">
              <h3 className="font-bold text-slate-900 text-sm flex items-center gap-1.5">
                <Receipt className="w-4 h-4 text-red-600" />
                <span>Novo Lançamento Financeiro</span>
              </h3>
              <button onClick={() => setShowAddBillModal(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddBill} className="space-y-3 text-xs">
              <div className="flex items-center gap-4">
                <label className="flex items-center gap-2 cursor-pointer font-bold text-slate-800">
                  <input
                    type="radio"
                    name="tipoConta"
                    checked={billTipo === 'PAGAR'}
                    onChange={() => setBillTipo('PAGAR')}
                    className="text-red-600 focus:ring-red-500"
                  />
                  <span className="text-red-600">Conta a Pagar (Despesa)</span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer font-bold text-slate-800">
                  <input
                    type="radio"
                    name="tipoConta"
                    checked={billTipo === 'RECEBER'}
                    onChange={() => setBillTipo('RECEBER')}
                    className="text-emerald-600 focus:ring-emerald-500"
                  />
                  <span className="text-emerald-700">Conta a Receber (Receita)</span>
                </label>
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">
                  Descrição da Conta / Título
                </label>
                <input
                  type="text"
                  required
                  value={billDescricao}
                  onChange={(e) => setBillDescricao(e.target.value)}
                  placeholder="Ex: Aluguel Galpão Oficina, Fatura Distribuidora Peças"
                  className="w-full border border-slate-300 rounded-lg p-2 text-slate-900 font-semibold focus:outline-none focus:ring-2 focus:ring-red-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">
                    Categoria
                  </label>
                  <select
                    value={billCategoria}
                    onChange={(e) => setBillCategoria(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg p-2 text-slate-800"
                  >
                    <option value="Fornecedor/Peças">Fornecedor / Peças</option>
                    <option value="Aluguel">Aluguel / Galpão</option>
                    <option value="Água/Luz/Internet">Água / Luz / Internet</option>
                    <option value="Salários/Adiantamentos">Salários / Colaboradores</option>
                    <option value="Impostos/Taxas">Impostos / Tributos</option>
                    <option value="Ferramentas/Equipamentos">Ferramentas / Maquinário</option>
                    <option value="Serviços Prestados">Serviços a Receber</option>
                    <option value="Outro">Outro</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-700 font-semibold mb-1">
                    Valor (R$)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={billValor || ''}
                    onChange={(e) => setBillValor(sanitizeNonNegative(parseFloat(e.target.value), 0))}
                    placeholder="0,00"
                    className="w-full border border-slate-300 rounded-lg p-2 font-mono font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">
                    Data de Vencimento
                  </label>
                  <input
                    type="date"
                    required
                    value={billVencimento}
                    onChange={(e) => setBillVencimento(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg p-2 text-slate-900 font-mono"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 font-semibold mb-1">
                    Fornecedor / Cliente / Favorecido
                  </label>
                  <input
                    type="text"
                    value={billEntidade}
                    onChange={(e) => setBillEntidade(e.target.value)}
                    placeholder="Ex: Auto Peças Brasil, Imobiliária"
                    className="w-full border border-slate-300 rounded-lg p-2 text-slate-900"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">
                  Nº do Documento / Nota Fiscal / Boleto
                </label>
                <input
                  type="text"
                  value={billDocNumero}
                  onChange={(e) => setBillDocNumero(e.target.value)}
                  placeholder="Ex: NF 12345, Boleto Itaú 9988"
                  className="w-full border border-slate-300 rounded-lg p-2 text-slate-900 font-mono"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowAddBillModal(false)}
                  className="px-4 py-2 border border-slate-300 rounded-lg font-semibold text-slate-600 hover:bg-slate-100"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="bg-red-600 hover:bg-red-700 text-white px-5 py-2 rounded-lg font-bold shadow-xs"
                >
                  Salvar Lançamento
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
};
