import { jsPDF } from 'jspdf';
import { ServiceOrder, WorkshopConfig } from '../../types';
import { formatDate } from '../formatters';
import { sanitizePdfText, safeSplitText } from './pdfCore';

/**
 * Generates an oil change sticker document in PDF (format standard 90x60mm label) with 100% UTF-8 support.
 */
export function generateOilStickerPdfDoc(
  order: ServiceOrder,
  config: WorkshopConfig,
  stickerData: {
    dataTroca: string;
    kmAtual: number;
    proximaData: string;
    proximoKm: number;
    oleo: string;
    filtros: string;
  }
): jsPDF {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: [90, 60],
  });

  const workshopNome = sanitizePdfText(config.nome || 'Oficina Mecânica');
  const workshopTel = sanitizePdfText(config.telefone || '-');

  // Background card
  doc.setFillColor(255, 255, 255);
  doc.rect(0, 0, 90, 60, 'F');

  // Red Accent border
  doc.setDrawColor(220, 38, 38);
  doc.setLineWidth(1);
  doc.rect(2, 2, 86, 56);

  // Workshop Header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(220, 38, 38);
  doc.text(workshopNome.toUpperCase(), 4, 8);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(5.5);
  doc.setTextColor(71, 85, 105);
  doc.text(sanitizePdfText(`Tel: ${workshopTel}  -  Troca de Óleo`), 4, 12);

  // Plate Badge
  doc.setFillColor(241, 245, 249);
  doc.rect(58, 4, 28, 9, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(15, 23, 42);
  const placaLabel = sanitizePdfText(order.veiculo?.matricula?.toUpperCase() || 'SEM PLACA');
  doc.text(placaLabel, 72, 10, { align: 'center' });

  // Current Info
  doc.setFontSize(6);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(71, 85, 105);
  doc.text(sanitizePdfText('Data Troca:'), 4, 18);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(sanitizePdfText(formatDate(stickerData.dataTroca)), 18, 18);

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(71, 85, 105);
  doc.text(sanitizePdfText('KM Atual:'), 50, 18);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(sanitizePdfText(`${stickerData.kmAtual.toLocaleString('pt-BR')} km`), 63, 18);

  // Próxima Troca Banner
  doc.setFillColor(30, 41, 59);
  doc.rect(4, 21, 82, 17, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.5);
  doc.setTextColor(251, 191, 36); // Amber
  doc.text(sanitizePdfText('PRÓXIMA TROCA RECOMENDADA'), 45, 25.5, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(5.5);
  doc.setTextColor(203, 213, 225);
  doc.text(sanitizePdfText('Até a data:'), 16, 30);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(255, 255, 255);
  doc.text(sanitizePdfText(formatDate(stickerData.proximaData)), 16, 35);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6);
  doc.setTextColor(203, 213, 225);
  doc.text(sanitizePdfText('ou'), 43, 33);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(5.5);
  doc.setTextColor(203, 213, 225);
  doc.text(sanitizePdfText('Aos:'), 60, 30);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(251, 191, 36);
  doc.text(sanitizePdfText(`${stickerData.proximoKm.toLocaleString('pt-BR')} km`), 60, 35.5);

  // Oil & Filters specifications
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6);
  doc.setTextColor(15, 23, 42);
  doc.text(sanitizePdfText('Óleo:'), 4, 43);
  doc.setFont('helvetica', 'normal');
  const oleoWrapped = safeSplitText(doc, stickerData.oleo, 70);
  doc.text(oleoWrapped, 12, 43);

  doc.setFont('helvetica', 'bold');
  doc.text(sanitizePdfText('Filtros:'), 4, 48);
  doc.setFont('helvetica', 'normal');
  doc.text(sanitizePdfText(stickerData.filtros || 'Óleo e Ar'), 14, 48);

  doc.setFont('helvetica', 'italic');
  doc.setFontSize(5);
  doc.setTextColor(148, 163, 184);
  const dicaOleo = sanitizePdfText('Troque o óleo rigorosamente no prazo para garantir a vida útil do motor.');
  doc.text(dicaOleo, 45, 55, { align: 'center' });

  return doc;
}
