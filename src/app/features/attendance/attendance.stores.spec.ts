import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AttendanceApiService } from '@core';
import { ApprovalsStore } from './attendance-approvals.store';
import { ClockStore } from './attendance-clock.store';
import { TimesheetStore } from './attendance-timesheet.store';
import {
  clockEvent,
  correction,
  employee,
  grid,
  status,
  timesheet,
  wrap,
} from './attendance.testing';
import { currentMonth, shiftMonth } from './attendance.util';

type ApiMock = Record<string, ReturnType<typeof vi.fn>>;

function configure(api: ApiMock): void {
  TestBed.configureTestingModule({
    providers: [
      ClockStore,
      TimesheetStore,
      ApprovalsStore,
      { provide: AttendanceApiService, useValue: api },
    ],
  });
}

describe('ClockStore', () => {
  let api: ApiMock;

  beforeEach(() => {
    api = {
      getStatus: vi.fn(() => of(wrap(status()))),
      clock: vi.fn(() => of(wrap({ event: clockEvent(), duplicate: false, timesheet: null }))),
      simplifiedDaily: vi.fn(() =>
        of(
          wrap({
            event: clockEvent({ event_type: 'simplified_daily_entry' }),
            duplicate: false,
            timesheet: null,
          }),
        ),
      ),
    };
    configure(api);
  });

  it('loads the status and the offset of the server clock', async () => {
    const store = TestBed.inject(ClockStore);

    await store.load();

    expect(store.status()?.state).toBe('clocked_out');
    expect(store.simplified()).toBe(false);
    expect(store.allowedActions()).toEqual(['clock_in']);
    expect(store.timeZone()).toBe('Europe/Zurich');
    expect(store.loading()).toBe(false);
    expect(Number.isFinite(store.serverOffsetMs())).toBe(true);
  });

  it('knows an employee under the simplified recording', async () => {
    api['getStatus'].mockReturnValue(
      of(wrap(status({ simplified_entry: true, allowed_actions: ['simplified_daily_entry'] }))),
    );
    const store = TestBed.inject(ClockStore);

    await store.load();

    expect(store.simplified()).toBe(true);
  });

  it('keeps the error when the status cannot be read', async () => {
    const failure = new Error('offline');
    api['getStatus'].mockReturnValue(throwError(() => failure));
    const store = TestBed.inject(ClockStore);

    await store.load();

    expect(store.loadError()).toBe(failure);
    expect(store.status()).toBeNull();
  });

  it('records a punch with the position read at the click and reloads the status', async () => {
    const store = TestBed.inject(ClockStore);

    const result = await store.punch('clock_in', 'on_site_office', {
      latitude: 46.0037,
      longitude: 8.9511,
      accuracy_meters: 12.4,
    });

    expect(result).toEqual({ ok: true });
    expect(api['clock']).toHaveBeenCalledWith({
      event_type: 'clock_in',
      work_mode: 'on_site_office',
      channel: 'web',
      latitude: 46.0037,
      longitude: 8.9511,
      accuracy_meters: 12,
    });
    expect(api['getStatus']).toHaveBeenCalledTimes(1);
    expect(store.lastEvent()?.event_type).toBe('clock_in');
    expect(store.acting()).toBe(false);
  });

  it('sends no position for a punch without one', async () => {
    const store = TestBed.inject(ClockStore);

    await store.punch('clock_out', 'remote_smart_working', null);

    expect(api['clock']).toHaveBeenCalledWith({
      event_type: 'clock_out',
      work_mode: 'remote_smart_working',
      channel: 'web',
    });
  });

  it('returns the refusal of a punch', async () => {
    const failure = new Error('refused');
    api['clock'].mockReturnValue(throwError(() => failure));
    const store = TestBed.inject(ClockStore);

    const result = await store.punch('clock_in', 'on_site_office', null);

    expect(result).toEqual({ ok: false, error: failure });
    expect(store.acting()).toBe(false);
  });

  it('records the daily duration of the simplified recording', async () => {
    const store = TestBed.inject(ClockStore);

    const result = await store.recordDay('2026-03-02', 480, 'on_site_office');

    expect(result.ok).toBe(true);
    expect(api['simplifiedDaily']).toHaveBeenCalledWith({
      work_date: '2026-03-02',
      duration_minutes: 480,
      work_mode: 'on_site_office',
      channel: 'web',
    });
  });
});

