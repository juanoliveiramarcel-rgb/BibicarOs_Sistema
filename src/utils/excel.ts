import ExcelJS from 'exceljs';
import { checkRowLimit, inspectSpreadsheetBuffer } from './spreadsheetGuard';
import { PartItem, ServiceItem, ServiceOrder } from '../types';
import { fromCents, sanitizeNonNegative, toCents } from './financialCalculations';
import { calculateOrderTotals, formatDate } from './formatters';
import { generateId } from './id';

export async function exportOrdersToExcel(
  orders: ServiceOrder[],
  filename = 'ordens_servico_bibicar.xlsx'
): Promise<void> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Bibicar OS';
  workbook.created = new Date();

  const worksheet = workbook.addWorksheet('Ordens de Serviço');

  const columns = [
    { header: 'Nº OS', key: 'numeroOS', width: 12 },
    { header: 'Tipo Documento', key: 'tipoDoc', width: 20 },
    { header: 'Status', key: 'statusOS', width: 18 },
    { header: 'Cliente', key: 'clienteNome', width: 28 },
    { header: 'Telefone', key: 'clienteTelefone', width: 18 },
    { header: 'CPF/CNPJ', key: 'clienteDoc', width: 20 },
    { header: 'E-mail', key: 'clienteEmail', width: 24 },
    { header: 'Endereço', key: 'clienteEndereco', width: 32 },
    { header: 'Marca', key: 'veiculoMarca', width: 16 },
    { header: 'Modelo', key: 'veiculoModelo', width: 20 },
    { header: 'Placa', key: 'veiculoPlaca', width: 14 },
    { header: 'Ano', key: 'veiculoAno', width: 12 },
    { header: 'Cor', key: 'veiculoCor', width: 14 },
    { header: 'Km Entrada', key: 'kmEntrada', width: 14 },
    { header: 'Km Saída', key: 'kmSaida', width: 14 },
    { header: 'Data Entrada', key: 'dataEntrada', width: 14 },
    { header: 'Data Saída', key: 'dataSaida', width: 14 },
    { header: 'Mecânico', key: 'mecanicoResponsavel', width: 18 },
    { header: 'Serviços', key: 'servicosStr', width: 40 },
    { header: 'Total Serviços (R$)', key: 'totalServicos', width: 18 },
    { header: 'Peças', key: 'pecasStr', width: 40 },
    { header: 'Total Peças (R$)', key: 'totalPecas', width: 18 },
    { header: 'Desconto (R$)', key: 'desconto', width: 16 },
    { header: 'Valor Total Geral (R$)', key: 'totalGeral', width: 22 },
    { header: 'Forma de Pagamento', key: 'formaPagamento', width: 22 },
    { header: 'Prazo / Parcelas', key: 'prazoPagamento', width: 18 },
    { header: 'Observações', key: 'observacoes', width: 36 },
  ];

  worksheet.columns = columns;

  const headerRow = worksheet.getRow(1);
  headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  headerRow.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF0F172A' },
  };

  orders.forEach((o) => {
    const totals = calculateOrderTotals(o);
    const servicosStr = (o.servicos || []).map((s) => `${s.descricao} (R$ ${s.valor})`).join('; ');
    const pecasStr = (o.pecas || []).map((p) => `${p.qtd}x ${p.descricao} (R$ ${p.preco})`).join('; ');

    worksheet.addRow({
      numeroOS: o.numeroOS,
      tipoDoc: o.tipoDoc,
      statusOS: o.statusOS,
      clienteNome: o.cliente?.nome || '',
      clienteTelefone: o.cliente?.telefone || '',
      clienteDoc: o.cliente?.documento || '',
      clienteEmail: o.cliente?.email || '',
      clienteEndereco: o.cliente?.endereco || '',
      veiculoMarca: o.veiculo?.marca || '',
      veiculoModelo: o.veiculo?.modelo || '',
      veiculoPlaca: o.veiculo?.matricula || '',
      veiculoAno: o.veiculo?.ano || '',
      veiculoCor: o.veiculo?.cor || '',
      kmEntrada: o.veiculo?.kmEntrada || '',
      kmSaida: o.veiculo?.kmSaida || '',
      dataEntrada: formatDate(o.veiculo?.dataEntrada),
      dataSaida: formatDate(o.veiculo?.dataSaida),
      mecanicoResponsavel: o.mecanicoResponsavel || '',
      servicosStr,
      totalServicos: totals.totalServicos,
      pecasStr,
      totalPecas: totals.totalPecas,
      desconto: totals.desconto,
      totalGeral: totals.totalGeral,
      formaPagamento: o.pagamento?.forma || '',
      prazoPagamento: o.pagamento?.prazo || '',
      observacoes: o.pagamento?.observacoes || '',
    });
  });

  ['totalServicos', 'totalPecas', 'desconto', 'totalGeral'].forEach((colKey) => {
    const col = worksheet.getColumn(colKey);
    col.numFmt = '#,##0.00';
  });

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet;charset=UTF-8',
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  setTimeout(() => {
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
  }, 1000);
}

/**
 * Gera uma planilha modelo (.xlsx) pronta para importar cadastros de clientes
 * junto com todo o histórico de Ordens de Serviço e Orçamentos.
 */
