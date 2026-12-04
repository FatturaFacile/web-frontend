import { describe, expect, it } from 'vitest';
import { F24Delegation, F24TaxCode } from '@core';
import { codesOfSection, emptyForm, emptyLine, formFromDelegation, formTotals, isFormComplete, toPayload } from './f24-form';

const delegation: F24Delegation = {
  id: 'd1',
  bank_account_id: null,
  taxpayer_fiscal_code: 'RSSMRA85T10A562S',
  taxpayer_name: 'Rossi',
  taxpayer_first_name: 'Mario',
  taxpayer_birth_date: '1985-12-10',
  taxpayer_birth_place: 'Bergamo',
  taxpayer_birth_province: 'BG',
  taxpayer_gender: 'M',
  payment_date: '2027-06-30',
  status: 'draft',
  total_debit: '1000.00',
  total_credit: '250.50',
  total_payable: '749.50',
  file_name: null,
  file_hash: null,
  validated_at: null,
  generated_at: null,
  lines: [
    { section: 'erario', tax_code: '1040', reference_year: '2027', debit_amount: '1000.00', credit_amount: '0.00' },
    { section: 'inps', tax_code: 'DM10', institution_code: '5100', reference_number: '123', debit_amount: '0.00', credit_amount: '250.50' },
  ],
};

describe('F24 form', () => {
  it('starts with one empty Erario line', () => {
    const form = emptyForm();
    expect(form.id).toBeNull();
    expect(form.lines).toHaveLength(1);
    expect(form.lines[0].section).toBe('erario');
  });

  it('is built from an existing delegation, hiding zero amounts', () => {
    const form = formFromDelegation(delegation);
    expect(form.id).toBe('d1');
    expect(form.lines[0].debit).toBe('1000.00');
    expect(form.lines[0].credit).toBe('');
    expect(form.lines[1].institutionCode).toBe('5100');
    expect(form.birthProvince).toBe('BG');
  });

  it('sends empty optional fields as null, upper-cases codes and turns empty amounts into zero', () => {
    const form = formFromDelegation(delegation);
    form.fiscalCode = ' rssmra85t10a562s ';
    form.firstName = '';
    form.birthProvince = 'bg';
    const payload = toPayload(form);
    expect(payload.taxpayer_fiscal_code).toBe('RSSMRA85T10A562S');
    expect(payload.taxpayer_first_name).toBeNull();
    expect(payload.taxpayer_birth_province).toBe('BG');
    expect(payload.lines[0].credit_amount).toBe('0');
    expect(payload.lines[0].institution_code).toBeNull();
  });

  it('adds up debit and credit exactly and shows the balance', () => {
    const form = emptyForm();
    form.lines = [
      { ...emptyLine(), debit: '0.10' },
      { ...emptyLine(), debit: '0.20' },
      { ...emptyLine(), credit: '0,05' },
    ];
    expect(formTotals(form)).toEqual({ debit: '0.30', credit: '0.05', payable: '0.25' });
  });

  it('needs a taxpayer, a date and a code with an amount on every line', () => {
    const form = formFromDelegation(delegation);
    expect(isFormComplete(form)).toBe(true);
    expect(isFormComplete({ ...form, paymentDate: '' })).toBe(false);
    expect(isFormComplete({ ...form, fiscalCode: 'SHORT' })).toBe(false);
    expect(isFormComplete({ ...form, lines: [{ ...form.lines[0], taxCode: '' }] })).toBe(false);
    expect(isFormComplete({ ...form, lines: [{ ...form.lines[0], debit: '', credit: '' }] })).toBe(false);
    expect(isFormComplete({ ...form, lines: [] })).toBe(false);
  });

  it('lists the codes of one section', () => {
    const codes: F24TaxCode[] = [
      { section: 'erario', code: '1040', translation_key: 'a', requires_installment: false, period_format: '' },
      { section: 'inps', code: 'DM10', translation_key: 'b', requires_installment: false, period_format: '' },
    ];
    expect(codesOfSection(codes, 'inps').map((c) => c.code)).toEqual(['DM10']);
  });
});
