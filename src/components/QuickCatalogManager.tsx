import React, { useMemo, useState } from 'react';
import {
  Sparkles,
  Wrench,
  Package,
  Plus,
  Search,
  Edit3,
  Trash2,
  Check,
  X,
  RotateCcw,
} from 'lucide-react';
import { CatalogPartItem, CatalogServiceItem } from '../types';
import { formatCurrency } from '../utils/formatters';
import { sanitizeNonNegative } from '../utils/financialCalculations';
import { generateId } from '../utils/id';
import { getDefaultCatalogParts, getDefaultCatalogServices } from '../utils/catalogStorage';
import { CurrencyInput } from './CurrencyInput';

interface QuickCatalogManagerProps {
  catalogServices: CatalogServiceItem[];
  setCatalogServices: React.Dispatch<React.SetStateAction<CatalogServiceItem[]>>;
  catalogParts: CatalogPartItem[];
  setCatalogParts: React.Dispatch<React.SetStateAction<CatalogPartItem[]>>;
}

export const QuickCatalogManager: React.FC<QuickCatalogManagerProps> = ({
  catalogServices,
  setCatalogServices,
  catalogParts,
  setCatalogParts,
}) => {
  const [search, setSearch] = useState('');
  const [sectionFilter, setSectionFilter] = useState<'all' | 'services' | 'parts'>('all');

  // New Service Form
  const [showNewServiceForm, setShowNewServiceForm] = useState(false);
  const [newServiceDesc, setNewServiceDesc] = useState('');
  const [newServicePrice, setNewServicePrice] = useState<number>(0);

  // New Part Form
  const [showNewPartForm, setShowNewPartForm] = useState(false);
  const [newPartDesc, setNewPartDesc] = useState('');
  const [newPartUnit, setNewPartUnit] = useState('UN');
  const [newPartPrice, setNewPartPrice] = useState<number>(0);

  // Inline Edit State — Service
  const [editingServiceId, setEditingServiceId] = useState<string | null>(null);
  const [editServiceDesc, setEditServiceDesc] = useState('');
  const [editServicePrice, setEditServicePrice] = useState<number>(0);

  // Inline Edit State — Part
  const [editingPartId, setEditingPartId] = useState<string | null>(null);
  const [editPartDesc, setEditPartDesc] = useState('');
  const [editPartUnit, setEditPartUnit] = useState('UN');
  const [editPartPrice, setEditPartPrice] = useState<number>(0);

  // Delete confirmation (two-click inline, sem window.confirm)
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmRestoreDefaults, setConfirmRestoreDefaults] = useState(false);

  const filteredServices = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return catalogServices;
    return catalogServices.filter(
      (s) =>
        s.descricao.toLowerCase().includes(q) ||
        (s.categoria && s.categoria.toLowerCase().includes(q))
    );
  }, [catalogServices, search]);

  const filteredParts = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return catalogParts;
    return catalogParts.filter(
      (p) =>
        p.descricao.toLowerCase().includes(q) ||
        p.unidade.toLowerCase().includes(q) ||
        (p.codigo && p.codigo.toLowerCase().includes(q)) ||
        (p.categoria && p.categoria.toLowerCase().includes(q))
    );
  }, [catalogParts, search]);

  // Service Handlers
  const handleAddService = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newServiceDesc.trim()) return;
    setCatalogServices((prev) => [
      {
        id: generateId('cs'),
        descricao: newServiceDesc.trim().toUpperCase(),
        valor: sanitizeNonNegative(newServicePrice, 0),
      },
      ...prev,
    ]);
    setNewServiceDesc('');
    setNewServicePrice(0);
    setShowNewServiceForm(false);
  };

  const startEditService = (item: CatalogServiceItem) => {
    setConfirmDeleteId(null);
    setEditingServiceId(item.id);
    setEditServiceDesc(item.descricao);
    setEditServicePrice(sanitizeNonNegative(item.valor, 0));
  };

  const saveEditService = (id: string) => {
    if (!editServiceDesc.trim()) return;
    setCatalogServices((prev) =>
      prev.map((s) =>
        s.id === id
          ? {
              ...s,
              descricao: editServiceDesc.trim().toUpperCase(),
              valor: sanitizeNonNegative(editServicePrice, 0),
            }
          : s
      )
    );
    setEditingServiceId(null);
  };

  const deleteService = (id: string) => {
    setCatalogServices((prev) => prev.filter((s) => s.id !== id));
    setConfirmDeleteId(null);
    if (editingServiceId === id) setEditingServiceId(null);
  };

  // Part Handlers
  const handleAddPart = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPartDesc.trim()) return;
    setCatalogParts((prev) => [
      {
        id: generateId('cp'),
        descricao: newPartDesc.trim().toUpperCase(),
        unidade: newPartUnit.trim().toUpperCase() || 'UN',
        preco: sanitizeNonNegative(newPartPrice, 0),
      },
      ...prev,
    ]);
    setNewPartDesc('');
    setNewPartUnit('UN');
    setNewPartPrice(0);
    setShowNewPartForm(false);
  };

  const startEditPart = (item: CatalogPartItem) => {
    setConfirmDeleteId(null);
    setEditingPartId(item.id);
    setEditPartDesc(item.descricao);
    setEditPartUnit(item.unidade || 'UN');
    setEditPartPrice(sanitizeNonNegative(item.preco, 0));
  };

  const saveEditPart = (id: string) => {
    if (!editPartDesc.trim()) return;
    setCatalogParts((prev) =>
      prev.map((p) =>
        p.id === id
          ? {
              ...p,
              descricao: editPartDesc.trim().toUpperCase(),
              unidade: editPartUnit.trim().toUpperCase() || 'UN',
              preco: sanitizeNonNegative(editPartPrice, 0),
            }
          : p
      )
    );
    setEditingPartId(null);
  };

  const deletePart = (id: string) => {
    setCatalogParts((prev) => prev.filter((p) => p.id !== id));
    setConfirmDeleteId(null);
    if (editingPartId === id) setEditingPartId(null);
  };

  // Restore missing default items without duplicating or deleting custom edits
  const handleRestoreDefaults = () => {
    const defaultServices = getDefaultCatalogServices();
    const defaultParts = getDefaultCatalogParts();

    setCatalogServices((prev) => {
      const existingNames = new Set(prev.map((s) => s.descricao.trim().toUpperCase()));
      const missing = defaultServices.filter(
        (d) => !existingNames.has(d.descricao.trim().toUpperCase())
      );
      return [...prev, ...missing];
    });

    setCatalogParts((prev) => {
      const existingNames = new Set(prev.map((p) => p.descricao.trim().toUpperCase()));
      const missing = defaultParts.filter(
        (d) => !existingNames.has(d.descricao.trim().toUpperCase())
      );
      return [...prev, ...missing];
    });

    setConfirmRestoreDefaults(false);
  };

  const showServicesCol = sectionFilter === 'all' || sectionFilter === 'services';
  const showPartsCol = sectionFilter === 'all' || sectionFilter === 'parts';

  return (
    <div className="space-y-4 no-print animate-in fade-in">
      {/* Top Info & Search Toolbar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200/90 shadow-2xs space-y-4">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 border border-amber-200/80 flex items-center justify-center shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-extrabold text-base text-slate-900">
                Catálogo Rápido de Serviços e Peças
              </h2>
              <p className="text-xs text-slate-500">
                Edite nomes, unidades e valores padrão em um só lugar. Tudo atualizado aqui já fica pronto no preenchimento rápido das Ordens de Serviço e Orçamentos.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <span className="text-xs font-mono font-bold text-slate-700 bg-slate-100 px-2.5 py-1.5 rounded-lg border border-slate-200">
              {catalogServices.length} serviços · {catalogParts.length} peças
            </span>
            {!confirmRestoreDefaults ? (
              <button
                type="button"
                onClick={() => setConfirmRestoreDefaults(true)}
                className="text-xs font-semibold text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200/70 px-3 py-1.5 rounded-lg border border-slate-200 transition flex items-center gap-1.5"
                title="Adiciona de volta sugestões padrão que tenham sido removidas, sem apagar seus itens"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Repor Sugestões Padrão</span>
              </button>
            ) : (
              <div className="flex items-center gap-1.5 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-lg">
                <span className="text-[11px] font-semibold text-amber-900">Repor faltantes?</span>
                <button
                  type="button"
                  onClick={handleRestoreDefaults}
                  className="text-[11px] font-bold bg-amber-600 hover:bg-amber-700 text-white px-2 py-0.5 rounded transition"
                >
                  Confirmar
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmRestoreDefaults(false)}
                  className="text-[11px] font-semibold text-slate-600 hover:text-slate-900 px-1.5 py-0.5"
                >
                  Cancelar
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Search & Section Filter Bar */}
        <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center justify-between pt-1 border-t border-slate-100">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar serviço, peça ou unidade no catálogo..."
              className="w-full pl-9 pr-8 py-2 bg-slate-50 focus:bg-white border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-500"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                title="Limpar busca"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center bg-slate-100 p-1 rounded-lg border border-slate-200 text-xs font-semibold self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setSectionFilter('all')}
              className={`px-3 py-1 rounded-md transition ${
                sectionFilter === 'all'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Tudo ({catalogServices.length + catalogParts.length})
            </button>
            <button
              type="button"
              onClick={() => setSectionFilter('services')}
              className={`px-3 py-1 rounded-md transition ${
                sectionFilter === 'services'
                  ? 'bg-white text-red-600 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Serviços ({catalogServices.length})
            </button>
            <button
              type="button"
              onClick={() => setSectionFilter('parts')}
              className={`px-3 py-1 rounded-md transition ${
                sectionFilter === 'parts'
                  ? 'bg-white text-red-600 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Peças ({catalogParts.length})
            </button>
          </div>
        </div>
      </div>

      {/* Main 2-Column Workspace */}
      <div
        className={`grid gap-4 ${
          sectionFilter === 'all' ? 'grid-cols-1 lg:grid-cols-2' : 'grid-cols-1'
        }`}
      >
        {/* SERVICES PANEL */}
        {showServicesCol && (
          <div className="bg-white rounded-xl border border-slate-200/90 shadow-2xs flex flex-col overflow-hidden">
            <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex justify-between items-center gap-2">
              <div className="flex items-center gap-2">
                <span className="p-1.5 rounded-lg bg-red-600 text-white">
                  <Wrench className="w-4 h-4" />
                </span>
                <div>
                  <h3 className="font-extrabold text-xs uppercase tracking-wider text-slate-900">
                    Serviços / Mão de Obra ({filteredServices.length})
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Valores padrão sugeridos ao lançar serviços na OS
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setShowNewServiceForm((v) => !v);
                  setNewServiceDesc('');
                  setNewServicePrice(0);
                }}
                className="bg-red-600 hover:bg-red-700 text-white px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 transition shadow-2xs shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Novo Serviço</span>
              </button>
            </div>

            {/* Inline Add New Service Form */}
            {showNewServiceForm && (
              <form
                onSubmit={handleAddService}
                className="p-3.5 bg-red-50/70 border-b border-red-200 space-y-2.5"
              >
                <div className="flex justify-between items-center">
                  <span className="text-[11px] font-bold uppercase tracking-wide text-red-900">
                    + Cadastrar Novo Serviço no Catálogo
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowNewServiceForm(false)}
                    className="text-slate-500 hover:text-slate-800 text-xs flex items-center gap-1"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Fechar</span>
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Descrição do Serviço
                    </label>
                    <input
                      type="text"
                      required
                      value={newServiceDesc}
                      onChange={(e) => setNewServiceDesc(e.target.value)}
                      placeholder="Ex: REVISÃO COMPLETA DE FREIOS"
                      className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-800 uppercase focus:outline-none focus:border-red-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Valor Padrão (R$)
                    </label>
                    <CurrencyInput
                      value={newServicePrice}
                      onChange={(v) => setNewServicePrice(sanitizeNonNegative(v, 0))}
                      className="bg-white border-slate-300"
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowNewServiceForm(false)}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-600 text-xs font-semibold hover:bg-slate-50"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold transition shadow-2xs"
                  >
                    Salvar Serviço
                  </button>
                </div>
              </form>
            )}

            {/* Services List */}
            <div className="divide-y divide-slate-100 max-h-[600px] overflow-y-auto">
              {filteredServices.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  {search
                    ? 'Nenhum serviço encontrado para esta busca.'
                    : 'Nenhum serviço cadastrado no catálogo rápido ainda.'}
                </div>
              ) : (
                filteredServices.map((s) => {
                  const isEditing = editingServiceId === s.id;
                  const isConfirmingDelete = confirmDeleteId === `svc-${s.id}`;

                  if (isEditing) {
                    return (
                      <div key={s.id} className="p-3 bg-blue-50/70 space-y-2">
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <div className="sm:col-span-2">
                            <label className="block text-[10px] font-bold uppercase text-slate-600 mb-0.5">
                              Descrição do Serviço
                            </label>
                            <input
                              type="text"
                              value={editServiceDesc}
                              onChange={(e) => setEditServiceDesc(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  saveEditService(s.id);
                                } else if (e.key === 'Escape') {
                                  setEditingServiceId(null);
                                }
                              }}
                              className="w-full bg-white border border-blue-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 font-semibold uppercase focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                              autoFocus
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold uppercase text-slate-600 mb-0.5">
                              Valor Padrão (R$)
                            </label>
                            <CurrencyInput
                              value={editServicePrice}
                              onChange={(v) => setEditServicePrice(sanitizeNonNegative(v, 0))}
                              className="bg-white border-blue-300"
                            />
                          </div>
                        </div>
                        <div className="flex justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setEditingServiceId(null)}
                            className="px-2.5 py-1 rounded-md border border-slate-300 bg-white text-slate-600 text-xs font-semibold hover:bg-slate-50 flex items-center gap-1"
                          >
                            <X className="w-3.5 h-3.5" />
                            <span>Cancelar</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => saveEditService(s.id)}
                            className="px-3 py-1 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Salvar</span>
                          </button>
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={s.id}
                      className="px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50/90 transition"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-slate-800 truncate" title={s.descricao}>
                          {s.descricao}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono font-bold text-xs text-slate-900 bg-slate-100 px-2.5 py-1 rounded-md border border-slate-200 tabular-nums">
                          {formatCurrency(s.valor)}
                        </span>

                        {isConfirmingDelete ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => deleteService(s.id)}
                              className="px-2 py-1 rounded bg-red-600 hover:bg-red-700 text-white text-[11px] font-bold transition"
                            >
                              Excluir
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-1 rounded bg-slate-200 hover:bg-slate-300 text-slate-700 text-[11px] font-semibold transition"
                            >
                              Não
                            </button>
                          </div>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => startEditService(s)}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50 border border-transparent hover:border-blue-200 transition"
                              title="Editar nome ou valor"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(`svc-${s.id}`)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 border border-transparent hover:border-red-200 transition"
                              title="Excluir serviço do catálogo"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* PARTS PANEL */}
        {showPartsCol && (
          <div className="bg-white rounded-xl border border-slate-200/90 shadow-2xs flex flex-col overflow-hidden">
            <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex justify-between items-center gap-2">
              <div className="flex items-center gap-2">
                <span className="p-1.5 rounded-lg bg-slate-900 text-white">
                  <Package className="w-4 h-4" />
                </span>
                <div>
                  <h3 className="font-extrabold text-xs uppercase tracking-wider text-slate-900">
                    Peças & Materiais ({filteredParts.length})
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Itens rápidos, unidades e preços sugeridos nas OS
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setShowNewPartForm((v) => !v);
                  setNewPartDesc('');
                  setNewPartUnit('UN');
                  setNewPartPrice(0);
                }}
                className="bg-slate-900 hover:bg-black text-white px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 transition shadow-2xs shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Nova Peça</span>
              </button>
            </div>

            {/* Inline Add New Part Form */}
            {showNewPartForm && (
              <form
                onSubmit={handleAddPart}
                className="p-3.5 bg-slate-100/80 border-b border-slate-200 space-y-2.5"
              >
                <div className="flex justify-between items-center">
                  <span className="text-[11px] font-bold uppercase tracking-wide text-slate-800">
                    + Cadastrar Nova Peça no Catálogo
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowNewPartForm(false)}
                    className="text-slate-500 hover:text-slate-800 text-xs flex items-center gap-1"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Fechar</span>
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Descrição da Peça
                    </label>
                    <input
                      type="text"
                      required
                      value={newPartDesc}
                      onChange={(e) => setNewPartDesc(e.target.value)}
                      placeholder="Ex: ÓLEO SINTÉTICO 5W30"
                      className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-800 uppercase focus:outline-none focus:border-red-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Unidade
                    </label>
                    <input
                      type="text"
                      value={newPartUnit}
                      onChange={(e) => setNewPartUnit(e.target.value.toUpperCase())}
                      placeholder="UN / L / JG"
                      className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-800 text-center uppercase focus:outline-none focus:border-red-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Preço Padrão (R$)
                    </label>
                    <CurrencyInput
                      value={newPartPrice}
                      onChange={(v) => setNewPartPrice(sanitizeNonNegative(v, 0))}
                      className="bg-white border-slate-300"
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowNewPartForm(false)}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-600 text-xs font-semibold hover:bg-slate-50"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-1.5 rounded-lg bg-slate-900 hover:bg-black text-white text-xs font-bold transition shadow-2xs"
                  >
                    Salvar Peça
                  </button>
                </div>
              </form>
            )}

            {/* Parts List */}
            <div className="divide-y divide-slate-100 max-h-[600px] overflow-y-auto">
              {filteredParts.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  {search
                    ? 'Nenhuma peça encontrada para esta busca.'
                    : 'Nenhuma peça cadastrada no catálogo rápido ainda.'}
                </div>
              ) : (
                filteredParts.map((p) => {
                  const isEditing = editingPartId === p.id;
                  const isConfirmingDelete = confirmDeleteId === `part-${p.id}`;

                  if (isEditing) {
                    return (
                      <div key={p.id} className="p-3 bg-blue-50/70 space-y-2">
                        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                          <div className="sm:col-span-2">
                            <label className="block text-[10px] font-bold uppercase text-slate-600 mb-0.5">
                              Descrição da Peça
                            </label>
                            <input
                              type="text"
                              value={editPartDesc}
                              onChange={(e) => setEditPartDesc(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  saveEditPart(p.id);
                                } else if (e.key === 'Escape') {
                                  setEditingPartId(null);
                                }
                              }}
                              className="w-full bg-white border border-blue-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 font-semibold uppercase focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                              autoFocus
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold uppercase text-slate-600 mb-0.5">
                              Unidade
                            </label>
                            <input
                              type="text"
                              value={editPartUnit}
                              onChange={(e) => setEditPartUnit(e.target.value.toUpperCase())}
                              className="w-full bg-white border border-blue-300 rounded-lg px-2.5 py-1.5 text-xs text-center text-slate-900 font-semibold uppercase focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold uppercase text-slate-600 mb-0.5">
                              Preço Padrão (R$)
                            </label>
                            <CurrencyInput
                              value={editPartPrice}
                              onChange={(v) => setEditPartPrice(sanitizeNonNegative(v, 0))}
                              className="bg-white border-blue-300"
                            />
                          </div>
                        </div>
                        <div className="flex justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setEditingPartId(null)}
                            className="px-2.5 py-1 rounded-md border border-slate-300 bg-white text-slate-600 text-xs font-semibold hover:bg-slate-50 flex items-center gap-1"
                          >
                            <X className="w-3.5 h-3.5" />
                            <span>Cancelar</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => saveEditPart(p.id)}
                            className="px-3 py-1 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Salvar</span>
                          </button>
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={p.id}
                      className="px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50/90 transition"
                    >
                      <div className="min-w-0 flex-1 flex items-center gap-2">
                        <p className="text-xs font-semibold text-slate-800 truncate" title={p.descricao}>
                          {p.descricao}
                        </p>
                        <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200 shrink-0">
                          {p.unidade}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono font-bold text-xs text-slate-900 bg-slate-100 px-2.5 py-1 rounded-md border border-slate-200 tabular-nums">
                          {formatCurrency(p.preco)}
                        </span>

                        {isConfirmingDelete ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => deletePart(p.id)}
                              className="px-2 py-1 rounded bg-red-600 hover:bg-red-700 text-white text-[11px] font-bold transition"
                            >
                              Excluir
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-1 rounded bg-slate-200 hover:bg-slate-300 text-slate-700 text-[11px] font-semibold transition"
                            >
                              Não
                            </button>
                          </div>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => startEditPart(p)}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50 border border-transparent hover:border-blue-200 transition"
                              title="Editar nome, unidade ou valor"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(`part-${p.id}`)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 border border-transparent hover:border-red-200 transition"
                              title="Excluir peça do catálogo"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
