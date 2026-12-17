import { POPULAR_PARTS, POPULAR_SERVICES } from '../data/initialData';
import { CatalogPartItem, CatalogServiceItem } from '../types';
import { getAuthoritativeItem } from './diskStorage';
import { sanitizeNonNegative } from './financialCalculations';

export const CATALOG_SERVICES_STORAGE_KEY = 'bibicar_catalog_services';
export const CATALOG_PARTS_STORAGE_KEY = 'bibicar_catalog_parts';

export function getDefaultCatalogServices(): CatalogServiceItem[] {
  return POPULAR_SERVICES.map((s, idx) => ({
    id: `cs-${idx}`,
    descricao: s.descricao,
    valor: sanitizeNonNegative(s.valor, 0),
  }));
}

export function getDefaultCatalogParts(): CatalogPartItem[] {
  return POPULAR_PARTS.map((p, idx) => ({
    id: `cp-${idx}`,
    descricao: p.descricao,
    unidade: p.unidade || 'UN',
    preco: sanitizeNonNegative(p.preco, 0),
  }));
}

export function getInitialCatalogServices(): CatalogServiceItem[] {
  try {
    const saved = getAuthoritativeItem(CATALOG_SERVICES_STORAGE_KEY);
    if (saved !== null) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed)) {
        return parsed;
      }
    }
  } catch (e) {
    console.warn('[Bibicar Catálogo] Falha ao ler catálogo de serviços:', e);
  }
  return getDefaultCatalogServices();
}

export function getInitialCatalogParts(): CatalogPartItem[] {
  try {
    const saved = getAuthoritativeItem(CATALOG_PARTS_STORAGE_KEY);
    if (saved !== null) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed)) {
        return parsed;
      }
    }
  } catch (e) {
    console.warn('[Bibicar Catálogo] Falha ao ler catálogo de peças:', e);
  }
  return getDefaultCatalogParts();
}
