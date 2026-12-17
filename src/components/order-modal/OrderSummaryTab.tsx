import React from 'react';
import { Sparkles, MessageCircle, Download, Printer } from 'lucide-react';
import {
  DocumentType,
  ServiceItem,
  PartItem,
  ServiceOrder,
  WorkshopConfig,
} from '../../types';
import {
  formatCurrency,
  generateWhatsAppMessage,
  generateWhatsAppReadyMessage,
  getWhatsAppUrl,
} from '../../utils/formatters';
import { fromCents, sanitizeNonNegative, toCents } from '../../utils/financialCalculations';

interface OrderSummaryTabProps {
  tipoDoc: DocumentType;
  numeroOS: string;
  clienteNome: string;
  clienteTelefone: string;
  veiculoMarca: string;
  veiculoModelo: string;
  veiculoMatricula: string;
  mecanicoResponsavel: string;
  servicos: ServiceItem[];
  pecas: PartItem[];
  totalGeral: number;
  config: WorkshopConfig;
  buildCurrentOrder: () => ServiceOrder;
  onSave: (order: ServiceOrder) => void;
  onSaveAndPrint: () => void;
  onDownloadPdf?: (order: ServiceOrder) => void;
  onMissingPhone: () => void;
}

export const OrderSummaryTab: React.FC<OrderSummaryTabProps> = ({
  tipoDoc,
  numeroOS,
  clienteNome,
  clienteTelefone,
  veiculoMarca,
  veiculoModelo,
  veiculoMatricula,
  mecanicoResponsavel,
  servicos,
  pecas,
  totalGeral,
  config,
  buildCurrentOrder,
  onSave,
  onSaveAndPrint,
  onDownloadPdf,
  onMissingPhone,
}) => {
  return (
    <div className="space-y-5 animate-in fade-in duration-150">
      <div className="bg-slate-50 border border-slate-200 p-4 rounded-xl">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b border-slate-200 pb-3 mb-3">
          <div>
            <h3 className="font-extrabold text-sm text-slate-900">
              {tipoDoc} #{numeroOS}
            </h3>
            <p className="text-xs text-slate-500">
              Cliente: <strong>{clienteNome || 'Não informado'}</strong> · Veículo:{' '}
              <strong>
                {veiculoMarca} {veiculoModelo} ({veiculoMatricula || 'Sem placa'})
              </strong>
            </p>
            {mecanicoResponsavel && (
              <p className="text-[11px] text-slate-600 font-medium">
                Mecânico Responsável:{' '}
                <span className="font-bold text-slate-900">{mecanicoResponsavel}</span>
              </p>
            )}
          </div>
          <div className="text-right">
            <span className="text-2xl font-black text-red-600 font-mono">
              {formatCurrency(totalGeral)}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs mb-4">
          <div className="bg-white p-3 rounded-lg border border-slate-200">
            <p className="font-bold text-slate-700 mb-1">Mão de Obra ({servicos.length})</p>
            {servicos.length > 0 ? (
              <ul className="space-y-1 text-slate-600">
                {servicos.map((s, idx) => (
                  <li key={s.id || idx} className="flex justify-between">
                    <span className="truncate">{s.descricao || 'Serviço'}</span>
                    <span className="font-mono">{formatCurrency(sanitizeNonNegative(s.valor, 0))}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-slate-400 italic">Nenhum serviço registrado</p>
            )}
          </div>

          <div className="bg-white p-3 rounded-lg border border-slate-200">
            <p className="font-bold text-slate-700 mb-1">Peças e Materiais ({pecas.length})</p>
            {pecas.length > 0 ? (
              <ul className="space-y-1 text-slate-600">
                {pecas.map((p, idx) => {
                  const lineTotal = fromCents(
                    Math.round(sanitizeNonNegative(p.qtd, 0) * toCents(p.preco))
                  );
                  return (
                    <li key={p.id || idx} className="flex justify-between">
                      <span className="truncate">
                        {p.qtd}x {p.descricao || 'Peça'}
                      </span>
                      <span className="font-mono">{formatCurrency(lineTotal)}</span>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-slate-400 italic">Nenhuma peça registrada</p>
            )}
          </div>
        </div>

        {/* Auto PDF Hint */}
        <div className="bg-emerald-50 border border-emerald-200 p-2.5 rounded-lg mb-3 flex items-center gap-2 text-xs text-emerald-900">
          <Sparkles className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>
            <strong>Envio Prático:</strong> Ao clicar no botão do WhatsApp, a ordem de serviço é salva e o PDF é preparado/baixado automaticamente para você anexar direto na conversa!
          </span>
        </div>

        {/* Direct Action buttons: WhatsApp, PDF, Print */}
        <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-200">
          <button
            type="button"
            onClick={() => {
              if (!clienteTelefone.trim()) {
                onMissingPhone();
                return;
              }
              const order = buildCurrentOrder();
              onSave(order);
              if (onDownloadPdf) {
                onDownloadPdf(order);
              }
              const msg = generateWhatsAppMessage(order, config);
              const url = getWhatsAppUrl(clienteTelefone, msg);
              window.open(url, '_blank');
            }}
            className="bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-2 rounded-lg text-xs font-bold transition flex items-center gap-1.5 shadow-xs active:scale-95"
          >
            <MessageCircle className="w-4 h-4" />
            <span>Enviar Orçamento no WhatsApp (Baixa PDF)</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (!clienteTelefone.trim()) {
                onMissingPhone();
                return;
              }
              const order = buildCurrentOrder();
              onSave(order);
              if (onDownloadPdf) {
                onDownloadPdf(order);
              }
              const msg = generateWhatsAppReadyMessage(order, config);
              const url = getWhatsAppUrl(clienteTelefone, msg);
              window.open(url, '_blank');
            }}
            className="bg-teal-600 hover:bg-teal-700 text-white px-3.5 py-2 rounded-lg text-xs font-bold transition flex items-center gap-1.5 shadow-xs active:scale-95"
          >
            <MessageCircle className="w-4 h-4" />
            <span>Avisar Pronto no WhatsApp (Baixa PDF)</span>
          </button>

          {onDownloadPdf && (
            <button
              type="button"
              onClick={() => {
                const order = buildCurrentOrder();
                onSave(order);
                onDownloadPdf(order);
              }}
              className="bg-red-600 hover:bg-red-700 text-white px-3.5 py-2 rounded-lg text-xs font-bold transition flex items-center gap-1.5 shadow-xs active:scale-95"
            >
              <Download className="w-4 h-4" />
              <span>Baixar PDF Oficial</span>
            </button>
          )}

          <button
            type="button"
            onClick={onSaveAndPrint}
            className="bg-slate-800 hover:bg-slate-900 text-white px-4 py-2 rounded-lg text-xs font-bold transition flex items-center gap-1.5 shadow-xs"
          >
            <Printer className="w-4 h-4" />
            <span>Salvar e Imprimir</span>
          </button>
        </div>
      </div>
    </div>
  );
};
