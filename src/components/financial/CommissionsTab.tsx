import React from 'react';
import { Users } from 'lucide-react';
import { formatCurrency } from '../../utils/formatters';
import { calculateServiceCommission, fromCents, sanitizeNonNegative, toCents } from '../../utils/financialCalculations';
import { FinancialManagerProps } from './types';

export interface CommissionsTabProps extends FinancialManagerProps {
  /** Taxa de comissão (%) digitada pelo usuário; vale para todos os mecânicos da lista. */
  comissaoTaxa: number;
  onChangeComissaoTaxa: (taxa: number) => void;
}

/** Aba Comissões por mecânico. */
export const CommissionsTab: React.FC<CommissionsTabProps> = (props) => {
  const {
    orders,
    comissaoTaxa,
    onChangeComissaoTaxa,
  } = props;
  // COMMISSIONS SUMMARY
  // ----------------------------------------------------
  const completedOrders = orders.filter((o) => o.statusOS === 'CONCLUÍDO' || o.statusOS === 'ENTREGUE');

  // Group commissions by mechanic (in integer cents)
  const mechanicMap: {
    [key: string]: {
      nome: string;
      totalServicosCents: number;
      totalComissaoCents: number;
      qtdOrdens: number;
    };
  } = {};

  completedOrders.forEach((o) => {
    (o.servicos || []).forEach((s) => {
      const mec = s.mecanico || o.mecanicoResponsavel || 'Geral';
      if (!mechanicMap[mec]) {
        mechanicMap[mec] = {
          nome: mec,
          totalServicosCents: 0,
          totalComissaoCents: 0,
          qtdOrdens: 0,
        };
      }
      const val = sanitizeNonNegative(s.valor, 0);
      mechanicMap[mec].totalServicosCents += toCents(val);
      mechanicMap[mec].totalComissaoCents += toCents(calculateServiceCommission(val, comissaoTaxa));
      mechanicMap[mec].qtdOrdens += 1;
    });
  });

  const mechanicList = Object.values(mechanicMap).map((m) => ({
    nome: m.nome,
    totalServicos: fromCents(m.totalServicosCents),
    totalComissao: fromCents(m.totalComissaoCents),
    qtdOrdens: m.qtdOrdens,
  }));
  const totalComissoesGeral = fromCents(
    Object.values(mechanicMap).reduce((acc, m) => acc + m.totalComissaoCents, 0)
  );
  return (
    <>
        <div className="space-y-4">
          <div className="bg-white p-5 rounded-xl border border-slate-200/90 shadow-2xs flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
            <div>
              <h3 className="font-extrabold text-slate-900 text-base flex items-center gap-2">
                <Users className="w-5 h-5 text-red-600" />
                <span>Comissões de Mão de Obra (Ordens Concluídas)</span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Calculado automaticamente com base nos serviços executados em cada OS finalizada
              </p>
            </div>

            <label className="flex flex-col gap-1 text-xs font-bold text-slate-700">
              <span>Taxa de comissão (%)</span>
              <input
                type="number"
                min={0}
                max={100}
                step={0.5}
                inputMode="decimal"
                value={comissaoTaxa}
                onChange={(e) => {
                  const n = parseFloat(e.target.value);
                  onChangeComissaoTaxa(Number.isFinite(n) ? n : 0);
                }}
                className="w-28 px-3 py-2 border border-slate-300 rounded-lg font-mono text-sm focus:ring-2 focus:ring-red-500 outline-none"
              />
            </label>

            <div className="bg-slate-900 text-white px-4 py-2.5 rounded-xl flex items-center gap-3">
              <div>
                <span className="text-[10px] text-slate-400 uppercase font-bold block">Total a Pagar</span>
                <span className="text-lg font-black text-amber-400 font-mono">
                  {formatCurrency(totalComissoesGeral)}
                </span>
              </div>
            </div>
          </div>

          {/* Mechanics Table */}
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-2xs">
            {mechanicList.length === 0 ? (
              <div className="p-8 text-center text-slate-400 text-xs">
                Nenhum serviço concluído registrado com mecânico atribuído.
              </div>
            ) : (
              <table className="w-full text-left text-xs text-slate-600">
                <thead className="bg-slate-50 text-slate-700 font-bold border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-4">Mecânico / Colaborador</th>
                    <th className="py-3 px-3 text-center">Ordens Realizadas</th>
                    <th className="py-3 px-4 text-right">Total Mão de Obra</th>
                    <th className="py-3 px-3 text-center">Taxa Comissão</th>
                    <th className="py-3 px-4 text-right">Comissão a Receber</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {mechanicList.map((mec) => (
                    <tr key={mec.nome} className="hover:bg-slate-50/80 transition">
                      <td className="py-3 px-4 font-bold text-slate-900">
                        {mec.nome}
                      </td>
                      <td className="py-3 px-3 text-center font-mono">
                        {mec.qtdOrdens} serviços
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold text-slate-800">
                        {formatCurrency(mec.totalServicos)}
                      </td>
                      <td className="py-3 px-3 text-center font-mono text-emerald-700 font-bold bg-emerald-50">
                        {comissaoTaxa}%
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-black text-sm text-red-600">
                        {formatCurrency(mec.totalComissao)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
    </>
  );
};
