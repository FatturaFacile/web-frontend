import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nService, LeaseAccountingApiService, PermissionsService } from '@core';
import { icons } from '../../icons-provider';
import { LeaseListComponent } from './lease-list.component';
import { LeaseScheduleTableComponent } from './lease-schedule-table.component';

const message = { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() };
const i18n = { translate: vi.fn((key: string) => key), currentLanguage: signal('en') };
const permissions = { canWrite: vi.fn(() => true), canRead: vi.fn(() => true) };

function configure(api: Record<string, unknown>) {
  return TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      provideNzIcons(icons),
      { provide: LeaseAccountingApiService, useValue: api },
      { provide: NzMessageService, useValue: message },
      { provide: I18nService, useValue: i18n },
      { provide: PermissionsService, useValue: permissions },
    ],
  }).compileComponents();
}

describe('LeaseListComponent', () => {
  const api = { getContracts: vi.fn(), runPostings: vi.fn() };

  beforeEach(async () => {
    vi.clearAllMocks();
    permissions.canWrite.mockReturnValue(true);
    api.getContracts.mockReturnValue(of({ data: [], meta: { current_page: 1, last_page: 1, per_page: 20, total: 0 } }));
    await configure(api);
  });

  it('maps the filters to the query and leaves the unset ones out', () => {
    const fixture = TestBed.createComponent(LeaseListComponent);
    const component = fixture.componentInstance as unknown as {
      statusFilter: string | null;
      assetClassFilter: string | null;
      currencyFilter: string | null;
      grid: { setFilter: (filter: unknown) => void };
      applyFilters: () => void;
    };
    const setFilter = vi.spyOn(component.grid, 'setFilter');

    component.statusFilter = 'active';
    component.applyFilters();
    expect(setFilter).toHaveBeenLastCalledWith({ status: 'active', asset_class: undefined, currency: undefined });

    component.assetClassFilter = 'real_estate';
    component.currencyFilter = 'CHF';
    component.applyFilters();
    expect(setFilter).toHaveBeenLastCalledWith({ status: 'active', asset_class: 'real_estate', currency: 'CHF' });
  });

  it('follows the write permission of the leases area', () => {
    permissions.canWrite.mockReturnValue(false);
    const fixture = TestBed.createComponent(LeaseListComponent);

    expect((fixture.componentInstance as unknown as { canWrite: () => boolean }).canWrite()).toBe(false);
    expect(permissions.canWrite).toHaveBeenCalledWith('leases');
  });

  it('navigates to the lease and opens the form and the posting run', () => {
    const fixture = TestBed.createComponent(LeaseListComponent);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const component = fixture.componentInstance as unknown as {
      open: (lease: { id: string }) => void;
      openForm: () => void;
      openRun: () => void;
      formVisible: () => boolean;
      runVisible: () => boolean;
      results: { set: (value: never[]) => void; (): unknown[] };
    };

    component.open({ id: 'l1' });
    component.openForm();
    component.openRun();

    expect(navigate).toHaveBeenCalledWith(['/leases', 'l1']);
    expect(component.formVisible()).toBe(true);
    expect(component.runVisible()).toBe(true);
    expect(component.results()).toEqual([]);
  });

  it('posts the due periods, reports how many were booked and reloads the grid', () => {
    api.runPostings.mockReturnValue(
      of({
        data: [
          { contract_id: 'a', number: 'LS-1', posted_periods: 2, error: null },
          { contract_id: 'b', number: 'LS-2', posted_periods: 1, error: null },
        ],
      }),
    );
    const fixture = TestBed.createComponent(LeaseListComponent);
    const component = fixture.componentInstance as unknown as {
      grid: { reload: () => void };
      throughDate: string;
      running: () => boolean;
      results: () => unknown[];
      run: () => void;
    };
    const reload = vi.spyOn(component.grid, 'reload').mockImplementation(() => undefined);
    component.throughDate = '2027-06-30';

    component.run();

    expect(api.runPostings).toHaveBeenCalledWith('2027-06-30');
    expect(component.running()).toBe(false);
    expect(component.results()).toHaveLength(2);
    expect(i18n.translate).toHaveBeenCalledWith('LEASES.MSG_RUN_DONE', { count: 3 });
    expect(message.success).toHaveBeenCalled();
    expect(reload).toHaveBeenCalled();
  });

  it('reports an error and stops running when the posting fails', () => {
    api.runPostings.mockReturnValue(throwError(() => new Error('down')));
    const fixture = TestBed.createComponent(LeaseListComponent);
    const component = fixture.componentInstance as unknown as { running: () => boolean; run: () => void };

    component.run();

    expect(component.running()).toBe(false);
    expect(message.error).toHaveBeenCalledWith('LEASES.MSG_ERROR');
  });
});

describe('LeaseScheduleTableComponent', () => {
  const api = {};

  beforeEach(async () => {
    vi.clearAllMocks();
    await configure(api);
  });

  it('renders one column per roll-forward figure plus the status, and sorts amounts numerically', () => {
    const fixture = TestBed.createComponent(LeaseScheduleTableComponent);
    fixture.componentRef.setInput('lines', []);
    fixture.componentRef.setInput('currency', 'CHF');
    fixture.detectChanges();

    const columns = (
      fixture.componentInstance as unknown as {
        columns: () => { key: string; sortFn?: (a: never, b: never) => number }[];
      }
    ).columns();

    expect(columns.map((column) => column.key)).toEqual([
      'period_number',
      'period_start',
      'period_end',
      'opening_liability',
      'payment',
      'interest',
      'principal',
      'closing_liability',
      'rou_opening',
      'depreciation',
      'rou_closing',
      'status',
    ]);
    const interest = columns.find((column) => column.key === 'interest');
    expect(interest?.sortFn?.({ interest: '9.00' } as never, { interest: '10.00' } as never)).toBeLessThan(0);
  });
});