describe('TimesheetStore', () => {
  let api: ApiMock;

  beforeEach(() => {
    api = {
      getMonthlyTimesheet: vi.fn(() => of(wrap(grid()))),
      requestCorrection: vi.fn(() => of(wrap(correction()))),
      simplifiedDaily: vi.fn(() => of(wrap({}))),
    };
    configure(api);
  });

  it('loads the month on screen and derives the figures of the grid', async () => {
    const store = TestBed.inject(TimesheetStore);

    await store.setPeriod(2026, 3);

    expect(api['getMonthlyTimesheet']).toHaveBeenCalledWith(2026, 3, undefined);
    expect(store.days()).toHaveLength(2);
    expect(store.totals()?.worked_minutes).toBe(480);
    expect(store.simplified()).toBe(false);
    expect(store.closed()).toBe(false);
    expect(store.timeZone()).toBe('Europe/Zurich');
  });

  it('moves a month back across the turn of the year', async () => {
    const store = TestBed.inject(TimesheetStore);
    await store.setPeriod(2026, 1);

    await store.navigate(-1);

    expect(store.year()).toBe(2025);
    expect(store.month()).toBe(12);
    expect(api['getMonthlyTimesheet']).toHaveBeenLastCalledWith(2025, 12, undefined);
  });

  it('reads the timesheet of another employee for the personnel office', async () => {
    const store = TestBed.inject(TimesheetStore);
    await store.setPeriod(2026, 3);

    await store.setEmployee('e-9');

    expect(api['getMonthlyTimesheet']).toHaveBeenLastCalledWith(2026, 3, 'e-9');
  });

  it('files a correction for the employee on screen and reloads the grid', async () => {
    const store = TestBed.inject(TimesheetStore);
    await store.setPeriod(2026, 3);
    await store.setEmployee('e-9');
    api['getMonthlyTimesheet'].mockClear();

    const result = await store.requestCorrection({
      work_date: '2026-03-02',
      requested_event_type: 'clock_out',
      requested_timestamp: '2026-03-02T17:30',
      requested_work_mode: 'on_site_office',
      reason_code: 'forgot_to_clock',
    });

    expect(result.ok).toBe(true);
    expect(api['requestCorrection']).toHaveBeenCalledWith(
      expect.objectContaining({ employee_id: 'e-9', requested_timestamp: '2026-03-02T17:30' }),
    );
    expect(api['getMonthlyTimesheet']).toHaveBeenCalledTimes(1);
  });

  it('does not name the employee when the own timesheet is on screen', async () => {
    const store = TestBed.inject(TimesheetStore);

    await store.requestCorrection({
      work_date: '2026-03-02',
      requested_event_type: 'simplified_daily_entry',
      requested_duration_minutes: 480,
      requested_work_mode: 'on_site_office',
      reason_code: 'other',
    });

    expect(api['requestCorrection'].mock.calls[0][0]).not.toHaveProperty('employee_id');
  });

  it('recognises the simplified regimes and the closed month', async () => {
    api['getMonthlyTimesheet'].mockReturnValue(
      of(
        wrap(
          grid({
            profile: { ...grid().profile, effective_regime: 'simplified_art_73b' },
            closure: {
              id: 'cl-1',
              employee_id: 'e-1',
              year: 2026,
              month: 3,
              jurisdiction: 'CH',
              totals: {},
              payroll_payload: {},
              closed_by_user_id: null,
              closed_at: '2026-04-01T08:00:00Z',
            },
          }),
        ),
      ),
    );
    const store = TestBed.inject(TimesheetStore);

    await store.load();

    expect(store.simplified()).toBe(true);
    expect(store.closed()).toBe(true);
  });

  it('returns the refusal of a day entry', async () => {
    const failure = new Error('closed');
    api['simplifiedDaily'].mockReturnValue(throwError(() => failure));
    const store = TestBed.inject(TimesheetStore);

    const result = await store.recordDay('2026-03-02', 480, 'on_site_office');

    expect(result).toEqual({ ok: false, error: failure });
    expect(store.saving()).toBe(false);
  });
});

