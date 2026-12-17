import React from 'react';
import { CreditCard } from 'lucide-react';
import { formatCurrency } from '../../utils/formatters';
import { sanitizeNonNegative } from '../../utils/financialCalculations';
import { CurrencyInput } from '../CurrencyInput';

interface OrderTotalsSummary {
  totalServicos: number;
  totalPecas: number;
  subtotalBruto: number;
  desconto: number;
  totalGeral: number;
}

interface OrderPaymentTabProps {
  formaPagamento: string;
  setFormaPagamento: (val: string) => void;
  prazoPagamento: string;
  setPrazoPagamento: (val: string) => void;
  descontoValor: number;
  setDescontoValor: (val: number) => void;
  observacoes: string;
  setObservacoes: (val: string) => void;
  servicosCount: number;
  pecasCount: number;
  totals: OrderTotalsSummary;
}

export const OrderPaymentTab: React.FC<OrderPaymentTabProps> = ({
  formaPagamento,
  setFormaPagamento,
  prazoPagamento,
  setPrazoPagamento,
  descontoValor,
  setDescontoValor,
  observacoes,
  setObservacoes,
  servicosCount,
  pecasCount,
  totals,
}) => {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 animate-in fade-in duration-150">
      <div className="bg-slate-50 border border-slate-200 p-4 rounded-xl space-y-3">
        <h3 className="font-bold text-slate-800 text-xs uppercase tracking-wider flex items-center gap-1.5 border-b border-slate-200 pb-2">
          <CreditCard className="w-4 h-4 text-red-600" />
          <span>Condições Comerciais e Pagamento</span>
        </h3>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Forma de Pagamento
            </label>
            <select
              value={formaPagamento}
              onChange={(e) => setFormaPagamento(e.target.value)}
              className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-800 focus:ring-2 focus:ring-red-500/20 focus:border-red-500 focus:outline-none"
            >
              <option value="CARTÃO DE CRÉDITO">Cartão de Crédito</option>
              <option value="CARTÃO DE DÉBITO">Cartão de Débito</option>
              <option value="PIX">PIX</option>
              <option value="DINHEIRO">Dinheiro</option>
              <option value="BOLETO BANCÁRIO / FATURADO">Boleto / Faturado</option>
              <option value="TRANSFERÊNCIA BANCÁRIA">Transferência TED</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Prazo / Parcelas
            </label>
            <input
              type="text"
              value={prazoPagamento}
              onChange={(e) => setPrazoPagamento(e.target.value)}
              placeholder="Ex: 3x Sem Juros / À Vista"
              className="w-full bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-xs text-slate-800 focus:ring-2 focus:ring-red-500/20 focus:border-red-500 focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
            Desconto / Abatimento Especial (R$)
          </label>
          <CurrencyInput
            value={descontoValor}
            onChange={(v) => setDescontoValor(sanitizeNonNegative(v, 0))}
            className="bg-white border-red-300 text-red-600 font-bold"
          />
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
            Observações Internas / Recomendações
          </label>
          <textarea
            rows={3}
            value={observacoes}
            onChange={(e) => setObservacoes(e.target.value)}
            placeholder="Instruções para o cliente, recomendações para próxima revisão..."
            className="w-full bg-white border border-slate-300 rounded-lg p-2.5 text-xs text-slate-800 focus:ring-2 focus:ring-red-500/20 focus:border-red-500 focus:outline-none"
          />
        </div>
      </div>

      {/* Card de Resumo Financeiro */}
      <div className="bg-white border border-slate-200 p-5 rounded-xl shadow-xs flex flex-col justify-between space-y-4">
        <div>
          <h3 className="font-bold text-slate-800 text-xs uppercase tracking-wider mb-4 border-b border-slate-100 pb-2">
            Demonstrativo Financeiro da OS
          </h3>

          <div className="space-y-2 text-xs">
            <div className="flex justify-between items-center text-slate-600">
              <span>Subtotal de Mão de Obra ({servicosCount} itens):</span>
              <span className="font-mono font-bold text-slate-800">
                {formatCurrency(totals.totalServicos)}
              </span>
            </div>

            <div className="flex justify-between items-center text-slate-600">
              <span>Subtotal de Peças ({pecasCount} itens):</span>
              <span className="font-mono font-bold text-slate-800">
                {formatCurrency(totals.totalPecas)}
              </span>
            </div>

            <div className="flex justify-between items-center text-slate-600 pt-1 border-t border-slate-100">
              <span>Total Bruto:</span>
              <span className="font-mono font-bold text-slate-700">
                {formatCurrency(totals.subtotalBruto)}
              </span>
            </div>

            {totals.desconto > 0 && (
              <div className="flex justify-between items-center text-red-600 font-semibold bg-red-50 p-2 rounded-lg">
                <span>Desconto Concedido:</span>
                <span className="font-mono">-{formatCurrency(totals.desconto)}</span>
              </div>
            )}
          </div>
        </div>

        <div className="pt-4 border-t-2 border-slate-900 flex justify-between items-end">
          <div>
            <span className="text-[11px] uppercase font-bold text-slate-500 block">
              Total a Pagar:
            </span>
            <span className="text-xs text-slate-500 font-medium">
              {formaPagamento} {prazoPagamento ? `(${prazoPagamento})` : ''}
            </span>
          </div>
          <span className="text-3xl font-black text-red-600 font-mono tabular-nums">
            {formatCurrency(totals.totalGeral)}
          </span>
        </div>
      </div>
    </div>
  );
};
