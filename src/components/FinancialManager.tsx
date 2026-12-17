import React, { useState } from 'react';
import { Lock, Unlock, Users, Receipt, Wallet } from 'lucide-react';
import { calculateBillsSummary } from '../utils/financialCalculations';
import { CashTab } from './financial/CashTab';
import { BillsTab } from './financial/BillsTab';
import { CommissionsTab } from './financial/CommissionsTab';
import { FinancialManagerProps } from './financial/types';
import { todayIsoDate, withBillStatus } from './financial/billsLogic';

export const FinancialManager: React.FC<FinancialManagerProps> = (props) => {
  const {
    bills,
    cashSession,
  } = props;
  const [subTab, setSubTab] = useState<'caixa' | 'contas' | 'comissoes'>('caixa');
  const isCashOpen = cashSession && cashSession.status === 'ABERTO';
  const todayStr = todayIsoDate();
  const activeBills = withBillStatus(bills, todayStr);
  const { totalVencido } = calculateBillsSummary(activeBills);
  const [comissaoTaxa, setComissaoTaxa] = useState<number>(40);

  return (
    <div className="space-y-4 no-print animate-in fade-in">
      {/* Top Navigation Subtabs */}
      <div className="bg-white p-2 rounded-xl border border-slate-200/90 shadow-2xs flex flex-wrap justify-between items-center gap-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSubTab('caixa')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold transition flex items-center gap-2 ${
              subTab === 'caixa'
                ? 'bg-red-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <Wallet className="w-4 h-4" />
            <span>Fluxo de Caixa Diário</span>
            {isCashOpen && (
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setSubTab('contas')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold transition flex items-center gap-2 ${
              subTab === 'contas'
                ? 'bg-red-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <Receipt className="w-4 h-4" />
            <span>Contas a Pagar & Receber</span>
            {totalVencido > 0 && (
              <span className="bg-red-500 text-white text-[10px] px-1.5 py-0.2 rounded-full font-bold">
                {activeBills.filter((b) => b.status === 'VENCIDO').length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setSubTab('comissoes')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold transition flex items-center gap-2 ${
              subTab === 'comissoes'
                ? 'bg-red-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>Controle de Comissões</span>
          </button>
        </div>

        {/* Status indicator on the right */}
        <div className="flex items-center gap-2 px-3 py-1 bg-slate-50 border border-slate-200 rounded-lg text-xs">
          <span className="text-slate-500">Caixa Atual:</span>
          {isCashOpen ? (
            <span className="text-emerald-700 font-bold flex items-center gap-1">
              <Unlock className="w-3.5 h-3.5 text-emerald-600" /> ABERTO
            </span>
          ) : (
            <span className="text-slate-500 font-bold flex items-center gap-1">
              <Lock className="w-3.5 h-3.5 text-slate-400" /> FECHADO
            </span>
          )}
        </div>
      </div>


      {subTab === 'caixa' && <CashTab {...props} />}
      {subTab === 'contas' && <BillsTab {...props} />}
      {subTab === 'comissoes' && (
        <CommissionsTab {...props} comissaoTaxa={comissaoTaxa} onChangeComissaoTaxa={setComissaoTaxa} />
      )}
    </div>
  );
};
