import { jsPDF } from 'jspdf';
import { ServiceOrder, WorkshopConfig } from '../../types';
import { formatDate } from '../formatters';
import { sanitizePdfText, safeSplitText, downloadPdf } from './pdfCore';

/**
 * Generates an official, blank inspection sheet (Ficha de Vistoria de Entrada)
 * with inspection checkboxes, fuel gauge, and damage diagram with 100% UTF-8 support.
 */
export function generateBlankInspectionPdfDoc(
  order: ServiceOrder | null,
  config: WorkshopConfig
): jsPDF {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 10;
  const contentWidth = pageWidth - margin * 2;
  let currentY = margin;

  const workshopNome = sanitizePdfText(config.nome || 'Oficina Mecânica');
  const workshopEndereco = sanitizePdfText(config.endereco || 'Endereço não informado');
  const workshopTel = sanitizePdfText(config.telefone || '-');
  const workshopCnpj = sanitizePdfText(config.cnpj || '-');
  const workshopEmail = sanitizePdfText(config.email || '-');

  doc.setDocumentProperties({
    title: sanitizePdfText(`Ficha de Vistoria e Checklist - ${workshopNome}`),
    subject: 'Vistoria de Entrada de Veículo',
    author: workshopNome,
    creator: 'Bibicar OS - Gestão de Oficina Mecânica',
  });

  // Header Box
  doc.setDrawColor(30, 41, 59);
  doc.setLineWidth(0.5);
  doc.rect(margin, currentY, contentWidth, 24);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(220, 38, 38);
  doc.text(workshopNome.toUpperCase(), margin + 4, currentY + 6);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(51, 65, 85);
  doc.text(sanitizePdfText('FICHA DE VISTORIA E CHECKLIST DE ENTRADA DO VEÍCULO'), margin + 4, currentY + 11);
  doc.text(sanitizePdfText(`${workshopEndereco}  -  Telefone: ${workshopTel}`), margin + 4, currentY + 15.5);
  doc.text(sanitizePdfText(`CNPJ: ${workshopCnpj}  -  E-mail: ${workshopEmail}`), margin + 4, currentY + 19.5);

  // Document Badge
  const docBoxWidth = 52;
  const docBoxX = margin + contentWidth - docBoxWidth;
  doc.setFillColor(248, 250, 252);
  doc.rect(docBoxX, currentY, docBoxWidth, 24, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(sanitizePdfText('CHECKLIST ENTRADA'), docBoxX + docBoxWidth / 2, currentY + 6, { align: 'center' });

  doc.setFontSize(14);
  doc.setTextColor(220, 38, 38);
  const badgeTitle = order?.numeroOS ? `OS #${order.numeroOS}` : 'VISTORIA AVULSA';
  doc.text(sanitizePdfText(badgeTitle), docBoxX + docBoxWidth / 2, currentY + 14, { align: 'center' });

  doc.setFontSize(7);
  doc.setTextColor(15, 23, 42);
  const dataHoje = order?.veiculo?.dataEntrada ? formatDate(order.veiculo.dataEntrada) : formatDate(new Date().toISOString());
  doc.text(sanitizePdfText(`Data: ${dataHoje}`), docBoxX + docBoxWidth / 2, currentY + 20, { align: 'center' });

  currentY += 26;

  // Client & Vehicle Header Info
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.rect(margin, currentY, contentWidth, 24, 'FD');

  doc.setFontSize(7.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);

  // Row 1
  doc.text('Cliente:', margin + 3, currentY + 5.5);
  doc.setFont('helvetica', 'normal');
  doc.text(sanitizePdfText(order?.cliente?.nome || '________________________________________________'), margin + 16, currentY + 5.5);

  doc.setFont('helvetica', 'bold');
  doc.text('Telefone:', margin + 115, currentY + 5.5);
  doc.setFont('helvetica', 'normal');
  doc.text(sanitizePdfText(order?.cliente?.telefone || '(____) ____________'), margin + 130, currentY + 5.5);

  // Row 2
  doc.setFont('helvetica', 'bold');
  doc.text('Veículo:', margin + 3, currentY + 11.5);
  doc.setFont('helvetica', 'normal');
  const veiculoModeloStr = order?.veiculo?.marca && order?.veiculo?.modelo
    ? `${order.veiculo.marca} ${order.veiculo.modelo}`
    : '________________________________';
  doc.text(sanitizePdfText(veiculoModeloStr), margin + 16, currentY + 11.5);

  doc.setFont('helvetica', 'bold');
  doc.text('Placa:', margin + 85, currentY + 11.5);
  doc.setFont('helvetica', 'normal');
  doc.text(sanitizePdfText(order?.veiculo?.matricula?.toUpperCase() || '___________'), margin + 96, currentY + 11.5);

  doc.setFont('helvetica', 'bold');
  doc.text('Ano / Cor:', margin + 125, currentY + 11.5);
  doc.setFont('helvetica', 'normal');
  doc.text(
    sanitizePdfText(`${order?.veiculo?.ano || '____'} / ${order?.veiculo?.cor || '____'}`),
    margin + 142,
    currentY + 11.5
  );

  // Row 3
  doc.setFont('helvetica', 'bold');
  doc.text('KM Entrada:', margin + 3, currentY + 17.5);
  doc.setFont('helvetica', 'normal');
  doc.text(sanitizePdfText(order?.veiculo?.kmEntrada ? `${order.veiculo.kmEntrada} km` : '___________ km'), margin + 22, currentY + 17.5);

  doc.setFont('helvetica', 'bold');
  doc.text('Mecânico Resp.:', margin + 70, currentY + 17.5);
  doc.setFont('helvetica', 'normal');
  doc.text(sanitizePdfText(order?.mecanicoResponsavel || '____________________'), margin + 94, currentY + 17.5);

  doc.setFont('helvetica', 'bold');
  doc.text('Nível Combustível:', margin + 135, currentY + 17.5);
  doc.setFont('helvetica', 'normal');
  doc.text(sanitizePdfText(order?.checklist?.nivelCombustivel || '[ ] R  [ ] 1/4  [ ] 1/2  [ ] 3/4  [ ] F'), margin + 162, currentY + 17.5);

  currentY += 27;

  // CHECKLIST ITEMS GRID (3 COLUMNS)
  const checklistItemsCol1 = [
    'Nível do Óleo do Motor',
    'Filtro de Óleo',
    'Filtro de Ar do Motor',
    'Filtro de Combustível',
    'Filtro de Cabine (A/C)',
    'Líquido de Arrefecimento',
    'Vazamentos Aparentes',
    'Fluido de Freio',
    'Pastilhas e Discos Diant.',
    'Sapatas e Tambores Tras.',
  ];

  const checklistItemsCol2 = [
    'Pneus Dianteiros (Desgaste/Tread)',
    'Pneus Traseiros (Desgaste/Tread)',
    'Estepe (Pressão & Condição)',
    'Macaco & Chave de Roda',
    'Triângulo de Sinalização',
    'Amortecedores & Batentes',
    'Bandejas, Pivôs & Buchas',
    'Correia Dentada / Acessórios',
    'Bateria & Carga Alternador',
    'Escapamento & Catalisador',
  ];

  const checklistItemsCol3 = [
    'Faróis Principais (Alto/Baixo)',
    'Lanternas & Luz de Freio',
    'Setas & Pisca-Alerta',
    'Limpador de Para-brisa (Palhetas)',
    'Buzina & Painel de Instrumentos',
    'Ar-Condicionado (Eficiência)',
    'Travas & Vidros Elétricos',
    'Manual do Proprietário',
    'Documento do Veículo (CRLV)',
    'Alarme & Chave Reserva',
  ];

  const colWidthChk = contentWidth / 3;
  const colY = currentY;

  const renderCol = (items: string[], colX: number, title: string) => {
    doc.setFillColor(30, 41, 59);
    doc.rect(colX, colY, colWidthChk - 2, 5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(255, 255, 255);
    doc.text(sanitizePdfText(title), colX + 3, colY + 3.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(15, 23, 42);

    let itemY = colY + 8;
    items.forEach((item) => {
      doc.setDrawColor(100, 116, 139);
      doc.rect(colX + 2, itemY - 2.5, 3, 3);
      doc.text(sanitizePdfText(item), colX + 7, itemY);
      itemY += 5;
    });
  };

  renderCol(checklistItemsCol1, margin, 'LUBRIFICAÇÃO & FREIOS');
  renderCol(checklistItemsCol2, margin + colWidthChk, 'SUSPENSÃO & SEGURANÇA');
  renderCol(checklistItemsCol3, margin + colWidthChk * 2, 'ELÉTRICA & ACESSÓRIOS');

  currentY = colY + 60;

  // VISUAL DAMAGE INSPECTION DIAGRAM & PRE-EXISTING OBSERVATIONS
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.rect(margin, currentY, contentWidth, 38, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(30, 41, 59);
  doc.text(sanitizePdfText('MAPA DE AVARIAS, RISCOS E AMASSADOS PRÉ-EXISTENTES'), margin + 3, currentY + 4.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    sanitizePdfText('Legenda para anotação: (A) Amassado   (R) Risco/Arranhão   (T) Trinca no Vidro   (Q) Quebrado   (F) Falta Peça'),
    margin + 3,
    currentY + 8.5
  );

  const boxW = 34;
  const boxH = 14;
  const startBoxX = margin + 4;
  const boxY = currentY + 11;

  const sections = [
    { label: 'FRENTE / CAPÔ', x: startBoxX },
    { label: 'LAT. ESQUERDA', x: startBoxX + boxW + 4 },
    { label: 'TETO', x: startBoxX + (boxW + 4) * 2 },
    { label: 'LAT. DIREITA', x: startBoxX + (boxW + 4) * 3 },
    { label: 'TRASEIRA / PORTA-MALAS', x: startBoxX + (boxW + 4) * 4 },
  ];

  sections.forEach((sec) => {
    doc.setDrawColor(148, 163, 184);
    doc.rect(sec.x, boxY, boxW, boxH);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(5.5);
    doc.setTextColor(100, 116, 139);
    doc.text(sanitizePdfText(sec.label), sec.x + boxW / 2, boxY + 4, { align: 'center' });
  });

  // Notes on damages and belongings
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.5);
  doc.setTextColor(15, 23, 42);
  doc.text('Pertences deixados no veículo:', margin + 4, currentY + 29);
  doc.setFont('helvetica', 'normal');
  const pertencesText = order?.checklist?.pertencesDeixados || '__________________________________________________________________________________________';
  doc.text(sanitizePdfText(pertencesText), margin + 42, currentY + 29);

  doc.setFont('helvetica', 'bold');
  doc.text('Avarias relatadas pelo cliente:', margin + 4, currentY + 34);
  doc.setFont('helvetica', 'normal');
  const avariasRelatadas = order?.checklist?.avariasIdentificadas || '__________________________________________________________________________________________';
  doc.text(sanitizePdfText(avariasRelatadas), margin + 42, currentY + 34);

  currentY += 42;

  // SIGNATURES & AUTHORIZATION
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(203, 213, 225);
  doc.rect(margin, currentY, contentWidth, 26, 'D');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.5);
  doc.setTextColor(30, 41, 59);
  doc.text(sanitizePdfText('DECLARAÇÃO DE RECEPÇÃO E AUTORIZAÇÃO DE VISTORIA'), margin + 3, currentY + 4.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(5.8);
  doc.setTextColor(100, 116, 139);
  const decVistoria = sanitizePdfText(
    'Declaro que as informações e o estado do veículo descritos nesta ficha de vistoria conferem com o estado atual no momento da entrega do veículo na oficina Bibicar Automotivo. Autorizo a execução de testes práticos em via pública se necessário para o diagnóstico técnico.'
  );
  const decVistoriaWrapped = safeSplitText(doc, decVistoria, contentWidth - 6);
  doc.text(decVistoriaWrapped, margin + 3, currentY + 8.5);

  const sigWidth = 80;
  const sig1X = margin + 10;
  const sig2X = margin + contentWidth - sigWidth - 10;

  doc.setDrawColor(100, 116, 139);
  doc.setLineWidth(0.3);
  doc.line(sig1X, currentY + 19, sig1X + sigWidth, currentY + 19);
  doc.line(sig2X, currentY + 19, sig2X + sigWidth, currentY + 19);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6);
  doc.setTextColor(51, 65, 85);
  doc.text(sanitizePdfText('ASSINATURA DO CLIENTE'), sig1X + sigWidth / 2, currentY + 22.5, { align: 'center' });
  const inspectionReceptionSign = sanitizePdfText(`RECEPCIONADO POR (${(config.nome || config.razaoSocial || 'OFICINA').toUpperCase()})`);
  doc.text(inspectionReceptionSign, sig2X + sigWidth / 2, currentY + 22.5, { align: 'center' });

  // Page footer
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6);
  doc.setTextColor(148, 163, 184);
  const footerVistoria = sanitizePdfText(
    `Ficha de Vistoria Oficial  -  Bibicar OS - Gestão de Oficina Mecânica  -  Impresso em ${new Date().toLocaleDateString('pt-BR')}`
  );
  doc.text(footerVistoria, pageWidth / 2, 292, { align: 'center' });

  return doc;
}

/**
 * Downloads a Blank Inspection Sheet directly as PDF.
 */
export async function downloadBlankInspectionPdf(
  order: ServiceOrder | null,
  config: WorkshopConfig
): Promise<boolean> {
  try {
    const doc = generateBlankInspectionPdfDoc(order, config);
    const fileName = `Ficha_Vistoria_${order?.numeroOS ? `OS_${order.numeroOS}` : 'Oficina'}.pdf`;
    return downloadPdf(doc, fileName);
  } catch (err) {
    console.error('Falha ao baixar PDF da Vistoria:', err);
    return false;
  }
}
