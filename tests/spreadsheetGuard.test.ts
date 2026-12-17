import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import ExcelJS from 'exceljs';
import {
  MAX_IMPORT_ROWS,
  MAX_SPREADSHEET_BYTES,
  checkRowLimit,
  inspectSpreadsheetBuffer,
} from '../src/utils/spreadsheetGuard';

// Gera um ZIP mínimo (sem dependências) para simular entradas normais e zip bombs.
function buildZip(entries: { name: string; data: Buffer; deflate: boolean }[]): Buffer {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const name = Buffer.from(entry.name, 'utf8');
    const compressed = entry.deflate ? zlib.deflateRawSync(entry.data) : entry.data;
    const method = entry.deflate ? 8 : 0;

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(method, 8);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(entry.data.length, 22);
    local.writeUInt16LE(name.length, 26);
    locals.push(local, name, compressed);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(method, 10);
    central.writeUInt32LE(compressed.length, 20);
    central.writeUInt32LE(entry.data.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE(offset, 42);
    centrals.push(central, name);

    offset += 30 + name.length + compressed.length;
  }

  const centralBuf = Buffer.concat(centrals);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);

  return Buffer.concat([...locals, centralBuf, eocd]);
}

function toArrayBuffer(buf: Buffer): ArrayBuffer {
  return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer;
}

describe('spreadsheetGuard: validação antes da leitura', () => {
  it('aceita um .xlsx real gerado pela própria biblioteca', async () => {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Clientes');
    ws.addRow(['Nome', 'Placa']);
    for (let i = 0; i < 200; i++) ws.addRow([`Cliente ${i}`, `ABC${i}`]);
    const buf = Buffer.from(await wb.xlsx.writeBuffer());

    assert.deepEqual(inspectSpreadsheetBuffer(toArrayBuffer(buf)), { ok: true });
  });

  it('aceita entradas sem compressão de tamanho normal', () => {
    const zip = buildZip([
      { name: 'a.xml', data: Buffer.from('<x>1</x>'), deflate: false },
      { name: 'b.xml', data: Buffer.from('<y>2</y>'), deflate: true },
    ]);
    assert.deepEqual(inspectSpreadsheetBuffer(toArrayBuffer(zip)), { ok: true });
  });

  it('recusa arquivo que não é ZIP', () => {
    const res = inspectSpreadsheetBuffer(toArrayBuffer(Buffer.from('isto é um texto qualquer, não uma planilha')));
    assert.equal(res.ok, false);
  });

  it('recusa arquivo acima do limite de tamanho sem tentar lê-lo', () => {
    const big = new ArrayBuffer(MAX_SPREADSHEET_BYTES + 1);
    const res = inspectSpreadsheetBuffer(big);
    assert.equal(res.ok, false);
    assert.match(res.ok ? '' : res.error, /10 MB/);
  });

  it('recusa zip bomb: entrada que descompacta muito mais que o tamanho do arquivo', () => {
    // 50 MB de zeros comprimem para poucos KB: taxa de compressão altíssima
    const bomb = buildZip([{ name: 'xl/sharedStrings.xml', data: Buffer.alloc(50 * 1024 * 1024), deflate: true }]);
    assert.ok(bomb.length < 1024 * 1024, 'o arquivo de teste deve ser pequeno');
    const res = inspectSpreadsheetBuffer(toArrayBuffer(bomb));
    assert.equal(res.ok, false);
    assert.match(res.ok ? '' : res.error, /suspeitos/);
  });

  it('recusa entrada declarada com tamanho descompactado mas sem dados comprimidos', () => {
    const zip = buildZip([{ name: 'x.xml', data: Buffer.alloc(0), deflate: false }]);
    // Ajusta o tamanho descompactado declarado na entrada central para 1 MB sem conteúdo
    const cdOffset = zip.readUInt32LE(zip.length - 6);
    zip.writeUInt32LE(1024 * 1024, cdOffset + 24);
    const res = inspectSpreadsheetBuffer(toArrayBuffer(zip));
    assert.equal(res.ok, false);
  });

  it('recusa diretório ZIP corrompido (assinatura da entrada central ausente)', () => {
    const zip = buildZip([{ name: 'a.xml', data: Buffer.from('ok'), deflate: false }]);
    const cdOffset = zip.readUInt32LE(zip.length - 6);
    zip.writeUInt32LE(0x11111111, cdOffset);
    const res = inspectSpreadsheetBuffer(toArrayBuffer(zip));
    assert.equal(res.ok, false);
    assert.match(res.ok ? '' : res.error, /corrompido/);
  });
});

describe('spreadsheetGuard: limite de linhas depois da leitura', () => {
  it('aceita até o limite', () => {
    assert.deepEqual(checkRowLimit(MAX_IMPORT_ROWS), { ok: true });
  });

  it('recusa acima do limite com mensagem clara', () => {
    const res = checkRowLimit(MAX_IMPORT_ROWS + 1);
    assert.equal(res.ok, false);
    assert.match(res.ok ? '' : res.error, /linhas/);
  });
});
