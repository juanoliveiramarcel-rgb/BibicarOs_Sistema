import React, { useState, useEffect } from 'react';
import {
  X,
  User,
  ClipboardCheck,
  Wrench,
  CreditCard,
  Printer,
  Save,
  Sparkles,
  FileText,
  Download,
  AlertCircle,
} from 'lucide-react';
import { generateId } from '../utils/id';
import {
  calculateOrderTotalsCents,
  sanitizeNonNegative,
} from '../utils/financialCalculations';
import {
  DocumentType,
  OrderStatus,
  ServiceOrder,
  WorkshopConfig,
  ServiceItem,
  PartItem,
  DamageMark,
  CatalogServiceItem,
  CatalogPartItem,
} from '../types';
import {
  maskCep,
  fetchAddressByCep,
} from '../utils/formatters';
import {
  getStoredMechanics,
  MechanicProfile,
  MECHANICS_UPDATED_EVENT,
} from '../utils/mechanicsStorage';
import { OrderCustomerVehicleTab } from './order-modal/OrderCustomerVehicleTab';
import { OrderInspectionTab } from './order-modal/OrderInspectionTab';
import { OrderItemsTab } from './order-modal/OrderItemsTab';
import { OrderPaymentTab } from './order-modal/OrderPaymentTab';
import { OrderSummaryTab } from './order-modal/OrderSummaryTab';

interface OrderModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (order: ServiceOrder) => void;
  onSaveAndPrint: (order: ServiceOrder) => void;
  onDownloadPdf?: (order: ServiceOrder) => void;
  onPrintBlankInspection?: (order: ServiceOrder) => void;
  onDownloadBlankInspectionPdf?: (order: ServiceOrder) => void;
  initialOrder?: ServiceOrder | null;
  existingOrders: ServiceOrder[];
  config: WorkshopConfig;
  catalogServices: CatalogServiceItem[];
  setCatalogServices: React.Dispatch<React.SetStateAction<CatalogServiceItem[]>>;
  catalogParts: CatalogPartItem[];
  setCatalogParts: React.Dispatch<React.SetStateAction<CatalogPartItem[]>>;
}

