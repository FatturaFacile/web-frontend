import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { QiCopqAnalytics, QualityInspectionApiService } from '@core';
import { CopqStore } from './copq.store';

const analytics = {
  kpis: {
    total_copq: 120.5,
    open_ncrs: 3,
    active_8d: 1,
    first_pass_yield_pct: 94.5,
    inspections_completed: 40,
    quarantine_stock_value: 800,
  },
  breakdown: { scrap: 50, rework: 40, administrative: 20.5, return: 10 },
  by_period: [],
  by_severity: [],
  by_source_type: [],
  by_disposition: [],
  by_product: [],
  by_supplier: [],
} as QiCopqAnalytics;

describe('CopqStore', () => {
  const api = { getCopqAnalytics: vi.fn() };
  let store: InstanceType<typeof CopqStore>;

  beforeEach(() => {
    api.getCopqAnalytics.mockReset();
    TestBed.configureTestingModule({
      providers: [CopqStore, { provide: QualityInspectionApiService, useValue: api }],
    });
    store = TestBed.inject(CopqStore);
  });

  it('loads the analytics of a period and lists the four cost buckets in display order', async () => {
    api.getCopqAnalytics.mockReturnValue(of({ success: true, message: '', data: analytics }));

    await store.load({ from: '2026-01-01', to: '2026-03-31' });

    expect(api.getCopqAnalytics).toHaveBeenCalledWith({ from: '2026-01-01', to: '2026-03-31' });
    expect(store.analytics()?.kpis.total_copq).toBe(120.5);
    expect(store.breakdown().map((bucket) => bucket.key)).toEqual([
      'scrap',
      'rework',
      'administrative',
      'return',
    ]);
    expect(store.breakdown()[0].value).toBe(50);
  });

  it('reloads with the last query and keeps an error key when the load fails', async () => {
    api.getCopqAnalytics.mockReturnValue(of({ success: true, message: '', data: analytics }));
    await store.load({ product_id: 'p' });
    await store.load();
    expect(api.getCopqAnalytics).toHaveBeenLastCalledWith({ product_id: 'p' });

    api.getCopqAnalytics.mockReturnValue(throwError(() => new Error('down')));
    await store.load();
    expect(store.error()).toBe('QI.M.error_generic');
    expect(store.loading()).toBe(false);
  });
});
