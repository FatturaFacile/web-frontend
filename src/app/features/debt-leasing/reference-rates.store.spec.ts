import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DebtLeasingApiService } from '@core';
import { envelope, rate } from './debt-leasing.fixtures';
import { ReferenceRatesStore } from './reference-rates.store';

describe('ReferenceRatesStore', () => {
  const api = {
    listReferenceRates: vi.fn(),
    saveReferenceRates: vi.fn(),
    deleteReferenceRate: vi.fn(),
  };
  let store: InstanceType<typeof ReferenceRatesStore>;

  beforeEach(() => {
    Object.values(api).forEach((mock) => mock.mockReset());
    api.listReferenceRates.mockReturnValue(of(envelope([rate], { total: 1 })));
    TestBed.configureTestingModule({
      providers: [ReferenceRatesStore, { provide: DebtLeasingApiService, useValue: api }],
    });
    store = TestBed.inject(ReferenceRatesStore);
  });

  it('filters the fixings by benchmark and dates', async () => {
    await store.load({ benchmark: 'saron', from: '2026-01-01', to: '2026-12-31' });

    expect(api.listReferenceRates).toHaveBeenCalledWith({
      benchmark: 'saron',
      from: '2026-01-01',
      to: '2026-12-31',
    });
    expect(store.rates()).toHaveLength(1);
  });

  it('saves the rates in bulk and keeps how many loans were recalculated', async () => {
    api.saveReferenceRates.mockReturnValue(of(envelope({ saved: 2, recalculated_loans: 3 })));

    const outcome = await store.save([
      { benchmark: 'saron', fixing_date: '2026-11-30', rate_percent: '0.45' },
      { benchmark: 'euribor_3m', fixing_date: '2026-11-30', rate_percent: '2.1' },
    ]);

    expect(outcome.ok).toBe(true);
    expect(store.lastResult()).toEqual({ saved: 2, recalculated_loans: 3 });
    expect(api.listReferenceRates).toHaveBeenCalledTimes(1);
  });

  it('reports a refused fixing and keeps no result', async () => {
    api.saveReferenceRates.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 422,
            error: { errors: { 'rates.0.rate_percent': ['The rate must be at most 100.'] } },
          }),
      ),
    );

    const outcome = await store.save([
      { benchmark: 'saron', fixing_date: '2026-11-30', rate_percent: '500' },
    ]);

    expect(outcome.ok).toBe(false);
    expect(outcome.detail).toBe('The rate must be at most 100.');
    expect(store.lastResult()).toBeNull();
    expect(store.saving()).toBe(false);
  });

  it('deletes a fixing and reloads the list', async () => {
    api.deleteReferenceRate.mockReturnValue(of(envelope(null)));

    const outcome = await store.remove(rate.id);

    expect(outcome.ok).toBe(true);
    expect(api.deleteReferenceRate).toHaveBeenCalledWith(rate.id);
    expect(api.listReferenceRates).toHaveBeenCalledTimes(1);
  });
});
