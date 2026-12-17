import React from 'react';
import { ClipboardCheck, Download, Printer } from 'lucide-react';
import { DamageMark, ServiceOrder } from '../../types';
import { CarDamageDiagram } from '../CarDamageDiagram';

interface OrderInspectionTabProps {
  combustivel: 'Reserva' | '1/4' | '1/2' | '3/4' | 'Cheio';
  setCombustivel: (val: 'Reserva' | '1/4' | '1/2' | '3/4' | 'Cheio') => void;
  temEstepe: boolean;
  setTemEstepe: (val: boolean) => void;
  temMacaco: boolean;
  setTemMacaco: (val: boolean) => void;
  temChaveRoda: boolean;
  setTemChaveRoda: (val: boolean) => void;
  temTriangulo: boolean;
  setTemTriangulo: (val: boolean) => void;
  temDocumento: boolean;
  setTemDocumento: (val: boolean) => void;
  temManual: boolean;
  setTemManual: (val: boolean) => void;
  avarias: string;
  setAvarias: (val: string) => void;
  pertences: string;
  setPertences: (val: string) => void;
  danosVisuais: DamageMark[];
  setDanosVisuais: (val: DamageMark[]) => void;
  buildCurrentOrder: () => ServiceOrder;
  onPrintBlankInspection?: (order: ServiceOrder) => void;
  onDownloadBlankInspectionPdf?: (order: ServiceOrder) => void;
}

