import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { I18nService } from '@core/i18n/i18n.service';
import { SupplierMasterApiService } from '@data-access/procurement/supplier-master-api.service';
import { RegistryPage, RegistryRow } from '@domain/procurement/supplier-master.models';
import { en_US, provideNzI18n } from 'ng-zorro-antd/i18n';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { icons } from '../../../icons-provider';
import { SupplierRegistryPageComponent } from './supplier-registry-page.component';

/** The protected members the page exposes to its template, reachable from the spec. */
interface RegistryInternals {
  filters: () => Record<string, unknown>;
  pageIndex: () => number;
  sort: () => { field: string; direction: string };
  filterCount: () => number;
  setFilter: (key: 'country' | 'qualification_status' | 'rating_tier', value: string | null) => void;
  toggleCertification: (kind: 'expiring' | 'expired', checked: boolean) => void;
  togglePoBlocked: (checked: boolean) => void;
  clearFilters: () => void;
  onSearch: (term: string) => void;
  export: (format: 'csv' | 'xlsx' | 'pdf') => void;
  sortOrder: (field: string) => 'ascend' | 'descend' | null;
  identifier: (row: Record<string, string | null>) => string;
  blockReasons: (reasons: string[]) => string;
}

const ROW = {
  id: 'sup-1',
  company_name: 'Alpha Mechanics GmbH',
  supplier_code: 'SUP-001',
  uid_number: 'CHE-123.456.789',
  partita_iva: null,
  codice_fiscale: null,
  vat_number: null,
} as unknown as RegistryRow;

const PAGE = {
  data: [ROW],
  meta: { current_page: 1, per_page: 25, total: 1, last_page: 1 },
} as unknown as RegistryPage;

describe('SupplierRegistryPageComponent', () => {
  let fixture: ComponentFixture<SupplierRegistryPageComponent>;
  let page: RegistryInternals;
  let api: { registry: ReturnType<typeof vi.fn>; exportRegistry: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    vi.useFakeTimers();
    api = {
      registry: vi.fn().mockReturnValue(of(PAGE)),
      exportRegistry: vi.fn().mockReturnValue(of(new Blob(['x']))),
    };

    TestBed.configureTestingModule({
      imports: [SupplierRegistryPageComponent],
      providers: [
        provideRouter([]),
        provideNzIcons(icons),
        provideNzI18n(en_US),
        { provide: SupplierMasterApiService, useValue: api },
        {
          provide: I18nService,
          useValue: {
            currentLanguage: signal<'en'>('en'),
            translate: vi.fn((key: string) => key),
            instant: vi.fn((key: string) => key),
          },
        },
      ],
    });

    fixture = TestBed.createComponent(SupplierRegistryPageComponent);
    fixture.detectChanges();
    page = fixture.componentInstance as unknown as RegistryInternals;
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('loads the first registry page with the default sort on init', () => {
    expect(api.registry).toHaveBeenCalledTimes(1);
    expect(api.registry).toHaveBeenCalledWith({
      sort: 'company_name',
      direction: 'asc',
      page: 1,
      per_page: 25,
    });
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Alpha Mechanics GmbH');
  });

  it('re-queries from the first page when a filter is set and drops it again when cleared', () => {
    page.setFilter('country', 'CH');

    expect(page.filters()).toEqual({ country: 'CH' });
    expect(api.registry).toHaveBeenLastCalledWith(expect.objectContaining({ country: 'CH', page: 1 }));

    page.setFilter('country', null);
    expect(page.filters()).toEqual({});
  });

  it('applies the certification and purchase order block toggles as filters', () => {
    page.toggleCertification('expired', true);
    page.togglePoBlocked(true);

    expect(page.filters()).toEqual({ certification: 'expired', po_blocked: true });
    expect(page.filterCount()).toBe(2);

    page.toggleCertification('expired', false);
    page.togglePoBlocked(false);
    expect(page.filters()).toEqual({});
  });

  it('debounces the search box and sends the trimmed term once', () => {
    api.registry.mockClear();

    page.onSearch('alp');
    page.onSearch('alpha ');
    expect(api.registry).not.toHaveBeenCalled();

    vi.advanceTimersByTime(300);

    expect(api.registry).toHaveBeenCalledTimes(1);
    expect(api.registry).toHaveBeenCalledWith(expect.objectContaining({ search: 'alpha', page: 1 }));
  });

  it('clears filters and search in one step', () => {
    page.setFilter('rating_tier', 'A');
    page.onSearch('alpha');
    api.registry.mockClear();

    page.clearFilters();

    expect(page.filters()).toEqual({});
    expect(api.registry).toHaveBeenCalledWith({
      sort: 'company_name',
      direction: 'asc',
      page: 1,
      per_page: 25,
    });
  });

  it('exports with the active filters including the search text', () => {
    page.setFilter('country', 'IT');
    page.onSearch('rossi');

    page.export('xlsx');

    expect(api.exportRegistry).toHaveBeenCalledWith('xlsx', { country: 'IT', search: 'rossi' });
  });

  it('reports the sort order of the active column only', () => {
    expect(page.sortOrder('company_name')).toBe('ascend');
    expect(page.sortOrder('rating_score')).toBeNull();
  });

  it('shows the most specific tax identifier of a supplier', () => {
    expect(page.identifier({ uid_number: 'CHE-1', partita_iva: 'IT1', vat_number: null, codice_fiscale: null })).toBe('CHE-1');
    expect(page.identifier({ uid_number: null, partita_iva: 'IT1', vat_number: 'VAT', codice_fiscale: null })).toBe('IT1');
    expect(page.identifier({ uid_number: null, partita_iva: null, vat_number: null, codice_fiscale: 'RSSMRA' })).toBe('RSSMRA');
    expect(page.identifier({ uid_number: null, partita_iva: null, vat_number: null, codice_fiscale: null })).toBe('');
  });

  it('joins the translated block reasons for the tooltip', () => {
    expect(page.blockReasons(['certification_expired', 'rating_below_minimum'])).toContain(' / ');
  });
});
