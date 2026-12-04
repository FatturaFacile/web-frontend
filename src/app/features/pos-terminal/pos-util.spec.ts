import { describe, expect, it } from 'vitest';
import { makeCustomer, makeTerminal } from './pos-test-fixtures';
import {
  currencyOf,
  customerDisplayName,
  DEFAULT_SHORTCUTS,
  documentIssues,
  documentTypesFor,
  matchShortcut,
  newUuid,
  resolveShortcuts,
  usesCashRounding,
  validateCustomerForm,
} from './pos-util';

describe('shortcuts', () => {
  it('falls back to the defaults and overrides only what the terminal configures', () => {
    expect(resolveShortcuts(null)).toEqual(DEFAULT_SHORTCUTS);
    expect(resolveShortcuts({ shortcuts: { search: 'F3', park: '  ' } })).toEqual({
      ...DEFAULT_SHORTCUTS,
      search: 'F3',
    });
  });

  it('matches the pressed key to an action', () => {
    const shortcuts = resolveShortcuts({ shortcuts: { customer: 'Alt+C' } });
    expect(matchShortcut(shortcuts, { key: 'F2' })).toBe('search');
    expect(matchShortcut(shortcuts, { key: 'F12' })).toBe('quick_cash');
    expect(matchShortcut(shortcuts, { key: 'Escape' })).toBe('cancel');
    expect(matchShortcut(shortcuts, { key: 'c', altKey: true })).toBe('customer');
    expect(matchShortcut(shortcuts, { key: 'c' })).toBeNull();
    expect(matchShortcut(shortcuts, { key: 'F2', ctrlKey: true })).toBeNull();
    expect(matchShortcut(shortcuts, { key: 'F5' })).toBeNull();
  });
});

describe('terminal helpers', () => {
  it('applies the cash rounding to Swiss terminals unless the settings turn it off', () => {
    expect(usesCashRounding(makeTerminal({ jurisdiction: 'CH' }))).toBe(true);
    expect(
      usesCashRounding(
        makeTerminal({ jurisdiction: 'CH', settings: { rounding: { mode: 'none' } } }),
      ),
    ).toBe(false);
    expect(usesCashRounding(makeTerminal({ jurisdiction: 'IT' }))).toBe(false);
    expect(usesCashRounding(null)).toBe(false);
  });

  it('offers the document types and the currency of the jurisdiction', () => {
    expect(documentTypesFor('CH')).toEqual(['receipt', 'swiss_qr_bill']);
    expect(documentTypesFor('IT')).toEqual(['receipt', 'fattura_pa', 'documento_commerciale']);
    expect(currencyOf('CH')).toBe('CHF');
    expect(currencyOf('IT')).toBe('EUR');
  });

  it('builds unique uuids', () => {
    const first = newUuid();
    expect(first).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(newUuid()).not.toBe(first);
  });

  it('names a customer by company or by person', () => {
    expect(customerDisplayName({ company_name: ' ACME ', first_name: 'A' })).toBe('ACME');
    expect(customerDisplayName({ first_name: 'Anna', last_name: 'Meier' })).toBe('Anna Meier');
  });
});

describe('documentIssues', () => {
  it('needs nothing for a receipt', () => {
    expect(documentIssues('receipt', null)).toEqual([]);
  });

  it('needs a customer for every invoice document', () => {
    expect(documentIssues('fattura_pa', null)).toEqual(['customer_required']);
    expect(documentIssues('swiss_qr_bill', null)).toEqual(['customer_required']);
    expect(documentIssues('documento_commerciale', null)).toEqual(['customer_required']);
    expect(documentIssues('documento_commerciale', makeCustomer())).toEqual([]);
  });

  it('needs a P.IVA or Codice Fiscale and an SDI code or PEC for the electronic invoice', () => {
    expect(documentIssues('fattura_pa', makeCustomer())).toEqual([]);
    expect(
      documentIssues('fattura_pa', makeCustomer({ vat_number: null, fiscal_code: null })),
    ).toEqual(['fiscal_id_required']);
    expect(documentIssues('fattura_pa', makeCustomer({ sdi_code: null, pec: null }))).toEqual([
      'sdi_or_pec_required',
    ]);
    expect(
      documentIssues(
        'fattura_pa',
        makeCustomer({
          vat_number: null,
          fiscal_code: 'RSSMRA80A01H501U',
          sdi_code: null,
          pec: 'a@pec.it',
        }),
      ),
    ).toEqual([]);
  });

  it('needs the UID/MWST number, and the address of a customer created at the till, for the QR-Bill', () => {
    expect(
      documentIssues(
        'swiss_qr_bill',
        makeCustomer({ vat_number: null, uid_number: 'CHE-123.456.789' }),
      ),
    ).toEqual([]);
    expect(
      documentIssues('swiss_qr_bill', makeCustomer({ vat_number: null, uid_number: null })),
    ).toEqual(['uid_required']);
    expect(
      documentIssues(
        'swiss_qr_bill',
        makeCustomer({
          uid_number: 'CHE-1',
          pending: true,
          new_customer: { country: 'CH', address: '' },
        }),
      ),
    ).toEqual(['address_required']);
    expect(
      documentIssues(
        'swiss_qr_bill',
        makeCustomer({
          uid_number: 'CHE-1',
          pending: true,
          new_customer: { country: 'CH', address: 'Bahnhofstrasse 1, 8001 Zurich' },
        }),
      ),
    ).toEqual([]);
  });
});

describe('validateCustomerForm', () => {
  const base = { isCompany: true, company_name: 'Rossi Srl' };

  it('requires a name', () => {
    expect(
      validateCustomerForm({ isCompany: true, company_name: ' ', vat_number: '01234567890' }, 'IT'),
    ).toEqual(['name']);
    expect(
      validateCustomerForm(
        { isCompany: false, first_name: 'Anna', last_name: '', vat_number: 'IT01234567890' },
        'IT',
      ),
    ).toEqual([]);
  });

  it('validates the Italian fiscal data', () => {
    expect(validateCustomerForm(base, 'IT')).toEqual(['fiscal_id_required']);
    expect(validateCustomerForm({ ...base, vat_number: '123' }, 'IT')).toEqual(['vat']);
    expect(
      validateCustomerForm(
        { ...base, fiscal_code: 'RSSMRA80A01H501U', sdi_code: 'ABCDEFG', pec: 'a@pec.it' },
        'IT',
      ),
    ).toEqual([]);
    expect(
      validateCustomerForm({ ...base, fiscal_code: 'x', sdi_code: 'AB', pec: 'nope' }, 'IT'),
    ).toEqual(['fiscal_code', 'sdi', 'pec']);
  });

  it('needs the address in Switzerland and validates the UID', () => {
    expect(validateCustomerForm(base, 'CH')).toEqual(['address']);
    expect(
      validateCustomerForm(
        { ...base, address: 'Bahnhofstrasse 1', uid_number: 'CHE-123.456.789 MWST' },
        'CH',
      ),
    ).toEqual([]);
    expect(validateCustomerForm({ ...base, address: 'x', uid_number: '12' }, 'CH')).toEqual([
      'uid',
    ]);
  });

  it('checks the e-mail format', () => {
    expect(
      validateCustomerForm({ ...base, vat_number: '01234567890', email: 'bad' }, 'IT'),
    ).toEqual(['email']);
  });
});
