/**
 * spreadsheetGuard.ts
 * Validação de planilhas (.xlsx) antes de a biblioteca lê-las.
 *
 * Um .xlsx é um arquivo ZIP. Um arquivo pequeno pode descompactar para vários GB
 * ("zip bomb") e travar o app. Por isso, antes de ler, este módulo confere o diretório
 * do ZIP (sem descompactar nada): tamanho do arquivo, assinatura, tamanho declarado
 * e taxa de compressão de cada entrada. Depois da leitura, limita o número de linhas.
 */

export const MAX_SPREADSHEET_BYTES = 10 * 1024 * 1024; // 10 MB no disco
export const MAX_UNCOMPRESSED_BYTES = 100 * 1024 * 1024; // 100 MB descompactados (soma das entradas)
export const MAX_COMPRESSION_RATIO = 100; // entrada que descompacta mais de 100x é suspeita
export const MAX_IMPORT_ROWS = 50_000; // linhas somadas de todas as abas

const LOCAL_FILE_HEADER = 0x04034b50;
const CENTRAL_DIR_HEADER = 0x02014b50;
const END_OF_CENTRAL_DIR = 0x06054b50;
const ZIP64_MARKER = 0xffffffff;
const EOCD_MIN_SIZE = 22;
const EOCD_MAX_COMMENT = 0xffff;

export type GuardResult = { ok: true } | { ok: false; error: string };

function readU32(view: DataView, offset: number): number {
  return view.getUint32(offset, true);
}

function readU16(view: DataView, offset: number): number {
  return view.getUint16(offset, true);
}

/** Localiza o registro de fim do diretório central, procurando nos últimos bytes do arquivo. */
function findEndOfCentralDir(view: DataView): number {
  const length = view.byteLength;
  const start = Math.max(0, length - EOCD_MIN_SIZE - EOCD_MAX_COMMENT);
  for (let i = length - EOCD_MIN_SIZE; i >= start; i--) {
    if (readU32(view, i) === END_OF_CENTRAL_DIR) return i;
  }
  return -1;
}

/**
 * Inspeciona o diretório de um ZIP/XLSX sem descompactar.
 * Rejeita arquivos fora dos limites ou com cara de zip bomb.
 */
export function inspectSpreadsheetBuffer(data: ArrayBuffer): GuardResult {
  if (data.byteLength > MAX_SPREADSHEET_BYTES) {
    return { ok: false, error: 'A planilha é grande demais (limite de 10 MB). Divida o arquivo em partes menores.' };
  }
  if (data.byteLength < EOCD_MIN_SIZE) {
    return { ok: false, error: 'O arquivo não é uma planilha .xlsx válida.' };
  }

  const view = new DataView(data);
  if (readU32(view, 0) !== LOCAL_FILE_HEADER) {
    return { ok: false, error: 'O arquivo não é uma planilha .xlsx válida.' };
  }

  const eocd = findEndOfCentralDir(view);
  if (eocd < 0) {
    return { ok: false, error: 'O arquivo não é uma planilha .xlsx válida (diretório ZIP ausente).' };
  }

  const entryCount = readU16(view, eocd + 10);
  const centralDirOffset = readU32(view, eocd + 16);
  if (entryCount === 0xffff || centralDirOffset === ZIP64_MARKER) {
    return { ok: false, error: 'Formato de planilha não suportado. Salve novamente como .xlsx padrão.' };
  }

  let offset = centralDirOffset;
  let totalUncompressed = 0;

  for (let i = 0; i < entryCount; i++) {
    if (offset + 46 > data.byteLength || readU32(view, offset) !== CENTRAL_DIR_HEADER) {
      return { ok: false, error: 'O arquivo .xlsx está corrompido.' };
    }

    const compressed = readU32(view, offset + 20);
    const uncompressed = readU32(view, offset + 24);
    const nameLength = readU16(view, offset + 28);
    const extraLength = readU16(view, offset + 30);
    const commentLength = readU16(view, offset + 32);

    if (compressed === ZIP64_MARKER || uncompressed === ZIP64_MARKER) {
      return { ok: false, error: 'Formato de planilha não suportado. Salve novamente como .xlsx padrão.' };
    }

    if (uncompressed > 0 && compressed === 0) {
      return { ok: false, error: 'A planilha contém dados suspeitos e foi recusada por segurança.' };
    }
    if (compressed > 0 && uncompressed / compressed > MAX_COMPRESSION_RATIO) {
      return { ok: false, error: 'A planilha contém dados suspeitos e foi recusada por segurança.' };
    }

    totalUncompressed += uncompressed;
    if (totalUncompressed > MAX_UNCOMPRESSED_BYTES) {
      return { ok: false, error: 'A planilha é grande demais quando aberta (limite de 100 MB). Reduza o número de linhas.' };
    }

    offset += 46 + nameLength + extraLength + commentLength;
  }

  return { ok: true };
}

/** Confere o total de linhas somadas de todas as abas, depois da leitura. */
export function checkRowLimit(totalRows: number): GuardResult {
  if (totalRows > MAX_IMPORT_ROWS) {
    return {
      ok: false,
      error: `A planilha tem ${totalRows.toLocaleString('pt-BR')} linhas (limite de ${MAX_IMPORT_ROWS.toLocaleString('pt-BR')}). Divida o arquivo em partes.`,
    };
  }
  return { ok: true };
}
