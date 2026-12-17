import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import {
  analyzeCustomerAndHistoryImport,
  parsePartsText,
  parseServicesText,
} from '../src/utils/excel';
import { calculateOrderTotals } from '../src/utils/formatters';
import { ServiceOrder } from '../src/types';

function makeMockFile(name: string, content: BlobPart): File {
  const blob = new Blob([content]);
  return {
    name,
    size: blob.size,
    type: name.endsWith('.csv')
      ? 'text/csv'
      : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    text: () => blob.text(),
    arrayBuffer: () => blob.arrayBuffer(),
  } as unknown as File;
}

describe('customerHistoryImport (importação de clientes com histórico de OS)', () => {
  it('interpreta múltiplos serviços e peças com quantidades e valores unitários', () => {
    const services = parseServicesText('TROCA DE ÓLEO (R$ 90,00); ALINHAMENTO 3D (R$ 140,00)', 230, 230);
    assert.equal(services.length, 2);
    assert.equal(services[0].descricao, 'TROCA DE ÓLEO');
    assert.equal(services[0].valor, 90);
    assert.equal(services[1].descricao, 'ALINHAMENTO 3D');
    assert.equal(services[1].valor, 140);

    const parts = parsePartsText('4x ÓLEO SINTÉTICO 5W30 (R$ 48); 1x FILTRO DE ÓLEO (R$ 35)', 227);
    assert.equal(parts.length, 2);
    assert.equal(parts[0].qtd, 4);
    assert.equal(parts[0].preco, 48);
    assert.equal(parts[1].qtd, 1);
    assert.equal(parts[1].preco, 35);
  });

  it('importa CSV de clientes trazendo múltiplas OS históricas com enriquecimento de dados do cliente', async () => {
    const csv = [
      'Cliente;CPF/CNPJ;Telefone;Marca;Modelo;Placa;Nº OS;Data Entrada;Km Entrada;Status;Mecânico;Serviços;Peças;Desconto (R$)',
      'João da Silva;111.222.333-44;(11) 99999-1111;VW;Gol 1.6;ABC1D23;00101;15/08/2025;64000;CONCLUÍDO;Beto;TROCA DE ÓLEO (R$ 90);4x ÓLEO 5W30 (R$ 48);0',
      'João da Silva;;;VW;Gol 1.6;ABC1D23;00145;10/11/2025;71500;ENTREGUE;Beto;ALINHAMENTO 3D (R$ 140);1x FILTRO DE AR (R$ 45);15',
      'Maria Oliveira;999.888.777-66;(11) 98888-2222;Honda;Civic;XYZ9K88;;;;CADASTRADO;;;;',
    ].join('\n');

    const file = makeMockFile('clientes_historico.csv', csv);
    const analysis = await analyzeCustomerAndHistoryImport(file, [], {
      includeHistory: true,
      skipDuplicates: true,
    });

    assert.equal(analysis.uniqueCustomersCount, 2);
    assert.equal(analysis.historicalOrdersCount, 2);
    assert.equal(analysis.customerOnlyCount, 1);
    assert.equal(analysis.recordsToImport.length, 3);

    // Segunda OS do João herda CPF e telefone da primeira linha automaticamente
    const secondOrder = analysis.recordsToImport[1];
    assert.equal(secondOrder.numeroOS, '00145');
    assert.equal(secondOrder.cliente.documento, '111.222.333-44');
    assert.equal(secondOrder.cliente.telefone, '(11) 99999-1111');
    assert.equal(secondOrder.veiculo.dataEntrada, '2025-11-10');
    assert.equal(secondOrder.mecanicoResponsavel, 'Beto');
    assert.equal(calculateOrderTotals(secondOrder).totalGeral, 170);

    // Quando includeHistory = false, traz apenas 1 cadastro por cliente/veículo sem OS
    const onlyClients = await analyzeCustomerAndHistoryImport(file, [], {
      includeHistory: false,
      skipDuplicates: true,
    });
    assert.equal(onlyClients.historicalOrdersCount, 0);
    assert.equal(onlyClients.customerOnlyCount, 2);
    assert.equal(onlyClients.recordsToImport.length, 2);
  });

  it('une planilha Excel multi-abas (Clientes + Historico_OS) e evita duplicatas já existentes', async () => {
    const workbook = new ExcelJS.Workbook();
    const sheetClientes = workbook.addWorksheet('Clientes');
    sheetClientes.columns = [
      { header: 'Cliente', key: 'cliente' },
      { header: 'CPF/CNPJ', key: 'doc' },
      { header: 'Telefone', key: 'tel' },
      { header: 'E-mail', key: 'email' },
      { header: 'Placa', key: 'placa' },
      { header: 'Modelo', key: 'modelo' },
    ];
    sheetClientes.addRow({
      cliente: 'Carlos Mendes',
      doc: '222.333.444-55',
      tel: '(11) 97777-3333',
      email: 'carlos@oficina.com',
      placa: 'DEF4G56',
      modelo: 'Onix LT',
    });
    sheetClientes.addRow({
      cliente: 'Ana Paula',
      doc: '555.666.777-88',
      tel: '(11) 96666-4444',
      email: 'ana@email.com',
      placa: 'GHI7J89',
      modelo: 'HB20',
    });

    const sheetOs = workbook.addWorksheet('Historico_OS');
    sheetOs.columns = [
      { header: 'Nº OS', key: 'num' },
      { header: 'Cliente', key: 'cliente' },
      { header: 'Placa', key: 'placa' },
      { header: 'Data Entrada', key: 'data' },
      { header: 'Serviços', key: 'servicos' },
      { header: 'Valor Total Geral (R$)', key: 'total' },
      { header: 'Status', key: 'status' },
    ];
    sheetOs.addRow({
      num: '00200',
      cliente: 'Carlos Mendes',
      placa: 'DEF4G56',
      data: '20/10/2025',
      servicos: 'REVISÃO GERAL (R$ 320)',
      total: 320,
      status: 'CONCLUÍDO',
    });

    const buffer = await workbook.xlsx.writeBuffer();
    const xlsxFile = makeMockFile('clientes_e_os.xlsx', buffer);

    const existingOrders: ServiceOrder[] = [
      {
        id: 'existing-1',
        numeroOS: '00200',
        tipoDoc: 'ORDEM DE SERVIÇO',
        statusOS: 'CONCLUÍDO',
        cliente: { nome: 'Carlos Mendes', documento: '', telefone: '', email: '', endereco: '' },
        veiculo: {
          marca: 'Chevrolet',
          modelo: 'Onix LT',
          matricula: 'DEF4G56',
          ano: '',
          cor: '',
          kmEntrada: '',
          kmSaida: '',
          dataEntrada: '2025-10-20',
          dataSaida: '',
        },
        servicos: [],
        pecas: [],
        pagamento: { forma: 'PIX', prazo: '', desconto: 0, observacoes: '' },
        createdAt: '',
        updatedAt: '',
      },
    ];

    const withAll = await analyzeCustomerAndHistoryImport(xlsxFile, [], {
      includeHistory: true,
      skipDuplicates: true,
    });
    assert.equal(withAll.uniqueCustomersCount, 2);
    assert.equal(withAll.historicalOrdersCount, 1);
    assert.equal(withAll.customerOnlyCount, 1);
    const carlosOrder = withAll.recordsToImport.find((r) => r.numeroOS === '00200');
    assert.ok(carlosOrder);
    assert.equal(carlosOrder.cliente.telefone, '(11) 97777-3333');
    assert.equal(carlosOrder.cliente.email, 'carlos@oficina.com');

    // Com existingOrders contendo a OS 00200 do Carlos, pula a duplicata e importa só Ana Paula
    const deduped = await analyzeCustomerAndHistoryImport(xlsxFile, existingOrders, {
      includeHistory: true,
      skipDuplicates: true,
    });
    assert.equal(deduped.duplicateCount, 1);
    assert.equal(deduped.recordsToImport.length, 1);
    assert.equal(deduped.recordsToImport[0].cliente.nome, 'Ana Paula');
  });
});
