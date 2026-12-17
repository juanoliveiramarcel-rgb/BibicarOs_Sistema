import React, { useState } from 'react';
import { Wrench, Package, Plus, Trash2, Sparkles, Edit3 } from 'lucide-react';
import {
  ServiceItem,
  PartItem,
  CatalogServiceItem,
  CatalogPartItem,
} from '../../types';
import { MechanicProfile } from '../../utils/mechanicsStorage';
import { formatCurrency } from '../../utils/formatters';
import { fromCents, sanitizeNonNegative, toCents } from '../../utils/financialCalculations';
import { generateId } from '../../utils/id';
import { CurrencyInput } from '../CurrencyInput';

interface OrderItemsTabProps {
  mecanicoResponsavel: string;
  setMecanicoResponsavel: (val: string) => void;
  registeredMechanics: MechanicProfile[];

  servicos: ServiceItem[];
  pecas: PartItem[];
  totalServicos: number;
  totalPecas: number;

  onAddService: (desc?: string, val?: number) => void;
  onUpdateService: (id: string, field: keyof ServiceItem, value: unknown) => void;
  onRemoveService: (id: string) => void;

  onAddPart: (desc?: string, unidade?: string, qtd?: number, preco?: number) => void;
  onUpdatePart: (id: string, field: keyof PartItem, value: unknown) => void;
  onRemovePart: (id: string) => void;

  catalogServices: CatalogServiceItem[];
  setCatalogServices: React.Dispatch<React.SetStateAction<CatalogServiceItem[]>>;
  catalogParts: CatalogPartItem[];
  setCatalogParts: React.Dispatch<React.SetStateAction<CatalogPartItem[]>>;
}

