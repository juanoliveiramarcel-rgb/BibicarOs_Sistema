import { ServiceOrder, WorkshopConfig, NFeEmissao } from '../types';
import {
  calculateOrderTotalsCents,
  fromCents,
  toCents,
} from './financialCalculations';
import {
  isRepeatedDigitSequence,
  isValidCNPJ,
  onlyDigits,
  validateCpfOrCnpj,
} from './documentValidation';

export { onlyDigits };

export const NFE_XML_EXPORT_ENABLED = false;

// Código do Estado (IBGE) para UF
export const UF_IBGE_CODES: Record<string, string> = {
  RO: '11', AC: '12', AM: '13', RR: '14', PA: '15', AP: '16', TO: '17',
  MA: '21', PI: '22', CE: '23', RN: '24', PB: '25', PE: '26', AL: '27',
  SE: '28', BA: '29', MG: '31', ES: '32', RJ: '33', SP: '35', PR: '41',
  SC: '42', RS: '43', MS: '50', MT: '51', GO: '52', DF: '53',
};

export interface NFeValidationResult {
  valid: boolean;
  missingEmitente: string[];
  missingDestinatario: string[];
  missingOperacao: string[];
  errors: string[];
}

export interface NFeDraftTotals {
  totalPecasBruto: number;
  descontoPecas: number;
  totalNFeProdutos: number;
  totalServicosBruto: number;
  descontoServicos: number;
  totalServicosLiquido: number;
  descontoTotalOS: number;
  totalGeralOS: number;
  hasPecas: boolean;
  hasServicos: boolean;
  isMixedOperation: boolean;
  isServicesOnly: boolean;
}

function isNonZeroDigits(digits: string): boolean {
  return digits.length > 0 && !isRepeatedDigitSequence(digits);
}

/**
 * Calcula os totais da Ordem de Serviço em centavos inteiros separando peças, serviços,
 * descontos proporcionais e total geral para conferência interna.
 */
export function calculateNFeDraftTotals(order: {
  servicos?: { valor?: number }[];
  pecas?: { qtd?: number; preco?: number }[];
  pagamento?: { desconto?: number };
}): NFeDraftTotals {
  const pecas = order.pecas || [];
  const servicos = order.servicos || [];
  const totals = calculateOrderTotalsCents(order);

  const totalPecasCents = toCents(totals.totalPecas);
  const totalServicosCents = toCents(totals.totalServicos);
  const subtotalBrutoCents = totalPecasCents + totalServicosCents;
  const descontoAplicadoCents = Math.min(toCents(totals.desconto), subtotalBrutoCents);

  let descontoPecasCents = 0;
  let descontoServicosCents = 0;

  if (descontoAplicadoCents > 0 && subtotalBrutoCents > 0) {
    if (totalServicosCents === 0) {
      descontoPecasCents = Math.min(totalPecasCents, descontoAplicadoCents);
    } else if (totalPecasCents === 0) {
      descontoServicosCents = Math.min(totalServicosCents, descontoAplicadoCents);
    } else {
      descontoPecasCents = Math.min(
        totalPecasCents,
        Math.round((descontoAplicadoCents * totalPecasCents) / subtotalBrutoCents)
      );
      descontoServicosCents = Math.min(
        totalServicosCents,
        Math.max(0, descontoAplicadoCents - descontoPecasCents)
      );
      const restante = descontoAplicadoCents - descontoPecasCents - descontoServicosCents;
      if (restante > 0) {
        const extraPecas = Math.min(restante, totalPecasCents - descontoPecasCents);
        descontoPecasCents += extraPecas;
      }
    }
  }

  const totalNFeProdutosCents = Math.max(0, totalPecasCents - descontoPecasCents);
  const totalServicosLiquidoCents = Math.max(0, totalServicosCents - descontoServicosCents);
  const totalGeralOSCents = totalNFeProdutosCents + totalServicosLiquidoCents;

  const hasPecas = pecas.length > 0;
  const hasServicos = servicos.length > 0 && totalServicosCents > 0;

  return {
    totalPecasBruto: fromCents(totalPecasCents),
    descontoPecas: fromCents(descontoPecasCents),
    totalNFeProdutos: fromCents(totalNFeProdutosCents),
    totalServicosBruto: fromCents(totalServicosCents),
    descontoServicos: fromCents(descontoServicosCents),
    totalServicosLiquido: fromCents(totalServicosLiquidoCents),
    descontoTotalOS: fromCents(descontoAplicadoCents),
    totalGeralOS: fromCents(totalGeralOSCents),
    hasPecas,
    hasServicos,
    isMixedOperation: hasPecas && hasServicos,
    isServicesOnly: !hasPecas && hasServicos,
  };
}

/**
 * Retorna o código IBGE (2 dígitos) correspondente à UF informada.
 */
export function getUfIbgeCode(uf?: string): string | null {
  const normalized = (uf || '').trim().toUpperCase();
  return UF_IBGE_CODES[normalized] || null;
}

/**
 * Valida dados cadastrais da oficina e do cliente para conferência antes de eventual lançamento
 * em sistema emissor fiscal externo (sem assumir valores padrão fictícios).
 */
