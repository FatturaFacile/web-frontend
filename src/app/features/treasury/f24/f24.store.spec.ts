import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TreasuryBankingApiService } from '@core';
import { daysUntil } from './f24.component';
import { F24Store, f24ErrorMessage } from './f24.store';

const delegation = { id: 'd1', payment_date: '2027-06-30', status: 'draft', total_payable: '749.50' };
const deadline = { key: 'vat_advance:2027', due_date: '2027-12-27', label: 'VAT advance', tax_codes: ['6013'], overdue: false, delegations: [] };

describe('F24Store', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let store: InstanceType<typeof F24Store>;

  beforeEach(() => {
    api = {
      getF24Deadlines: vi.fn(() => of({ data: [deadline] })),
      getF24Delegations: vi.fn(() => of({ data: [delegation] })),
      getF24TaxCodes: vi.fn(() => of({ data: [{ section: 'erario', code: '1040' }] })),
      getF24Delegation: vi.fn(() => of({ data: delegation })),
      createF24Delegation: vi.fn(() => of({ data: delegation })),
      updateF24Delegation: vi.fn(() => of({ data: delegation })),
      validateF24Delegation: vi.fn(() => of({ data: { valid: true, issues: [], delegation } })),
      generateF24File: vi.fn(() => of({ data: delegation })),
      markF24Paid: vi.fn(() => of({ data: delegation })),
      deleteF24Delegation: vi.fn(() => of({ data: null })),
      downloadF24File: vi.fn(() => of(new Blob(['x']))),
      downloadF24SummaryPdf: vi.fn(() => of(new Blob(['%PDF']))),
    };
    TestBed.configureTestingModule({ providers: [F24Store, { provide: TreasuryBankingApiService, useValue: api }] });
    store = TestBed.inject(F24Store);
  });

  it('loads the deadlines of the year and the delegations', async () => {
    expect(await store.load()).toBe(true);
    expect(store.deadlines()).toHaveLength(1);
    expect(store.delegations()).toHaveLength(1);
  });

  it('loads the tax codes once', async () => {
    await store.load();
    await store.load();
    expect(store.taxCodes()).toHaveLength(1);
    expect(api['getF24TaxCodes']).toHaveBeenCalledTimes(1);
  });

  it('creates without an id and updates with one, then refreshes', async () => {
    const payload = { taxpayer_fiscal_code: 'X', taxpayer_name: 'R', payment_date: '2027-06-30', lines: [] };
    expect(await store.save(null, payload)).toBe(true);
    expect(api['createF24Delegation']).toHaveBeenCalledWith(payload);
    await store.save('d1', payload);
    expect(api['updateF24Delegation']).toHaveBeenCalledWith('d1', payload);
    expect(api['getF24Delegations']).toHaveBeenCalledTimes(2);
  });

  it('keeps the validation message when a delegation is refused', async () => {
    api['createF24Delegation'].mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 422, error: { errors: { 'lines.0.tax_code': ['Unknown code.'] } } })),
    );
    expect(await store.save(null, { taxpayer_fiscal_code: 'X', taxpayer_name: 'R', payment_date: 'd', lines: [] })).toBe(false);
    expect(store.error()).toBe('Unknown code.');
  });

  it('reads a delegation with its lines for the editor, or reports a failure', async () => {
    expect((await store.fetchDelegation('d1'))?.id).toBe('d1');
    api['getF24Delegation'].mockReturnValue(throwError(() => new Error('x')));
    expect(await store.fetchDelegation('d1')).toBeNull();
    expect(store.error()).toBe('F24.ACTION_ERROR');
  });

  it('reloads for another year', async () => {
    await store.setYear(2028);
    expect(api['getF24Deadlines']).toHaveBeenCalledWith(2028);
  });

  it('validates a delegation and keeps the issues it finds', async () => {
    api['validateF24Delegation'].mockReturnValue(
      of({ data: { valid: false, issues: [{ path: 'lines', code: 'x', params: {}, message: 'Unbalanced' }], delegation } }),
    );
    expect(await store.validate('d1')).toBe(false);
    expect(store.issues()[0].message).toBe('Unbalanced');
  });

  it('reports a valid delegation', async () => {
    expect(await store.validate('d1')).toBe(true);
  });

  it('generates, marks as paid and deletes, refreshing each time', async () => {
    await store.generate('d1');
    await store.markPaid('d1');
    await store.remove('d1');
    expect(api['generateF24File']).toHaveBeenCalledWith('d1');
    expect(api['markF24Paid']).toHaveBeenCalledWith('d1');
    expect(api['deleteF24Delegation']).toHaveBeenCalledWith('d1');
    expect(api['getF24Delegations']).toHaveBeenCalledTimes(3);
  });

  it('keeps the API message when an action fails', async () => {
    api['generateF24File'].mockReturnValue(throwError(() => new HttpErrorResponse({ status: 422, error: { message: 'Not validated' } })));
    expect(await store.generate('d1')).toBe(false);
    expect(store.error()).toBe('Not validated');
    expect(store.busy()).toBe(false);
  });

  it('downloads the telematic file and the summary, or reports a failure', async () => {
    expect(await store.downloadFile('d1')).toBeInstanceOf(Blob);
    expect(await store.downloadSummary('d1')).toBeInstanceOf(Blob);
    api['downloadF24SummaryPdf'].mockReturnValue(throwError(() => new Error('x')));
    expect(await store.downloadSummary('d1')).toBeNull();
    expect(store.error()).toBe('F24.ACTION_ERROR');
  });
});

describe('F24 helpers', () => {
  it('counts the days to a date, negative once passed', () => {
    const today = new Date(2027, 5, 10);
    expect(daysUntil('2027-06-10', today)).toBe(0);
    expect(daysUntil('2027-06-30', today)).toBe(20);
    expect(daysUntil('2027-06-01', today)).toBe(-9);
  });

  it('has no message for errors that are not HTTP errors', () => {
    expect(f24ErrorMessage(new Error('x'))).toBeNull();
  });
});