export const OrderModal: React.FC<OrderModalProps> = ({
  isOpen,
  onClose,
  onSave,
  onSaveAndPrint,
  onDownloadPdf,
  onPrintBlankInspection,
  onDownloadBlankInspectionPdf,
  initialOrder,
  existingOrders,
  config,
  catalogServices,
  setCatalogServices,
  catalogParts,
  setCatalogParts,
}) => {
  const [activeTab, setActiveTab] = useState<'dados' | 'vistoria' | 'itens' | 'pagamento' | 'resumo'>('dados');
  const [formError, setFormError] = useState<string | null>(null);

  // Form State
  const [id, setId] = useState('');
  const [numeroOS, setNumeroOS] = useState('');
  const [tipoDoc, setTipoDoc] = useState<DocumentType>('ORDEM DE SERVIÇO');
  const [statusOS, setStatusOS] = useState<OrderStatus>('ORÇAMENTO');

  // Cliente
  const [clienteNome, setClienteNome] = useState('');
  const [clienteDocumento, setClienteDocumento] = useState('');
  const [clienteTelefone, setClienteTelefone] = useState('');
  const [clienteEmail, setClienteEmail] = useState('');
  const [clienteCep, setClienteCep] = useState('');
  const [clienteEndereco, setClienteEndereco] = useState('');
  const [clienteNumero, setClienteNumero] = useState('');
  const [clienteComplemento, setClienteComplemento] = useState('');
  const [clienteBairro, setClienteBairro] = useState('');
  const [clienteCidade, setClienteCidade] = useState('');
  const [clienteUf, setClienteUf] = useState('');
  const [clienteCodigoMunicipio, setClienteCodigoMunicipio] = useState('');
  const [clienteDataNascimento, setClienteDataNascimento] = useState('');
  const [isSearchingCep, setIsSearchingCep] = useState(false);

  // Veículo
  const [veiculoMarca, setVeiculoMarca] = useState('');
  const [veiculoModelo, setVeiculoModelo] = useState('');
  const [veiculoMatricula, setVeiculoMatricula] = useState('');
  const [veiculoAno, setVeiculoAno] = useState('');
  const [veiculoCor, setVeiculoCor] = useState('');
  const [veiculoTipoCombustivel, setVeiculoTipoCombustivel] = useState('Flex');
  const [kmEntrada, setKmEntrada] = useState('');
  const [kmSaida, setKmSaida] = useState('');
  const [dataEntrada, setDataEntrada] = useState('');
  const [dataSaida, setDataSaida] = useState('');

  // Mecânicos Cadastrados e Mecânico Responsável pelo Atendimento
  const [registeredMechanics, setRegisteredMechanics] = useState<MechanicProfile[]>(() =>
    getStoredMechanics()
  );
  const [mecanicoResponsavel, setMecanicoResponsavel] = useState('Beto');

  useEffect(() => {
    const handleMecsUpdate = () => {
      const mecs = getStoredMechanics();
      setRegisteredMechanics(mecs);
    };

    window.addEventListener(MECHANICS_UPDATED_EVENT, handleMecsUpdate);
    window.addEventListener('storage', handleMecsUpdate);
    return () => {
      window.removeEventListener(MECHANICS_UPDATED_EVENT, handleMecsUpdate);
      window.removeEventListener('storage', handleMecsUpdate);
    };
  }, []);

  // Checklist
  const [combustivel, setCombustivel] = useState<'Reserva' | '1/4' | '1/2' | '3/4' | 'Cheio'>('1/2');
  const [temEstepe, setTemEstepe] = useState(true);
  const [temMacaco, setTemMacaco] = useState(true);
  const [temChaveRoda, setTemChaveRoda] = useState(true);
  const [temTriangulo, setTemTriangulo] = useState(true);
  const [temManual, setTemManual] = useState(true);
  const [temDocumento, setTemDocumento] = useState(true);
  const [avarias, setAvarias] = useState('');
  const [pertences, setPertences] = useState('');
  const [danosVisuais, setDanosVisuais] = useState<DamageMark[]>([]);

  // Serviços e Peças
  const [servicos, setServicos] = useState<ServiceItem[]>([]);
  const [pecas, setPecas] = useState<PartItem[]>([]);

  // Pagamento
  const [formaPagamento, setFormaPagamento] = useState('CARTÃO DE CRÉDITO');
  const [prazoPagamento, setPrazoPagamento] = useState('À VISTA');
  const [descontoValor, setDescontoValor] = useState<number>(0);
  const [observacoes, setObservacoes] = useState('');

  // Autocomplete state
  const [searchClientQuery, setSearchClientQuery] = useState('');
  const [clientSearchResults, setClientSearchResults] = useState<ServiceOrder[]>([]);
  const [showClientResults, setShowClientResults] = useState(false);
  const [clientVehicles, setClientVehicles] = useState<{ marca: string; modelo: string; matricula: string; ano?: string; cor?: string }[]>([]);

  // Handle CEP Lookup via ViaCEP
  const handleCepChange = async (val: string) => {
    const masked = maskCep(val);
    setClienteCep(masked);
    const clean = val.replace(/\D/g, '');
    if (clean.length === 8) {
      setIsSearchingCep(true);
      try {
        const addr = await fetchAddressByCep(clean);
        if (addr && !addr.erro) {
          if (addr.logradouro) setClienteEndereco(addr.logradouro);
          if (addr.bairro) setClienteBairro(addr.bairro);
          if (addr.localidade) setClienteCidade(addr.localidade);
          if (addr.uf) setClienteUf(addr.uf);
          if (addr.ibge) setClienteCodigoMunicipio(addr.ibge);
        }
      } finally {
        setIsSearchingCep(false);
      }
    }
  };

  // Initialize form when modal opens or initialOrder changes
  useEffect(() => {
    if (!isOpen) return;

    setFormError(null);

    if (initialOrder) {
      setId(initialOrder.id);
      setNumeroOS(initialOrder.numeroOS);
      setTipoDoc(initialOrder.tipoDoc || 'ORDEM DE SERVIÇO');
      setStatusOS(initialOrder.statusOS || 'ORÇAMENTO');

      setClienteNome(initialOrder.cliente?.nome || '');
      setClienteDocumento(initialOrder.cliente?.documento || '');
      setClienteTelefone(initialOrder.cliente?.telefone || '');
      setClienteEmail(initialOrder.cliente?.email || '');
      setClienteCep(initialOrder.cliente?.cep || '');
      setClienteEndereco(initialOrder.cliente?.endereco || '');
      setClienteNumero(initialOrder.cliente?.numero || '');
      setClienteComplemento(initialOrder.cliente?.complemento || '');
      setClienteBairro(initialOrder.cliente?.bairro || '');
      setClienteCidade(initialOrder.cliente?.cidade || '');
      setClienteUf(initialOrder.cliente?.uf || '');
      setClienteCodigoMunicipio(initialOrder.cliente?.codigoMunicipio || '');
      setClienteDataNascimento(initialOrder.cliente?.dataNascimento || '');

      setVeiculoMarca(initialOrder.veiculo?.marca || '');
      setVeiculoModelo(initialOrder.veiculo?.modelo || '');
      setVeiculoMatricula(initialOrder.veiculo?.matricula || '');
      setVeiculoAno(initialOrder.veiculo?.ano || '');
      setVeiculoCor(initialOrder.veiculo?.cor || '');
      setVeiculoTipoCombustivel(initialOrder.veiculo?.tipoCombustivel || 'Flex');
      setKmEntrada(initialOrder.veiculo?.kmEntrada || '');
      setKmSaida(initialOrder.veiculo?.kmSaida || '');
      setDataEntrada(initialOrder.veiculo?.dataEntrada || new Date().toISOString().split('T')[0]);
      setDataSaida(initialOrder.veiculo?.dataSaida || '');
      const currentMecs = getStoredMechanics().filter((m) => m.ativo);
      const defaultMec = currentMecs[0]?.nome || 'Beto';
      setMecanicoResponsavel(initialOrder.mecanicoResponsavel || defaultMec);

      if (initialOrder.checklist) {
        setCombustivel(initialOrder.checklist.nivelCombustivel || '1/2');
        setTemEstepe(initialOrder.checklist.temEstepe ?? true);
        setTemMacaco(initialOrder.checklist.temMacaco ?? true);
        setTemChaveRoda(initialOrder.checklist.temChaveRoda ?? true);
        setTemTriangulo(initialOrder.checklist.temTriangulo ?? true);
        setTemManual(initialOrder.checklist.temManual ?? true);
        setTemDocumento(initialOrder.checklist.temDocumento ?? true);
        setAvarias(initialOrder.checklist.avariasIdentificadas || '');
        setPertences(initialOrder.checklist.pertencesDeixados || '');
        setDanosVisuais(initialOrder.checklist.danosVisuais || []);
      } else {
        setDanosVisuais([]);
      }

      setServicos(initialOrder.servicos || []);
      setPecas(initialOrder.pecas || []);

      setFormaPagamento(initialOrder.pagamento?.forma || 'CARTÃO DE CRÉDITO');
      setPrazoPagamento(initialOrder.pagamento?.prazo || 'À VISTA');
      setDescontoValor(sanitizeNonNegative(initialOrder.pagamento?.desconto, 0));
      setObservacoes(initialOrder.pagamento?.observacoes || '');
    } else {
      // New Order
      setId(generateId('os'));
      const nextNum = (existingOrders.length + 1).toString().padStart(5, '0');
      setNumeroOS(nextNum);
      setTipoDoc('ORDEM DE SERVIÇO');
      setStatusOS('ORÇAMENTO');

      setClienteNome('');
      setClienteDocumento('');
      setClienteTelefone('');
      setClienteEmail('');
      setClienteCep('');
      setClienteEndereco('');
      setClienteNumero('');
      setClienteComplemento('');
      setClienteBairro('');
      setClienteCidade('');
      setClienteUf('');
      setClienteCodigoMunicipio('');
      setClienteDataNascimento('');

      setVeiculoMarca('');
      setVeiculoModelo('');
      setVeiculoMatricula('');
      setVeiculoAno('');
      setVeiculoCor('');
      setVeiculoTipoCombustivel('Flex');
      setKmEntrada('');
      setKmSaida('');
      setDataEntrada(new Date().toISOString().split('T')[0]);
      setDataSaida('');
      const currentMecs = getStoredMechanics().filter((m) => m.ativo);
      setMecanicoResponsavel(currentMecs[0]?.nome || 'Beto');

      setCombustivel('1/2');
      setTemEstepe(true);
      setTemMacaco(true);
      setTemChaveRoda(true);
      setTemTriangulo(true);
      setTemManual(true);
      setTemDocumento(true);
      setAvarias('');
      setPertences('');
      setDanosVisuais([]);

      setServicos([{ id: generateId('s'), descricao: '', valor: 0 }]);
      setPecas([]);

      setFormaPagamento('CARTÃO DE CRÉDITO');
      setPrazoPagamento('À VISTA');
      setDescontoValor(0);
      setObservacoes('Garantia de 90 dias conforme CDC Art. 26.');
    }

    setActiveTab('dados');
    setSearchClientQuery('');
    setShowClientResults(false);
  }, [isOpen, initialOrder, existingOrders]);

  // Handle client search for autocomplete
  useEffect(() => {
    if (!searchClientQuery || searchClientQuery.trim().length < 2) {
      setClientSearchResults([]);
      setShowClientResults(false);
      return;
    }
    const q = searchClientQuery.toLowerCase();
    const results = existingOrders.filter((os) => {
      const matchName = os.cliente?.nome?.toLowerCase().includes(q);
      const matchDoc = os.cliente?.documento?.toLowerCase().includes(q);
      const matchPhone = os.cliente?.telefone?.toLowerCase().includes(q);
      const matchCar =
        os.veiculo?.modelo?.toLowerCase().includes(q) ||
        os.veiculo?.matricula?.toLowerCase().includes(q);
      return matchName || matchDoc || matchPhone || matchCar;
    });

    const seen = new Set();
    const unique = results.filter((item) => {
      const k = `${item.cliente?.nome}_${item.veiculo?.matricula || item.veiculo?.modelo}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });

    setClientSearchResults(unique.slice(0, 6));
    setShowClientResults(unique.length > 0);
  }, [searchClientQuery, existingOrders]);

  // Update client vehicles whenever clientNome changes
  useEffect(() => {
    if (!clienteNome.trim()) {
      setClientVehicles([]);
      return;
    }
    const targetName = clienteNome.trim().toLowerCase();
    const vehicles: { marca: string; modelo: string; matricula: string; ano?: string; cor?: string }[] = [];
    const seenPlates = new Set();

    existingOrders.forEach((os) => {
      if (os.cliente?.nome?.trim().toLowerCase() === targetName && os.veiculo) {
        const key = (os.veiculo.matricula || os.veiculo.modelo).trim().toLowerCase();
        if (key && !seenPlates.has(key)) {
          seenPlates.add(key);
          vehicles.push({
            marca: os.veiculo.marca || '',
            modelo: os.veiculo.modelo || '',
            matricula: os.veiculo.matricula || '',
            ano: os.veiculo.ano || '',
            cor: os.veiculo.cor || '',
          });
        }
      }
    });

    setClientVehicles(vehicles);
  }, [clienteNome, existingOrders]);

  const selectClient = (os: ServiceOrder) => {
    setClienteNome(os.cliente?.nome || '');
    setClienteDocumento(os.cliente?.documento || '');
    setClienteTelefone(os.cliente?.telefone || '');
    setClienteEmail(os.cliente?.email || '');
    setClienteCep(os.cliente?.cep || '');
    setClienteEndereco(os.cliente?.endereco || '');
    setClienteNumero(os.cliente?.numero || '');
    setClienteComplemento(os.cliente?.complemento || '');
    setClienteBairro(os.cliente?.bairro || '');
    setClienteCidade(os.cliente?.cidade || '');
    setClienteUf(os.cliente?.uf || '');
    setClienteCodigoMunicipio(os.cliente?.codigoMunicipio || '');
    setClienteDataNascimento(os.cliente?.dataNascimento || '');

    if (os.veiculo) {
      setVeiculoMarca(os.veiculo.marca || '');
      setVeiculoModelo(os.veiculo.modelo || '');
      setVeiculoMatricula(os.veiculo.matricula || '');
      setVeiculoAno(os.veiculo.ano || '');
      setVeiculoCor(os.veiculo.cor || '');
      setVeiculoTipoCombustivel(os.veiculo.tipoCombustivel || 'Flex');
    }

    if (os.mecanicoResponsavel) {
      setMecanicoResponsavel(os.mecanicoResponsavel);
    }

    setSearchClientQuery('');
    setShowClientResults(false);
  };

  const handleSelectClientVehicle = (idxStr: string) => {
    if (idxStr === 'novo') {
      setVeiculoMarca('');
      setVeiculoModelo('');
      setVeiculoMatricula('');
      setVeiculoAno('');
      setVeiculoCor('');
      return;
    }
    const v = clientVehicles[parseInt(idxStr, 10)];
    if (v) {
      setVeiculoMarca(v.marca);
      setVeiculoModelo(v.modelo);
      setVeiculoMatricula(v.matricula);
      setVeiculoAno(v.ano || '');
      setVeiculoCor(v.cor || '');
    }
  };

  // Services and Parts manipulation
  const addService = (desc = '', val = 0) => {
    setServicos((prev) => [
      ...prev,
      {
        id: generateId('s'),
        descricao: desc,
        valor: sanitizeNonNegative(val, 0),
        mecanico: mecanicoResponsavel,
      },
    ]);
  };

  const updateService = (targetId: string, field: keyof ServiceItem, value: unknown) => {
    const safeVal = field === 'valor' ? sanitizeNonNegative(value, 0) : value;
    setServicos((prev) =>
      prev.map((s) => (s.id === targetId ? { ...s, [field]: safeVal } : s))
    );
  };

  const removeService = (targetId: string) => {
    setServicos((prev) => prev.filter((s) => s.id !== targetId));
  };

  const addPart = (desc = '', unidade = 'UN', qtd = 1, preco = 0) => {
    setPecas((prev) => [
      ...prev,
      {
        id: generateId('p'),
        descricao: desc,
        unidade,
        qtd: sanitizeNonNegative(qtd, 1),
        preco: sanitizeNonNegative(preco, 0),
      },
    ]);
  };

  const updatePart = (targetId: string, field: keyof PartItem, value: unknown) => {
    const safeVal =
      field === 'qtd' || field === 'preco' ? sanitizeNonNegative(value, 0) : value;
    setPecas((prev) =>
      prev.map((p) => (p.id === targetId ? { ...p, [field]: safeVal } : p))
    );
  };

  const removePart = (targetId: string) => {
    setPecas((prev) => prev.filter((p) => p.id !== targetId));
  };

  // Build the complete ServiceOrder object
  const buildCurrentOrder = (): ServiceOrder => {
    return {
      id: id || generateId('os'),
      numeroOS,
      tipoDoc,
      statusOS,
      cliente: {
        nome: clienteNome,
        documento: clienteDocumento,
        telefone: clienteTelefone,
        email: clienteEmail,
        endereco: clienteEndereco,
        cep: clienteCep,
        numero: clienteNumero,
        complemento: clienteComplemento,
        bairro: clienteBairro,
        cidade: clienteCidade,
        uf: clienteUf,
        codigoMunicipio: clienteCodigoMunicipio,
        dataNascimento: clienteDataNascimento,
      },
      veiculo: {
        marca: veiculoMarca,
        modelo: veiculoModelo,
        matricula: veiculoMatricula.toUpperCase(),
        ano: veiculoAno,
        cor: veiculoCor,
        kmEntrada,
        kmSaida,
        dataEntrada,
        dataSaida,
        combustivel,
        tipoCombustivel: veiculoTipoCombustivel,
      },
      mecanicoResponsavel: mecanicoResponsavel || 'Beto',
      checklist: {
        nivelCombustivel: combustivel,
        temEstepe,
        temMacaco,
        temChaveRoda,
        temTriangulo,
        temManual,
        temDocumento,
        avariasIdentificadas: avarias,
        pertencesDeixados: pertences,
        danosVisuais,
      },
      servicos: servicos
        .filter((s) => s.descricao.trim().length > 0 || s.valor > 0)
        .map((s) => ({
          ...s,
          valor: sanitizeNonNegative(s.valor, 0),
          mecanico: s.mecanico || mecanicoResponsavel || 'Beto',
        })),
      pecas: pecas
        .filter((p) => p.descricao.trim().length > 0 || p.preco > 0)
        .map((p) => ({
          ...p,
          qtd: sanitizeNonNegative(p.qtd, 0),
          preco: sanitizeNonNegative(p.preco, 0),
        })),
      pagamento: {
        forma: formaPagamento,
        prazo: prazoPagamento,
        desconto: sanitizeNonNegative(descontoValor, 0),
        observacoes,
      },
      createdAt: initialOrder?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      nfeDados: initialOrder?.nfeDados,
    };
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!clienteNome.trim()) {
      setActiveTab('dados');
      setFormError('Por favor, informe o nome do cliente na aba "1. Cliente & Veículo".');
      return;
    }
    setFormError(null);
    const order = buildCurrentOrder();
    onSave(order);
  };

  const handleSaveAndPrint = () => {
    if (!clienteNome.trim()) {
      setActiveTab('dados');
      setFormError('Por favor, informe o nome do cliente na aba "1. Cliente & Veículo".');
      return;
    }
    setFormError(null);
    const order = buildCurrentOrder();
    onSaveAndPrint(order);
  };

  const totals = calculateOrderTotalsCents({
    servicos,
    pecas,
    pagamento: { desconto: descontoValor },
  });

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex justify-center items-start overflow-y-auto p-2 sm:p-4 no-print">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-5xl my-4 overflow-hidden border border-slate-200 animate-in fade-in zoom-in-95 duration-200">
        {/* Modal Top Header */}
        <div className="bg-slate-900 text-white px-5 py-3.5 flex flex-wrap justify-between items-center gap-3">
          <div className="flex items-center gap-3">
            <div className="bg-red-600 p-2 rounded-lg text-white">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-extrabold text-base sm:text-lg leading-tight">
                {initialOrder ? `Editar Registro #${numeroOS}` : 'Nova Ordem de Serviço / Orçamento'}
              </h2>
              <p className="text-xs text-slate-400">
                Bibicar Automotivo · Gestão completa do atendimento
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-slate-800 transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Global OS Settings Bar: Número OS, Tipo Doc, Status */}
        <div className="bg-slate-100/90 px-5 py-3 border-b border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
              Nº do Registro / OS
            </label>
            <input
              type="text"
              value={numeroOS}
              onChange={(e) => setNumeroOS(e.target.value)}
              required
              className="w-full bg-white border border-slate-300 rounded-lg px-3 py-1.5 font-mono font-extrabold text-sm text-slate-900 focus:ring-2 focus:ring-red-500/20 focus:border-red-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
              Tipo de Documento
            </label>
            <select
              value={tipoDoc}
              onChange={(e) => setTipoDoc(e.target.value as DocumentType)}
              className="w-full bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-xs font-bold text-slate-800 focus:ring-2 focus:ring-red-500/20 focus:border-red-500 focus:outline-none"
            >
              <option value="ORDEM DE SERVIÇO">ORDEM DE SERVIÇO</option>
              <option value="ORÇAMENTO">ORÇAMENTO</option>
              <option value="CADASTRO DE CLIENTE">CADASTRO DE CLIENTE</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
              Status do Atendimento
            </label>
            <select
              value={statusOS}
              onChange={(e) => setStatusOS(e.target.value as OrderStatus)}
              className="w-full bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-xs font-bold text-slate-800 focus:ring-2 focus:ring-red-500/20 focus:border-red-500 focus:outline-none"
            >
              <option value="ORÇAMENTO">ORÇAMENTO</option>
              <option value="APROVADO">APROVADO</option>
              <option value="EM ANDAMENTO">EM ANDAMENTO</option>
              <option value="AGUARDANDO PEÇAS">AGUARDANDO PEÇAS</option>
              <option value="CONCLUÍDO">CONCLUÍDO</option>
              <option value="ENTREGUE">ENTREGUE</option>
              <option value="CANCELADO">CANCELADO</option>
              <option value="CADASTRADO">CADASTRADO</option>
            </select>
          </div>
        </div>

        {/* Modal Navigation Tabs */}
        <div className="flex border-b border-slate-200 bg-slate-50 px-5 gap-1 overflow-x-auto text-xs font-semibold">
          <button
            type="button"
            onClick={() => setActiveTab('dados')}
            className={`py-3 px-3.5 border-b-2 flex items-center gap-1.5 transition whitespace-nowrap ${
              activeTab === 'dados'
                ? 'border-red-600 text-red-600 font-bold bg-white'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <User className="w-4 h-4" />
            <span>1. Cliente & Veículo</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('vistoria')}
            className={`py-3 px-3.5 border-b-2 flex items-center gap-1.5 transition whitespace-nowrap ${
              activeTab === 'vistoria'
                ? 'border-red-600 text-red-600 font-bold bg-white'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <ClipboardCheck className="w-4 h-4" />
            <span>2. Vistoria & Checklist</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('itens')}
            className={`py-3 px-3.5 border-b-2 flex items-center gap-1.5 transition whitespace-nowrap ${
              activeTab === 'itens'
                ? 'border-red-600 text-red-600 font-bold bg-white'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <Wrench className="w-4 h-4" />
            <span>3. Serviços & Peças ({servicos.length + pecas.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('pagamento')}
            className={`py-3 px-3.5 border-b-2 flex items-center gap-1.5 transition whitespace-nowrap ${
              activeTab === 'pagamento'
                ? 'border-red-600 text-red-600 font-bold bg-white'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <CreditCard className="w-4 h-4" />
            <span>4. Fechamento & Pagamento</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('resumo')}
            className={`py-3 px-3.5 border-b-2 flex items-center gap-1.5 transition whitespace-nowrap ${
              activeTab === 'resumo'
                ? 'border-red-600 text-red-600 font-bold bg-white'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <Sparkles className="w-4 h-4 text-amber-500" />
            <span>5. Resumo & Envio</span>
          </button>
        </div>

        {/* Modal Form Body */}
        <form onSubmit={handleSave} className="p-5 sm:p-6 space-y-6">
          {formError && (
            <div className="bg-red-50 border border-red-200 text-red-800 px-3.5 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                <span>{formError}</span>
              </div>
              <button
                type="button"
                onClick={() => setFormError(null)}
                className="text-red-500 hover:text-red-700 font-bold"
              >
                ✕
              </button>
            </div>
          )}

          {activeTab === 'dados' && (
            <OrderCustomerVehicleTab
              searchClientQuery={searchClientQuery}
              setSearchClientQuery={setSearchClientQuery}
              clientSearchResults={clientSearchResults}
              showClientResults={showClientResults}
              onSelectClient={selectClient}
              clienteNome={clienteNome}
              setClienteNome={setClienteNome}
              clienteDocumento={clienteDocumento}
              setClienteDocumento={setClienteDocumento}
              clienteTelefone={clienteTelefone}
              setClienteTelefone={setClienteTelefone}
              clienteEmail={clienteEmail}
              setClienteEmail={setClienteEmail}
              clienteDataNascimento={clienteDataNascimento}
              setClienteDataNascimento={setClienteDataNascimento}
              clienteCep={clienteCep}
              onCepChange={handleCepChange}
              isSearchingCep={isSearchingCep}
              clienteEndereco={clienteEndereco}
              setClienteEndereco={setClienteEndereco}
              clienteNumero={clienteNumero}
              setClienteNumero={setClienteNumero}
              clienteComplemento={clienteComplemento}
              setClienteComplemento={setClienteComplemento}
              clienteBairro={clienteBairro}
              setClienteBairro={setClienteBairro}
              clienteCidade={clienteCidade}
              setClienteCidade={setClienteCidade}
              clienteUf={clienteUf}
              setClienteUf={setClienteUf}
              clienteCodigoMunicipio={clienteCodigoMunicipio}
              setClienteCodigoMunicipio={setClienteCodigoMunicipio}
              clientVehicles={clientVehicles}
              onSelectClientVehicle={handleSelectClientVehicle}
              veiculoMarca={veiculoMarca}
              setVeiculoMarca={setVeiculoMarca}
              veiculoModelo={veiculoModelo}
              setVeiculoModelo={setVeiculoModelo}
              veiculoMatricula={veiculoMatricula}
              setVeiculoMatricula={setVeiculoMatricula}
              veiculoAno={veiculoAno}
              setVeiculoAno={setVeiculoAno}
              veiculoCor={veiculoCor}
              setVeiculoCor={setVeiculoCor}
              veiculoTipoCombustivel={veiculoTipoCombustivel}
              setVeiculoTipoCombustivel={setVeiculoTipoCombustivel}
              kmEntrada={kmEntrada}
              setKmEntrada={setKmEntrada}
              kmSaida={kmSaida}
              setKmSaida={setKmSaida}
              dataEntrada={dataEntrada}
              setDataEntrada={setDataEntrada}
              dataSaida={dataSaida}
              setDataSaida={setDataSaida}
              mecanicoResponsavel={mecanicoResponsavel}
              setMecanicoResponsavel={setMecanicoResponsavel}
              registeredMechanics={registeredMechanics}
            />
          )}

          {activeTab === 'vistoria' && (
            <OrderInspectionTab
              combustivel={combustivel}
              setCombustivel={setCombustivel}
              temEstepe={temEstepe}
              setTemEstepe={setTemEstepe}
              temMacaco={temMacaco}
              setTemMacaco={setTemMacaco}
              temChaveRoda={temChaveRoda}
              setTemChaveRoda={setTemChaveRoda}
              temTriangulo={temTriangulo}
              setTemTriangulo={setTemTriangulo}
              temDocumento={temDocumento}
              setTemDocumento={setTemDocumento}
              temManual={temManual}
              setTemManual={setTemManual}
              avarias={avarias}
              setAvarias={setAvarias}
              pertences={pertences}
              setPertences={setPertences}
              danosVisuais={danosVisuais}
              setDanosVisuais={setDanosVisuais}
              buildCurrentOrder={buildCurrentOrder}
              onPrintBlankInspection={onPrintBlankInspection}
              onDownloadBlankInspectionPdf={onDownloadBlankInspectionPdf}
            />
          )}

          {activeTab === 'itens' && (
            <OrderItemsTab
              mecanicoResponsavel={mecanicoResponsavel}
              setMecanicoResponsavel={setMecanicoResponsavel}
              registeredMechanics={registeredMechanics}
              servicos={servicos}
              pecas={pecas}
              totalServicos={totals.totalServicos}
              totalPecas={totals.totalPecas}
              onAddService={addService}
              onUpdateService={updateService}
              onRemoveService={removeService}
              onAddPart={addPart}
              onUpdatePart={updatePart}
              onRemovePart={removePart}
              catalogServices={catalogServices}
              setCatalogServices={setCatalogServices}
              catalogParts={catalogParts}
              setCatalogParts={setCatalogParts}
            />
          )}

          {activeTab === 'pagamento' && (
            <OrderPaymentTab
              formaPagamento={formaPagamento}
              setFormaPagamento={setFormaPagamento}
              prazoPagamento={prazoPagamento}
              setPrazoPagamento={setPrazoPagamento}
              descontoValor={descontoValor}
              setDescontoValor={setDescontoValor}
              observacoes={observacoes}
              setObservacoes={setObservacoes}
              servicosCount={servicos.length}
              pecasCount={pecas.length}
              totals={totals}
            />
          )}

          {activeTab === 'resumo' && (
            <OrderSummaryTab
              tipoDoc={tipoDoc}
              numeroOS={numeroOS}
              clienteNome={clienteNome}
              clienteTelefone={clienteTelefone}
              veiculoMarca={veiculoMarca}
              veiculoModelo={veiculoModelo}
              veiculoMatricula={veiculoMatricula}
              mecanicoResponsavel={mecanicoResponsavel}
              servicos={servicos}
              pecas={pecas}
              totalGeral={totals.totalGeral}
              config={config}
              buildCurrentOrder={buildCurrentOrder}
              onSave={onSave}
              onSaveAndPrint={handleSaveAndPrint}
              onDownloadPdf={onDownloadPdf}
              onMissingPhone={() => {
                setActiveTab('dados');
                setFormError('Por favor, preencha o telefone do cliente na aba "1. Cliente & Veículo".');
              }}
            />
          )}

          {/* Modal Footer Actions */}
          <div className="flex flex-col sm:flex-row justify-between items-center gap-3 pt-4 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="w-full sm:w-auto px-4 py-2 rounded-lg border border-slate-300 text-slate-600 font-semibold text-xs hover:bg-slate-100 transition"
            >
              Cancelar
            </button>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              {onDownloadPdf && (
                <button
                  type="button"
                  onClick={() => {
                    if (!clienteNome.trim()) {
                      setActiveTab('dados');
                      setFormError('Por favor, informe o nome do cliente na aba "1. Cliente & Veículo".');
                      return;
                    }
                    setFormError(null);
                    const order = buildCurrentOrder();
                    onSave(order);
                    onDownloadPdf(order);
                  }}
                  className="w-auto border border-red-600 text-red-600 hover:bg-red-50 px-3.5 py-2 rounded-lg font-bold text-xs transition flex items-center justify-center gap-1.5"
                  title="Baixar arquivo PDF da OS"
                >
                  <Download className="w-4 h-4" />
                  <span className="hidden sm:inline">Baixar PDF</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleSaveAndPrint}
                className="w-1/2 sm:w-auto bg-slate-800 hover:bg-slate-900 text-white px-4 py-2 rounded-lg font-bold text-xs transition flex items-center justify-center gap-1.5"
              >
                <Printer className="w-4 h-4" />
                <span>Salvar e Imprimir</span>
              </button>

              <button
                type="submit"
                className="w-1/2 sm:w-auto bg-red-600 hover:bg-red-700 text-white px-5 py-2 rounded-lg font-bold text-xs transition shadow-md flex items-center justify-center gap-1.5 active:scale-95"
              >
                <Save className="w-4 h-4" />
                <span>Salvar Registro</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
