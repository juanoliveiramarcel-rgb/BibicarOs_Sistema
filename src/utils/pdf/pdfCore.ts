import { jsPDF } from 'jspdf';

/**
 * Normaliza e sanitiza qualquer texto para renderização 100% perfeita em UTF-8 no jsPDF.
 * - Converte decomposição Unicode (NFD) para pré-composta (NFC) unindo diacríticos (ç, ã, é, ó, etc.).
 * - Substitui caracteres tipográficos que falham na fonte Helvetica padrão (travessões longos, aspas curvas, bullets).
 * - Remove caracteres invisíveis ou de largura zero que causam quebra incorreta de palavras no autoTable.
 */
export function sanitizePdfText(input: unknown): string {
  if (input === null || input === undefined) return '';
  let str = String(input);

  // 1. Normalização Canônica (NFC): unifica diacríticos e acentos do português brasileiro
  str = str.normalize('NFC');

  // 2. Substituições seguras de caracteres tipográficos para fontes PostScript do jsPDF
  str = str
    .replace(/[\u2010\u2011\u2012\u2013\u2014\u2015]/g, '-') // Travessões Unicode para hífen ASCII
    .replace(/[\u2018\u2019\u201A\u201B]/g, "'") // Aspas simples curvas para reta
    .replace(/[\u201C\u201D\u201E\u201F]/g, '"') // Aspas duplas curvas para reta
    .replace(/[\u2026]/g, '...') // Reticências
    .replace(/[\u00A0\u2000-\u200A\u202F\u205F\u3000]/g, ' ') // Espaços não-quebráveis para espaço padrão
    .replace(/[\u200B-\u200D\uFEFF]/g, '') // Caracteres de largura zero / BOM
    .replace(/[\u2022\u2023\u25E6\u2043\u2219]/g, '-') // Marcadores bullet para traço
    .replace(/[✓✔☑]/g, '[x]')
    .replace(/[✗✘☒]/g, '[ ]')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n');

  // 3. Remove caracteres de controle (exceto quebra de linha e tabulação), que viram lixo no PDF
  str = str.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '');

  return str;
}

/**
 * Divide textos longos para caber na largura máxima garantindo preservação de acentos e diacríticos.
 */
export function safeSplitText(
  doc: jsPDF,
  text: unknown,
  maxWidth: number
): string[] {
  const clean = sanitizePdfText(text);
  return doc.splitTextToSize(clean, maxWidth);
}

/**
 * Downloads a jsPDF document safely in any environment (including iframes and mobile browsers)
 * using an Object URL and HTML5 download attribute.
 */
export function downloadPdf(doc: jsPDF, fileName: string): boolean {
  try {
    const blob = doc.output('blob');
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName.endsWith('.pdf') ? fileName : `${fileName}.pdf`;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    setTimeout(() => {
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    }, 1500);
    return true;
  } catch (err) {
    console.error('Erro ao baixar PDF:', err);
    try {
      doc.save(fileName.endsWith('.pdf') ? fileName : `${fileName}.pdf`);
      return true;
    } catch (saveErr) {
      console.error('Fallback save também falhou:', saveErr);
      return false;
    }
  }
}

/**
 * Returns a Blob URL for previewing or printing the PDF.
 */
export function getPdfBlobUrl(doc: jsPDF): string {
  const blob = doc.output('blob');
  return URL.createObjectURL(blob);
}

/**
 * Opens a generated PDF document in a new browser tab/window.
 * Perfect for bypassing iframe printing restrictions and viewing in native PDF reader.
 */
export function openPdfInNewTab(doc: jsPDF, _title?: string): boolean {
  try {
    const blob = doc.output('blob');
    const url = URL.createObjectURL(blob);
    const newWindow = window.open(url, '_blank');
    if (!newWindow) {
      const link = document.createElement('a');
      link.href = url;
      link.target = '_blank';
      link.click();
    }
    return true;
  } catch (err) {
    console.error('Falha ao abrir PDF em nova aba:', err);
    return false;
  }
}

/**
 * Legacy compatibility export for HTML element capture if needed.
 */
export async function exportElementToPdf(
  _element: HTMLElement,
  _fileName: string,
  _title?: string
): Promise<boolean> {
  console.warn('exportElementToPdf chamado. Recomenda-se downloadServiceOrderPdf');
  return false;
}

/**
 * Triggers printing safely with fallback.
 */
export function printElementSafely(
  _elementId: string,
  fallbackAction?: () => void
): boolean {
  try {
    window.print();
    return true;
  } catch (err) {
    console.warn('window.print falhou:', err);
    if (fallbackAction) {
      fallbackAction();
    }
    return false;
  }
}
