import React from 'react';
import { User, Car, Wrench, Search, Loader2 } from 'lucide-react';
import { ServiceOrder } from '../../types';
import { MechanicProfile } from '../../utils/mechanicsStorage';
import {
  maskDocument,
  maskPhone,
  maskLicensePlate,
  maskYearModel,
} from '../../utils/formatters';
import { onlyDigits, validateCpfOrCnpj } from '../../utils/documentValidation';

interface ClientVehicleOption {
  marca: string;
  modelo: string;
  matricula: string;
  ano?: string;
  cor?: string;
}

interface OrderCustomerVehicleTabProps {
  searchClientQuery: string;
  setSearchClientQuery: (val: string) => void;
  clientSearchResults: ServiceOrder[];
  showClientResults: boolean;
  onSelectClient: (os: ServiceOrder) => void;

  clienteNome: string;
  setClienteNome: (val: string) => void;
  clienteDocumento: string;
  setClienteDocumento: (val: string) => void;
  clienteTelefone: string;
  setClienteTelefone: (val: string) => void;
  clienteEmail: string;
  setClienteEmail: (val: string) => void;
  clienteDataNascimento: string;
  setClienteDataNascimento: (val: string) => void;
  clienteCep: string;
  onCepChange: (val: string) => void;
  isSearchingCep: boolean;
  clienteEndereco: string;
  setClienteEndereco: (val: string) => void;
  clienteNumero: string;
  setClienteNumero: (val: string) => void;
  clienteComplemento: string;
  setClienteComplemento: (val: string) => void;
  clienteBairro: string;
  setClienteBairro: (val: string) => void;
  clienteCidade: string;
  setClienteCidade: (val: string) => void;
  clienteUf: string;
  setClienteUf: (val: string) => void;
  clienteCodigoMunicipio: string;
  setClienteCodigoMunicipio: (val: string) => void;

  clientVehicles: ClientVehicleOption[];
  onSelectClientVehicle: (idxStr: string) => void;
  veiculoMarca: string;
  setVeiculoMarca: (val: string) => void;
  veiculoModelo: string;
  setVeiculoModelo: (val: string) => void;
  veiculoMatricula: string;
  setVeiculoMatricula: (val: string) => void;
  veiculoAno: string;
  setVeiculoAno: (val: string) => void;
  veiculoCor: string;
  setVeiculoCor: (val: string) => void;
  veiculoTipoCombustivel: string;
  setVeiculoTipoCombustivel: (val: string) => void;
  kmEntrada: string;
  setKmEntrada: (val: string) => void;
  kmSaida: string;
  setKmSaida: (val: string) => void;
  dataEntrada: string;
  setDataEntrada: (val: string) => void;
  dataSaida: string;
  setDataSaida: (val: string) => void;

  mecanicoResponsavel: string;
  setMecanicoResponsavel: (val: string) => void;
  registeredMechanics: MechanicProfile[];
}