export async function downloadCustomerHistoryTemplateExcel(): Promise<void> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Bibicar OS';
  workbook.created = new Date();

  const sheetMain = workbook.addWorksheet('Clientes_e_Historico_OS');
  sheetMain.columns = [
    { header: 'Cliente', key: 'cliente', width: 26 },
    { header: 'CPF/CNPJ', key: 'documento', width: 18 },
    { header: 'Telefone', key: 'telefone', width: 18 },
    { header: 'E-mail', key: 'email', width: 24 },
    { header: 'Endereço', key: 'endereco', width: 30 },
    { header: 'Marca', key: 'marca', width: 14 },
    { header: 'Modelo', key: 'modelo', width: 18 },
    { header: 'Placa', key: 'placa', width: 12 },
    { header: 'Ano', key: 'ano', width: 10 },
    { header: 'Cor', key: 'cor', width: 12 },
    { header: 'Nº OS', key: 'numeroOS', width: 12 },
    { header: 'Data Entrada', key: 'dataEntrada', width: 14 },
    { header: 'Km Entrada', key: 'kmEntrada', width: 12 },
    { header: 'Status', key: 'statusOS', width: 16 },
    { header: 'Mecânico', key: 'mecanico', width: 16 },
    { header: 'Serviços', key: 'servicos', width: 40 },
    { header: 'Total Serviços (R$)', key: 'totalServicos', width: 18 },
    { header: 'Peças', key: 'pecas', width: 40 },
    { header: 'Total Peças (R$)', key: 'totalPecas', width: 18 },
    { header: 'Desconto (R$)', key: 'desconto', width: 14 },
    { header: 'Valor Total Geral (R$)', key: 'totalGeral', width: 20 },
    { header: 'Forma de Pagamento', key: 'formaPagamento', width: 20 },
    { header: 'Observações', key: 'observacoes', width: 32 },
  ];

  const header1 = sheetMain.getRow(1);
  header1.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  header1.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };

  sheetMain.addRow({
    cliente: 'João Carlos da Silva',
    documento: '123.456.789-00',
    telefone: '(11) 99876-5432',
    email: 'joao.silva@email.com',
    endereco: 'Rua das Flores, 120 - Centro',
    marca: 'Volkswagen',
    modelo: 'Gol 1.6',
    placa: 'ABC1D23',
    ano: '2020',
    cor: 'Prata',
    numeroOS: '00142',
    dataEntrada: '15/08/2025',
    kmEntrada: '64200',
    statusOS: 'CONCLUÍDO',
    mecanico: 'Beto',
    servicos: 'TROCA DE ÓLEO E FILTROS (R$ 90); ALINHAMENTO 3D (R$ 140)',
    totalServicos: 230,
    pecas: '4x ÓLEO SINTÉTICO 5W30 (R$ 48); 1x FILTRO DE ÓLEO (R$ 35)',
    totalPecas: 227,
    desconto: 0,
    totalGeral: 457,
    formaPagamento: 'PIX',
    observacoes: 'Revisão periódica de 60 mil km',
  });

  sheetMain.addRow({
    cliente: 'João Carlos da Silva',
    documento: '123.456.789-00',
    telefone: '(11) 99876-5432',
    email: 'joao.silva@email.com',
    endereco: 'Rua das Flores, 120 - Centro',
    marca: 'Volkswagen',
    modelo: 'Gol 1.6',
    placa: 'ABC1D23',
    ano: '2020',
    cor: 'Prata',
    numeroOS: '00189',
    dataEntrada: '10/11/2025',
    kmEntrada: '71500',
    statusOS: 'ENTREGUE',
    mecanico: 'Beto',
    servicos: 'TROCA PASTILHAS DIANTEIRAS (R$ 120)',
    totalServicos: 120,
    pecas: '1x JOGO PASTILHAS DIANTEIRAS (R$ 160)',
    totalPecas: 160,
    desconto: 10,
    totalGeral: 270,
    formaPagamento: 'CARTÃO DE CRÉDITO',
    observacoes: 'Freios revisados e testados',
  });

  sheetMain.addRow({
    cliente: 'Maria Fernanda Souza',
    documento: '987.654.321-11',
    telefone: '(11) 98765-1122',
    email: 'maria.souza@email.com',
    endereco: 'Av. Brasil, 850',
    marca: 'Honda',
    modelo: 'Civic EXL',
    placa: 'XYZ9K88',
    ano: '2021',
    cor: 'Branco',
    numeroOS: '',
    dataEntrada: '',
    kmEntrada: '',
    statusOS: 'CADASTRADO',
    mecanico: '',
    servicos: '',
    totalServicos: 0,
    pecas: '',
    totalPecas: 0,
    desconto: 0,
    totalGeral: 0,
    formaPagamento: '',
    observacoes: 'Cliente apenas cadastrado sem OS anterior',
  });

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet;charset=UTF-8',
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = 'Modelo_Importacao_Clientes_e_Historico_OS.xlsx';
  document.body.appendChild(anchor);
  anchor.click();
  setTimeout(() => {
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
  }, 1000);
}

