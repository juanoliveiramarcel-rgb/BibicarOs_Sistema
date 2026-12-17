import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateModulo11,
  calculateNFeDraftTotals,
  downloadNFeXml,
  generateChaveAcesso,
  generateNFeXML,
  getNFeDisplayStatusLabel,
  NFE_XML_EXPORT_ENABLED,
  validateNFeFiscalData,
} from '../src/utils/nfeGenerator';
import { validateAndParseBackup } from '../src/utils/backupValidator';
import { generateId } from '../src/utils/id';
import type { ServiceOrder, WorkshopConfig } from '../src/types';

function createValidOrder(): ServiceOrder {
  return {
    id: 'os-1',
    numeroOS: '00042',
    tipoDoc: 'ORDEM DE SERVIÇO',
    statusOS: 'CONCLUÍDO',
    cliente: {
      nome: 'João da Silva',
      documento: '123.456.789-09',
      telefone: '(21) 99999-9999',
      email: 'joao@email.com',
      endereco: 'Rua Icaraí',
      numero: '250',
      bairro: 'Icaraí',
      cidade: 'Niterói',
      uf: 'RJ',
      codigoMunicipio: '3303302',
      cep: '24230-001',
    },
    veiculo: {
      marca: 'FIAT',
      modelo: 'Uno',
      matricula: 'ABC1D23',
      ano: '2020/2020',
      cor: 'Prata',
      kmEntrada: '50000',
      kmSaida: '50005',
      dataEntrada: '2025-05-10',
      dataSaida: '2025-05-11',
    },
    checklist: {
      nivelCombustivel: '1/2',
      temEstepe: true,
      temMacaco: true,
      temChaveRoda: true,
      temTriangulo: true,
      temManual: true,
      temDocumento: true,
      avariasIdentificadas: '',
      pertencesDeixados: '',
    },
    servicos: [{ id: 's-1', descricao: 'Troca de Óleo', valor: 120 }],
    pecas: [{ id: 'p-1', descricao: 'Filtro de Óleo', unidade: 'UN', qtd: 1, preco: 45 }],
    pagamento: { forma: 'PIX', prazo: 'À VISTA', desconto: 0, observacoes: '' },
    createdAt: '2025-05-10T10:00:00Z',
    updatedAt: '2025-05-10T10:00:00Z',
  };
}

function createValidConfig(): WorkshopConfig {
  return {
    nome: 'Oficina Mineira',
    razaoSocial: 'Oficina Mineira LTDA',
    cnpj: '12.345.678/0001-95',
    inscricaoEstadual: '123456789',
    endereco: 'Av. Afonso Pena',
    numero: '1500',
    bairro: 'Funcionários',
    cidade: 'Belo Horizonte',
    uf: 'MG',
    cep: '30130-004',
    codigoMunicipio: '3106200',
    telefone: '(31) 3333-4444',
    whatsapp: '(31) 99999-9999',
    email: 'contato@oficinamineira.com.br',
    termoGarantia: 'Garantia de 90 dias.',
    prazoValidadeOrcamentoDias: 10,
    prazoGarantiaDias: 90,
    ambienteSefaz: 'HOMOLOGACAO',
    serieNFe: '1',
    proximoNumeroNFe: 42,
    regimeTributario: 'SIMPLES_NACIONAL',
    aliquotaIbptPadrao: 13.45,
  };
}

