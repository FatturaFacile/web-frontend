import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideNzDateFnsAdapter } from 'ng-zorro-antd/core/time';
import { NzMessageService } from 'ng-zorro-antd/message';
import { afterEach, describe, expect, it } from 'vitest';
import { TranslateService } from '@core';
import { TimesheetMatrixComponent } from './timesheet-matrix.component';
import { TimesheetMatrixStore } from './timesheet-matrix.store';
import { TimesheetOptions, WeeklyMatrix } from './timesheets.models';

const DATES = [
  '2026-11-30',
  '2026-12-01',
  '2026-12-02',
  '2026-12-03',
  '2026-12-04',
  '2026-12-05',
  '2026-12-06',
];

const MATRIX: WeeklyMatrix = {
  period: {
    id: null,
    week_iso: '2026-W49',
    start_date: DATES[0],
    end_date: DATES[6],
    status: 'Draft',
    total_logged_hours: '0.00',
    billable_hours: '0.00',
    non_billable_hours: '0.00',
    rejection_reason: null,
    line_manager_approved_by: null,
    line_manager_approved_at: null,
    is_editable: true,
  },
  days: DATES.map((date, index) => ({ date, weekday: index + 1 })),
  rows: [
    {
      key: 'r1',
      project_id: 'p1',
      project_name: 'Website',
      project_number: 'P-100',
      wbs_node_id: null,
      wbs_name: null,
      ticket_id: null,
      ticket_label: null,
      activity_type_code: 'DEV',
      is_billable: true,
      total_hours: '0.00',
      cells: {},
    },
    {
      key: 'r2',
      project_id: 'p2',
      project_name: 'Internal',
      project_number: 'P-200',
      wbs_node_id: null,
      wbs_name: null,
      ticket_id: null,
      ticket_label: null,
      activity_type_code: 'MEET',
      is_billable: false,
      total_hours: '0.00',
      cells: {},
    },
  ],
  totals: {
    daily: {},
    total: '0.00',
    billable: '0.00',
    non_billable: '0.00',
    utilization_pct: '0',
  },
  attendance: {
    has_discrepancy: false,
    total: { attendance_hours: '8.00', logged_hours: '0.00', delta: '8.00', status: 'UnderLogged' },
    daily: {
      [DATES[0]]: {
        attendance_hours: '8.00',
        logged_hours: '0.00',
        delta: '8.00',
        status: 'UnderLogged',
      },
    },
  },
};

const OPTIONS: TimesheetOptions = {
  projects: [],
  activity_types: [{ code: 'DEV', label_key: 'PROJECT_TIMESHEETS.ACTIVITY' }],
  currencies: ['CHF', 'EUR'],
  expense_categories: [],
  default_mileage_rate: '0.70',
};

let fixture: ComponentFixture<TimesheetMatrixComponent> | null = null;

async function render() {
  TestBed.resetTestingModule();
  await TestBed.configureTestingModule({
    imports: [TimesheetMatrixComponent],
    providers: [
        provideNzDateFnsAdapter(),
      provideHttpClient(),
      provideHttpClientTesting(),
      provideRouter([]),
      NzMessageService,
      {
        provide: TranslateService,
        useValue: {
          currentLanguage: signal('en'),
          locale: signal('en-CH'),
          translate: (key: string) => key,
          instant: (key: string) => key,
        },
      },
    ],
  }).compileComponents();

  fixture = TestBed.createComponent(TimesheetMatrixComponent);
  const http = TestBed.inject(HttpTestingController);

  fixture.detectChanges();
  http.expectOne((request) => request.url.endsWith('/timesheets/matrix')).flush({ data: MATRIX });
  http.expectOne((request) => request.url.endsWith('/timesheets/options')).flush({ data: OPTIONS });
  await fixture.whenStable();
  fixture.detectChanges();

  return {
    http,
    store: TestBed.inject(TimesheetMatrixStore),
    element: fixture.nativeElement as HTMLElement,
  };
}

