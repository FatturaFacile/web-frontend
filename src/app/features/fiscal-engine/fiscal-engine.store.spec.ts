import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { FiscalEngineApiService, FiscalRule } from '@core';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { extractFiscalEngineError, FiscalEngineStore } from './fiscal-engine.store';

const sampleRule: FiscalRule = {
  id: 'rule-1',
  scope: 'company',
  country: 'CH',
  rule_type: 'vat',
  code: 'STD',
  value_decimal: '8.100000',
  value: null,
  valid_from: '2026-01-01',
  valid_to: null,
  is_active: true,
  legal_reference: 'MWSTG Art. 25',
  notes: null,
};

describe('FiscalEngineStore', () => {
  let api: {
    listCountries: ReturnType<typeof vi.fn>;
    listXmlSchemas: ReturnType<typeof vi.fn>;
    preflightXml: ReturnType<typeof vi.fn>;
    getVatRates: ReturnType<typeof vi.fn>;
    getStampDuty: ReturnType<typeof vi.fn>;
    getWithholding: ReturnType<typeof vi.fn>;
    listRules: ReturnType<typeof vi.fn>;
    createRule: ReturnType<typeof vi.fn>;
    updateRule: ReturnType<typeof vi.fn>;
    deleteRule: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    api = {
      listCountries: vi.fn(() => of({ success: true, message: 'ok', data: ['CH', 'IT'] })),
      listXmlSchemas: vi.fn(() =>
        of({ success: true, message: 'ok', data: [{ schema: 'fatturapa', version: '1.2' }] }),
      ),
      preflightXml: vi.fn(() =>
        of({
          success: true,
          message: 'ok',
          data: { schema: 'fatturapa', version: '1.2', checked: true, valid: true, errors: [] },
        }),
      ),
      getVatRates: vi.fn(() =>
        of({
          success: true,
          message: 'ok',
          data: { country: 'CH', on: '2026-01-01', rates: { standard: '8.1', reduced: '2.6' } },
        }),
      ),
      getStampDuty: vi.fn(() =>
        of({
          success: true,
          message: 'ok',
          data: { due: true, amount: '2.00', threshold: '77.47', country: 'IT', on: '2026-01-01' },
        }),
      ),
      getWithholding: vi.fn(() =>
        of({
          success: true,
          message: 'ok',
          data: {
            code: '1040',
            rate: '20.00',
            gross: '1000.00',
            withheld: '200.00',
            net: '800.00',
            country: 'IT',
            on: '2026-01-01',
          },
        }),
      ),
      listRules: vi.fn(() =>
        of({
          success: true,
          message: 'ok',
          data: [sampleRule, { ...sampleRule, id: 'rule-2', scope: 'global' }],
          meta: { current_page: 1, from: 1, last_page: 1, per_page: 50, to: 2, total: 2 },
        }),
      ),
      createRule: vi.fn(() => of({ success: true, message: 'ok', data: sampleRule })),
      updateRule: vi.fn(() => of({ success: true, message: 'ok', data: sampleRule })),
      deleteRule: vi.fn(() => of({ success: true, message: 'ok', data: null })),
    };

    TestBed.configureTestingModule({
      providers: [FiscalEngineStore, { provide: FiscalEngineApiService, useValue: api }],
    });
  });

  it('loads countries, selects default country, and resets lookup results when country changes', async () => {
    const store = TestBed.inject(FiscalEngineStore);
    await store.loadCountries();
    expect(store.countries()).toEqual(['CH', 'IT']);
    expect(store.selectedCountry()).toBe('CH');

    await store.loadVatRates('CH', { on: '2026-01-01' });
    expect(store.vatRateEntries()).toEqual([
      { code: 'standard', rate: '8.1' },
      { code: 'reduced', rate: '2.6' },
    ]);

    store.selectCountry('IT');
    expect(store.selectedCountry()).toBe('IT');
    expect(store.vatRates()).toBeNull();
  });

  it('calculates stamp duty, withholding, and XML preflight report', async () => {
    const store = TestBed.inject(FiscalEngineStore);
    await store.calculateStampDuty('IT', { on: '2026-01-01', amount: '120.00' });
    expect(store.stampDuty()?.due).toBe(true);

    await store.calculateWithholding('IT', { on: '2026-01-01', amount: '1000.00', code: '1040' });
    expect(store.withholding()?.net).toBe('800.00');

    await store.loadXmlSchemas();
    expect(store.xmlSchemas()).toHaveLength(1);

    await store.runXmlPreflight({ xml: '<Invoice/>' });
    expect(store.preflightReport()?.valid).toBe(true);
  });

  it('loads rules and performs create, update, and delete operations', async () => {
    const store = TestBed.inject(FiscalEngineStore);
    await store.loadRules();
    expect(store.totalRules()).toBe(2);
    expect(store.companyRulesCount()).toBe(1);
    expect(store.globalRulesCount()).toBe(1);

    const created = await store.createRule({
      country: 'CH',
      rule_type: 'vat',
      code: 'NEW',
      valid_from: '2026-01-01',
      is_active: true,
    });
    expect(created).toBe(true);
    expect(api.createRule).toHaveBeenCalledTimes(1);

    const updated = await store.updateRule('rule-1', { value_decimal: '8.200000' });
    expect(updated).toBe(true);
    expect(api.updateRule).toHaveBeenCalledWith('rule-1', { value_decimal: '8.200000' });

    const deleted = await store.deleteRule('rule-1');
    expect(deleted).toBe(true);
    expect(api.deleteRule).toHaveBeenCalledWith('rule-1');
  });

  it('captures RFC 7807 error details and clears them on demand', async () => {
    const store = TestBed.inject(FiscalEngineStore);
    api.listCountries.mockReturnValueOnce(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 403,
            error: { detail: 'Access denied to fiscal engine' },
          }),
      ),
    );
    await store.loadCountries();
    expect(store.error()).toBe('Access denied to fiscal engine');
    store.clearError();
    expect(store.error()).toBeNull();
  });

  it('extracts error messages from ProblemDetails variants and unknown errors', () => {
    expect(
      extractFiscalEngineError(new HttpErrorResponse({ status: 422, error: { message: 'Invalid' } })),
    ).toBe('Invalid');
    expect(
      extractFiscalEngineError(new HttpErrorResponse({ status: 404, error: { title: 'Not Found' } })),
    ).toBe('Not Found');
    expect(extractFiscalEngineError(new Error('boom'))).toBe('FISCAL_ENGINE.ERRORS.GENERIC');
  });
});