function normalizeHeader(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[º°]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeDocOrPhone(value: string): string {
  return value.replace(/\D/g, '');
}

function normalizePlate(value: string): string {
  return value.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function extractCellString(value: ExcelJS.CellValue): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return String(value).trim();
  }
  if (value instanceof Date) {
    return value.toISOString().split('T')[0];
  }
  if (typeof value === 'object') {
    if ('result' in value && value.result !== undefined) {
      return extractCellString(value.result as ExcelJS.CellValue);
    }
    if ('richText' in value && Array.isArray(value.richText)) {
      return value.richText.map((part) => part.text || '').join('').trim();
    }
    if ('text' in value && typeof value.text === 'string') {
      return value.text.trim();
    }
    if ('hyperlink' in value && typeof value.hyperlink === 'string') {
      return value.hyperlink.trim();
    }
  }
  return '';
}

function parseCsvLine(line: string, delimiter: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function parseCsvRows(text: string): Record<string, string>[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];

  const firstLine = lines[0];
  const delimiter = (firstLine.match(/;/g)?.length || 0) >= (firstLine.match(/,/g)?.length || 0) ? ';' : ',';
  const headers = parseCsvLine(firstLine, delimiter);

  const rows: Record<string, string>[] = [];
  for (let i = 1; i < lines.length; i++) {
    const values = parseCsvLine(lines[i], delimiter);
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      if (h) obj[h] = values[idx] ?? '';
    });
    rows.push(obj);
  }
  return rows;
}

export function parseBrazilianCurrency(str: string): number {
  if (!str) return 0;
  let clean = str.replace(/r\$/gi, '').replace(/\s+/g, '').trim();
  if (!clean) return 0;
  if (clean.includes(',') && clean.includes('.')) {
    clean = clean.replace(/\./g, '').replace(',', '.');
  } else if (clean.includes(',')) {
    clean = clean.replace(',', '.');
  }
  clean = clean.replace(/[^0-9.-]/g, '');
  const parsed = parseFloat(clean);
  return sanitizeNonNegative(parsed, 0);
}

