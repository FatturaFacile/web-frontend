import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TreasuryBankingApiService } from '@core';
import { scadenzarioSourceKey } from './scadenzario.component';
import { ScadenzarioStore, scadenzarioErrorMessage } from './scadenzario.store';

const entry = { source: 'receivable', id: 'r1', direction: 'in', due_date: '2027-06-10', amount: '500.00', currency: 'CHF', label: 'INV-1', counterparty: 'Cliente', status: 'open', overdue: false };
const result = { data: [entry], meta: { from: '2027-05-01', to: '2027-07-01', summary: { CHF: { in: '500.00', out: '0.00', net: '500.00' } }, truncated: false } };

describe('ScadenzarioStore', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let store: InstanceType<typeof ScadenzarioStore>;

  beforeEach(() => {
    api = { getScadenzario: vi.fn(() => of(result)) };
    TestBed.configureTestingModule({ providers: [ScadenzarioStore, { provide: TreasuryBankingApiService, useValue: api }] });
    store = TestBed.inject(ScadenzarioStore);
  });

  it('loads the entries, the totals and the period the server chose', async () => {
    expect(await store.load()).toBe(true);
    expect(store.entries()).toHaveLength(1);
    expect(store.summary()['CHF'].net).toBe('500.00');
    expect(store.from()).toBe('2027-05-01');
    expect(api['getScadenzario']).toHaveBeenCalledWith({ from: undefined, to: undefined, sources: undefined });
  });

  it('sends the period and only the chosen sources', async () => {
    await store.setPeriod('2027-06-01', '2027-06-30');
    await store.setSources(['payables']);
    expect(api['getScadenzario']).toHaveBeenLastCalledWith({ from: '2027-05-01', to: '2027-07-01', sources: ['payables'] });
  });

  it('keeps the validation message of the API when the period is refused', async () => {
    api['getScadenzario'].mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 422, error: { errors: { to: ['Too long.'] } } })),
    );
    expect(await store.load()).toBe(false);
    expect(store.error()).toBe('Too long.');
    expect(store.loading()).toBe(false);
  });

  it('falls back to a translation key', async () => {
    api['getScadenzario'].mockReturnValue(throwError(() => new Error('offline')));
    await store.load();
    expect(store.error()).toBe('SCADENZARIO.LOAD_ERROR');
  });
});

describe('scadenzario helpers', () => {
  it('builds the translation key of a source', () => {
    expect(scadenzarioSourceKey('f24_delegation')).toBe('SCADENZARIO.SOURCE.F24_DELEGATION');
  });

  it('has no message for errors that are not HTTP errors', () => {
    expect(scadenzarioErrorMessage(new Error('x'))).toBeNull();
  });
});
