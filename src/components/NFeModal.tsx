import React, { useMemo } from 'react';
import {
  X,
  FileText,
  Printer,
  AlertTriangle,
  ShieldAlert,
  Info,
} from 'lucide-react';
import { ServiceOrder, WorkshopConfig } from '../types';
import { formatCurrency, formatDate } from '../utils/formatters';
import { fromCents, toCents } from '../utils/financialCalculations';
import {
  calculateNFeDraftTotals,
  getNFeDisplayStatusLabel,
  validateNFeFiscalData,
} from '../utils/nfeGenerator';

interface NFeModalProps {
  isOpen: boolean;
  onClose: () => void;
  order: ServiceOrder | null;
  config: WorkshopConfig;
  onSaveOrder?: (updatedOrder: ServiceOrder) => void;
}

export const NFeModal: React.FC<NFeModalProps> = ({
  isOpen,
  onClose,
  order,
  config,
}) => {
  const pecas = order?.pecas || [];
  const servicos = order?.servicos || [];
  const draftTotals = useMemo(() => calculateNFeDraftTotals(order || {}), [order]);

  const cadastralCheck = useMemo(() => {
    if (!order) {
      return {
        valid: false,
        missingEmitente: [] as string[],
        missingDestinatario: [] as string[],
        missingOperacao: [] as string[],
        errors: [] as string[],
      };
    }
    return validateNFeFiscalData(order, config);
  }, [order, config]);

  if (!isOpen || !order) return null;

  const hasHistoricalDraft = Boolean(order.nfeDados);
  const handlePrintSummary = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex justify-center items-start overflow-y-auto p-2 sm:p-4 no-print">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl my-4 overflow-hidden border border-slate-200 animate-in fade-in zoom-in-95 duration-200">
        {/* Modal Top Header */}
        <div className="bg-slate-900 text-white px-5 py-4 flex flex-wrap justify-between items-center gap-3">
          <div className="flex items-center gap-3">
            <div className="bg-amber-600 p-2.5 rounded-xl text-white shadow-md">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-extrabold text-base leading-tight">
                  Resumo Interno de Conferência da OS
                </h2>
                <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-amber-500 text-slate-950 flex items-center gap-1">
                  <AlertTriangle className="w-3 h-3" /> Sem Validade Fiscal
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Ordem de Serviço #{order.numeroOS} · Cliente: {order.cliente.nome || 'Não informado'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handlePrintSummary}
              className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg text-white font-bold text-xs flex items-center gap-1.5 transition"
              title="Imprimir resumo interno de conferência"
            >
              <Printer className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Imprimir Resumo</span>
            </button>
            <button
              onClick={onClose}
              className="text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-slate-800 transition"
              title="Fechar"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Non-Fiscal Disclaimer Banner */}
        <div className="bg-amber-50 border-b border-amber-200 px-5 py-3 flex items-start gap-3 text-xs text-amber-950">
          <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div className="leading-relaxed">
            <strong className="uppercase tracking-wide text-[11px] block text-amber-900">
              Aviso Importante — Resumo Interno Sem Validade Fiscal
            </strong>
            <span>
              O Bibicar OS <strong>não emite NF-e nem NFS-e</strong>, não assina documentos com certificado digital e não realiza transmissão à SEFAZ ou prefeituras. A geração e exportação de arquivos XML foram desativadas. Utilize esta tela apenas como resumo interno para conferir os valores e dados cadastrais antes de emitir documentos fiscais em um sistema apropriado.
            </span>
          </div>
        </div>

        {/* Modal Body */}
        <div className="p-4 sm:p-6 max-h-[72vh] overflow-y-auto space-y-4">
          {/* Preserved Historical Draft Notice (read-only, no XML export) */}
          {hasHistoricalDraft && order.nfeDados && (
            <div className="bg-slate-100 border border-slate-300 rounded-xl p-3.5 text-xs text-slate-800 flex items-start gap-2.5">
              <Info className="w-4 h-4 text-slate-600 shrink-0 mt-0.5" />
              <div className="leading-relaxed">
                <strong className="block text-slate-900 uppercase tracking-wide text-[11px]">
                  Registro Histórico Preservado (Ref. #{order.nfeDados.numeroNFe})
                </strong>
                <span>
                  Status: <strong>{getNFeDisplayStatusLabel(order.nfeDados.status)}</strong> · Registrado em {formatDate(order.nfeDados.dataEmissao)}. Os dados históricos desta OS foram preservados para compatibilidade com backups, porém não representam documento fiscal válido e a exportação de XML permanece desativada.
                </span>
              </div>
            </div>
          )}

          {/* Services / NFS-e Clarification Notice */}
          {(draftTotals.hasServicos || draftTotals.isMixedOperation) && (
            <div className="bg-blue-50 border border-blue-200 rounded-xl p-3.5 text-xs text-blue-950 flex items-start gap-2.5">
              <Info className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
              <div className="leading-relaxed">
                <strong className="block text-blue-900 uppercase tracking-wide text-[11px]">
                  Observação sobre Peças e Serviços
                </strong>
                <span>
                  O Bibicar OS <strong>não emite NF-e</strong> (para peças/mercadorias) nem <strong>NFS-e</strong> (para serviços de mão de obra). Caso esta OS precise de comprovação fiscal de serviços ou peças, a emissão deve ser realizada externamente por um sistema fiscal apropriado ou portal da prefeitura/SEFAZ.
                </span>
              </div>
            </div>
          )}

          {/* Optional Cadastral Checklist (informative only, never blocks summary) */}
          {(cadastralCheck.missingEmitente.length > 0 || cadastralCheck.missingDestinatario.length > 0) && (
            <div className="bg-rose-50/80 border border-rose-200 rounded-xl p-3.5 text-xs text-rose-950 space-y-1.5">
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <div className="space-y-1.5 flex-1">
                  <strong className="block text-rose-900 uppercase tracking-wide text-[11px]">
                    Pendências Cadastrais para Conferência (Caso utilize emissor externo)
                  </strong>
                  {cadastralCheck.missingEmitente.length > 0 && (
                    <div>
                      <span className="font-bold text-rose-900">Oficina: </span>
                      <span className="text-rose-800">{cadastralCheck.missingEmitente.join(' · ')}</span>
                    </div>
                  )}
                  {cadastralCheck.missingDestinatario.length > 0 && (
                    <div>
                      <span className="font-bold text-rose-900">Cliente: </span>
                      <span className="text-rose-800">{cadastralCheck.missingDestinatario.join(' · ')}</span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Internal Summary Sheet */}
          <div
            id="resumoConferenciaContainer"
            className="bg-white border-2 border-slate-900 p-5 rounded-lg text-slate-900 font-sans shadow-sm space-y-3 text-xs relative"
          >
            <div className="bg-amber-100 border-2 border-amber-500 text-amber-950 text-center py-1.5 px-3 rounded font-black text-[11px] uppercase tracking-wider">
              RESUMO INTERNO DE CONFERÊNCIA — NÃO É DOCUMENTO FISCAL (NÃO É NF-e, NFS-e OU DANFE)
            </div>

            {/* Header */}
            <div className="border border-slate-800 p-2 rounded-xs flex justify-between items-center text-[10px] bg-slate-50">
              <div>
                CONFERÊNCIA INTERNA · <strong>{(config.razaoSocial || config.nome || 'OFICINA MECÂNICA').toUpperCase()}</strong>
              </div>
              <div className="text-right font-bold border-l border-slate-400 pl-3">
                OS #{order.numeroOS} · {order.tipoDoc}
              </div>
            </div>

            {/* Oficina & Cliente Cadastral Blocks */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="border border-slate-800 p-3 rounded-xs space-y-1">
                <span className="text-[10px] font-bold uppercase text-slate-600 block border-b border-slate-200 pb-1">
                  Dados Cadastrais da Oficina
                </span>
                <p className="font-black text-xs uppercase text-slate-900">
                  {config.nome || 'Oficina Não Configurada'}
                </p>
                {config.razaoSocial && (
                  <p className="text-[10px] text-slate-600">{config.razaoSocial}</p>
                )}
                <p className="text-[10px] text-slate-600">
                  {[
                    config.endereco,
                    config.numero,
                    config.bairro,
                    config.cidade && config.uf ? `${config.cidade}/${config.uf}` : config.cidade || config.uf,
                    config.cep ? `CEP ${config.cep}` : null,
                  ]
                    .filter(Boolean)
                    .join(', ') || 'Endereço não cadastrado'}
                </p>
                <p className="text-[10px] text-slate-600 font-mono">
                  CNPJ: {config.cnpj || 'Não informado'} · IE: {config.inscricaoEstadual || 'Não informada'}
                  {config.codigoMunicipio ? ` · IBGE: ${config.codigoMunicipio}` : ''}
                </p>
              </div>

              <div className="border border-slate-800 p-3 rounded-xs space-y-1">
                <span className="text-[10px] font-bold uppercase text-slate-600 block border-b border-slate-200 pb-1">
                  Dados Cadastrais do Cliente
                </span>
                <p className="font-black text-xs uppercase text-slate-900">
                  {order.cliente.nome || 'Não informado'}
                </p>
                <p className="text-[10px] text-slate-600 font-mono">
                  CPF/CNPJ: {order.cliente.documento || 'Não informado'} · Tel: {order.cliente.telefone || 'Não informado'}
                </p>
                <p className="text-[10px] text-slate-600">
                  {[
                    order.cliente.endereco,
                    order.cliente.numero,
                    order.cliente.bairro,
                    order.cliente.cidade && order.cliente.uf
                      ? `${order.cliente.cidade}/${order.cliente.uf}`
                      : order.cliente.cidade || order.cliente.uf,
                    order.cliente.cep ? `CEP ${order.cliente.cep}` : null,
                  ]
                    .filter(Boolean)
                    .join(', ') || 'Endereço não cadastrado'}
                </p>
                {order.cliente.codigoMunicipio && (
                  <p className="text-[10px] text-slate-600 font-mono">
                    IBGE Município: {order.cliente.codigoMunicipio}
                  </p>
                )}
              </div>
            </div>

            {/* Financial Summary */}
            <div className="border border-slate-800 rounded-xs">
              <div className="bg-slate-200 px-2 py-1 font-bold text-[10px] uppercase border-b border-slate-800 flex justify-between">
                <span>Resumo Financeiro da Ordem de Serviço</span>
                <span>Pagamento: {order.pagamento?.forma || 'Não informado'}</span>
              </div>
              <div className="p-2.5 grid grid-cols-2 sm:grid-cols-4 gap-2 text-[10px] text-center">
                <div className="border-r border-slate-200 pr-1">
                  <span className="text-slate-600 block">PEÇAS (BRUTO)</span>
                  <strong className="font-mono text-xs">{formatCurrency(draftTotals.totalPecasBruto)}</strong>
                  {draftTotals.descontoPecas > 0 && (
                    <span className="block text-[9px] text-slate-500 font-mono">
                      Líq.: {formatCurrency(draftTotals.totalNFeProdutos)}
                    </span>
                  )}
                </div>
                <div className="sm:border-r border-slate-200 pr-1">
                  <span className="text-slate-600 block">SERVIÇOS (BRUTO)</span>
                  <strong className="font-mono text-xs">{formatCurrency(draftTotals.totalServicosBruto)}</strong>
                  {draftTotals.descontoServicos > 0 && (
                    <span className="block text-[9px] text-slate-500 font-mono">
                      Líq.: {formatCurrency(draftTotals.totalServicosLiquido)}
                    </span>
                  )}
                </div>
                <div className="border-r border-slate-200 pr-1">
                  <span className="text-slate-600 block">DESCONTOS</span>
                  <strong className="font-mono text-xs text-emerald-700">
                    -{formatCurrency(draftTotals.descontoTotalOS)}
                  </strong>
                </div>
                <div className="bg-slate-100 rounded-xs py-0.5">
                  <span className="text-slate-700 font-bold block">TOTAL GERAL DA OS</span>
                  <strong className="font-mono text-slate-950 text-sm font-black">
                    {formatCurrency(draftTotals.totalGeralOS)}
                  </strong>
                </div>
              </div>
            </div>

            {/* Parts Table */}
            <div className="border border-slate-800 rounded-xs">
              <div className="bg-slate-200 px-2 py-0.5 font-bold text-[10px] uppercase border-b border-slate-800 flex justify-between">
                <span>Peças e Materiais Aplicados</span>
                <span>{pecas.length} item(ns)</span>
              </div>
              <table className="w-full text-left text-[10px]">
                <thead className="bg-slate-100 border-b border-slate-300">
                  <tr>
                    <th className="p-1.5">CÓD</th>
                    <th className="p-1.5">DESCRIÇÃO DA PEÇA / PRODUTO</th>
                    <th className="p-1.5">NCM</th>
                    <th className="p-1.5">CFOP REF.</th>
                    <th className="p-1.5">UN</th>
                    <th className="p-1.5 text-right">QTD</th>
                    <th className="p-1.5 text-right">VLR UNIT</th>
                    <th className="p-1.5 text-right">VLR TOTAL</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {pecas.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="p-2 text-center text-slate-400 italic">
                        Nenhuma peça discriminada nesta Ordem de Serviço.
                      </td>
                    </tr>
                  ) : (
                    pecas.map((p, idx) => (
                      <tr key={idx}>
                        <td className="p-1.5 font-mono text-slate-600">{p.codigo || `P${idx + 1}`}</td>
                        <td className="p-1.5 font-bold text-slate-900">{p.descricao}</td>
                        <td className="p-1.5 font-mono">{p.ncm || '-'}</td>
                        <td className="p-1.5 font-mono">{p.cfop || config.cfopPadraoPecas || '-'}</td>
                        <td className="p-1.5">{p.unidade || 'UN'}</td>
                        <td className="p-1.5 text-right font-mono">{p.qtd}</td>
                        <td className="p-1.5 text-right font-mono">{formatCurrency(p.preco)}</td>
                        <td className="p-1.5 text-right font-mono font-bold text-slate-900">
                          {formatCurrency(fromCents(Math.round(Math.max(0, p.qtd) * toCents(p.preco))))}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Services Table */}
            <div className="border border-slate-800 rounded-xs">
              <div className="bg-slate-200 px-2 py-0.5 font-bold text-[10px] uppercase border-b border-slate-800 flex justify-between">
                <span>Serviços / Mão de Obra Executada</span>
                <span>{servicos.length} serviço(s)</span>
              </div>
              <table className="w-full text-left text-[10px]">
                <thead className="bg-slate-100 border-b border-slate-300">
                  <tr>
                    <th className="p-1.5">DESCRIÇÃO DO SERVIÇO</th>
                    <th className="p-1.5">MECÂNICO EXECUTOR</th>
                    <th className="p-1.5 text-right">VALOR DO SERVIÇO</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {servicos.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="p-2 text-center text-slate-400 italic">
                        Nenhum serviço discriminado nesta Ordem de Serviço.
                      </td>
                    </tr>
                  ) : (
                    servicos.map((s, idx) => (
                      <tr key={idx}>
                        <td className="p-1.5 font-bold text-slate-900">{s.descricao}</td>
                        <td className="p-1.5 text-slate-600">{s.mecanico || order.mecanicoResponsavel || 'Geral'}</td>
                        <td className="p-1.5 text-right font-mono font-bold text-slate-900">
                          {formatCurrency(s.valor)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Additional Info */}
            <div className="border border-slate-800 rounded-xs p-2 text-[10px] bg-slate-50 space-y-1">
              <span className="font-bold uppercase text-slate-700 block">INFORMAÇÕES DA OS</span>
              <p className="text-slate-800 font-mono text-[9px] leading-relaxed">
                OS #{order.numeroOS} · Veículo: {order.veiculo?.marca} {order.veiculo?.modelo} | Placa: {order.veiculo?.matricula || 'N/I'} | KM Entrada: {order.veiculo?.kmEntrada || 'N/I'}.
              </p>
              <p className="text-slate-600 text-[9px] leading-relaxed">
                RESUMO INTERNO SEM VALIDADE FISCAL. O Bibicar OS não emite NF-e nem NFS-e. Emita documentos fiscais oficiais apenas em sistema emissor apropriado.
              </p>
            </div>
          </div>
        </div>

        {/* Modal Bottom Footer */}
        <div className="bg-slate-50 border-t border-slate-200 px-6 py-3 flex justify-between items-center text-xs">
          <span className="text-slate-500 font-mono text-[11px]">
            Bibicar OS · Resumo Interno de Conferência (Sem validade fiscal)
          </span>
          <button
            onClick={onClose}
            className="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold rounded-lg transition"
          >
            Fechar
          </button>
        </div>
      </div>

      {/* Print CSS */}
      <style>{`
        @media print {
          body * {
            visibility: hidden;
          }
          #resumoConferenciaContainer, #resumoConferenciaContainer * {
            visibility: visible;
          }
          #resumoConferenciaContainer {
            position: fixed;
            left: 0;
            top: 0;
            width: 100%;
            border: 1px solid #000 !important;
            box-shadow: none !important;
            margin: 0 !important;
            padding: 10px !important;
          }
        }
      `}</style>
    </div>
  );
};