export const OrderCustomerVehicleTab: React.FC<OrderCustomerVehicleTabProps> = ({
  searchClientQuery,
  setSearchClientQuery,
  clientSearchResults,
  showClientResults,
  onSelectClient,
  clienteNome,
  setClienteNome,
  clienteDocumento,
  setClienteDocumento,
  clienteTelefone,
  setClienteTelefone,
  clienteEmail,
  setClienteEmail,
  clienteDataNascimento,
  setClienteDataNascimento,
  clienteCep,
  onCepChange,
  isSearchingCep,
  clienteEndereco,
  setClienteEndereco,
  clienteNumero,
  setClienteNumero,
  clienteComplemento,
  setClienteComplemento,
  clienteBairro,
  setClienteBairro,
  clienteCidade,
  setClienteCidade,
  clienteUf,
  setClienteUf,
  clienteCodigoMunicipio,
  setClienteCodigoMunicipio,
  clientVehicles,
  onSelectClientVehicle,
  veiculoMarca,
  setVeiculoMarca,
  veiculoModelo,
  setVeiculoModelo,
  veiculoMatricula,
  setVeiculoMatricula,
  veiculoAno,
  setVeiculoAno,
  veiculoCor,
  setVeiculoCor,
  veiculoTipoCombustivel,
  setVeiculoTipoCombustivel,
  kmEntrada,
  setKmEntrada,
  kmSaida,
  setKmSaida,
  dataEntrada,
  setDataEntrada,
  dataSaida,
  setDataSaida,
  mecanicoResponsavel,
  setMecanicoResponsavel,
  registeredMechanics,
}) => {
  return (
    <div className="space-y-5 animate-in fade-in duration-150">
      {/* Quick Autocomplete Box */}
      <div className="bg-red-50/70 border border-red-200/90 p-3.5 rounded-xl relative">
        <label className="block text-xs font-bold text-red-950 uppercase tracking-wide mb-1 flex items-center gap-1.5">
          <Search className="w-3.5 h-3.5 text-red-600" />
          <span>Localizar Cliente Cadastrado ou Placa Anterior</span>
        </label>
        <input
          type="text"
          value={searchClientQuery}
          onChange={(e) => setSearchClientQuery(e.target.value)}
          placeholder="Digite nome, CPF/CNPJ, telefone ou placa..."
          className="w-full bg-white border border-red-200 rounded-lg px-3 py-1.5 text-xs text-slate-800 placeholder-slate-400 focus:ring-2 focus:ring-red-500/20 focus:border-red-500 focus:outline-none"
        />

        {/* Autocomplete Dropdown */}
        {showClientResults && (
          <div className="absolute left-3.5 right-3.5 top-full mt-1 bg-white border border-slate-200 rounded-xl shadow-xl max-h-56 overflow-y-auto z-30 divide-y divide-slate-100">
            {clientSearchResults.map((os) => (
              <div
                key={os.id}
                onClick={() => onSelectClient(os)}
                className="p-2.5 hover:bg-red-50 cursor-pointer flex justify-between items-center text-xs transition"
              >
                <div>
                  <p className="font-bold text-slate-900">{os.cliente?.nome}</p>
                  <p className="text-slate-500 text-[11px]">
                    {os.cliente?.documento || 'Sem CPF'} · Tel: {os.cliente?.telefone || 'Sem tel'}
                  </p>
                </div>
                <div className="text-right">
                  <span className="font-mono font-bold text-[11px] px-2 py-0.5 rounded bg-slate-100 text-slate-800 border border-slate-200">
                    {os.veiculo?.marca} {os.veiculo?.modelo}{' '}
                    {os.veiculo?.matricula ? `· ${os.veiculo.matricula}` : ''}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 2-Column Grid: Cliente & Veículo */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* DADOS DO CLIENTE */}
        <div className="bg-slate-50/70 border border-slate-200 p-4 rounded-xl space-y-3">
          <h3 className="font-bold text-slate-800 text-xs uppercase tracking-wider flex items-center gap-1.5 border-b border-slate-200 pb-2">
            <User className="w-4 h-4 text-red-600" />
            <span>Dados do Cliente</span>
          </h3>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Nome Completo / Razão Social *
            </label>
            <input
              type="text"
              value={clienteNome}
              onChange={(e) => setClienteNome(e.target.value)}
              required
              placeholder="Ex: Carlos Eduardo Silva"
              className="w-full bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-xs text-slate-800 focus:ring-2 focus:ring-red-500/20 focus:border-red-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                CPF / CNPJ
              </label>
              <input
                type="text"
                value={clienteDocumento}
                onChange={(e) => setClienteDocumento(maskDocument(e.target.value))}
                placeholder="000.000.000-00"
                className="w-full bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-xs font-mono text-slate-800 focus:ring-2 focus:ring-red-500/20 focus:border-red-500 focus:outline-none"
              />
              {onlyDigits(clienteDocumento).length >= 11 &&
                (() => {
                  const check = validateCpfOrCnpj(clienteDocumento);
                  if (check.valid) return null;
                  return (
                    <span className="mt-0.5 block text-[10px] text-rose-600 font-semibold">
                      {check.reason}
                    </span>
                  );
                })()}
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Telefone / WhatsApp
              </label>
              <input
                type="text"
                value={clienteTelefone}
                onChange={(e) => setClienteTelefone(maskPhone(e.target.value))}
                placeholder="(11) 99999-9999"
                className="w-full bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-xs font-mono text-slate-800 focus:ring-2 focus:ring-red-500/20 focus:border-red-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                E-mail
              </label>
              <input
                type="email"
                value={clienteEmail}
                onChange={(e) => setClienteEmail(e.target.value)}
                placeholder="cliente@email.com"
                className="w-full bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-xs text-slate-800 focus:ring-2 focus:ring-red-500/20 focus:border-red-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1 flex items-center justify-between">
                <span>Data Nascimento</span>
                <span className="text-[10px] text-pink-600 font-bold">🎂 CRM</span>
              </label>
              <input
                type="date"
                value={clienteDataNascimento}
                onChange={(e) => setClienteDataNascimento(e.target.value)}
                className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-800 focus:ring-2 focus:ring-red-500/20 focus:border-red-500 focus:outline-none"
              />
            </div>
          </div>

          {/* CEP & Endereço com Busca Automática ViaCEP */}
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1 flex items-center justify-between">
                <span>CEP</span>
                {isSearchingCep && <Loader2 className="w-3 h-3 text-red-600 animate-spin" />}
              </label>
              <input
                type="text"
                value={clienteCep}
                onChange={(e) => onCepChange(e.target.value)}
                placeholder="00000-000"
                maxLength={9}
                className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-mono text-slate-800 focus:ring-2 focus:ring-red-500/20 focus:border-red-500 focus:outline-none"
              />
            </div>

            <div className="col-span-2">
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Logradouro / Rua
              </label>
              <input
                type="text"
                value={clienteEndereco}
                onChange={(e) => setClienteEndereco(e.target.value)}
                placeholder="Ex: Av. Cupecê, Rua das Flores..."
                className="w-full bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-xs text-slate-800 focus:ring-2 focus:ring-red-500/20 focus:border-red-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Número
              </label>
              <input
                type="text"
                value={clienteNumero}
                onChange={(e) => setClienteNumero(e.target.value)}
                placeholder="Ex: 120"
                className="w-full bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-xs text-slate-800 focus:ring-2 focus:ring-red-500/20 focus:border-red-500 focus:outline-none"
              />
            </div>

            <div className="col-span-2">
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Complemento
              </label>
              <input
                type="text"
                value={clienteComplemento}
                onChange={(e) => setClienteComplemento(e.target.value)}
                placeholder="Ex: Bloco B, Apto 42, Galpão 3"
                className="w-full bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-xs text-slate-800 focus:ring-2 focus:ring-red-500/20 focus:border-red-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Bairro
              </label>
              <input
                type="text"
                value={clienteBairro}
                onChange={(e) => setClienteBairro(e.target.value)}
                placeholder="Bairro"
                className="w-full bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-xs text-slate-800 focus:ring-2 focus:ring-red-500/20 focus:border-red-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Cidade / UF / Cód. IBGE
              </label>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={clienteCidade}
                  onChange={(e) => setClienteCidade(e.target.value)}
                  placeholder="Cidade"
                  className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-800 focus:ring-2 focus:ring-red-500/20 focus:border-red-500 focus:outline-none"
                />
                <input
                  type="text"
                  value={clienteUf}
                  onChange={(e) => setClienteUf(e.target.value.toUpperCase())}
                  placeholder="UF"
                  maxLength={2}
                  className="w-11 bg-white border border-slate-300 rounded-lg px-1.5 py-1.5 text-xs text-center uppercase font-bold text-slate-800 focus:ring-2 focus:ring-red-500/20 focus:border-red-500 focus:outline-none"
                />
                <input
                  type="text"
                  value={clienteCodigoMunicipio}
                  onChange={(e) =>
                    setClienteCodigoMunicipio(e.target.value.replace(/\D/g, '').slice(0, 7))
                  }
                  placeholder="IBGE"
                  title="Código IBGE do Município (7 dígitos)"
                  maxLength={7}
                  className="w-20 bg-white border border-slate-300 rounded-lg px-2 py-1.5 text-xs font-mono text-slate-800 focus:ring-2 focus:ring-red-500/20 focus:border-red-500 focus:outline-none"
                />
              </div>
            </div>
          </div>
        </div>

        {/* DADOS DO VEÍCULO */}
        <div className="bg-slate-50/70 border border-slate-200 p-4 rounded-xl space-y-3">
          <div className="flex justify-between items-center border-b border-slate-200 pb-2">
            <h3 className="font-bold text-slate-800 text-xs uppercase tracking-wider flex items-center gap-1.5">
              <Car className="w-4 h-4 text-red-600" />
              <span>Dados do Veículo</span>
            </h3>

            {clientVehicles.length > 0 && (
              <select
                onChange={(e) => onSelectClientVehicle(e.target.value)}
                className="text-[11px] border border-red-300 bg-red-50 rounded px-2 py-0.5 font-semibold text-red-800 focus:outline-none"
              >
                <option value="">Veículos deste cliente ({clientVehicles.length})</option>
                {clientVehicles.map((v, i) => (
                  <option key={i} value={i}>
                    {v.marca} {v.modelo} {v.matricula ? `· ${v.matricula}` : ''}
                  </option>
                ))}
                <option value="novo">+ Cadastrar Novo Carro</option>
              </select>
            )}
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Marca
              </label>
              <input
                type="text"
                value={veiculoMarca}
                onChange={(e) => setVeiculoMarca(e.target.value.toUpperCase())}
                placeholder="Ex: CHEVROLET"
                className="w-full bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-xs text-slate-800 focus:ring-2 focus:ring-red-500/20 focus:border-red-500 focus:outline-none uppercase"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Modelo
              </label>
              <input
                type="text"
                value={veiculoModelo}
                onChange={(e) => setVeiculoModelo(e.target.value)}
                placeholder="Ex: Onix 1.0 Turbo"
                className="w-full bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-xs text-slate-800 focus:ring-2 focus:ring-red-500/20 focus:border-red-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Placa (Matrícula)
              </label>
              <input
                type="text"
                value={veiculoMatricula}
                onChange={(e) => setVeiculoMatricula(maskLicensePlate(e.target.value))}
                placeholder="ABC1D23"
                className="w-full bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-xs font-mono font-bold text-slate-800 focus:ring-2 focus:ring-red-500/20 focus:border-red-500 focus:outline-none uppercase"
              />
            </div>
          </div>

          {/* Ano com Auto-Barra "/", Cor e Combustível */}
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Ano / Modelo
              </label>
              <input
                type="text"
                value={veiculoAno}
                onChange={(e) => setVeiculoAno(maskYearModel(e.target.value))}
                placeholder="2021/2022"
                maxLength={9}
                className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-800 font-mono focus:ring-2 focus:ring-red-500/20 focus:border-red-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Cor
              </label>
              <input
                type="text"
                value={veiculoCor}
                onChange={(e) => setVeiculoCor(e.target.value)}
                placeholder="Preto"
                className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-800 focus:ring-2 focus:ring-red-500/20 focus:border-red-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Combustível
              </label>
              <select
                value={veiculoTipoCombustivel}
                onChange={(e) => setVeiculoTipoCombustivel(e.target.value)}
                className="w-full bg-white border border-slate-300 rounded-lg px-2 py-1.5 text-xs font-medium text-slate-800 focus:ring-2 focus:ring-red-500/20 focus:border-red-500 focus:outline-none"
              >
                <option value="Flex">Flex (Gas/Eta)</option>
                <option value="Gasolina">Gasolina</option>
                <option value="Etanol">Etanol</option>
                <option value="Diesel">Diesel</option>
                <option value="GNV">GNV</option>
                <option value="Híbrido">Híbrido</option>
                <option value="Elétrico">Elétrico</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Km Entrada
              </label>
              <input
                type="number"
                min="0"
                value={kmEntrada}
                onChange={(e) => setKmEntrada(e.target.value)}
                placeholder="45200"
                className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-mono text-slate-800 focus:ring-2 focus:ring-red-500/20 focus:border-red-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Km Saída
              </label>
              <input
                type="number"
                min="0"
                value={kmSaida}
                onChange={(e) => setKmSaida(e.target.value)}
                placeholder="45208"
                className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-mono text-slate-800 focus:ring-2 focus:ring-red-500/20 focus:border-red-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Data Entrada
              </label>
              <input
                type="date"
                value={dataEntrada}
                onChange={(e) => setDataEntrada(e.target.value)}
                className="w-full bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-xs text-slate-800 focus:ring-2 focus:ring-red-500/20 focus:border-red-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Data Previsão Saída
              </label>
              <input
                type="date"
                value={dataSaida}
                onChange={(e) => setDataSaida(e.target.value)}
                className="w-full bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-xs text-slate-800 focus:ring-2 focus:ring-red-500/20 focus:border-red-500 focus:outline-none"
              />
            </div>
          </div>

          {/* Mecânico Responsável Único pelo Atendimento */}
          <div className="bg-red-50/60 border border-red-200/80 p-2.5 rounded-lg mt-2">
            <div className="flex justify-between items-center mb-1">
              <label className="text-[11px] font-bold text-red-950 uppercase tracking-wider flex items-center gap-1.5">
                <Wrench className="w-3.5 h-3.5 text-red-600" />
                <span>Mecânico Responsável pelo Veículo</span>
              </label>
              <span className="text-[10px] text-slate-500 font-medium">
                (Cadastrado na aba Comissões)
              </span>
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={mecanicoResponsavel}
                onChange={(e) => setMecanicoResponsavel(e.target.value)}
                placeholder="Nome do mecânico responsável"
                className="w-full bg-white border border-red-300 rounded-lg px-3 py-1.5 text-xs font-bold text-slate-900 focus:ring-2 focus:ring-red-500/20 focus:border-red-500 focus:outline-none"
              />
              <div className="flex flex-wrap gap-1 shrink-0">
                {registeredMechanics
                  .filter((m) => m.ativo)
                  .map((mec) => (
                    <button
                      key={mec.id}
                      type="button"
                      onClick={() => setMecanicoResponsavel(mec.nome)}
                      className={`px-2.5 py-1 text-[11px] font-bold rounded-lg border transition ${
                        mecanicoResponsavel.toLowerCase() === mec.nome.toLowerCase()
                          ? 'bg-red-600 text-white border-red-600 shadow-xs'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                      }`}
                    >
                      {mec.nome}
                    </button>
                  ))}
              </div>
            </div>
            <p className="text-[10px] text-slate-500 mt-1">
              Este profissional será o responsável por todos os serviços e comissões desta OS.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
