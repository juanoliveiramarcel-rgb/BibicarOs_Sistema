import React, { useState } from 'react';
import { TrendingUp, TrendingDown, Lock, Unlock, ArrowDownCircle, ArrowUpCircle, Clock, Wallet, X } from 'lucide-react';
import { CashMovement, CashRegisterSession } from '../../types';
import { formatCurrency, formatDate } from '../../utils/formatters';
import { calculateCashRegisterSummary, sanitizeNonNegative } from '../../utils/financialCalculations';
import { generateId } from '../../utils/id';
import { FinancialManagerProps } from './types';

/** Aba Caixa: sessão, sangria, suprimento e fechamento. */
export const CashTab: React.FC<FinancialManagerProps> = (props) => {
  const {
    cashSession,
    onUpdateCashSession,
  } = props;
  // Modals state for Cash Register
  const [showOpenModal, setShowOpenModal] = useState(false);
  const [openInitialAmount, setOpenInitialAmount] = useState<number>(100);
  const [openOperator, setOpenOperator] = useState<string>('Operador Caixa');

  const [showSangriaModal, setShowSangriaModal] = useState(false);
  const [sangriaAmount, setSangriaAmount] = useState<number>(0);
  const [sangriaMotivo, setSangriaMotivo] = useState<string>('');
  const [sangriaOperator, setSangriaOperator] = useState<string>('Operador');

  const [showSuprimentoModal, setShowSuprimentoModal] = useState(false);
  const [suprimentoAmount, setSuprimentoAmount] = useState<number>(0);
  const [suprimentoMotivo, setSuprimentoMotivo] = useState<string>('Troco Adicional');

  const [showCloseModal, setShowCloseModal] = useState(false);
  const [closeFinalAmount, setCloseFinalAmount] = useState<number>(0);
  const [closeObs, setCloseObs] = useState<string>('');
  // CASH REGISTER CALCULATIONS
  // ----------------------------------------------------
  const isCashOpen = cashSession && cashSession.status === 'ABERTO';

  const cashMovements = cashSession?.movimentacoes || [];
  const cashSummary = calculateCashRegisterSummary(cashSession);
  const {
    totalEntradas,
    totalSaidas,
    saldoDinheiroEsperado,
    saldoTotalCaixa,
  } = cashSummary;
  // Handlers for Cash Register
  const handleOpenCash = (e: React.FormEvent) => {
    e.preventDefault();
    const safeInitial = sanitizeNonNegative(openInitialAmount, 0);
    const newSession: CashRegisterSession = {
      id: generateId('cash'),
      abertoEm: new Date().toISOString(),
      saldoInicial: safeInitial,
      status: 'ABERTO',
      operadorAbertura: openOperator || 'Operador',
      movimentacoes: [],
    };
    onUpdateCashSession(newSession);
    setShowOpenModal(false);
  };

  const handleRegisterSangria = (e: React.FormEvent) => {
    e.preventDefault();
    const safeAmount = sanitizeNonNegative(sangriaAmount, 0);
    if (!cashSession || safeAmount <= 0) return;

    const newMov: CashMovement = {
      id: generateId('mov'),
      tipo: 'SANGRIA',
      descricao: `SANGRIA: ${sangriaMotivo.trim() || 'Retirada de caixa'}`,
      valor: safeAmount,
      formaPagamento: 'DINHEIRO',
      categoria: 'Sangria',
      dataHora: new Date().toISOString(),
      operador: sangriaOperator,
    };

    onUpdateCashSession({
      ...cashSession,
      movimentacoes: [newMov, ...cashSession.movimentacoes],
    });

    setSangriaAmount(0);
    setSangriaMotivo('');
    setShowSangriaModal(false);
  };

  const handleRegisterSuprimento = (e: React.FormEvent) => {
    e.preventDefault();
    const safeAmount = sanitizeNonNegative(suprimentoAmount, 0);
    if (!cashSession || safeAmount <= 0) return;

    const newMov: CashMovement = {
      id: generateId('mov'),
      tipo: 'SUPRIMENTO',
      descricao: `SUPRIMENTO: ${suprimentoMotivo.trim() || 'Entrada de troco'}`,
      valor: safeAmount,
      formaPagamento: 'DINHEIRO',
      categoria: 'Suprimento',
      dataHora: new Date().toISOString(),
      operador: cashSession.operadorAbertura,
    };

    onUpdateCashSession({
      ...cashSession,
      movimentacoes: [newMov, ...cashSession.movimentacoes],
    });

    setSuprimentoAmount(0);
    setSuprimentoMotivo('Troco Adicional');
    setShowSuprimentoModal(false);
  };

  const handleCloseCash = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cashSession) return;

    const closedSession: CashRegisterSession = {
      ...cashSession,
      fechadoEm: new Date().toISOString(),
      saldoFinalDinheiro: sanitizeNonNegative(closeFinalAmount, 0),
      status: 'FECHADO',
      operadorFechamento: openOperator || 'Operador',
      observacoesFechamento: closeObs,
    };

    onUpdateCashSession(closedSession);
    setShowCloseModal(false);
  };

  return (
    <>
        <div className="space-y-4">
          {/* Caixa Status & Quick Actions Banner */}
          <div className="bg-white p-5 rounded-xl border border-slate-200/90 shadow-2xs">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-slate-100 pb-4">
              <div className="flex items-center gap-3">
                <div
                  className={`w-12 h-12 rounded-xl flex items-center justify-center ${
                    isCashOpen ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  <Wallet className="w-6 h-6" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-extrabold text-slate-900 text-base">
                      {isCashOpen ? 'Caixa Diário Aberto' : 'Caixa Diário Fechado'}
                    </h3>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase ${
                        isCashOpen
                          ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                          : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      {isCashOpen ? 'Operando' : 'Encerrado'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {isCashOpen
                      ? `Aberto em ${formatDate(cashSession.abertoEm)} por ${cashSession.operadorAbertura}`
                      : 'Abra o caixa informando o saldo inicial em dinheiro para iniciar as movimentações do dia'}
                  </p>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                {!isCashOpen ? (
                  <button
                    type="button"
                    onClick={() => setShowOpenModal(true)}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-lg text-xs font-bold transition flex items-center gap-1.5 shadow-xs"
                  >
                    <Unlock className="w-4 h-4" />
                    <span>Abrir Caixa</span>
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => setShowSuprimentoModal(true)}
                      className="bg-blue-600 hover:bg-blue-700 text-white px-3 py-2 rounded-lg text-xs font-bold transition flex items-center gap-1.5 shadow-xs"
                      title="Adicionar troco / entrada de dinheiro"
                    >
                      <ArrowUpCircle className="w-4 h-4" />
                      <span>Suprimento</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setShowSangriaModal(true)}
                      className="bg-amber-600 hover:bg-amber-700 text-white px-3 py-2 rounded-lg text-xs font-bold transition flex items-center gap-1.5 shadow-xs"
                      title="Retirada de dinheiro da gaveta"
                    >
                      <ArrowDownCircle className="w-4 h-4" />
                      <span>Sangria</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setCloseFinalAmount(saldoDinheiroEsperado);
                        setShowCloseModal(true);
                      }}
                      className="bg-slate-900 hover:bg-black text-white px-4 py-2 rounded-lg text-xs font-bold transition flex items-center gap-1.5 shadow-xs"
                    >
                      <Lock className="w-4 h-4" />
                      <span>Fechar Caixa</span>
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Metric Counters Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4">
              <div className="bg-slate-50 p-3 rounded-lg border border-slate-200">
                <span className="text-[11px] font-bold text-slate-500 uppercase block">Saldo Inicial</span>
                <span className="text-base font-extrabold text-slate-800 font-mono">
                  {formatCurrency(cashSession?.saldoInicial || 0)}
                </span>
              </div>

              <div className="bg-emerald-50/60 p-3 rounded-lg border border-emerald-200">
                <span className="text-[11px] font-bold text-emerald-800 uppercase block flex items-center gap-1">
                  <TrendingUp className="w-3.5 h-3.5 text-emerald-600" /> Total Entradas
                </span>
                <span className="text-base font-extrabold text-emerald-700 font-mono">
                  +{formatCurrency(totalEntradas)}
                </span>
              </div>

              <div className="bg-amber-50/60 p-3 rounded-lg border border-amber-200">
                <span className="text-[11px] font-bold text-amber-800 uppercase block flex items-center gap-1">
                  <TrendingDown className="w-3.5 h-3.5 text-amber-600" /> Saídas & Sangrias
                </span>
                <span className="text-base font-extrabold text-amber-700 font-mono">
                  -{formatCurrency(totalSaidas)}
                </span>
              </div>

              <div className="bg-slate-900 text-white p-3 rounded-lg shadow-xs">
                <span className="text-[11px] font-bold text-slate-300 uppercase block">Dinheiro na Gaveta</span>
                <span className="text-lg font-black text-amber-400 font-mono">
                  {formatCurrency(saldoDinheiroEsperado)}
                </span>
              </div>
            </div>
          </div>

          {/* Movements Log Table */}
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-2xs">
            <div className="p-4 border-b border-slate-200 flex justify-between items-center bg-slate-50/70">
              <h4 className="font-bold text-slate-800 text-xs uppercase tracking-wider flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-slate-500" />
                <span>Movimentações Registradas na Sessão ({cashMovements.length})</span>
              </h4>
              <span className="text-xs text-slate-500">
                Saldo Total (Todas Formas): <strong>{formatCurrency(saldoTotalCaixa)}</strong>
              </span>
            </div>

            {cashMovements.length === 0 ? (
              <div className="p-8 text-center text-slate-400 text-xs">
                Nenhuma movimentação registrada no caixa atual.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs text-slate-600">
                  <thead className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-3">Hora</th>
                      <th className="py-2.5 px-3">Tipo</th>
                      <th className="py-2.5 px-4">Descrição / Origem</th>
                      <th className="py-2.5 px-3">Forma</th>
                      <th className="py-2.5 px-3">Operador</th>
                      <th className="py-2.5 px-4 text-right">Valor</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {cashMovements.map((mov) => {
                      const isPositive = mov.tipo === 'ENTRADA' || mov.tipo === 'SUPRIMENTO';
                      return (
                        <tr key={mov.id} className="hover:bg-slate-50/80 transition">
                          <td className="py-2.5 px-3 font-mono text-slate-500">
                            {mov.dataHora.split('T')[1]?.substring(0, 5) || '--:--'}
                          </td>
                          <td className="py-2.5 px-3">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                mov.tipo === 'SANGRIA'
                                  ? 'bg-amber-100 text-amber-800 border border-amber-300'
                                  : isPositive
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-red-100 text-red-800'
                              }`}
                            >
                              {mov.tipo}
                            </span>
                          </td>
                          <td className="py-2.5 px-4 font-semibold text-slate-900">
                            {mov.descricao}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-[11px] text-slate-700">
                            {mov.formaPagamento}
                          </td>
                          <td className="py-2.5 px-3 text-slate-600">
                            {mov.operador || 'Geral'}
                          </td>
                          <td
                            className={`py-2.5 px-4 text-right font-mono font-bold ${
                              isPositive ? 'text-emerald-700' : 'text-red-600'
                            }`}
                          >
                            {isPositive ? '+' : '-'} {formatCurrency(mov.valor)}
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
      {showOpenModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex justify-center items-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full border border-slate-200 p-5 space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex justify-between items-center border-b border-slate-100 pb-2">
              <h3 className="font-bold text-slate-900 text-sm flex items-center gap-1.5">
                <Unlock className="w-4 h-4 text-emerald-600" />
                <span>Abertura de Caixa Diário</span>
              </h3>
              <button onClick={() => setShowOpenModal(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleOpenCash} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-700 font-semibold mb-1">
                  Saldo Inicial em Dinheiro (Fundo de Troco) R$
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={openInitialAmount}
                  onChange={(e) => setOpenInitialAmount(sanitizeNonNegative(parseFloat(e.target.value), 0))}
                  className="w-full border border-slate-300 rounded-lg p-2 font-mono text-base font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">
                  Nome do Operador de Caixa
                </label>
                <input
                  type="text"
                  required
                  value={openOperator}
                  onChange={(e) => setOpenOperator(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2 font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowOpenModal(false)}
                  className="px-4 py-2 border border-slate-300 rounded-lg font-semibold text-slate-600 hover:bg-slate-100"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-2 rounded-lg font-bold shadow-xs"
                >
                  Confirmar Abertura
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 2. Modal Sangria de Caixa */}
      {showSangriaModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex justify-center items-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full border border-slate-200 p-5 space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex justify-between items-center border-b border-slate-100 pb-2">
              <h3 className="font-bold text-slate-900 text-sm flex items-center gap-1.5 text-amber-700">
                <ArrowDownCircle className="w-4 h-4 text-amber-600" />
                <span>Registrar Sangria (Retirada de Dinheiro)</span>
              </h3>
              <button onClick={() => setShowSangriaModal(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleRegisterSangria} className="space-y-3 text-xs">
              <div className="bg-amber-50 p-2.5 rounded-lg border border-amber-200 text-amber-800 text-[11px]">
                Saldo atual em gaveta disponível: <strong>{formatCurrency(saldoDinheiroEsperado)}</strong>
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">
                  Valor da Retirada (R$)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  max={saldoDinheiroEsperado > 0 ? saldoDinheiroEsperado : undefined}
                  required
                  value={sangriaAmount || ''}
                  onChange={(e) => setSangriaAmount(sanitizeNonNegative(parseFloat(e.target.value), 0))}
                  placeholder="0,00"
                  className="w-full border border-slate-300 rounded-lg p-2 font-mono text-base font-bold text-red-600 focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">
                  Motivo / Justificativa da Sangria
                </label>
                <input
                  type="text"
                  required
                  value={sangriaMotivo}
                  onChange={(e) => setSangriaMotivo(e.target.value)}
                  placeholder="Ex: Pagamento Fornecedor de Peças, Depósito Bancário"
                  className="w-full border border-slate-300 rounded-lg p-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">
                  Operador Responsável
                </label>
                <input
                  type="text"
                  value={sangriaOperator}
                  onChange={(e) => setSangriaOperator(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2 text-slate-900"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowSangriaModal(false)}
                  className="px-4 py-2 border border-slate-300 rounded-lg font-semibold text-slate-600 hover:bg-slate-100"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="bg-amber-600 hover:bg-amber-700 text-white px-5 py-2 rounded-lg font-bold shadow-xs"
                >
                  Confirmar Sangria
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 3. Modal Suprimento de Caixa */}
      {showSuprimentoModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex justify-center items-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full border border-slate-200 p-5 space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex justify-between items-center border-b border-slate-100 pb-2">
              <h3 className="font-bold text-slate-900 text-sm flex items-center gap-1.5 text-blue-700">
                <ArrowUpCircle className="w-4 h-4 text-blue-600" />
                <span>Registrar Suprimento (Entrada de Troco)</span>
              </h3>
              <button onClick={() => setShowSuprimentoModal(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleRegisterSuprimento} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-700 font-semibold mb-1">
                  Valor a Inserir na Gaveta (R$)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={suprimentoAmount || ''}
                  onChange={(e) => setSuprimentoAmount(sanitizeNonNegative(parseFloat(e.target.value), 0))}
                  placeholder="0,00"
                  className="w-full border border-slate-300 rounded-lg p-2 font-mono text-base font-bold text-emerald-600 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">
                  Motivo / Observação
                </label>
                <input
                  type="text"
                  required
                  value={suprimentoMotivo}
                  onChange={(e) => setSuprimentoMotivo(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2 text-slate-900"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowSuprimentoModal(false)}
                  className="px-4 py-2 border border-slate-300 rounded-lg font-semibold text-slate-600 hover:bg-slate-100"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="bg-blue-600 hover:bg-blue-700 text-white px-5 py-2 rounded-lg font-bold shadow-xs"
                >
                  Confirmar Entrada
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 4. Modal Fechamento de Caixa */}
      {showCloseModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex justify-center items-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full border border-slate-200 p-5 space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex justify-between items-center border-b border-slate-100 pb-2">
              <h3 className="font-bold text-slate-900 text-sm flex items-center gap-1.5">
                <Lock className="w-4 h-4 text-red-600" />
                <span>Fechamento & Conferência de Caixa</span>
              </h3>
              <button onClick={() => setShowCloseModal(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCloseCash} className="space-y-3 text-xs">
              <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 grid grid-cols-2 gap-2">
                <div>
                  <span className="text-slate-500 block text-[11px]">Saldo Inicial:</span>
                  <strong className="font-mono">{formatCurrency(cashSession?.saldoInicial || 0)}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px]">Dinheiro Calculado em Gaveta:</span>
                  <strong className="font-mono text-emerald-700 font-bold">{formatCurrency(saldoDinheiroEsperado)}</strong>
                </div>
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">
                  Valor Físico Contado na Gaveta (R$)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={closeFinalAmount}
                  onChange={(e) => setCloseFinalAmount(sanitizeNonNegative(parseFloat(e.target.value), 0))}
                  className="w-full border border-slate-300 rounded-lg p-2 font-mono text-base font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-500"
                />
                {closeFinalAmount !== saldoDinheiroEsperado && (
                  <p className="text-[11px] font-semibold text-amber-700 mt-1">
                    Diferença de conferência: {formatCurrency(closeFinalAmount - saldoDinheiroEsperado)}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">
                  Observações de Fechamento
                </label>
                <textarea
                  rows={2}
                  value={closeObs}
                  onChange={(e) => setCloseObs(e.target.value)}
                  placeholder="Informações adicionais do turno ou conferência..."
                  className="w-full border border-slate-300 rounded-lg p-2 text-slate-900"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowCloseModal(false)}
                  className="px-4 py-2 border border-slate-300 rounded-lg font-semibold text-slate-600 hover:bg-slate-100"
                >
                  Voltar
                </button>
                <button
                  type="submit"
                  className="bg-red-600 hover:bg-red-700 text-white px-5 py-2 rounded-lg font-bold shadow-xs"
                >
                  Encerrar e Fechar Caixa
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 5. Modal Nova Despesa / Conta a Pagar/Receber */}
    </>
  );
};