export function parseFlexibleDate(str: string, fallbackToday = true): string {
  const trimmed = str.trim();
  if (!trimmed) {
    return fallbackToday ? new Date().toISOString().split('T')[0] : '';
  }

  // YYYY-MM-DD (or ISO prefix)
  const isoMatch = trimmed.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2].padStart(2, '0')}-${isoMatch[3].padStart(2, '0')}`;
  }

  // DD/MM/YYYY or DD-MM-YYYY
  const brMatch = trimmed.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})/);
  if (brMatch) {
    const day = brMatch[1].padStart(2, '0');
    const month = brMatch[2].padStart(2, '0');
    let year = brMatch[3];
    if (year.length === 2) {
      year = parseInt(year, 10) >= 70 ? `19${year}` : `20${year}`;
    }
    return `${year}-${month}-${day}`;
  }

  return fallbackToday ? new Date().toISOString().split('T')[0] : '';
}

/**
 * Converte strings de serviços (ex: "TROCA DE ÓLEO (R$ 80); ALINHAMENTO (R$ 140)")
 * em lista estruturada de ServiceItem[].
 */
export function parseServicesText(
  rawText: string,
  explicitServicesTotal: number,
  fallbackTotal: number
): ServiceItem[] {
  const trimmed = rawText.trim();
  const targetTotal = explicitServicesTotal > 0 ? explicitServicesTotal : fallbackTotal;

  if (!trimmed) {
    if (targetTotal > 0) {
      return [
        {
          id: generateId('s-imp'),
          descricao: 'SERVIÇOS / MÃO DE OBRA (HISTÓRICO IMPORTADO)',
          valor: targetTotal,
        },
      ];
    }
    return [];
  }

  const segments = trimmed
    .split(/[;\n|]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const items: ServiceItem[] = [];
  let sumParsedCents = 0;
  let anyExplicitPrice = false;

  for (const seg of segments) {
    // Ex: "ALINHAMENTO 3D (R$ 140,00)" ou "ALINHAMENTO - R$ 140"
    const priceMatch =
      seg.match(/\(\s*R?\$?\s*([0-9.,]+)\s*\)\s*$/i) ||
      seg.match(/(?:-|–|:)\s*R\$\s*([0-9.,]+)\s*$/i);

    let desc = seg;
    let valor = 0;

    if (priceMatch) {
      valor = parseBrazilianCurrency(priceMatch[1]);
      desc = seg.slice(0, priceMatch.index).trim();
      anyExplicitPrice = true;
    }

    desc = desc.replace(/[-–:\s]+$/, '').trim();
    if (!desc) desc = seg;

    sumParsedCents += toCents(valor);
    items.push({
      id: generateId('s-imp'),
      descricao: desc,
      valor,
    });
  }

  if (items.length > 0 && (!anyExplicitPrice || sumParsedCents === 0) && targetTotal > 0) {
    items[0].valor = targetTotal;
  }

  return items;
}

/**
 * Converte strings de peças (ex: "2x ÓLEO 5W30 (R$ 48); 1x FILTRO (R$ 35)")
 * em lista estruturada de PartItem[].
 */
export function parsePartsText(rawText: string, explicitPartsTotal: number): PartItem[] {
  const trimmed = rawText.trim();

  if (!trimmed) {
    if (explicitPartsTotal > 0) {
      return [
        {
          id: generateId('p-imp'),
          descricao: 'PEÇAS E INSUMOS (HISTÓRICO IMPORTADO)',
          unidade: 'UN',
          qtd: 1,
          preco: explicitPartsTotal,
        },
      ];
    }
    return [];
  }

  const segments = trimmed
    .split(/[;\n|]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const items: PartItem[] = [];
  let sumParsedCents = 0;
  let anyExplicitPrice = false;

  for (const seg of segments) {
    let working = seg;
    let qtd = 1;
    let preco = 0;

    const qtyMatch = working.match(/^(\d+(?:[.,]\d+)?)\s*[xX]\s+(.+)$/);
    if (qtyMatch) {
      qtd = sanitizeNonNegative(parseFloat(qtyMatch[1].replace(',', '.')), 1) || 1;
      working = qtyMatch[2].trim();
    }

    const priceMatch =
      working.match(/\(\s*R?\$?\s*([0-9.,]+)\s*\)\s*$/i) ||
      working.match(/(?:-|–|:)\s*R\$\s*([0-9.,]+)\s*$/i);

    if (priceMatch) {
      preco = parseBrazilianCurrency(priceMatch[1]);
      working = working.slice(0, priceMatch.index).trim();
      anyExplicitPrice = true;
    }

    working = working.replace(/[-–:\s]+$/, '').trim() || seg;
    sumParsedCents += Math.round(qtd * toCents(preco));

    items.push({
      id: generateId('p-imp'),
      descricao: working,
      unidade: 'UN',
      qtd,
      preco,
    });
  }

  if (items.length > 0 && (!anyExplicitPrice || sumParsedCents === 0) && explicitPartsTotal > 0) {
    items[0].qtd = 1;
    items[0].preco = explicitPartsTotal;
  }

  return items;
}

function getColumnValue(
  row: Record<string, string>,
  exactCandidates: string[],
  partialCandidates: string[] = [],
  excludedPartial: string[] = []
): string {
  const entries = Object.entries(row).map(([k, v]) => ({
    norm: normalizeHeader(k),
    val: String(v || '').trim(),
  }));

  for (const exact of exactCandidates) {
    const found = entries.find((e) => e.norm === exact && e.val !== '');
    if (found) return found.val;
  }

  for (const partial of partialCandidates) {
    const found = entries.find(
      (e) =>
        e.norm.includes(partial) &&
        !excludedPartial.some((ex) => e.norm.includes(ex)) &&
        e.val !== ''
    );
    if (found) return found.val;
  }

  return '';
}

interface SheetData {
  name: string;
  rows: Record<string, string>[];
}

async function readAllSheetsFromFile(file: File): Promise<SheetData[]> {
  const lowerName = file.name.toLowerCase();
  if (lowerName.endsWith('.csv')) {
    const text = await file.text();
    const rows = parseCsvRows(text);
    return rows.length > 0 ? [{ name: 'CSV', rows }] : [];
  }

  const arrayBuffer = await file.arrayBuffer();
  // Valida o diretório do ZIP antes de ler (evita zip bomb e arquivos fora dos limites)
  const guard = inspectSpreadsheetBuffer(arrayBuffer);
  if (!guard.ok) throw new Error(guard.error);

  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(arrayBuffer);

  const rowCheck = checkRowLimit(workbook.worksheets.reduce((total, ws) => total + ws.rowCount, 0));
  if (!rowCheck.ok) throw new Error(rowCheck.error);

  const sheets: SheetData[] = [];
  for (const worksheet of workbook.worksheets) {
    if (!worksheet || worksheet.rowCount < 2) continue;

    const headers: string[] = [];
    const headerRow = worksheet.getRow(1);
    headerRow.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      headers[colNumber] = extractCellString(cell.value);
    });

    const rows: Record<string, string>[] = [];
    worksheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
      if (rowNumber === 1) return;
      const rowObj: Record<string, string> = {};
      let hasData = false;

      for (let col = 1; col < headers.length; col++) {
        const header = headers[col];
        if (!header) continue;
        const val = extractCellString(row.getCell(col).value);
        if (val) hasData = true;
        rowObj[header] = val;
      }

      if (hasData) {
        rows.push(rowObj);
      }
    });

    if (rows.length > 0) {
      sheets.push({ name: worksheet.name, rows });
    }
  }

  return sheets;
}

interface ParsedCustomerBase {
  nome: string;
  documento: string;
  telefone: string;
  email: string;
  endereco: string;
  dataNascimento?: string;
  marca?: string;
  modelo?: string;
  matricula?: string;
  ano?: string;
  cor?: string;
}

function buildCustomerLookupMaps(customers: ParsedCustomerBase[]) {
  const byDoc = new Map<string, ParsedCustomerBase>();
  const byPhone = new Map<string, ParsedCustomerBase>();
  const byName = new Map<string, ParsedCustomerBase>();
  const byPlate = new Map<string, ParsedCustomerBase>();

  for (const c of customers) {
    const doc = normalizeDocOrPhone(c.documento);
    if (doc.length >= 6 && !byDoc.has(doc)) byDoc.set(doc, c);

    const phone = normalizeDocOrPhone(c.telefone);
    if (phone.length >= 8 && !byPhone.has(phone)) byPhone.set(phone, c);

    const nameKey = normalizeHeader(c.nome);
    if (nameKey && !byName.has(nameKey)) byName.set(nameKey, c);

    const plateKey = normalizePlate(c.matricula || '');
    if (plateKey.length >= 5 && !byPlate.has(plateKey)) byPlate.set(plateKey, c);
  }

  return { byDoc, byPhone, byName, byPlate };
}

function rowToCustomerBase(row: Record<string, string>): ParsedCustomerBase | null {
  const nome = getColumnValue(
    row,
    ['cliente', 'nome', 'nome completo', 'razao social', 'proprietario'],
    ['cliente', 'nome', 'razao', 'proprietario']
  );
  const documento = getColumnValue(row, ['cpf/cnpj', 'cpf', 'cnpj', 'documento'], ['cpf', 'cnpj', 'doc']);
  const telefone = getColumnValue(
    row,
    ['telefone', 'celular', 'whatsapp', 'fone', 'contato'],
    ['tel', 'cel', 'fone', 'whats']
  );
  const email = getColumnValue(row, ['e-mail', 'email'], ['email', 'e-mail']);
  const endereco = getColumnValue(
    row,
    ['endereco', 'logradouro', 'rua'],
    ['end', 'rua', 'logradouro']
  );
  const dataNascimento = parseFlexibleDate(
    getColumnValue(row, ['data nascimento', 'nascimento', 'aniversario'], ['nascimento', 'aniversario']),
    false
  );

  const marca = getColumnValue(row, ['marca', 'fabricante', 'montadora'], ['marca', 'fabricante']);
  const modelo = getColumnValue(row, ['modelo', 'veiculo', 'carro'], ['modelo', 'veiculo', 'carro']);
  const matricula = getColumnValue(row, ['placa', 'matricula'], ['placa', 'matricula']).toUpperCase();
  const ano = getColumnValue(row, ['ano', 'ano/modelo'], ['ano']);
  const cor = getColumnValue(row, ['cor'], ['cor']);

  if (!nome && !documento && !telefone && !matricula && !modelo) {
    return null;
  }

  return {
    nome: nome || 'Cliente Importado',
    documento,
    telefone,
    email,
    endereco,
    dataNascimento: dataNascimento || undefined,
    marca,
    modelo,
    matricula,
    ano,
    cor,
  };
}

function isRowHistoricalOrder(row: Record<string, string>): boolean {
  const numeroOS = getColumnValue(row, ['nº os', 'n os', 'num os', 'numero os', 'os', 'ordem'], ['nº os', 'num os', 'numero os']);
  const servicos = getColumnValue(
    row,
    ['servicos', 'servico', 'historico', 'descricao', 'reparo'],
    ['servic', 'historic', 'reparo', 'defeito', 'problema']
  );
  const pecas = getColumnValue(row, ['pecas', 'peca', 'materiais', 'produtos'], ['peca', 'materi']);
  const totalVal = parseBrazilianCurrency(
    getColumnValue(
      row,
      ['valor total geral (r$)', 'valor total (r$)', 'valor total', 'total geral', 'total servicos (r$)', 'total pecas (r$)', 'valor', 'total'],
      ['valor', 'total', 'custo', 'preco']
    )
  );
  const tipoDoc = normalizeHeader(getColumnValue(row, ['tipo documento', 'tipo', 'tipo doc'], ['tipo doc']));
  const status = normalizeHeader(getColumnValue(row, ['status', 'situacao'], ['status', 'situac']));

  if (tipoDoc.includes('cadastro') && !servicos && !pecas && totalVal === 0) {
    return false;
  }
  if (status === 'cadastrado' && !servicos && !pecas && totalVal === 0) {
    return false;
  }

  return Boolean(numeroOS || servicos || pecas || totalVal > 0);
}

function buildOrderFromRow(
  row: Record<string, string>,
  nextOrderNumRef: { current: number },
  customerLookup?: ReturnType<typeof buildCustomerLookupMaps>
): ServiceOrder | null {
  const base = rowToCustomerBase(row);
  if (!base) return null;

  // Enriquecer com dados completos da aba/linhas de clientes caso faltem na linha da OS
  let matchedCustomer: ParsedCustomerBase | undefined;
  if (customerLookup) {
    const docKey = normalizeDocOrPhone(base.documento);
    const phoneKey = normalizeDocOrPhone(base.telefone);
    const nameKey = normalizeHeader(base.nome);
    const plateKey = normalizePlate(base.matricula || '');

    matchedCustomer =
      (docKey.length >= 6 ? customerLookup.byDoc.get(docKey) : undefined) ||
      (phoneKey.length >= 8 ? customerLookup.byPhone.get(phoneKey) : undefined) ||
      (nameKey && nameKey !== 'cliente importado' ? customerLookup.byName.get(nameKey) : undefined) ||
      (plateKey.length >= 5 ? customerLookup.byPlate.get(plateKey) : undefined);
  }

  const finalNome =
    base.nome && base.nome !== 'Cliente Importado'
      ? base.nome
      : matchedCustomer?.nome || base.nome || 'Cliente Importado';
  const finalDoc = base.documento || matchedCustomer?.documento || '';
  const finalPhone = base.telefone || matchedCustomer?.telefone || '';
  const finalEmail = base.email || matchedCustomer?.email || '';
  const finalEndereco = base.endereco || matchedCustomer?.endereco || '';
  const finalNascimento = base.dataNascimento || matchedCustomer?.dataNascimento;

  const finalMarca = base.marca || matchedCustomer?.marca || '';
  const finalModelo = base.modelo || matchedCustomer?.modelo || '';
  const finalMatricula = (base.matricula || matchedCustomer?.matricula || '').toUpperCase();
  const finalAno = base.ano || matchedCustomer?.ano || '';
  const finalCor = base.cor || matchedCustomer?.cor || '';

  const numeroOSRaw = getColumnValue(
    row,
    ['nº os', 'n os', 'num os', 'numero os', 'ordem de servico', 'ordem', 'os'],
    ['nº os', 'num os', 'numero os', 'codigo os']
  );

  const servicosRaw = getColumnValue(
    row,
    ['servicos', 'servico', 'descricao dos servicos', 'historico', 'reparo'],
    ['servic', 'historic', 'reparo', 'problema', 'defeito'],
    ['total', 'valor']
  );
  const pecasRaw = getColumnValue(
    row,
    ['pecas', 'pecas aplicadas', 'peca', 'materiais', 'produtos'],
    ['peca', 'materi', 'produt'],
    ['total', 'valor', 'aguardando']
  );

  const totalServicosVal = parseBrazilianCurrency(
    getColumnValue(row, ['total servicos (r$)', 'total servicos', 'valor servicos', 'mao de obra'])
  );
  const totalPecasVal = parseBrazilianCurrency(
    getColumnValue(row, ['total pecas (r$)', 'total pecas', 'valor pecas'])
  );
  const descontoVal = parseBrazilianCurrency(
    getColumnValue(row, ['desconto (r$)', 'desconto'], ['desconto'])
  );
  const valorTotalVal = parseBrazilianCurrency(
    getColumnValue(
      row,
      ['valor total geral (r$)', 'valor total (r$)', 'valor total', 'total geral', 'valor os', 'valor', 'total'],
      ['valor total', 'total geral', 'valor', 'orcamento'],
      ['servicos', 'pecas', 'desconto']
    )
  );

  const fallbackServicesVal =
    totalServicosVal > 0
      ? totalServicosVal
      : !pecasRaw && totalPecasVal === 0 && valorTotalVal > 0
      ? fromCents(toCents(valorTotalVal) + toCents(descontoVal))
      : 0;

  const servicos = parseServicesText(servicosRaw, totalServicosVal, fallbackServicesVal);
  const pecas = parsePartsText(pecasRaw, totalPecasVal);

  const hasOrderDetails =
    Boolean(numeroOSRaw) ||
    servicos.length > 0 ||
    pecas.length > 0 ||
    valorTotalVal > 0;

  const tipoDocRaw = normalizeHeader(getColumnValue(row, ['tipo documento', 'tipo doc', 'tipo'], ['tipo doc']));
  let tipoDoc: ServiceOrder['tipoDoc'] = hasOrderDetails ? 'ORDEM DE SERVIÇO' : 'CADASTRO DE CLIENTE';
  if (tipoDocRaw.includes('orcamento')) tipoDoc = 'ORÇAMENTO';
  else if (tipoDocRaw.includes('cadastro') && !hasOrderDetails) tipoDoc = 'CADASTRO DE CLIENTE';
  else if (tipoDocRaw.includes('ordem')) tipoDoc = 'ORDEM DE SERVIÇO';

  const statusRaw = normalizeHeader(getColumnValue(row, ['status', 'situacao'], ['status', 'situac']));
  let statusOS: ServiceOrder['statusOS'] = hasOrderDetails ? 'CONCLUÍDO' : 'CADASTRADO';
  if (statusRaw.includes('orcamento')) statusOS = 'ORÇAMENTO';
  else if (statusRaw.includes('aprovado')) statusOS = 'APROVADO';
  else if (statusRaw.includes('andamento')) statusOS = 'EM ANDAMENTO';
  else if (statusRaw.includes('pecas')) statusOS = 'AGUARDANDO PEÇAS';
  else if (statusRaw.includes('entregue')) statusOS = 'ENTREGUE';
  else if (statusRaw.includes('cancelado')) statusOS = 'CANCELADO';
  else if (statusRaw.includes('concluido') || statusRaw.includes('finalizado')) statusOS = 'CONCLUÍDO';
  else if (statusRaw.includes('cadastrado') && !hasOrderDetails) statusOS = 'CADASTRADO';

  if (statusOS === 'ORÇAMENTO' && tipoDoc === 'ORDEM DE SERVIÇO' && !tipoDocRaw.includes('ordem')) {
    tipoDoc = 'ORÇAMENTO';
  }

  nextOrderNumRef.current += 1;
  const numeroOS = numeroOSRaw || nextOrderNumRef.current.toString().padStart(5, '0');

  const dataEntradaRaw = getColumnValue(
    row,
    ['data entrada', 'data de entrada', 'data os', 'data da os', 'data abertura', 'data'],
    ['data entrada', 'abertura', 'emissao', 'data'],
    ['saida', 'entrega', 'nascimento', 'aniversario']
  );
  const dataSaidaRaw = getColumnValue(
    row,
    ['data saida', 'data de saida', 'data entrega'],
    ['data saida', 'data entrega']
  );

  const dataEntrada = parseFlexibleDate(dataEntradaRaw, true);
  const dataSaida = parseFlexibleDate(dataSaidaRaw, false);

  const kmEntrada = getColumnValue(
    row,
    ['km entrada', 'km atual', 'km', 'quilometragem'],
    ['km', 'quilometragem'],
    ['saida']
  );
  const kmSaida = getColumnValue(row, ['km saida', 'km de saida'], ['km saida']);
  const mecanicoResponsavel = getColumnValue(
    row,
    ['mecanico', 'mecanico responsavel', 'tecnico', 'responsavel'],
    ['mecanico', 'tecnico']
  );

  const observacoes = getColumnValue(
    row,
    ['observacoes', 'observacao', 'obs', 'detalhes', 'laudo'],
    ['obs', 'detalhe', 'nota', 'laudo']
  );

  return {
    id: generateId('os-excel'),
    numeroOS,
    tipoDoc,
    statusOS,
    cliente: {
      nome: finalNome,
      documento: finalDoc,
      telefone: finalPhone,
      email: finalEmail,
      endereco: finalEndereco,
      dataNascimento: finalNascimento,
    },
    veiculo: {
      marca: finalMarca,
      modelo: finalModelo,
      matricula: finalMatricula,
      ano: finalAno,
      cor: finalCor,
      kmEntrada,
      kmSaida,
      dataEntrada,
      dataSaida,
    },
    mecanicoResponsavel: mecanicoResponsavel || undefined,
    servicos,
    pecas,
    pagamento: {
      forma:
        getColumnValue(row, ['forma de pagamento', 'forma pagamento', 'pagamento', 'pgto'], ['pagamento', 'pgto', 'forma']) ||
        'DINHEIRO/PIX',
      prazo: getColumnValue(row, ['prazo / parcelas', 'prazo', 'parcelas'], ['prazo', 'parcela']),
      desconto: descontoVal,
      observacoes: observacoes || (hasOrderDetails ? 'Histórico importado de planilha' : 'Cadastro importado de planilha'),
    },
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

function isOrderDuplicate(candidate: ServiceOrder, existingOrders: ServiceOrder[]): boolean {
  const candNum = candidate.numeroOS.trim().toLowerCase();
  const candClient = normalizeHeader(candidate.cliente?.nome || '');
  const candPlate = normalizePlate(candidate.veiculo?.matricula || '');
  const candDate = candidate.veiculo?.dataEntrada || '';
  const candTotal = calculateOrderTotals(candidate).totalGeral;

  return existingOrders.some((ex) => {
    const exClient = normalizeHeader(ex.cliente?.nome || '');
    const exPlate = normalizePlate(ex.veiculo?.matricula || '');
    const exNum = ex.numeroOS.trim().toLowerCase();

    // Se for apenas cadastro de cliente sem OS, evita duplicar cliente idêntico sem histórico
    if (candidate.tipoDoc === 'CADASTRO DE CLIENTE' && ex.tipoDoc === 'CADASTRO DE CLIENTE') {
      const candDoc = normalizeDocOrPhone(candidate.cliente?.documento || '');
      const exDoc = normalizeDocOrPhone(ex.cliente?.documento || '');
      if (candDoc && exDoc && candDoc === exDoc) return true;
      return candClient === exClient && (!candPlate || candPlate === exPlate);
    }

    // Para OS históricas: mesma OS + mesmo cliente ou mesma placa
    if (candNum && exNum === candNum && (candClient === exClient || (candPlate && candPlate === exPlate))) {
      return true;
    }

    // Mesma data + placa + total idêntico (para casos sem número de OS explícito)
    if (
      candPlate &&
      exPlate === candPlate &&
      candDate &&
      ex.veiculo?.dataEntrada === candDate &&
      candTotal > 0 &&
      Math.abs(calculateOrderTotals(ex).totalGeral - candTotal) < 0.01
    ) {
      return true;
    }

    return false;
  });
}

export interface CustomerHistoryImportAnalysis {
  allParsedRecords: ServiceOrder[];
  recordsToImport: ServiceOrder[];
  uniqueCustomersCount: number;
  historicalOrdersCount: number;
  customerOnlyCount: number;
  uniqueVehiclesCount: number;
  duplicateCount: number;
  totalHistoryValue: number;
  detectedSheets: string[];
}

export interface CustomerHistoryImportOptions {
  includeHistory: boolean;
  skipDuplicates: boolean;
}

/**
 * Analisa uma planilha de Clientes e/ou Histórico de Ordens de Serviço (.xlsx, .xls, .csv),
 * suportando arquivo unificado ou múltiplas abas (Clientes + Histórico de OS).
 */
export async function analyzeCustomerAndHistoryImport(
  file: File,
  currentOrders: ServiceOrder[],
  options: CustomerHistoryImportOptions = { includeHistory: true, skipDuplicates: true }
): Promise<CustomerHistoryImportAnalysis> {
  const sheets = await readAllSheetsFromFile(file);
  if (sheets.length === 0) {
    return {
      allParsedRecords: [],
      recordsToImport: [],
      uniqueCustomersCount: 0,
      historicalOrdersCount: 0,
      customerOnlyCount: 0,
      uniqueVehiclesCount: 0,
      duplicateCount: 0,
      totalHistoryValue: 0,
      detectedSheets: [],
    };
  }

  let highestNum = currentOrders.reduce((max, o) => {
    const num = parseInt(o.numeroOS, 10);
    return !isNaN(num) && num > max ? num : max;
  }, 0);
  const nextOrderNumRef = { current: highestNum };

  // Coleta bases de clientes de todas as linhas (para preencher contatos faltantes em linhas de OS)
  const allCustomerBases: ParsedCustomerBase[] = [];
  for (const sheet of sheets) {
    for (const row of sheet.rows) {
      const base = rowToCustomerBase(row);
      if (base && (base.documento || base.telefone || base.email || base.endereco)) {
        allCustomerBases.push(base);
      }
    }
  }
  const customerLookup = buildCustomerLookupMaps(allCustomerBases);

  const rawParsedOrders: ServiceOrder[] = [];

  if (sheets.length >= 2) {
    // Suporte multi-abas: identifica se há aba de Clientes separada de aba de Histórico/OS
    const customerSheets: SheetData[] = [];
    const orderSheets: SheetData[] = [];

    for (const sheet of sheets) {
      const normName = normalizeHeader(sheet.name);
      const hasHistoryRows = sheet.rows.some((r) => isRowHistoricalOrder(r));
      if (normName.includes('client') && !hasHistoryRows) {
        customerSheets.push(sheet);
      } else {
        orderSheets.push(sheet);
      }
    }

    const clientsWithHistoryKeys = new Set<string>();
    for (const sheet of orderSheets) {
      for (const row of sheet.rows) {
        const order = buildOrderFromRow(row, nextOrderNumRef, customerLookup);
        if (order) {
          rawParsedOrders.push(order);
          clientsWithHistoryKeys.add(normalizeHeader(order.cliente.nome));
          const doc = normalizeDocOrPhone(order.cliente.documento);
          if (doc) clientsWithHistoryKeys.add(doc);
        }
      }
    }

    // Clientes da aba de cadastro que ainda não possuem nenhuma OS na aba de histórico entram como CADASTRO DE CLIENTE
    for (const sheet of customerSheets) {
      for (const row of sheet.rows) {
        const base = rowToCustomerBase(row);
        if (!base) continue;
        const nameKey = normalizeHeader(base.nome);
        const docKey = normalizeDocOrPhone(base.documento);
        if (clientsWithHistoryKeys.has(nameKey) || (docKey && clientsWithHistoryKeys.has(docKey))) {
          continue;
        }
        const order = buildOrderFromRow(row, nextOrderNumRef, customerLookup);
        if (order) rawParsedOrders.push(order);
      }
    }
  } else {
    for (const row of sheets[0].rows) {
      const order = buildOrderFromRow(row, nextOrderNumRef, customerLookup);
      if (order) rawParsedOrders.push(order);
    }
  }

  // Caso o usuário desmarque "Trazer histórico de OS", consolida apenas 1 cadastro por cliente/veículo sem OS
  let scopedRecords: ServiceOrder[];
  if (options.includeHistory) {
    scopedRecords = rawParsedOrders;
  } else {
    const seenClientVehicle = new Set<string>();
    scopedRecords = [];
    for (const rec of rawParsedOrders) {
      const key = `${normalizeHeader(rec.cliente.nome)}__${normalizePlate(rec.veiculo?.matricula || '')}`;
      if (seenClientVehicle.has(key)) continue;
      seenClientVehicle.add(key);
      nextOrderNumRef.current += 1;
      scopedRecords.push({
        ...rec,
        id: generateId('cli-imp'),
        numeroOS: nextOrderNumRef.current.toString().padStart(5, '0'),
        tipoDoc: 'CADASTRO DE CLIENTE',
        statusOS: 'CADASTRADO',
        servicos: [],
        pecas: [],
        pagamento: {
          forma: 'DINHEIRO/PIX',
          prazo: '',
          desconto: 0,
          observacoes: 'Cadastro de cliente importado de planilha (sem histórico de OS)',
        },
      });
    }
  }

  let duplicateCount = 0;
  const recordsToImport = scopedRecords.filter((rec) => {
    const dup = isOrderDuplicate(rec, currentOrders);
    if (dup) duplicateCount += 1;
    return options.skipDuplicates ? !dup : true;
  });

  const customerSet = new Set<string>();
  const vehicleSet = new Set<string>();
  let historicalOrdersCount = 0;
  let customerOnlyCount = 0;
  let totalHistoryCents = 0;

  for (const rec of recordsToImport) {
    const nameKey = normalizeHeader(rec.cliente?.nome || '');
    if (nameKey) customerSet.add(nameKey);

    const plateOrModel = normalizePlate(rec.veiculo?.matricula || '') || normalizeHeader(rec.veiculo?.modelo || '');
    if (plateOrModel) vehicleSet.add(`${nameKey}:${plateOrModel}`);

    if (rec.tipoDoc === 'CADASTRO DE CLIENTE') {
      customerOnlyCount += 1;
    } else {
      historicalOrdersCount += 1;
      totalHistoryCents += toCents(calculateOrderTotals(rec).totalGeral);
    }
  }

  return {
    allParsedRecords: scopedRecords,
    recordsToImport,
    uniqueCustomersCount: customerSet.size,
    historicalOrdersCount,
    customerOnlyCount,
    uniqueVehiclesCount: vehicleSet.size,
    duplicateCount,
    totalHistoryValue: fromCents(totalHistoryCents),
    detectedSheets: sheets.map((s) => s.name),
  };
}

export async function importOrdersFromExcel(
  file: File,
  currentOrders: ServiceOrder[]
): Promise<{ count: number; imported: ServiceOrder[] }> {
  const analysis = await analyzeCustomerAndHistoryImport(file, currentOrders, {
    includeHistory: true,
    skipDuplicates: false,
  });

  return {
    count: analysis.recordsToImport.length,
    imported: analysis.recordsToImport,
  };
}