export const OrderInspectionTab: React.FC<OrderInspectionTabProps> = ({
  combustivel,
  setCombustivel,
  temEstepe,
  setTemEstepe,
  temMacaco,
  setTemMacaco,
  temChaveRoda,
  setTemChaveRoda,
  temTriangulo,
  setTemTriangulo,
  temDocumento,
  setTemDocumento,
  temManual,
  setTemManual,
  avarias,
  setAvarias,
  pertences,
  setPertences,
  danosVisuais,
  setDanosVisuais,
  buildCurrentOrder,
  onPrintBlankInspection,
  onDownloadBlankInspectionPdf,
}) => {
  return (
    <div className="space-y-5 animate-in fade-in duration-150">
      {/* Botão de Impressão da Ficha de Vistoria Física com Linhas para Prancheta */}
      <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 text-white p-3.5 rounded-xl flex flex-wrap justify-between items-center gap-3 shadow-md border border-slate-700">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-lg bg-amber-500/20 text-amber-400 border border-amber-500/30">
            <ClipboardCheck className="w-5 h-5" />
          </div>
          <div>
            <h4 className="font-bold text-xs sm:text-sm text-white flex items-center gap-1.5">
              <span>Ficha de Vistoria & Prancheta do Mecânico</span>
              <span className="text-[10px] bg-amber-500 text-slate-950 font-black px-1.5 py-0.5 rounded uppercase">
                Versão com Linhas
              </span>
            </h4>
            <p className="text-[11px] text-slate-300">
              Imprima a folha com linhas pautadas para o mecânico anotar peças e serviços manualmente no pátio da oficina.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onDownloadBlankInspectionPdf && (
            <button
              type="button"
              onClick={() => {
                const order = buildCurrentOrder();
                onDownloadBlankInspectionPdf(order);
              }}
              className="bg-slate-800 hover:bg-slate-700 active:scale-95 text-white font-bold px-3.5 py-2 rounded-lg text-xs transition flex items-center gap-1.5 shadow-xs"
            >
              <Download className="w-4 h-4 text-amber-400" />
              <span>Baixar PDF da Ficha</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              const order = buildCurrentOrder();
              if (onPrintBlankInspection) {
                onPrintBlankInspection(order);
              } else {
                window.print();
              }
            }}
            className="bg-amber-500 hover:bg-amber-400 active:scale-95 text-slate-950 font-black px-4 py-2 rounded-lg text-xs transition flex items-center gap-2 shadow-sm"
          >
            <Printer className="w-4 h-4" />
            <span>Imprimir Ficha para Prancheta</span>
          </button>
        </div>
      </div>

      <div className="bg-slate-50 border border-slate-200 p-4 rounded-xl space-y-4">
        <div>
          <h3 className="font-bold text-slate-800 text-xs uppercase tracking-wider mb-2">
            Nível de Combustível no Painel (Entrada)
          </h3>
          <div className="grid grid-cols-5 gap-2 max-w-md">
            {(['Reserva', '1/4', '1/2', '3/4', 'Cheio'] as const).map((level) => (
              <button
                key={level}
                type="button"
                onClick={() => setCombustivel(level)}
                className={`py-2 px-1 text-center rounded-lg text-xs font-bold border transition ${
                  combustivel === level
                    ? 'bg-red-600 text-white border-red-600 shadow-sm'
                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                }`}
              >
                {level}
              </button>
            ))}
          </div>
        </div>

        <div>
          <h3 className="font-bold text-slate-800 text-xs uppercase tracking-wider mb-2">
            Equipamentos e Acessórios Presentes no Veículo
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <label className="flex items-center gap-2 text-xs text-slate-700 bg-white p-2.5 rounded-lg border border-slate-200 cursor-pointer hover:bg-slate-50">
              <input
                type="checkbox"
                checked={temEstepe}
                onChange={(e) => setTemEstepe(e.target.checked)}
                className="rounded text-red-600 focus:ring-red-500 w-4 h-4"
              />
              <span>Pneu Estepe</span>
            </label>

            <label className="flex items-center gap-2 text-xs text-slate-700 bg-white p-2.5 rounded-lg border border-slate-200 cursor-pointer hover:bg-slate-50">
              <input
                type="checkbox"
                checked={temMacaco}
                onChange={(e) => setTemMacaco(e.target.checked)}
                className="rounded text-red-600 focus:ring-red-500 w-4 h-4"
              />
              <span>Macaco</span>
            </label>

            <label className="flex items-center gap-2 text-xs text-slate-700 bg-white p-2.5 rounded-lg border border-slate-200 cursor-pointer hover:bg-slate-50">
              <input
                type="checkbox"
                checked={temChaveRoda}
                onChange={(e) => setTemChaveRoda(e.target.checked)}
                className="rounded text-red-600 focus:ring-red-500 w-4 h-4"
              />
              <span>Chave de Roda</span>
            </label>

            <label className="flex items-center gap-2 text-xs text-slate-700 bg-white p-2.5 rounded-lg border border-slate-200 cursor-pointer hover:bg-slate-50">
              <input
                type="checkbox"
                checked={temTriangulo}
                onChange={(e) => setTemTriangulo(e.target.checked)}
                className="rounded text-red-600 focus:ring-red-500 w-4 h-4"
              />
              <span>Triângulo de Sinalização</span>
            </label>

            <label className="flex items-center gap-2 text-xs text-slate-700 bg-white p-2.5 rounded-lg border border-slate-200 cursor-pointer hover:bg-slate-50">
              <input
                type="checkbox"
                checked={temDocumento}
                onChange={(e) => setTemDocumento(e.target.checked)}
                className="rounded text-red-600 focus:ring-red-500 w-4 h-4"
              />
              <span>Documento (CRLV)</span>
            </label>

            <label className="flex items-center gap-2 text-xs text-slate-700 bg-white p-2.5 rounded-lg border border-slate-200 cursor-pointer hover:bg-slate-50">
              <input
                type="checkbox"
                checked={temManual}
                onChange={(e) => setTemManual(e.target.checked)}
                className="rounded text-red-600 focus:ring-red-500 w-4 h-4"
              />
              <span>Manual do Proprietário</span>
            </label>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
              Avarias, Riscos ou Amassados Pré-existentes
            </label>
            <textarea
              rows={3}
              value={avarias}
              onChange={(e) => setAvarias(e.target.value)}
              placeholder="Ex: Risco na porta traseira direita, roda dianteira ralada na guia..."
              className="w-full bg-white border border-slate-300 rounded-lg p-2.5 text-xs text-slate-800 focus:ring-2 focus:ring-red-500/20 focus:border-red-500 focus:outline-none"
            />
            <p className="text-[10px] text-slate-400 mt-0.5">
              Protege sua oficina contra contestações de danos antigos.
            </p>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
              Pertences ou Objetos Pessoais Deixados no Veículo
            </label>
            <textarea
              rows={3}
              value={pertences}
              onChange={(e) => setPertences(e.target.value)}
              placeholder="Ex: Óculos de sol no porta-luvas, chaveiro, cabo USB, tag de pedágio..."
              className="w-full bg-white border border-slate-300 rounded-lg p-2.5 text-xs text-slate-800 focus:ring-2 focus:ring-red-500/20 focus:border-red-500 focus:outline-none"
            />
          </div>
        </div>

        {/* Diagrama Visual da Lataria do Veículo */}
        <div className="pt-3 border-t border-slate-200">
          <div className="flex justify-between items-center mb-2">
            <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wide">
              Mapeamento Visual de Danos na Lataria
            </label>
            <span className="text-[10px] text-slate-500">
              Toque na lataria para fixar o ponto da avaria
            </span>
          </div>
          <CarDamageDiagram damages={danosVisuais} onChange={setDanosVisuais} />
        </div>
      </div>
    </div>
  );
};
