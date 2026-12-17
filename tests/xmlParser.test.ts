import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { parseNFeXml } from '../src/utils/xmlParser';
import type { InventoryItem } from '../src/types';

// parseNFeXml usa DOMParser: fornecemos um via jsdom (o Node não tem DOM).
before(() => {
  const dom = new JSDOM('');
  (globalThis as Record<string, unknown>).DOMParser = dom.window.DOMParser;
});

const SAMPLE_NFE = `<?xml version="1.0" encoding="UTF-8"?>
<nfeProc xmlns="http://www.portalfiscal.inf.br/nfe">
  <NFe><infNFe>
    <ide><nNF>123</nNF><serie>1</serie><dhEmi>2026-01-10T10:00:00-03:00</dhEmi></ide>
    <emit><CNPJ>12345678000195</CNPJ><xNome>Fornecedor Pecas LTDA</xNome></emit>
    <det nItem="1"><prod>
      <cProd>ABC1</cProd><xProd>Pastilha de freio</xProd><NCM>87083090</NCM>
      <uCom>PC</uCom><qCom>2.0000</qCom><vUnCom>50.00</vUnCom>
    </prod></det>
    <det nItem="2"><prod>
      <cProd>OLEO</cProd><xProd>Oleo 5W30</xProd>
      <uCom>LITRO</uCom><qCom>4</qCom><vUnCom>30.5</vUnCom>
    </prod></det>
    <total><ICMSTot><vNF>161.00</vNF></ICMSTot></total>
  </infNFe></NFe>
</nfeProc>`;

const inventory: InventoryItem[] = [
  {
    id: 'inv-1',
    codigo: 'ABC1',
    descricao: 'PASTILHA DE FREIO',
    unidade: 'UN',
    quantidade: 3,
    estoqueMinimo: 1,
    precoCusto: 40,
    precoVenda: 99,
  },
];

describe('parseNFeXml', () => {
  it('extrai cabeçalho, emitente e total da nota', () => {
    const nota = parseNFeXml(SAMPLE_NFE, []);
    assert.equal(nota.numeroNF, '123');
    assert.equal(nota.serie, '1');
    assert.equal(nota.emitenteNome, 'Fornecedor Pecas LTDA');
    assert.equal(nota.emitenteCnpj, '12345678000195');
    assert.equal(nota.valorTotalNota, 161);
  });

  it('extrai produtos com quantidade, custo e unidade normalizada', () => {
    const { produtos } = parseNFeXml(SAMPLE_NFE, []);
    assert.equal(produtos.length, 2);

    const [freio, oleo] = produtos;
    assert.equal(freio.codigo, 'ABC1');
    assert.equal(freio.unidade, 'UN');
    assert.equal(freio.quantidade, 2);
    assert.equal(freio.precoCusto, 50);
    assert.equal(oleo.unidade, 'L');
    assert.equal(oleo.quantidade, 4);
  });

  it('sugere preço de venda com a margem aplicada em centavos', () => {
    const [freio] = parseNFeXml(SAMPLE_NFE, [], 45).produtos;
    assert.equal(freio.precoVendaSugerido, 72.5); // 50 * 1,45
  });

  it('item já existente no estoque: marca para atualizar e mantém o preço de venda cadastrado', () => {
    const [freio] = parseNFeXml(SAMPLE_NFE, inventory, 45).produtos;
    assert.equal(freio.jaExiste, true);
    assert.equal(freio.acao, 'ATUALIZAR');
    assert.equal(freio.itemExistenteId, 'inv-1');
    assert.equal(freio.precoVendaSugerido, 99);
  });

  it('XML malformado é recusado com mensagem clara', () => {
    assert.throws(() => parseNFeXml('<nfeProc><NFe><infNFe>', []), /não é um XML válido/);
  });
});