export function validateNFeFiscalData(
  order: ServiceOrder,
  config: WorkshopConfig
): NFeValidationResult {
  const missingEmitente: string[] = [];
  const missingDestinatario: string[] = [];
  const missingOperacao: string[] = [];

  // Oficina
  if (!(config.razaoSocial?.trim() || config.nome?.trim())) {
    missingEmitente.push('Nome ou Razão Social da oficina');
  }

  const emitCnpjDigits = onlyDigits(config.cnpj);
  if (!emitCnpjDigits) {
    missingEmitente.push('CNPJ da oficina não informado');
  } else if (emitCnpjDigits.length !== 14) {
    missingEmitente.push('CNPJ da oficina inválido (deve conter 14 dígitos)');
  } else if (isRepeatedDigitSequence(emitCnpjDigits)) {
    missingEmitente.push('CNPJ da oficina inválido (sequência de dígitos repetidos)');
  } else if (!isValidCNPJ(emitCnpjDigits)) {
    missingEmitente.push('CNPJ da oficina inválido (dígitos verificadores incorretos)');
  }

  if (!config.endereco?.trim()) {
    missingEmitente.push('Logradouro / Endereço da oficina');
  }
  if (!config.numero?.trim()) {
    missingEmitente.push('Número do endereço da oficina');
  }
  if (!config.bairro?.trim()) {
    missingEmitente.push('Bairro da oficina');
  }
  if (!config.cidade?.trim()) {
    missingEmitente.push('Município / Cidade da oficina');
  }

  const emitUf = (config.uf || '').trim().toUpperCase();
  const emitCUF = getUfIbgeCode(emitUf);
  if (!emitCUF) {
    missingEmitente.push('UF da oficina (ex: MG, RJ, PR, SP)');
  }

  const emitCep = onlyDigits(config.cep);
  if (emitCep.length !== 8 || !isNonZeroDigits(emitCep)) {
    missingEmitente.push('CEP da oficina (8 dígitos válidos)');
  }

  const emitCodMun = onlyDigits(config.codigoMunicipio);
  if (emitCodMun.length !== 7 || !isNonZeroDigits(emitCodMun)) {
    missingEmitente.push('Código IBGE do município da oficina (7 dígitos)');
  } else if (emitCUF && !emitCodMun.startsWith(emitCUF)) {
    missingEmitente.push(
      `Código IBGE do município da oficina (${emitCodMun}) incompatível com a UF ${emitUf} (esperado prefixo ${emitCUF})`
    );
  }

  // Cliente
  const cliente = order?.cliente;
  if (!cliente?.nome?.trim()) {
    missingDestinatario.push('Nome / Razão Social do cliente');
  }

  const destDocCheck = validateCpfOrCnpj(cliente?.documento);
  if (!destDocCheck.valid) {
    missingDestinatario.push(
      destDocCheck.reason === 'Documento não informado'
        ? 'CPF ou CNPJ do cliente não informado'
        : `${destDocCheck.reason} do cliente`
    );
  }

  if (!cliente?.endereco?.trim()) {
    missingDestinatario.push('Logradouro / Endereço do cliente');
  }
  if (!cliente?.numero?.trim()) {
    missingDestinatario.push('Número do endereço do cliente');
  }
  if (!cliente?.bairro?.trim()) {
    missingDestinatario.push('Bairro do cliente');
  }
  if (!cliente?.cidade?.trim()) {
    missingDestinatario.push('Município / Cidade do cliente');
  }

  const destUf = (cliente?.uf || '').trim().toUpperCase();
  const destCUF = getUfIbgeCode(destUf);
  if (!destCUF) {
    missingDestinatario.push('UF do cliente (2 letras válidas)');
  }

  const destCep = onlyDigits(cliente?.cep);
  if (destCep.length !== 8 || !isNonZeroDigits(destCep)) {
    missingDestinatario.push('CEP do cliente (8 dígitos válidos)');
  }

  const destCodMun = onlyDigits(cliente?.codigoMunicipio);
  if (destCodMun.length !== 7 || !isNonZeroDigits(destCodMun)) {
    missingDestinatario.push('Código IBGE do município do cliente (7 dígitos)');
  } else if (destCUF && !destCodMun.startsWith(destCUF)) {
    missingDestinatario.push(
      `Código IBGE do município do cliente (${destCodMun}) incompatível com a UF ${destUf} (esperado prefixo ${destCUF})`
    );
  }

  if (!order?.pecas || order.pecas.length === 0) {
    missingOperacao.push(
      'Esta Ordem de Serviço não possui peças cadastradas. O Bibicar OS não emite NF-e nem NFS-e; serviços devem ser emitidos em sistema próprio de NFS-e municipal.'
    );
  }

  const errors: string[] = [
    ...missingEmitente.map((msg) => `Oficina: ${msg}`),
    ...missingDestinatario.map((msg) => `Cliente: ${msg}`),
    ...missingOperacao.map((msg) => `Operação: ${msg}`),
  ];

  return {
    valid: errors.length === 0,
    missingEmitente,
    missingDestinatario,
    missingOperacao,
    errors,
  };
}