describe('módulo de conferência NF-e desativado e gerador de IDs', () => {
  it('confirma que a geração e a exportação de XML de NF-e estão desativadas', () => {
    const order = createValidOrder();
    const config = createValidConfig();
    const chave = generateChaveAcesso(config.uf!, new Date('2025-05-10T12:00:00Z'), config.cnpj, '1', 42);

    assert.equal(NFE_XML_EXPORT_ENABLED, false);
    assert.throws(
      () => generateNFeXML(order, config, chave, '42', '1'),
      /geração de XML de NF-e foi desativada/i
    );
    assert.throws(
      () => downloadNFeXml('<NFe></NFe>', chave, '42'),
      /exportação de XML de NF-e está desativada/i
    );
  });

  it('calcula resumo financeiro coerente com peças, serviços, descontos e total geral', () => {
    const order = createValidOrder();
    order.pecas = [
      { id: 'p-1', descricao: 'Filtro de Óleo', unidade: 'UN', qtd: 1, preco: 60 },
      { id: 'p-2', descricao: 'Óleo 5W30', unidade: 'LT', qtd: 4, preco: 10 },
    ];
    order.servicos = [{ id: 's-1', descricao: 'Mão de obra troca', valor: 200 }];
    order.pagamento.desconto = 30;

    const totals = calculateNFeDraftTotals(order);
    assert.equal(totals.totalPecasBruto, 100);
    assert.equal(totals.descontoPecas, 10);
    assert.equal(totals.totalNFeProdutos, 90);
    assert.equal(totals.totalServicosBruto, 200);
    assert.equal(totals.descontoServicos, 20);
    assert.equal(totals.totalServicosLiquido, 180);
    assert.equal(totals.descontoTotalOS, 30);
    assert.equal(totals.totalGeralOS, 270);
    assert.equal(totals.isMixedOperation, true);

    // Soma das parcelas líquidas deve fechar exatamente com totalGeralOS
    assert.equal(totals.totalNFeProdutos + totals.totalServicosLiquido, totals.totalGeralOS);
  });

  it('valida estritamente limites de série (0..999) e número (1..999999999) sem truncar silenciosamente', () => {
    const data = new Date('2025-05-10T12:00:00Z');
    const cnpj = '12.345.678/0001-95';

    // Limites válidos
    const chaveMin = generateChaveAcesso('MG', data, cnpj, '0', 1);
    assert.equal(chaveMin.length, 44);
    assert.equal(chaveMin.slice(22, 25), '000');
    assert.equal(chaveMin.slice(25, 34), '000000001');
    assert.equal(Number(chaveMin.slice(43)), calculateModulo11(chaveMin.slice(0, 43)));

    const chaveMax = generateChaveAcesso('MG', data, cnpj, '999', 999999999);
    assert.equal(chaveMax.length, 44);
    assert.equal(chaveMax.slice(22, 25), '999');
    assert.equal(chaveMax.slice(25, 34), '999999999');
    assert.equal(Number(chaveMax.slice(43)), calculateModulo11(chaveMax.slice(0, 43)));

    // Valores inválidos ou fora do tamanho permitido devem ser rejeitados (nunca truncados!)
    assert.throws(() => generateChaveAcesso('MG', data, cnpj, '', 1), /Série inválida/i);
    assert.throws(() => generateChaveAcesso('MG', data, cnpj, 'A1', 1), /Série inválida/i);
    assert.throws(() => generateChaveAcesso('MG', data, cnpj, '-1', 1), /Série inválida/i);
    assert.throws(() => generateChaveAcesso('MG', data, cnpj, '1000', 1), /Série inválida/i);
    assert.throws(() => generateChaveAcesso('MG', data, cnpj, '0001', 1), /Série inválida/i);

    assert.throws(() => generateChaveAcesso('MG', data, cnpj, '1', 0), /Número fora do limite/i);
    assert.throws(() => generateChaveAcesso('MG', data, cnpj, '1', -5), /Número fora do limite/i);
    assert.throws(() => generateChaveAcesso('MG', data, cnpj, '1', 1.5), /Número fora do limite/i);
    assert.throws(() => generateChaveAcesso('MG', data, cnpj, '1', 1000000000), /Número fora do limite/i);

    // Também rejeita UF e CNPJ inválidos
    assert.throws(() => generateChaveAcesso('', data, cnpj, '1', 42), /UF da oficina/i);
    assert.throws(() => generateChaveAcesso('MG', data, '12.345.678/0001-00', '1', 42), /CNPJ da oficina/i);
  });

  it('preserva registros históricos antigos em backups e nunca os rotula como válidos/autorizados', () => {
    const order = createValidOrder();
    order.nfeEmitida = true;
    order.nfeDados = {
      numeroNFe: '000042',
      serie: '1',
      chaveAcesso: '31250512345678000195550010000000421123456789',
      dataEmissao: '2025-05-10T10:00:00Z',
      naturezaOperacao: 'Venda de mercadorias',
      status: 'AUTORIZADA',
      protocoloAutorizacao: '135250000000001',
      valorTotalServicos: 120,
      valorTotalPecas: 45,
      valorTotalNota: 45,
      tributosAproximados: 6.05,
      xmlContent: '<NFe><infNFe versao="4.00"/></NFe>',
    };

    const backupPayload = JSON.stringify({
      version: '1.0',
      exportedAt: '2025-05-10T12:00:00Z',
      data: {
        bibicar_os_data: [order],
      },
    });

    const parsed = validateAndParseBackup(backupPayload);
    assert.equal(parsed.valid, true);
    assert.ok(parsed.modules.bibicar_os_data);
    const restoredOrders = JSON.parse(parsed.modules.bibicar_os_data) as ServiceOrder[];
    assert.equal(restoredOrders.length, 1);
    assert.equal(restoredOrders[0].nfeEmitida, true);
    assert.equal(restoredOrders[0].nfeDados?.numeroNFe, '000042');
    assert.equal(restoredOrders[0].nfeDados?.xmlContent, '<NFe><infNFe versao="4.00"/></NFe>');

    assert.equal(getNFeDisplayStatusLabel('AUTORIZADA'), 'Registro Histórico Local (Sem Validade Fiscal)');
    assert.equal(getNFeDisplayStatusLabel('EMITIDA'), 'Registro Histórico Local (Sem Validade Fiscal)');
    assert.equal(getNFeDisplayStatusLabel('RASCUNHO'), 'Registro Histórico Local (Sem Validade Fiscal)');
    assert.equal(getNFeDisplayStatusLabel('CANCELADA'), 'Registro Histórico Cancelado (Sem Validade Fiscal)');
  });

  it('valida dados cadastrais reais da oficina e do cliente sem inventar valores padrão', () => {
    const order = createValidOrder();
    const config = createValidConfig();

    const ok = validateNFeFiscalData(order, config);
    assert.equal(ok.valid, true);

    order.cliente.cep = '';
    order.cliente.codigoMunicipio = '';
    order.cliente.documento = '111.111.111-11';
    config.cnpj = '12.345.678/0001-00';
    config.uf = 'PR';
    config.codigoMunicipio = '3106200';

    const validation = validateNFeFiscalData(order, config);
    assert.equal(validation.valid, false);
    assert.ok(validation.missingEmitente.some((m) => m.includes('incompatível com a UF PR')));
    assert.ok(validation.missingEmitente.some((m) => m.includes('dígitos verificadores incorretos')));
    assert.ok(validation.missingDestinatario.some((m) => m.includes('CEP do cliente')));
    assert.ok(validation.missingDestinatario.some((m) => m.includes('Código IBGE')));
    assert.ok(validation.missingDestinatario.some((m) => m.includes('sequência de dígitos repetidos')));
  });

  it('gera IDs únicos baseados em UUID sem colisões em lote', () => {
    const ids = new Set<string>();
    for (let i = 0; i < 1000; i++) {
      const id = generateId('os');
      assert.ok(id.startsWith('os-'));
      assert.equal(ids.has(id), false);
      ids.add(id);
    }
    assert.equal(ids.size, 1000);
  });
});