export const OrderItemsTab: React.FC<OrderItemsTabProps> = ({
  mecanicoResponsavel,
  setMecanicoResponsavel,
  registeredMechanics,
  servicos,
  pecas,
  totalServicos,
  totalPecas,
  onAddService,
  onUpdateService,
  onRemoveService,
  onAddPart,
  onUpdatePart,
  onRemovePart,
  catalogServices,
  setCatalogServices,
  catalogParts,
  setCatalogParts,
}) => {
  const [showCatalog, setShowCatalog] = useState(false);
  const [editingService, setEditingService] = useState<CatalogServiceItem | null>(null);
  const [editingPart, setEditingPart] = useState<CatalogPartItem | null>(null);
  const [isAddingNewItem, setIsAddingNewItem] = useState<'service' | 'part' | null>(null);
  const [newItemDesc, setNewItemDesc] = useState('');
  const [newItemPrice, setNewItemPrice] = useState<number>(0);
  const [newItemUnit, setNewItemUnit] = useState('UN');

  const [activeServiceRowId, setActiveServiceRowId] = useState<string | null>(null);
  const [activePartRowId, setActivePartRowId] = useState<string | null>(null);

  const handleSaveCatalogService = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newItemDesc.trim()) return;
    const safePrice = sanitizeNonNegative(newItemPrice, 0);
    if (editingService) {
      setCatalogServices((prev) =>
        prev.map((s) =>
          s.id === editingService.id
            ? { ...s, descricao: newItemDesc.trim().toUpperCase(), valor: safePrice }
            : s
        )
      );
      setEditingService(null);
    } else {
      setCatalogServices((prev) => [
        ...prev,
        { id: generateId('cs'), descricao: newItemDesc.trim().toUpperCase(), valor: safePrice },
      ]);
    }
    setNewItemDesc('');
    setNewItemPrice(0);
    setIsAddingNewItem(null);
  };

  const handleSaveCatalogPart = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newItemDesc.trim()) return;
    const safePrice = sanitizeNonNegative(newItemPrice, 0);
    if (editingPart) {
      setCatalogParts((prev) =>
        prev.map((p) =>
          p.id === editingPart.id
            ? {
                ...p,
                descricao: newItemDesc.trim().toUpperCase(),
                unidade: newItemUnit.toUpperCase(),
                preco: safePrice,
              }
            : p
        )
      );
      setEditingPart(null);
    } else {
      setCatalogParts((prev) => [
        ...prev,
        {
          id: generateId('cp'),
          descricao: newItemDesc.trim().toUpperCase(),
          unidade: newItemUnit.toUpperCase() || 'UN',
          preco: safePrice,
        },
      ]);
    }
    setNewItemDesc('');
    setNewItemPrice(0);
    setNewItemUnit('UN');
    setIsAddingNewItem(null);
  };

  const handleDeleteCatalogService = (id: string) => {
    setCatalogServices((prev) => prev.filter((s) => s.id !== id));
  };

  const handleDeleteCatalogPart = (id: string) => {
    setCatalogParts((prev) => prev.filter((p) => p.id !== id));
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-150">
      {/* Mecânico Responsável Banner */}
      <div className="bg-slate-100 border border-slate-300/80 px-4 py-2.5 rounded-xl flex flex-wrap justify-between items-center gap-2">
        <div className="flex items-center gap-2">
          <span className="p-1.5 rounded-lg bg-red-600 text-white">
            <Wrench className="w-4 h-4" />
          </span>
          <div>
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
              Mecânico Responsável pelo Atendimento
            </span>
            <span className="text-xs font-black text-slate-900">
              {mecanicoResponsavel || 'Não definido'}
            </span>
            <span className="text-[10px] text-slate-500 ml-2">
              (Profissional único atribuído para todos os serviços deste veículo)
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] text-slate-500 font-semibold">Alterar:</span>
          <input
            type="text"
            value={mecanicoResponsavel}
            onChange={(e) => setMecanicoResponsavel(e.target.value)}
            placeholder="Mecânico"
            className="bg-white border border-slate-300 rounded-lg px-2.5 py-1 text-xs font-bold text-slate-800 w-32 focus:ring-2 focus:ring-red-500/20 focus:border-red-500 focus:outline-none"
          />
          {registeredMechanics
            .filter((m) => m.ativo)
            .map((mec) => (
              <button
                key={mec.id}
                type="button"
                onClick={() => setMecanicoResponsavel(mec.nome)}
                className={`text-[10px] px-2.5 py-1 rounded-md font-bold border transition ${
                  mecanicoResponsavel.toLowerCase() === mec.nome.toLowerCase()
                    ? 'bg-red-600 text-white border-red-600 shadow-2xs'
                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                }`}
              >
                {mec.nome}
              </button>
            ))}
        </div>
      </div>

      {/* Quick Picks & Catalog Management Banner */}
      <div className="bg-slate-50 border border-slate-200 p-3 rounded-xl flex flex-wrap justify-between items-center gap-2">
        <span className="text-xs text-slate-700 font-semibold flex items-center gap-1.5">
          <Sparkles className="w-4 h-4 text-amber-500" />
          <span>Catálogo Rápido: clique para adicionar ou personalize itens e valores da oficina</span>
        </span>
        <button
          type="button"
          onClick={() => setShowCatalog(!showCatalog)}
          className="text-xs font-bold text-red-600 hover:text-red-700 bg-red-50 hover:bg-red-100 px-3.5 py-1.5 rounded-lg border border-red-200 transition"
        >
          {showCatalog ? '✕ Ocultar Catálogo' : '⚙️ Abrir / Gerenciar Catálogo'}
        </button>
      </div>

      {/* Quick Catalog Dropdown with Add & Edit */}
      {showCatalog && (
        <div className="bg-white border border-slate-300 p-4 rounded-xl shadow-lg space-y-4">
          {/* Inline Add / Edit Form */}
          {(isAddingNewItem || editingService || editingPart) && (
            <div className="bg-red-50 border border-red-200 p-3.5 rounded-xl space-y-3">
              <div className="flex justify-between items-center border-b border-red-200 pb-2">
                <span className="text-xs font-bold text-red-950 uppercase tracking-wide">
                  {editingService
                    ? 'Editar Serviço no Catálogo'
                    : editingPart
                    ? 'Editar Peça no Catálogo'
                    : isAddingNewItem === 'service'
                    ? '+ Novo Serviço no Catálogo'
                    : '+ Nova Peça no Catálogo'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setIsAddingNewItem(null);
                    setEditingService(null);
                    setEditingPart(null);
                  }}
                  className="text-xs text-slate-400 hover:text-slate-700"
                >
                  ✕ Cancelar
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Descrição do Item
                  </label>
                  <input
                    type="text"
                    value={newItemDesc}
                    onChange={(e) => setNewItemDesc(e.target.value)}
                    placeholder="Ex: Troca de Óleo e Filtro"
                    className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-800 focus:outline-none focus:border-red-500 uppercase"
                  />
                </div>

                {(isAddingNewItem === 'part' || editingPart) && (
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Unidade
                    </label>
                    <input
                      type="text"
                      value={newItemUnit}
                      onChange={(e) => setNewItemUnit(e.target.value.toUpperCase())}
                      placeholder="UN / L / JG / PAR"
                      className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-800 text-center uppercase focus:outline-none focus:border-red-500"
                    />
                  </div>
                )}

                <div className={isAddingNewItem === 'part' || editingPart ? '' : 'sm:col-span-2'}>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Valor Padrão (R$)
                  </label>
                  <CurrencyInput
                    value={newItemPrice}
                    onChange={(v) => setNewItemPrice(sanitizeNonNegative(v, 0))}
                    className="bg-white border-slate-300"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setIsAddingNewItem(null);
                    setEditingService(null);
                    setEditingPart(null);
                  }}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 text-slate-600 text-xs font-semibold hover:bg-slate-100"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    if (editingService || isAddingNewItem === 'service') {
                      handleSaveCatalogService(e);
                    } else {
                      handleSaveCatalogPart(e);
                    }
                  }}
                  className="px-4 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold transition shadow-xs"
                >
                  Salvar no Catálogo
                </button>
              </div>
            </div>
          )}

          {/* 2 Columns: Services & Parts */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Serviços */}
            <div>
              <div className="flex justify-between items-center border-b border-slate-200 pb-1.5 mb-2">
                <h4 className="font-bold text-xs text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                  <Wrench className="w-3.5 h-3.5 text-red-600" />
                  <span>Serviços Cadastrados ({catalogServices.length})</span>
                </h4>
                <button
                  type="button"
                  onClick={() => {
                    setEditingService(null);
                    setEditingPart(null);
                    setNewItemDesc('');
                    setNewItemPrice(0);
                    setIsAddingNewItem('service');
                  }}
                  className="text-[11px] font-bold text-red-600 hover:underline flex items-center gap-0.5"
                >
                  <Plus className="w-3 h-3" />
                  <span>Novo Serviço</span>
                </button>
              </div>

              <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                {catalogServices.map((s) => (
                  <div
                    key={s.id}
                    className="flex justify-between items-center p-2 hover:bg-slate-100 rounded-lg text-xs group transition border border-transparent hover:border-slate-200"
                  >
                    <span
                      onClick={() => onAddService(s.descricao, s.valor)}
                      className="truncate text-slate-700 cursor-pointer flex-1 font-medium hover:text-red-600"
                      title="Clique para adicionar à OS"
                    >
                      + {s.descricao}
                    </span>
                    <div className="flex items-center gap-2 ml-2">
                      <span className="font-mono font-bold text-slate-900">
                        {formatCurrency(s.valor)}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingService(s);
                          setEditingPart(null);
                          setIsAddingNewItem(null);
                          setNewItemDesc(s.descricao);
                          setNewItemPrice(s.valor);
                        }}
                        className="opacity-60 group-hover:opacity-100 text-slate-400 hover:text-blue-600 p-1 transition"
                        title="Editar valor ou nome"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteCatalogService(s.id)}
                        className="opacity-60 group-hover:opacity-100 text-slate-400 hover:text-red-600 p-1 transition"
                        title="Excluir do catálogo"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Peças */}
            <div>
              <div className="flex justify-between items-center border-b border-slate-200 pb-1.5 mb-2">
                <h4 className="font-bold text-xs text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                  <Package className="w-3.5 h-3.5 text-red-600" />
                  <span>Peças Cadastradas ({catalogParts.length})</span>
                </h4>
                <button
                  type="button"
                  onClick={() => {
                    setEditingService(null);
                    setEditingPart(null);
                    setNewItemDesc('');
                    setNewItemPrice(0);
                    setNewItemUnit('UN');
                    setIsAddingNewItem('part');
                  }}
                  className="text-[11px] font-bold text-red-600 hover:underline flex items-center gap-0.5"
                >
                  <Plus className="w-3 h-3" />
                  <span>Nova Peça</span>
                </button>
              </div>

              <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                {catalogParts.map((p) => (
                  <div
                    key={p.id}
                    className="flex justify-between items-center p-2 hover:bg-slate-100 rounded-lg text-xs group transition border border-transparent hover:border-slate-200"
                  >
                    <span
                      onClick={() => onAddPart(p.descricao, p.unidade, 1, p.preco)}
                      className="truncate text-slate-700 cursor-pointer flex-1 font-medium hover:text-red-600"
                      title="Clique para adicionar à OS"
                    >
                      + {p.descricao} ({p.unidade})
                    </span>
                    <div className="flex items-center gap-2 ml-2">
                      <span className="font-mono font-bold text-slate-900">
                        {formatCurrency(p.preco)}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingPart(p);
                          setEditingService(null);
                          setIsAddingNewItem(null);
                          setNewItemDesc(p.descricao);
                          setNewItemPrice(p.preco);
                          setNewItemUnit(p.unidade);
                        }}
                        className="opacity-60 group-hover:opacity-100 text-slate-400 hover:text-blue-600 p-1 transition"
                        title="Editar valor ou nome"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteCatalogPart(p.id)}
                        className="opacity-60 group-hover:opacity-100 text-slate-400 hover:text-red-600 p-1 transition"
                        title="Excluir do catálogo"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SERVIÇOS TABLE */}
      <div className="border border-slate-200 bg-white rounded-xl p-4 shadow-2xs space-y-3">
        <div className="flex justify-between items-center">
          <h3 className="font-bold text-slate-800 text-xs uppercase tracking-wider flex items-center gap-2">
            <Wrench className="w-4 h-4 text-red-600" />
            <span>Mão de Obra e Serviços Executados</span>
          </h3>
          <button
            type="button"
            onClick={() => onAddService()}
            className="text-xs font-semibold bg-slate-900 hover:bg-black text-white px-3 py-1.5 rounded-lg transition flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Adicionar Serviço</span>
          </button>
        </div>

        <div className="overflow-x-visible">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-slate-50 text-slate-600 text-[11px] uppercase tracking-wider">
                <th className="p-2 rounded-l">Descrição do Serviço (digite para autocompletar)</th>
                <th className="p-2 w-44 text-right">Valor Mão de Obra (R$)</th>
                <th className="p-2 w-10 text-center rounded-r"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {servicos.map((s) => {
                const matchingServices = catalogServices.filter(
                  (cs) =>
                    s.descricao.trim().length > 0 &&
                    cs.descricao.toLowerCase().includes(s.descricao.toLowerCase())
                );

                return (
                  <tr key={s.id} className="group">
                    <td className="p-1.5 relative">
                      <input
                        type="text"
                        value={s.descricao}
                        onFocus={() => setActiveServiceRowId(s.id)}
                        onBlur={() => setTimeout(() => setActiveServiceRowId(null), 250)}
                        onChange={(e) => {
                          onUpdateService(s.id, 'descricao', e.target.value);
                          setActiveServiceRowId(s.id);
                        }}
                        placeholder="Digite para buscar no catálogo... Ex: Alinhamento, Troca de pastilhas"
                        className="w-full bg-slate-50 focus:bg-white border border-slate-200 rounded px-2.5 py-1.5 text-xs text-slate-800 focus:ring-2 focus:ring-red-500/20 focus:border-red-500 focus:outline-none"
                      />

                      {/* Autocomplete Dropdown ao digitar */}
                      {activeServiceRowId === s.id && matchingServices.length > 0 && (
                        <div className="absolute left-1.5 right-1.5 top-full mt-1 bg-white border border-slate-300 rounded-xl shadow-2xl z-30 max-h-48 overflow-y-auto divide-y divide-slate-100">
                          {matchingServices.map((match) => (
                            <div
                              key={match.id}
                              onMouseDown={() => {
                                onUpdateService(s.id, 'descricao', match.descricao);
                                onUpdateService(s.id, 'valor', sanitizeNonNegative(match.valor, 0));
                                setActiveServiceRowId(null);
                              }}
                              className="p-2 hover:bg-red-50 cursor-pointer flex justify-between items-center text-xs transition"
                            >
                              <span className="font-semibold text-slate-800">{match.descricao}</span>
                              <span className="font-mono font-bold text-slate-900 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                                {formatCurrency(match.valor)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </td>

                    <td className="p-1.5 w-44">
                      <CurrencyInput
                        value={s.valor}
                        onChange={(v) => onUpdateService(s.id, 'valor', sanitizeNonNegative(v, 0))}
                        className="bg-slate-50 focus:bg-white border-slate-200"
                      />
                    </td>

                    <td className="p-1.5 text-center">
                      <button
                        type="button"
                        onClick={() => onRemoveService(s.id)}
                        className="text-slate-400 hover:text-red-600 p-1 rounded transition"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="bg-slate-50/80 font-bold text-slate-800 border-t border-slate-200">
                <td className="p-2 text-right uppercase text-[11px]">Subtotal Serviços:</td>
                <td className="p-2 text-right font-mono text-sm text-slate-900">
                  {formatCurrency(totalServicos)}
                </td>
                <td></td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* PEÇAS TABLE */}
      <div className="border border-slate-200 bg-white rounded-xl p-4 shadow-2xs space-y-3">
        <div className="flex justify-between items-center">
          <h3 className="font-bold text-slate-800 text-xs uppercase tracking-wider flex items-center gap-2">
            <Package className="w-4 h-4 text-red-600" />
            <span>Peças e Componentes Aplicados</span>
          </h3>
          <button
            type="button"
            onClick={() => onAddPart()}
            className="text-xs font-semibold bg-slate-900 hover:bg-black text-white px-3 py-1.5 rounded-lg transition flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Adicionar Peça</span>
          </button>
        </div>

        <div className="overflow-x-visible">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-slate-50 text-slate-600 text-[11px] uppercase tracking-wider">
                <th className="p-2 rounded-l">Descrição da Peça (digite para autocompletar)</th>
                <th className="p-2 w-20">Unidade</th>
                <th className="p-2 w-20 text-center">Qtd</th>
                <th className="p-2 w-36 text-right">Preço Un. (R$)</th>
                <th className="p-2 w-32 text-right">Total Linha</th>
                <th className="p-2 w-10 text-center rounded-r"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pecas.map((p) => {
                const totalLinha = fromCents(
                  Math.round(sanitizeNonNegative(p.qtd, 0) * toCents(p.preco))
                );
                const matchingParts = catalogParts.filter(
                  (cp) =>
                    p.descricao.trim().length > 0 &&
                    cp.descricao.toLowerCase().includes(p.descricao.toLowerCase())
                );

                return (
                  <tr key={p.id} className="group">
                    <td className="p-1.5 relative">
                      <input
                        type="text"
                        value={p.descricao}
                        onFocus={() => setActivePartRowId(p.id)}
                        onBlur={() => setTimeout(() => setActivePartRowId(null), 250)}
                        onChange={(e) => {
                          onUpdatePart(p.id, 'descricao', e.target.value);
                          setActivePartRowId(p.id);
                        }}
                        placeholder="Digite para buscar... Ex: Óleo 5W30, Filtro, Pastilha"
                        className="w-full bg-slate-50 focus:bg-white border border-slate-200 rounded px-2.5 py-1.5 text-xs text-slate-800 focus:ring-2 focus:ring-red-500/20 focus:border-red-500 focus:outline-none"
                      />

                      {/* Autocomplete Dropdown ao digitar */}
                      {activePartRowId === p.id && matchingParts.length > 0 && (
                        <div className="absolute left-1.5 right-1.5 top-full mt-1 bg-white border border-slate-300 rounded-xl shadow-2xl z-30 max-h-48 overflow-y-auto divide-y divide-slate-100">
                          {matchingParts.map((match) => (
                            <div
                              key={match.id}
                              onMouseDown={() => {
                                onUpdatePart(p.id, 'descricao', match.descricao);
                                onUpdatePart(p.id, 'unidade', match.unidade);
                                onUpdatePart(p.id, 'preco', sanitizeNonNegative(match.preco, 0));
                                setActivePartRowId(null);
                              }}
                              className="p-2 hover:bg-red-50 cursor-pointer flex justify-between items-center text-xs transition"
                            >
                              <div>
                                <span className="font-semibold text-slate-800">{match.descricao}</span>
                                <span className="text-[10px] text-slate-400 ml-1.5">({match.unidade})</span>
                              </div>
                              <span className="font-mono font-bold text-slate-900 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                                {formatCurrency(match.preco)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </td>

                    <td className="p-1.5">
                      <input
                        type="text"
                        value={p.unidade}
                        onChange={(e) => onUpdatePart(p.id, 'unidade', e.target.value.toUpperCase())}
                        placeholder="UN"
                        className="w-full bg-slate-50 focus:bg-white border border-slate-200 rounded px-2 py-1.5 text-xs text-center uppercase text-slate-800 focus:ring-1 focus:ring-red-500 focus:outline-none"
                      />
                    </td>

                    <td className="p-1.5">
                      <input
                        type="number"
                        min="0"
                        step="1"
                        value={p.qtd || ''}
                        onChange={(e) =>
                          onUpdatePart(p.id, 'qtd', sanitizeNonNegative(parseFloat(e.target.value), 0))
                        }
                        className="w-full bg-slate-50 focus:bg-white border border-slate-200 rounded px-2 py-1.5 text-xs font-mono text-center text-slate-800 focus:ring-1 focus:ring-red-500 focus:outline-none"
                      />
                    </td>

                    <td className="p-1.5 w-36">
                      <CurrencyInput
                        value={p.preco}
                        onChange={(v) => onUpdatePart(p.id, 'preco', sanitizeNonNegative(v, 0))}
                        className="bg-slate-50 focus:bg-white border-slate-200"
                      />
                    </td>

                    <td className="p-1.5 text-right font-mono font-bold text-slate-900">
                      {formatCurrency(totalLinha)}
                    </td>

                    <td className="p-1.5 text-center">
                      <button
                        type="button"
                        onClick={() => onRemovePart(p.id)}
                        className="text-slate-400 hover:text-red-600 p-1 rounded transition"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="bg-slate-50/80 font-bold text-slate-800 border-t border-slate-200">
                <td colSpan={4} className="p-2 text-right uppercase text-[11px]">
                  Subtotal Peças:
                </td>
                <td className="p-2 text-right font-mono text-sm text-slate-900">
                  {formatCurrency(totalPecas)}
                </td>
                <td></td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  );
};