/**
 * Calcula o Dígito Verificador (Módulo 11) para sequência numérica de 43 dígitos.
 */
export function calculateModulo11(chave43: string): number {
  let soma = 0;
  let peso = 2;

  for (let i = chave43.length - 1; i >= 0; i--) {
    const digito = parseInt(chave43.charAt(i), 10);
    soma += digito * peso;
    peso = peso >= 9 ? 2 : peso + 1;
  }

  const resto = soma % 11;
  const dv = 11 - resto;
  return dv === 0 || dv === 1 || dv >= 10 ? 0 : dv;
}

/**
 * Gera chave numérica de referência interna (44 dígitos) validando rigorosamente os limites
 * da série (0 a 999, máximo 3 dígitos) e do número (1 a 999.999.999, máximo 9 dígitos),
 * rejeitando valores fora do limite sem truncamento silencioso.
 * Obs.: Recurso mantido apenas para utilidade interna; não possui validade fiscal.
 */
export function generateChaveAcesso(
  uf: string,
  dataEmissao: Date,
  cnpjEmitente: string,
  serie: string,
  numeroNF: number
): string {
  const cUF = getUfIbgeCode(uf);
  if (!cUF) {
    throw new Error(
      `UF da oficina inválida ou ausente ('${uf || ''}'). Configure uma UF brasileira válida nas Configurações da Oficina.`
    );
  }

  if (!(dataEmissao instanceof Date) || Number.isNaN(dataEmissao.getTime())) {
    throw new Error('Data de emissão inválida para geração da chave de referência.');
  }

  const cnpjClean = onlyDigits(cnpjEmitente);
  if (!isValidCNPJ(cnpjClean)) {
    throw new Error(
      'CNPJ da oficina inválido ou ausente (14 dígitos com verificadores válidos) para gerar a chave de referência.'
    );
  }

  const serieTrimmed = (serie || '').trim();
  if (!/^\d{1,3}$/.test(serieTrimmed)) {
    throw new Error(
      'Série inválida: informe apenas dígitos numéricos entre 0 e 999 (máximo 3 dígitos, sem truncamento).'
    );
  }
  const serieNum = parseInt(serieTrimmed, 10);
  if (!Number.isInteger(serieNum) || serieNum < 0 || serieNum > 999) {
    throw new Error('Série fora do limite permitido (0 a 999).');
  }

  if (!Number.isInteger(numeroNF) || numeroNF < 1 || numeroNF > 999999999) {
    throw new Error(
      'Número fora do limite permitido: informe um inteiro entre 1 e 999.999.999 (máximo 9 dígitos).'
    );
  }

  const ano = dataEmissao.getFullYear().toString().slice(-2);
  const mes = (dataEmissao.getMonth() + 1).toString().padStart(2, '0');
  const aamm = `${ano}${mes}`;
  const mod = '55';
  const serieClean = serieNum.toString().padStart(3, '0');
  const nNF = numeroNF.toString().padStart(9, '0');
  const tpEmis = '1';

  const cNF = Math.floor(10000000 + Math.random() * 90000000).toString();

  const chave43 = `${cUF}${aamm}${cnpjClean}${mod}${serieClean}${nNF}${tpEmis}${cNF}`;
  const cDV = calculateModulo11(chave43);

  return `${chave43}${cDV}`;
}

/**
 * Formata uma chave numérica de 44 dígitos em blocos de 4 para leitura.
 */
export function formatChaveAcesso(chave: string): string {
  const clean = onlyDigits(chave);
  if (clean.length !== 44) return chave;
  return clean.replace(/(\d{4})/g, '$1 ').trim();
}

/**
 * DESATIVADO: O Bibicar OS não gera XML fiscal nem emite NF-e/NFS-e.
 * Mantido apenas como função explicitamente desativada para evitar uso indevido.
 */
export function generateNFeXML(
  _order: ServiceOrder,
  _config: WorkshopConfig,
  _chaveAcesso: string,
  _numeroNFe: string,
  _serieNFe: string,
  _naturezaOperacao?: string
): never {
  throw new Error(
    'A geração de XML de NF-e foi desativada no Bibicar OS. O aplicativo não emite NF-e nem NFS-e; utilize um sistema emissor fiscal apropriado.'
  );
}

/**
 * Retorna o rótulo seguro para registros históricos salvos em versões anteriores.
 */
export function getNFeDisplayStatusLabel(status?: NFeEmissao['status']): string {
  if (status === 'CANCELADA') return 'Registro Histórico Cancelado (Sem Validade Fiscal)';
  return 'Registro Histórico Local (Sem Validade Fiscal)';
}

/**
 * DESATIVADO: A exportação de arquivo XML de NF-e foi desativada no Bibicar OS.
 */
export function downloadNFeXml(_xmlContent: string, _chaveAcesso: string, _numeroNFe: string): never {
  throw new Error(
    'A exportação de XML de NF-e está desativada no Bibicar OS. O aplicativo não gera documentos fiscais válidos.'
  );
}
