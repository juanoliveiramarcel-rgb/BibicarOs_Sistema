import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { ServiceOrder, WorkshopConfig } from '../src/types';
import * as pdf from '../src/utils/pdfGenerator';
import { generateBlankInspectionPdfDoc } from '../src/utils/pdf/blankInspectionPdf';
import { generateOilStickerPdfDoc } from '../src/utils/pdf/oilStickerPdf';

// Guards the split of pdfGenerator.ts into src/utils/pdf/*: the public entry point must keep every export.
const order = {
  id: 'os-2', numeroOS: '00043', tipoDoc: 'ORDEM DE SERVIÇO', statusOS: 'EM ANDAMENTO',
  cliente: { nome: 'Maria Souza', documento: '', telefone: '', email: '', endereco: '' },
  veiculo: { marca: 'VW', modelo: 'Gol', matricula: 'XYZ9K88', ano: '2018', cor: 'Branco', kmEntrada: '70000', kmSaida: '', dataEntrada: '2025-06-01', dataSaida: '' },
  servicos: [{ id: 's-2', descricao: 'Revisão', valor: 200 }],
  pecas: [], pagamento: { forma: 'DINHEIRO', prazo: 'À VISTA', desconto: 0, observacoes: '' },
  createdAt: '2025-06-01T10:00:00Z', updatedAt: '2025-06-01T10:00:00Z',
} as unknown as ServiceOrder;
const config = {
  nome: 'Oficina Teste', razaoSocial: 'Oficina Teste LTDA', cnpj: '', inscricaoEstadual: '', endereco: '',
  telefone: '', whatsapp: '', email: '', termoGarantia: '', prazoValidadeOrcamentoDias: 10, prazoGarantiaDias: 90,
} as unknown as WorkshopConfig;

describe('pdfGenerator entry point', () => {
  it('keeps every public export after the split', () => {
    for (const name of [
      'sanitizePdfText', 'safeSplitText', 'downloadPdf', 'getPdfBlobUrl',
      'generateServiceOrderPdfDoc', 'generateBlankInspectionPdfDoc', 'generateOilStickerPdfDoc',
      'downloadServiceOrderPdf', 'downloadBlankInspectionPdf', 'openPdfInNewTab',
      'exportElementToPdf', 'printElementSafely',
    ]) {
      assert.equal(typeof (pdf as Record<string, unknown>)[name], 'function', `missing export: ${name}`);
    }
  });
});

describe('blank inspection sheet', () => {
  it('renders without an order and with one', () => {
    const empty = generateBlankInspectionPdfDoc(null, config).output('arraybuffer');
    const withOrder = generateBlankInspectionPdfDoc(order, config).output('arraybuffer');
    assert.ok(empty.byteLength > 2000, 'blank sheet too small');
    assert.ok(withOrder.byteLength > 2000, 'sheet with order too small');
  });
});

describe('oil change sticker', () => {
  it('renders a 90x60 mm landscape label with the sticker data', () => {
    const doc = generateOilStickerPdfDoc(order, config, {
      dataTroca: '01/06/2025', kmAtual: 70000, proximaData: '01/09/2025', proximoKm: 75000,
      oleo: '5W30 sintético', filtros: 'óleo',
    });
    const size = doc.internal.pageSize;
    assert.ok(Math.abs(size.getWidth() - 90) < 0.5, 'width should be 90 mm');
    assert.ok(Math.abs(size.getHeight() - 60) < 0.5, 'height should be 60 mm');
    assert.ok(doc.output('arraybuffer').byteLength > 1000);
  });
});
