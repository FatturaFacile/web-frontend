import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DebtLeasingApiService } from '@core';
import { alerts, envelope, pfn } from './debt-leasing.fixtures';
import { PfnStore } from './pfn.store';

describe('PfnStore', () => {
  const api = { getPfn: vi.fn(), listAlerts: vi.fn() };
  let store: InstanceType<typeof PfnStore>;

  beforeEach(() => {
    Object.values(api).forEach((mock) => mock.mockReset());
    api.getPfn.mockReturnValue(of(envelope(pfn)));
    api.listAlerts.mockReturnValue(of(envelope(alerts)));
    TestBed.configureTestingModule({
      providers: [PfnStore, { provide: DebtLeasingApiService, useValue: api }],
    });
    store = TestBed.inject(PfnStore);
  });

  it('loads the position with the open guarantee alerts and derives the ladder and the composition', async () => {
    await store.load();

    expect(store.pfn()?.totals.net_financial_position).toBe('150000.00');
    expect(store.alerts()).toHaveLength(1);
    expect(store.ladder().map((bar) => bar.percent)).toEqual([50, 25, 100, 100]);
    expect(store.composition().map((share) => share.key)).toEqual([
      'loans',
      'mortgages',
      'leasing',
    ]);
    expect(store.hasUnconverted()).toBe(true);
    expect(store.loading()).toBe(false);
  });

  it('reloads with the date and the reporting currency the user chose', async () => {
    await store.load({ as_of: '2026-06-30', currency: 'CHF' });

    expect(api.getPfn).toHaveBeenLastCalledWith({ as_of: '2026-06-30', currency: 'CHF' });
    expect(store.filters()).toEqual({ as_of: '2026-06-30', currency: 'CHF' });
  });

  it('counts only the critical alerts for the banner colour', async () => {
    api.listAlerts.mockReturnValue(
      of(envelope([{ ...alerts[0], severity: 'critical' as const }, alerts[0]])),
    );

    await store.load();

    expect(store.criticalAlerts()).toHaveLength(1);
  });

  it('still shows the position when the alerts cannot be read', async () => {
    api.listAlerts.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 403 })));

    await store.load();

    expect(store.pfn()).not.toBeNull();
    expect(store.alerts()).toEqual([]);
    expect(store.error()).toBeNull();
  });

  it('maps a refusal to the key of its code', async () => {
    api.getPfn.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 500, error: { code: 'fiscal_period' } })),
    );

    await store.load();

    expect(store.error()).toBe('debtLeasing.error.fiscal_period');
    expect(store.loading()).toBe(false);
  });
});
