import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ControllingApiService, TranslateService } from '@core';
import { icons } from '../../icons-provider';
import { ControllingFilters } from './controlling-filters.service';
import { ControllingShellComponent } from './controlling-shell.component';

interface Option {
  id: string;
  label: string;
}

interface Internals {
  costCenters: () => Option[];
  jobs: () => Option[];
  exporting: () => boolean;
  tabs: { route: string; key: string }[];
  countries: string[];
  setTier: (tier: string) => void;
  setFacet: (key: string, value: string | null) => void;
  exportXlsx: () => void;
}

describe('ControllingShellComponent', () => {
  const api = { getCostCenterTree: vi.fn(), getJobs: vi.fn(), exportMargins: vi.fn() };
  const message = { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() };
  const translate = { instant: vi.fn((key: string) => key), translate: vi.fn((key: string) => key) };

  const tree = [
    {
      id: 'cc1',
      code: 'CC1',
      name: 'Production',
      children: [{ id: 'cc2', code: 'CC2', name: 'Assembly', children: [] }],
    },
    { id: 'cc3', code: 'CC3', name: 'Sales', children: [] },
  ];

  const create = (): { internals: Internals; filters: ControllingFilters } => {
    const fixture = TestBed.createComponent(ControllingShellComponent);
    fixture.detectChanges();
    return { internals: fixture.componentInstance as unknown as Internals, filters: TestBed.inject(ControllingFilters) };
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    api.getCostCenterTree.mockReturnValue(of({ data: tree }));
    api.getJobs.mockReturnValue(of({ data: [{ id: 'j1', code: 'J-01', name: 'Plant' }] }));
    await TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideNzIcons(icons),
        { provide: ControllingApiService, useValue: api },
        { provide: NzMessageService, useValue: message },
        { provide: TranslateService, useValue: translate },
      ],
    }).compileComponents();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('loads the cost centers of the fiscal year and flattens the tree with code and name', () => {
    const { internals, filters } = create();

    expect(api.getCostCenterTree).toHaveBeenCalledWith(filters.fiscalYear());
    expect(internals.costCenters()).toEqual([
      { id: 'cc1', label: 'CC1 Production' },
      { id: 'cc2', label: 'CC2 Assembly' },
      { id: 'cc3', label: 'CC3 Sales' },
    ]);
  });

  it('offers the jobs as code and name', () => {
    const { internals } = create();

    expect(internals.jobs()).toEqual([{ id: 'j1', label: 'J-01 Plant' }]);
  });

  it('lists the six workspace tabs and the five operating countries', () => {
    const { internals } = create();

    expect(internals.tabs.map((tab) => tab.route)).toEqual([
      'margins',
      'working-capital',
      'cost-centers',
      'variance',
      'budgets',
      'ledger',
    ]);
    expect(internals.countries).toEqual(['CH', 'IT', 'DE', 'FR', 'AT']);
  });

  it('writes the margin tier and the facets into the shared filters, and clears an emptied facet', () => {
    const { internals, filters } = create();

    internals.setTier('commercial');
    internals.setFacet('country_code', 'CH');
    expect(filters.tier()).toBe('commercial');
    expect(filters.query().country_code).toBe('CH');

    internals.setFacet('country_code', null);
    expect(filters.query().country_code).toBeUndefined();
  });

  it('exports the margins by product as xlsx named after the end of the period', () => {
    const blob = new Blob(['x']);
    api.exportMargins.mockReturnValue(of(blob));
    const createUrl = vi.fn(() => 'blob:margins');
    const revokeUrl = vi.fn();
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: createUrl, revokeObjectURL: revokeUrl }));
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    const { internals, filters } = create();
    filters.setRange('2027-01-01', '2027-03-31');

    internals.exportXlsx();

    expect(api.exportMargins).toHaveBeenCalledWith(expect.objectContaining({ group_by: 'product', date_to: '2027-03-31' }), 'xlsx');
    expect(createUrl).toHaveBeenCalledWith(blob);
    expect(click).toHaveBeenCalledOnce();
    expect(revokeUrl).toHaveBeenCalledWith('blob:margins');
    expect(internals.exporting()).toBe(false);
  });

  it('reports a failed export and lets the user try again', () => {
    api.exportMargins.mockReturnValue(throwError(() => new Error('down')));
    const { internals } = create();

    internals.exportXlsx();

    expect(internals.exporting()).toBe(false);
    expect(message.error).toHaveBeenCalledWith('CONTROLLING.EXPORT_FAILED');
  });
});
