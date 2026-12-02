import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '@env';
import { TimesheetMatrixStore } from './timesheet-matrix.store';
import { WeeklyMatrix } from './timesheets.models';

const DATES = [
  '2026-11-30',
  '2026-12-01',
  '2026-12-02',
  '2026-12-03',
  '2026-12-04',
  '2026-12-05',
  '2026-12-06',
];

function matrix(): WeeklyMatrix {
  return {
    period: {
      id: 'pe1',
      week_iso: '2026-W49',
      start_date: DATES[0],
      end_date: DATES[6],
      status: 'Draft',
      total_logged_hours: '8.00',
      billable_hours: '8.00',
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
        project_name: 'Project',
        project_number: 'P-1',
        wbs_node_id: null,
        wbs_name: null,
        ticket_id: null,
        ticket_label: null,
        activity_type_code: 'DEV',
        is_billable: true,
        total_hours: '8.00',
        cells: {
          [DATES[0]]: {
            entry_id: 'e1',
            hours: '8.00',
            description: 'work',
            approval_status: 'Pending',
            billing_status: 'Unbilled',
            internal_cost_rate: '50.00',
            external_billing_rate: '120.00',
            is_editable: true,
          },
        },
      },
    ],
    totals: {
      daily: {},
      total: '8.00',
      billable: '8.00',
      non_billable: '0.00',
      utilization_pct: '100',
    },
    attendance: {
      has_discrepancy: false,
      total: { attendance_hours: '8.00', logged_hours: '8.00', delta: '0.00', status: 'Matched' },
      daily: {
        [DATES[0]]: {
          attendance_hours: '8.00',
          logged_hours: '8.00',
          delta: '0.00',
          status: 'Matched',
        },
        [DATES[1]]: {
          attendance_hours: '8.00',
          logged_hours: '0.00',
          delta: '8.00',
          status: 'UnderLogged',
        },
      },
    },
  };
}

describe('TimesheetMatrixStore', () => {
  let store: TimesheetMatrixStore;
  let http: HttpTestingController;
  const url = `${environment.apiBaseUrl}/projects/timesheets/matrix`;

  async function loaded(): Promise<void> {
    const done = store.load('2026-W49');

    http
      .expectOne((request) => request.url === url && request.method === 'GET')
      .flush({ data: matrix() });
    await done;
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    store = TestBed.inject(TimesheetMatrixStore);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('loads the week and totals it', async () => {
    await loaded();

    expect(store.week()).toBe('2026-W49');
    expect(store.rows()).toHaveLength(1);
    expect(store.total()).toBe(8);
    expect(store.billable()).toBe(8);
    expect(store.nonBillable()).toBe(0);
    expect(store.utilization()).toBe(100);
    expect(store.dirty()).toBe(false);
  });

  it('recomputes totals, utilization and attendance with the hours being typed', async () => {
    await loaded();
    store.setHours('r1', DATES[1], 8);
    store.setBillable('r1', false);

    expect(store.dailyTotals()[DATES[1]]).toBe(8);
    expect(store.total()).toBe(16);
    expect(store.billable()).toBe(0);
    expect(store.nonBillable()).toBe(16);
    expect(store.utilization()).toBe(0);
    expect(store.dirty()).toBe(true);
    expect(store.reconciliation().find((day) => day.date === DATES[1])?.status).toBe('Matched');
    expect(store.reconciliation().find((day) => day.date === DATES[2])?.status).toBe('Matched');
  });

  it('flags the days that differ from the clocked attendance', async () => {
    await loaded();

    expect(store.hasDiscrepancy()).toBe(true);
    expect(store.reconciliation().find((day) => day.date === DATES[1])?.status).toBe('UnderLogged');
    expect(store.weekDelta()).toBe(8);

    store.setHours('r1', DATES[2], 3);

    expect(store.reconciliation().find((day) => day.date === DATES[2])?.status).toBe(
      'MissingAttendance',
    );
  });

  it('adds a row once and sends only the cells with hours', async () => {
    await loaded();
    const spec = {
      project_id: 'p2',
      project_name: 'Other',
      project_number: 'P-2',
      wbs_node_id: 'w1',
      wbs_name: '1 Phase',
      ticket_id: null,
      ticket_label: null,
      activity_type_code: 'MEET',
      is_billable: false,
    };

    expect(store.hasRow(spec)).toBe(false);
    store.addRow(spec);
    expect(store.hasRow(spec)).toBe(true);
    store.setHours(store.rows()[1].key, DATES[3], 1.5);
    store.setNote(store.rows()[1].key, DATES[3], 'kick-off');

    const payload = store.payload();

    expect(payload.week_iso).toBe('2026-W49');
    expect(payload.rows).toHaveLength(2);
    expect(payload.rows[0].cells).toEqual({ [DATES[0]]: { hours: 8, description: 'work' } });
    expect(payload.rows[1]).toMatchObject({
      project_id: 'p2',
      wbs_node_id: 'w1',
      is_billable: false,
      cells: { [DATES[3]]: { hours: 1.5, description: 'kick-off' } },
    });
  });

  it('saves the grid and clears the dirty flag', async () => {
    await loaded();
    store.setHours('r1', DATES[1], 2);

    const saved = store.save();
    const request = http.expectOne(
      (candidate) => candidate.url === url && candidate.method === 'PUT',
    );

    expect(request.request.body.rows[0].cells[DATES[1]].hours).toBe(2);
    request.flush({ data: matrix() });

    expect(await saved).toBe(true);
    expect(store.dirty()).toBe(false);
  });

  it('reports a failed save without losing the edits', async () => {
    await loaded();
    store.setHours('r1', DATES[1], 2);

    const saved = store.save();
    http
      .expectOne((candidate) => candidate.method === 'PUT')
      .flush({ message: 'no' }, { status: 500, statusText: 'Server Error' });

    expect(await saved).toBe(false);
    expect(store.error()).not.toBeNull();
    expect(store.dirty()).toBe(true);
    expect(store.rows()[0].hours[DATES[1]]).toBe(2);
  });

  it('locks the cells of an approved week', async () => {
    const approved = matrix();
    approved.period.status = 'Approved';
    approved.period.is_editable = false;

    const done = store.load('2026-W49');
    http.expectOne((request) => request.method === 'GET').flush({ data: approved });
    await done;

    expect(store.editable()).toBe(false);
    expect(store.isLocked(store.rows()[0], DATES[0])).toBe(true);
  });

  it('submits after saving the pending edits', async () => {
    await loaded();
    store.setHours('r1', DATES[1], 8);

    const submitted = store.submit(true, 'on site');
    http.expectOne((candidate) => candidate.method === 'PUT').flush({ data: matrix() });
    await Promise.resolve();
    await new Promise((resolve) => setTimeout(resolve));
    const request = http.expectOne(`${environment.apiBaseUrl}/projects/timesheets/periods/submit`);

    expect(request.request.body).toEqual({
      week_iso: '2026-W49',
      acknowledge_discrepancy: true,
      discrepancy_note: 'on site',
    });
    request.flush({
      data: { period: { ...matrix().period, status: 'Submitted', is_editable: false } },
    });
    await submitted;

    expect(store.status()).toBe('Submitted');
  });
});