function type(input: HTMLInputElement, text: string): void {
  input.value = text;
  input.dispatchEvent(new Event('change'));
}

describe('TimesheetMatrixComponent', () => {
  afterEach(() => {
    fixture?.destroy();
    fixture = null;
    TestBed.resetTestingModule();
  });

  it('draws a cell per row and day', async () => {
    const { element } = await render();

    expect(element.querySelectorAll('input.ts-input')).toHaveLength(14);
    expect(element.querySelector('[data-testid="ts-week"]')?.textContent).toContain('2026-W49');
  });

  it('accepts 1.5, 1:30 and 90m and totals the footer', async () => {
    const { element, store } = await render();
    const cell = (row: number, column: number) =>
      element.querySelector(`#ts-cell-${row}-${column}`) as HTMLInputElement;

    type(cell(0, 0), '1.5');
    type(cell(0, 1), '1:30');
    type(cell(1, 0), '90m');
    fixture?.detectChanges();

    expect(store.total()).toBe(4.5);
    expect(store.billable()).toBe(3);
    expect(store.nonBillable()).toBe(1.5);
    expect(cell(0, 1).value).toBe('1.5');
    expect(element.querySelector('[data-testid="ts-grand-total"]')?.textContent?.trim()).toBe(
      '4.5',
    );
    expect(element.querySelector('[data-testid="ts-billable"]')?.textContent?.trim()).toBe('3');
    expect(element.querySelector('[data-testid="ts-utilization"]')?.textContent).toContain('66.7');
  });

  it('marks an invalid duration and keeps it out of the totals', async () => {
    const { element, store } = await render();
    const cell = element.querySelector('#ts-cell-0-0') as HTMLInputElement;

    type(cell, 'abc');
    fixture?.detectChanges();

    expect(cell.getAttribute('aria-invalid')).toBe('true');
    expect(store.total()).toBe(0);

    type(cell, '2');
    fixture?.detectChanges();

    expect(cell.getAttribute('aria-invalid')).toBeNull();
    expect(store.total()).toBe(2);
  });

  it('moves between cells with the arrow keys and Enter', async () => {
    const { element } = await render();
    const cell = (row: number, column: number) =>
      element.querySelector(`#ts-cell-${row}-${column}`) as HTMLInputElement;

    cell(0, 0).focus();
    cell(0, 0).dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }),
    );
    expect(document.activeElement).toBe(cell(1, 0));

    cell(1, 0).dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }),
    );
    expect(document.activeElement).toBe(cell(1, 1));

    cell(1, 1).dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true, cancelable: true }),
    );
    expect(document.activeElement).toBe(cell(0, 1));

    cell(0, 1).value = '3';
    cell(0, 1).dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }),
    );
    expect(document.activeElement).toBe(cell(1, 1));
    expect(cell(0, 1).value).toBe('3');
  });

  it('shows the attendance badges and the mismatch banner', async () => {
    const { element } = await render();

    expect(
      element.querySelector('[data-testid="ts-reconciliation"] [data-status="UnderLogged"]'),
    ).not.toBeNull();
    expect(
      element.querySelector('[data-testid="ts-reconciliation"] [data-status="Matched"]'),
    ).not.toBeNull();
  });

  it('asks for confirmation before submitting a week that differs from the attendance', async () => {
    const { element, store, http } = await render();
    const cell = element.querySelector('#ts-cell-0-1') as HTMLInputElement;

    type(cell, '6');
    fixture?.detectChanges();
    expect(store.hasDiscrepancy()).toBe(true);

    await fixture?.componentInstance.submit();

    expect(fixture?.componentInstance.discrepancyOpen()).toBe(true);
    http.expectNone((request) => request.url.endsWith('/periods/submit'));
  });

  it('refuses to submit an empty week', async () => {
    const { http } = await render();

    await fixture?.componentInstance.submit();

    expect(fixture?.componentInstance.discrepancyOpen()).toBe(false);
    http.expectNone((request) => request.url.endsWith('/periods/submit'));
  });
});
