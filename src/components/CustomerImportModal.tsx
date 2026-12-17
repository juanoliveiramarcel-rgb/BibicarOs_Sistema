import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  Upload,
  FileSpreadsheet,
  Users,
  History,
  CheckCircle2,
  AlertCircle,
  Download,
  Car,
  Loader2,
} from 'lucide-react';
import { ServiceOrder } from '../types';
import {
  analyzeCustomerAndHistoryImport,
  CustomerHistoryImportAnalysis,
  downloadCustomerHistoryTemplateExcel,
} from '../utils/excel';
import { calculateOrderTotals, formatCurrency, formatDate } from '../utils/formatters';

interface CustomerImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  existingOrders: ServiceOrder[];
  initialFile?: File | null;
  onConfirmImport: (
    importedOrders: ServiceOrder[],
    summary: {
      uniqueCustomersCount: number;
      historicalOrdersCount: number;
      customerOnlyCount: number;
    }
  ) => void;
}

export const CustomerImportModal: React.FC<CustomerImportModalProps> = ({
  isOpen,
  onClose,
  existingOrders,
  initialFile = null,
  onConfirmImport,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [includeHistory, setIncludeHistory] = useState(true);
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<CustomerHistoryImportAnalysis | null>(null);
  const [dragActive, setDragActive] = useState(false);

  const runAnalysis = async (file: File, incHistory: boolean, skipDup: boolean) => {
    setIsAnalyzing(true);
    setError(null);
    try {
      const result = await analyzeCustomerAndHistoryImport(file, existingOrders, {
        includeHistory: incHistory,
        skipDuplicates: skipDup,
      });
      setAnalysis(result);
      if (result.allParsedRecords.length === 0) {
        setError(
          'Não encontramos colunas reconhecíveis de Cliente, Veículo/Placa ou Ordens de Serviço nesta planilha. Baixe o modelo (.xlsx) para conferir o formato.'
        );
      }
    } catch (err) {
      console.error('[CustomerImportModal] Erro ao analisar planilha:', err);
      setError(
        'Não foi possível ler o arquivo selecionado. Verifique se é uma planilha .xlsx, .xls ou .csv válida.'
      );
      setAnalysis(null);
    } finally {
      setIsAnalyzing(false);
    }
  };

  useEffect(() => {
    if (!isOpen) {
      setSelectedFile(null);
      setAnalysis(null);
      setError(null);
      return;
    }
    if (initialFile) {
      setSelectedFile(initialFile);
      void runAnalysis(initialFile, includeHistory, skipDuplicates);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialFile]);

  const handleFileSelected = (file: File) => {
    setSelectedFile(file);
    void runAnalysis(file, includeHistory, skipDuplicates);
  };

  const handleToggleIncludeHistory = (next: boolean) => {
    setIncludeHistory(next);
    if (selectedFile) {
      void runAnalysis(selectedFile, next, skipDuplicates);
    }
  };

  const handleToggleSkipDuplicates = (next: boolean) => {
    setSkipDuplicates(next);
    if (selectedFile) {
      void runAnalysis(selectedFile, includeHistory, next);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex justify-center items-start overflow-y-auto p-3 sm:p-6 no-print">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-5xl my-4 overflow-hidden border border-slate-200 animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="bg-slate-900 text-white px-6 py-4 flex justify-between items-center gap-3">
          <div className="flex items-center gap-3">
            <div className="bg-emerald-600 text-white p-2.5 rounded-xl">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-extrabold text-base sm:text-lg leading-tight">
                Importar Cadastros de Clientes & Histórico de OS
              </h3>
              <p className="text-xs text-slate-400">
                Traga clientes, veículos e todo o histórico de Ordens de Serviço (.xlsx, .xls ou .csv)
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
        <div className="p-5 sm:p-6 space-y-5 max-h-[calc(100vh-160px)] overflow-y-auto">
          {/* Hidden File Input */}
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) {
                handleFileSelected(f);
                e.target.value = '';
              }
            }}
          />

          {/* Top Controls & Template Download */}
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 bg-slate-50 border border-slate-200 rounded-xl p-4">
            <div className="space-y-1">
              <p className="text-xs font-bold text-slate-800">
                Suporta planilha única ou arquivo Excel com duas abas (Clientes + Histórico de OS)
              </p>
              <p className="text-[11px] text-slate-500">
                Reconhece automaticamente Cliente, CPF/CNPJ, Telefone, Endereço, Veículo/Placa, Nº OS, Data, Serviços, Peças, Mecânico, Status e Totais.
              </p>
            </div>

            <button
              type="button"
              onClick={() => void downloadCustomerHistoryTemplateExcel()}
              className="px-3.5 py-2 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-slate-800 text-xs font-bold flex items-center gap-1.5 transition shrink-0 shadow-2xs"
            >
              <Download className="w-3.5 h-3.5 text-emerald-600" />
              <span>Baixar Modelo (.xlsx)</span>
            </button>
          </div>

          {/* Upload Dropzone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              const f = e.dataTransfer.files?.[0];
              if (f) handleFileSelected(f);
            }}
            onClick={() => fileInputRef.current?.click()}
            className={`border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition ${
              dragActive
                ? 'border-emerald-500 bg-emerald-50/70'
                : 'border-slate-300 bg-slate-50/50 hover:border-emerald-500 hover:bg-emerald-50/30'
            }`}
          >
            <div className="w-11 h-11 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto mb-2.5">
              {isAnalyzing ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : (
                <Upload className="w-5 h-5" />
              )}
            </div>
            {selectedFile ? (
              <div className="space-y-1">
                <p className="text-sm font-bold text-slate-900">{selectedFile.name}</p>
                <p className="text-xs text-slate-500">
                  Clique ou arraste outro arquivo para substituir
                </p>
              </div>
            ) : (
              <div className="space-y-1">
                <p className="text-sm font-bold text-slate-800">
                  Clique para selecionar ou arraste sua planilha (.xlsx, .xls, .csv)
                </p>
                <p className="text-xs text-slate-500">
                  Planilhas de clientes exportadas do sistema anterior ou do próprio Bibicar OS
                </p>
              </div>
            )}
          </div>

          {/* Import Options */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <label className="flex items-start gap-2.5 p-3.5 rounded-xl border border-slate-200 bg-white cursor-pointer hover:border-emerald-300 transition">
              <input
                type="checkbox"
                checked={includeHistory}
                onChange={(e) => handleToggleIncludeHistory(e.target.checked)}
                className="mt-0.5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
              />
              <div>
                <span className="text-xs font-bold text-slate-900 block">
                  Trazer histórico das Ordens de Serviço e Orçamentos
                </span>
                <span className="text-[11px] text-slate-500">
                  Importa todas as OS antigas (datas, serviços, peças, KM e valores) vinculadas ao cliente e à placa.
                </span>
              </div>
            </label>

            <label className="flex items-start gap-2.5 p-3.5 rounded-xl border border-slate-200 bg-white cursor-pointer hover:border-emerald-300 transition">
              <input
                type="checkbox"
                checked={skipDuplicates}
                onChange={(e) => handleToggleSkipDuplicates(e.target.checked)}
                className="mt-0.5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
              />
              <div>
                <span className="text-xs font-bold text-slate-900 block">
                  Evitar duplicar clientes/OS já cadastrados
                </span>
                <span className="text-[11px] text-slate-500">
                  Ignora automaticamente linhas cujo Nº de OS + Cliente/Placa ou data/placa/valor já existam no sistema.
                </span>
              </div>
            </label>
          </div>

          {/* Error Banner */}
          {error && (
            <div className="bg-red-50 border border-red-200 text-red-800 rounded-xl p-3.5 text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Analysis Summary & Preview Table */}
          {analysis && analysis.allParsedRecords.length > 0 && (
            <div className="space-y-4">
              {/* Summary Metrics */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-500 uppercase">
                    <Users className="w-3.5 h-3.5 text-blue-600" />
                    <span>Clientes</span>
                  </div>
                  <p className="text-lg font-black text-slate-900 font-mono mt-1">
                    {analysis.uniqueCustomersCount}
                  </p>
                  <p className="text-[10px] text-slate-500">
                    {analysis.customerOnlyCount} somente cadastro
                  </p>
                </div>

                <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-3">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-700 uppercase">
                    <History className="w-3.5 h-3.5 text-emerald-600" />
                    <span>OS do Histórico</span>
                  </div>
                  <p className="text-lg font-black text-emerald-900 font-mono mt-1">
                    {analysis.historicalOrdersCount}
                  </p>
                  <p className="text-[10px] text-emerald-700">
                    {analysis.duplicateCount > 0 && skipDuplicates
                      ? `${analysis.duplicateCount} duplicada(s) ignorada(s)`
                      : 'Prontas para importar'}
                  </p>
                </div>

                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-500 uppercase">
                    <Car className="w-3.5 h-3.5 text-red-600" />
                    <span>Veículos</span>
                  </div>
                  <p className="text-lg font-black text-slate-900 font-mono mt-1">
                    {analysis.uniqueVehiclesCount}
                  </p>
                  <p className="text-[10px] text-slate-500">
                    Abas lidas: {analysis.detectedSheets.join(', ')}
                  </p>
                </div>

                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-500 uppercase">
                    <CheckCircle2 className="w-3.5 h-3.5 text-slate-600" />
                    <span>Total Histórico</span>
                  </div>
                  <p className="text-lg font-black text-slate-900 font-mono mt-1">
                    {formatCurrency(analysis.totalHistoryValue)}
                  </p>
                  <p className="text-[10px] text-slate-500">
                    {analysis.recordsToImport.length} registro(s) no lote
                  </p>
                </div>
              </div>

              {/* Preview Table */}
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <div className="bg-slate-100 px-3.5 py-2 border-b border-slate-200 flex justify-between items-center text-xs">
                  <span className="font-bold text-slate-800">
                    Prévia dos Registros ({analysis.recordsToImport.length})
                  </span>
                  {analysis.recordsToImport.length > 100 && (
                    <span className="text-[11px] text-slate-500">
                      Exibindo os primeiros 100 registros
                    </span>
                  )}
                </div>

                {analysis.recordsToImport.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500">
                    Todos os registros deste arquivo já existem no sistema (desmarque &ldquo;Evitar duplicar&rdquo; caso queira importar novamente).
                  </div>
                ) : (
                  <div className="overflow-x-auto max-h-72 overflow-y-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-slate-600 text-[11px] uppercase sticky top-0 border-b border-slate-200">
                        <tr>
                          <th className="p-2.5">Nº OS / Tipo</th>
                          <th className="p-2.5">Cliente</th>
                          <th className="p-2.5">Veículo / Placa</th>
                          <th className="p-2.5">Data</th>
                          <th className="p-2.5">Serviços & Peças</th>
                          <th className="p-2.5 text-right">Total</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {analysis.recordsToImport.slice(0, 100).map((rec) => {
                          const total = calculateOrderTotals(rec).totalGeral;
                          return (
                            <tr key={rec.id} className="hover:bg-slate-50/70">
                              <td className="p-2.5 whitespace-nowrap">
                                <span className="font-mono font-bold text-slate-900 block">
                                  {rec.tipoDoc === 'CADASTRO DE CLIENTE'
                                    ? 'CADASTRO'
                                    : `#${rec.numeroOS}`}
                                </span>
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold">
                                  {rec.statusOS}
                                </span>
                              </td>
                              <td className="p-2.5">
                                <p className="font-semibold text-slate-900">{rec.cliente.nome}</p>
                                <p className="text-[10px] text-slate-500 font-mono">
                                  {[rec.cliente.documento, rec.cliente.telefone]
                                    .filter(Boolean)
                                    .join(' · ') || 'Sem contato'}
                                </p>
                              </td>
                              <td className="p-2.5">
                                <p className="text-slate-800">
                                  {[rec.veiculo.marca, rec.veiculo.modelo]
                                    .filter(Boolean)
                                    .join(' ') || '—'}
                                </p>
                                {rec.veiculo.matricula && (
                                  <span className="text-[10px] font-mono font-bold bg-slate-100 px-1.5 py-0.5 rounded border border-slate-200">
                                    {rec.veiculo.matricula}
                                  </span>
                                )}
                              </td>
                              <td className="p-2.5 whitespace-nowrap font-mono text-slate-600">
                                {formatDate(rec.veiculo.dataEntrada)}
                              </td>
                              <td className="p-2.5 max-w-xs">
                                {rec.servicos.length === 0 && rec.pecas.length === 0 ? (
                                  <span className="text-slate-400 italic">Cadastro sem OS</span>
                                ) : (
                                  <div className="space-y-0.5 text-[11px] text-slate-700">
                                    {rec.servicos.slice(0, 2).map((s, idx) => (
                                      <p key={idx} className="truncate">
                                        • {s.descricao}
                                      </p>
                                    ))}
                                    {rec.pecas.slice(0, 2).map((p, idx) => (
                                      <p key={`p-${idx}`} className="truncate text-slate-500">
                                        + {p.qtd}x {p.descricao}
                                      </p>
                                    ))}
                                    {rec.servicos.length + rec.pecas.length > 4 && (
                                      <p className="text-[10px] text-slate-400">
                                        +{rec.servicos.length + rec.pecas.length - 4} item(ns)...
                                      </p>
                                    )}
                                  </div>
                                )}
                              </td>
                              <td className="p-2.5 text-right font-mono font-bold text-slate-900 whitespace-nowrap">
                                {formatCurrency(total)}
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
          )}
        </div>

        {/* Footer */}
        <div className="bg-slate-50 px-6 py-4 border-t border-slate-200 flex flex-col sm:flex-row justify-between items-center gap-3">
          <p className="text-[11px] text-slate-500">
            Nenhum registro existente será apagado; os novos cadastros e OS históricas serão adicionados ao sistema.
          </p>

          <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-100 transition"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={!analysis || analysis.recordsToImport.length === 0 || isAnalyzing}
              onClick={() => {
                if (!analysis || analysis.recordsToImport.length === 0) return;
                onConfirmImport(analysis.recordsToImport, {
                  uniqueCustomersCount: analysis.uniqueCustomersCount,
                  historicalOrdersCount: analysis.historicalOrdersCount,
                  customerOnlyCount: analysis.customerOnlyCount,
                });
              }}
              className="px-5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white text-xs font-bold transition shadow-xs flex items-center gap-1.5"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>
                Importar {analysis?.recordsToImport.length ? `(${analysis.recordsToImport.length})` : ''}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
