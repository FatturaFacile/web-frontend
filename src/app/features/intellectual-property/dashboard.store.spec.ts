import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { IntellectualPropertyApiService } from '@core';
import { IpDashboardStore } from './dashboard.store';
import { coverage, dashboard, traceability, wrap } from './intellectual-property.testing';

describe('IpDashboardStore', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let store: InstanceType<typeof IpDashboardStore>;

  beforeEach(() => {
    api = {
      getDashboard: vi.fn(() => of(wrap(dashboard))),
      getCoverageMap: vi.fn(() => of(wrap(coverage))),
      getTraceability: vi.fn(() => of(wrap(traceability))),
    };
    TestBed.configureTestingModule({
      providers: [IpDashboardStore, { provide: IntellectualPropertyApiService, useValue: api }],
    });
    store = TestBed.inject(IpDashboardStore);
  });

  it('loads the KPIs, the coverage map and the traceability matrix', async () => {
    await store.load();

    expect(store.dashboard()?.active_families).toBe(4);
    expect(store.coverage()).toHaveLength(3);
    expect(store.traceability()[0].code).toBe('FAM-1');
    expect(store.loading()).toBe(false);
    expect(store.error()).toBeNull();
  });

  it('lists the countries without a tile apart', async () => {
    await store.load();

    expect(store.otherCountries().map((entry) => entry.country_code)).toEqual(['BR']);
  });

  it('filters the filings table by the selected country and clears on a second click', async () => {
    await store.load();
    expect(store.filings()).toHaveLength(3);

    store.selectCountry('IT');
    expect(store.filings().map((row) => row.application_number)).toEqual(['IT0001']);
    expect(store.filings()[0].country_code).toBe('IT');

    store.selectCountry('IT');
    expect(store.selectedCountry()).toBeNull();
    expect(store.filings()).toHaveLength(3);
  });

  it('keeps what loaded and reports the translated error of what failed', async () => {
    api['getCoverageMap'].mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 500, error: { code: 'family_not_found' } })),
    );

    await store.load();

    expect(store.dashboard()).not.toBeNull();
    expect(store.coverage()).toEqual([]);
    expect(store.error()).toBe('intellectualProperty.error.family_not_found');
  });
});
