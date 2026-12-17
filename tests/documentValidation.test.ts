import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  isValidCNPJ,
  isValidCPF,
  validateCpfOrCnpj,
} from '../src/utils/documentValidation';

describe('documentValidation (dígitos verificadores de CPF e CNPJ)', () => {
  it('aceita CPFs válidos com e sem pontuação', () => {
    assert.equal(isValidCPF('123.456.789-09'), true);
    assert.equal(isValidCPF('12345678909'), true);
    assert.equal(isValidCPF('52998224725'), true);
    assert.equal(isValidCPF('529.982.247-25'), true);

    const res = validateCpfOrCnpj('529.982.247-25');
    assert.equal(res.valid, true);
    assert.equal(res.type, 'CPF');
    assert.equal(res.digits, '52998224725');
  });

  it('aceita CNPJs válidos com e sem pontuação', () => {
    assert.equal(isValidCNPJ('12.345.678/0001-95'), true);
    assert.equal(isValidCNPJ('12345678000195'), true);
    assert.equal(isValidCNPJ('11.222.333/0001-81'), true);

    const res = validateCpfOrCnpj('11.222.333/0001-81');
    assert.equal(res.valid, true);
    assert.equal(res.type, 'CNPJ');
    assert.equal(res.digits, '11222333000181');
  });

  it('rejeita CPFs e CNPJs com dígitos verificadores inválidos', () => {
    assert.equal(isValidCPF('123.456.789-01'), false);
    assert.equal(isValidCPF('52998224720'), false);
    assert.equal(isValidCPF('52998224715'), false);

    assert.equal(isValidCNPJ('12.345.678/0001-90'), false);
    assert.equal(isValidCNPJ('12.345.678/0001-05'), false);
    assert.equal(isValidCNPJ('11222333000180'), false);

    const cpfErr = validateCpfOrCnpj('123.456.789-01');
    assert.equal(cpfErr.valid, false);
    assert.match(cpfErr.reason || '', /dígitos verificadores incorretos/i);

    const cnpjErr = validateCpfOrCnpj('12.345.678/0001-00');
    assert.equal(cnpjErr.valid, false);
    assert.match(cnpjErr.reason || '', /dígitos verificadores incorretos/i);
  });

  it('rejeita todas as sequências de dígitos repetidos e tamanhos inválidos', () => {
    for (let d = 0; d <= 9; d++) {
      const digit = String(d);
      assert.equal(isValidCPF(digit.repeat(11)), false);
      assert.equal(isValidCNPJ(digit.repeat(14)), false);
    }

    const repCpf = validateCpfOrCnpj('111.111.111-11');
    assert.equal(repCpf.valid, false);
    assert.match(repCpf.reason || '', /sequência de dígitos repetidos/i);

    const repCnpj = validateCpfOrCnpj('00.000.000/0000-00');
    assert.equal(repCnpj.valid, false);
    assert.match(repCnpj.reason || '', /sequência de dígitos repetidos/i);

    assert.equal(validateCpfOrCnpj('').valid, false);
    assert.equal(validateCpfOrCnpj('12345').valid, false);
  });
});
