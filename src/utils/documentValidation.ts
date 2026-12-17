/**
 * Validação oficial dos dígitos verificadores de CPF e CNPJ (com ou sem pontuação),
 * rejeitando sequências repetidas conhecidas e comprimentos incorretos.
 */

export function onlyDigits(value?: string): string {
  return (value || '').replace(/\D/g, '');
}

export function isRepeatedDigitSequence(digits: string): boolean {
  return digits.length > 0 && /^(\d)\1+$/.test(digits);
}

/**
 * Valida CPF (11 dígitos) pelos dígitos verificadores Módulo 11.
 */
export function isValidCPF(value?: string): boolean {
  const digits = onlyDigits(value);
  if (digits.length !== 11 || isRepeatedDigitSequence(digits)) {
    return false;
  }

  let sum = 0;
  for (let i = 0; i < 9; i++) {
    sum += Number(digits.charAt(i)) * (10 - i);
  }
  let remainder = (sum * 10) % 11;
  if (remainder === 10) remainder = 0;
  if (remainder !== Number(digits.charAt(9))) {
    return false;
  }

  sum = 0;
  for (let i = 0; i < 10; i++) {
    sum += Number(digits.charAt(i)) * (11 - i);
  }
  remainder = (sum * 10) % 11;
  if (remainder === 10) remainder = 0;
  return remainder === Number(digits.charAt(10));
}

/**
 * Valida CNPJ (14 dígitos) pelos dígitos verificadores Módulo 11.
 */
export function isValidCNPJ(value?: string): boolean {
  const digits = onlyDigits(value);
  if (digits.length !== 14 || isRepeatedDigitSequence(digits)) {
    return false;
  }

  const weights1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    sum += Number(digits.charAt(i)) * weights1[i];
  }
  let remainder = sum % 11;
  const digit1 = remainder < 2 ? 0 : 11 - remainder;
  if (digit1 !== Number(digits.charAt(12))) {
    return false;
  }

  const weights2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  sum = 0;
  for (let i = 0; i < 13; i++) {
    sum += Number(digits.charAt(i)) * weights2[i];
  }
  remainder = sum % 11;
  const digit2 = remainder < 2 ? 0 : 11 - remainder;
  return digit2 === Number(digits.charAt(13));
}

export interface DocumentValidationResult {
  valid: boolean;
  type: 'CPF' | 'CNPJ' | null;
  digits: string;
  reason?: string;
}

/**
 * Valida CPF ou CNPJ retornando diagnóstico claro em caso de ausência ou erro.
 */
export function validateCpfOrCnpj(value?: string): DocumentValidationResult {
  const digits = onlyDigits(value);
  if (!digits) {
    return { valid: false, type: null, digits, reason: 'Documento não informado' };
  }

  if (digits.length === 11) {
    if (isRepeatedDigitSequence(digits)) {
      return {
        valid: false,
        type: 'CPF',
        digits,
        reason: 'CPF inválido (sequência de dígitos repetidos)',
      };
    }
    if (!isValidCPF(digits)) {
      return {
        valid: false,
        type: 'CPF',
        digits,
        reason: 'CPF inválido (dígitos verificadores incorretos)',
      };
    }
    return { valid: true, type: 'CPF', digits };
  }

  if (digits.length === 14) {
    if (isRepeatedDigitSequence(digits)) {
      return {
        valid: false,
        type: 'CNPJ',
        digits,
        reason: 'CNPJ inválido (sequência de dígitos repetidos)',
      };
    }
    if (!isValidCNPJ(digits)) {
      return {
        valid: false,
        type: 'CNPJ',
        digits,
        reason: 'CNPJ inválido (dígitos verificadores incorretos)',
      };
    }
    return { valid: true, type: 'CNPJ', digits };
  }

  return {
    valid: false,
    type: null,
    digits,
    reason: 'Informe um CPF com 11 dígitos ou CNPJ com 14 dígitos válidos',
  };
}