describe('ApprovalsStore', () => {
  const overtimeRow = (
    id: string,
    overrides: Record<string, unknown> = {},
  ): Record<string, unknown> => ({
    employee: { ...employee, id },
    jurisdiction: 'CH',
    worked_minutes: 9600,
    scheduled_minutes: 9000,
    delta_flextime_minutes: 120,
    ueberstunden_minutes: 60,
    ueberzeit_minutes: 0,
    italian_overtime_minutes: 0,
    overtime_minutes: 60,
    approved_overtime_minutes: 0,
    anomaly_days: 0,
    pending_corrections: 0,
    closed: false,
    closure_id: null,
    can_close: true,
    ...overrides,
  });

  const queue = {
    year: 2026,
    month: 2,
    corrections: [{ request: correction(), original_events: [clockEvent()] }],
    anomalies: [timesheet({ id: 't-9', compliance_status: 'violation' })],
    // PHP serialises a collection keyed by employee id as an object.
    overtime: {
      'e-1': overtimeRow('e-1'),
      'e-2': overtimeRow('e-2', { can_close: false }),
      'e-3': overtimeRow('e-3', { closed: true }),
    },
  };

  let api: ApiMock;

  beforeEach(() => {
    api = {
      getApprovals: vi.fn(() => of(wrap(queue))),
      approveCorrection: vi.fn(() => of(wrap(correction({ status: 'approved' })))),
      rejectCorrection: vi.fn(() => of(wrap(correction({ status: 'rejected' })))),
      validateDay: vi.fn(() => of(wrap(timesheet()))),
      closeMonth: vi.fn(() => of(wrap({ closed: [], blocked: [] }))),
    };
    configure(api);
  });

  it('opens on the month that just ended', () => {
    const store = TestBed.inject(ApprovalsStore);
    const current = currentMonth('Europe/Zurich');

    expect({ year: store.year(), month: store.month() }).toEqual(
      shiftMonth(current.year, current.month, -1),
    );
  });

  it('reads the queue, with the overtime keyed by employee as a list', async () => {
    const store = TestBed.inject(ApprovalsStore);

    await store.load();

    expect(store.corrections()).toHaveLength(1);
    expect(store.anomalies()).toHaveLength(1);
    expect(store.overtime()).toHaveLength(3);
    expect(store.closable().map((row) => row.employee.id)).toEqual(['e-1']);
    expect(store.closedCount()).toBe(1);
  });

  it('filters the queue by jurisdiction', async () => {
    const store = TestBed.inject(ApprovalsStore);

    await store.setJurisdiction('IT');

    expect(api['getApprovals']).toHaveBeenLastCalledWith(store.year(), store.month(), 'IT');
  });

  it('approves, rejects with a trimmed reason and acknowledges a day, reloading the queue each time', async () => {
    const store = TestBed.inject(ApprovalsStore);

    await store.approve('c-1');
    await store.reject('c-2', '  Not plausible  ');
    await store.acknowledge('t-9', '   ');
    await store.acknowledge('t-9', ' Checked with the employee ');

    expect(api['approveCorrection']).toHaveBeenCalledWith('c-1');
    expect(api['rejectCorrection']).toHaveBeenCalledWith('c-2', 'Not plausible');
    expect(api['validateDay']).toHaveBeenNthCalledWith(1, 't-9', undefined);
    expect(api['validateDay']).toHaveBeenNthCalledWith(2, 't-9', 'Checked with the employee');
    expect(api['getApprovals']).toHaveBeenCalledTimes(4);
  });

  it('closes the month with the allocation chosen for each employee', async () => {
    api['closeMonth'].mockReturnValue(
      of(
        wrap({
          closed: [
            {
              employee_id: 'e-1',
              closure_id: 'cl-1',
              approved_overtime_minutes: 30,
              compensation_mode: 'payroll_payout',
              payout_minutes: 30,
            },
          ],
          blocked: [{ employee_id: 'e-2', code: 'month_has_anomalies', context: { count: 2 } }],
        }),
      ),
    );
    const store = TestBed.inject(ApprovalsStore);
    store.setDefaultMode('time_bank_gleitzeit');
    store.setAllocation('e-1', { mode: 'payroll_payout', approvedMinutes: 30 });

    const result = await store.closeMonth(['e-1', 'e-2']);

    expect(result.ok).toBe(true);
    expect(api['closeMonth']).toHaveBeenCalledWith({
      year: store.year(),
      month: store.month(),
      employee_ids: ['e-1', 'e-2'],
      default_mode: 'time_bank_gleitzeit',
      allocations: [
        { employee_id: 'e-1', mode: 'payroll_payout', approved_minutes: 30 },
        { employee_id: 'e-2', mode: 'time_bank_gleitzeit', approved_minutes: null },
      ],
    });
    expect(store.closeResult()?.closed).toHaveLength(1);
    expect(store.closeResult()?.blocked[0].code).toBe('month_has_anomalies');
  });

  it('forgets the allocations and the result of the close when the month changes', async () => {
    const store = TestBed.inject(ApprovalsStore);
    store.setAllocation('e-1', { mode: 'payroll_payout' });
    await store.closeMonth(['e-1']);

    await store.navigate(-1);

    expect(store.allocations()).toEqual({});
    expect(store.closeResult()).toBeNull();
  });

  it('returns the refusal of a decision', async () => {
    const failure = new Error('forbidden');
    api['approveCorrection'].mockReturnValue(throwError(() => failure));
    const store = TestBed.inject(ApprovalsStore);

    const result = await store.approve('c-1');

    expect(result).toEqual({ ok: false, error: failure });
    expect(store.saving()).toBe(false);
  });
});
