import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AttendanceApiService, AttendanceOvertimeRow, TranslateService } from '@core';
import { icons } from '../../icons-provider';
import { AttendanceApprovalsComponent } from './attendance-approvals.component';
import { AttendanceDirectory } from './attendance-directory.service';
import { clockEvent, correction, employee, timesheet, wrap } from './attendance.testing';

const translateSpy = {
  instant: vi.fn((key: string) => key),
  translate: vi.fn((key: string) => key),
  currentLanguage: signal('en'),
  locale: signal('en-GB'),
};
const messageSpy = { success: vi.fn(), error: vi.fn(), warning: vi.fn() };

const overtime = (
  id: string,
  name: string,
  overrides: Partial<AttendanceOvertimeRow> = {},
): AttendanceOvertimeRow => ({
  employee: { ...employee, id, full_name: name },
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
  corrections: [
    {
      request: correction({ requested_timestamp: '2026-03-02T16:30:00Z' }),
      original_events: [
        clockEvent(),
        clockEvent({ id: 'ev-2', event_type: 'break_start', occurred_at: '2026-03-02T11:30:00Z' }),
      ],
    },
  ],
  anomalies: [
    timesheet({
      id: 't-9',
      compliance_status: 'violation',
      status: 'anomaly_pending',
      compliance_anomalies: [{ code: 'MISSING_CLOCK_OUT', severity: 'warning', params: [] }],
    }),
  ],
  overtime: [
    overtime('e-1', 'Anna Rossi'),
    overtime('e-2', 'Bruno Bianchi', { can_close: false, anomaly_days: 2 }),
  ],
};

describe('AttendanceApprovalsComponent', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;

  beforeEach(() => {
    vi.clearAllMocks();
    api = {
      getApprovals: vi.fn(() => of(wrap(queue))),
      approveCorrection: vi.fn(() => of(wrap(correction({ status: 'approved' })))),
      rejectCorrection: vi.fn(() => of(wrap(correction({ status: 'rejected' })))),
      validateDay: vi.fn(() => of(wrap(timesheet()))),
      closeMonth: vi.fn(() => of(wrap({ closed: [], blocked: [] }))),
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: AttendanceApiService, useValue: api },
        {
          provide: AttendanceDirectory,
          useValue: {
            employees: signal([]),
            departments: signal([]),
            loading: signal(false),
            load: vi.fn(async () => undefined),
            nameOf: (id: string) => (id === 'e-2' ? 'Bruno Bianchi' : id),
          },
        },
        { provide: NzMessageService, useValue: messageSpy },
        { provide: TranslateService, useValue: translateSpy },
        provideNzIcons(icons),
      ],
    });
  });

  async function render() {
    const fixture = TestBed.createComponent(AttendanceApprovalsComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  it('shows the recorded punches next to the requested correction', async () => {
    const fixture = await render();
    const card = fixture.nativeElement.querySelector('[data-test="correction"]');

    expect(card.querySelector('[data-test="original"]').textContent).toContain('08:30 → 12:30');
    expect(card.querySelector('[data-test="requested"]').textContent).toContain('17:30');
    expect(fixture.componentInstance.correctionViews()[0].employeeName).toBe('Anna Rossi');
  });

  it('approves a correction', async () => {
    const fixture = await render();

    await fixture.componentInstance.approve(queue.corrections[0]);

    expect(api['approveCorrection']).toHaveBeenCalledWith('c-1');
    expect(messageSpy.success).toHaveBeenCalledWith('ATTENDANCE.MSG_CORRECTION_APPROVED');
  });

  it('does not reject without a reason of at least three characters', async () => {
    const fixture = await render();
    fixture.componentInstance.startReject(queue.corrections[0]);

    fixture.componentInstance.reason.set('  ok ');
    await fixture.componentInstance.reject();
    expect(api['rejectCorrection']).not.toHaveBeenCalled();

    fixture.componentInstance.reason.set('Not plausible');
    await fixture.componentInstance.reject();

    expect(api['rejectCorrection']).toHaveBeenCalledWith('c-1', 'Not plausible');
    expect(fixture.componentInstance.rejecting()).toBeNull();
  });

  it('explains the findings of a day and acknowledges it with an optional note', async () => {
    const fixture = await render();
    fixture.componentInstance.tab = 1;
    fixture.detectChanges();

    expect(fixture.componentInstance.store.anomalies()).toHaveLength(1);

    fixture.componentInstance.startAcknowledge(queue.anomalies[0]);
    fixture.componentInstance.reason.set('Checked');
    await fixture.componentInstance.acknowledge();

    expect(api['validateDay']).toHaveBeenCalledWith('t-9', 'Checked');
    expect(fixture.componentInstance.acknowledging()).toBeNull();
  });

  it('closes the month only for the employees that can be closed, with their allocations', async () => {
    const fixture = await render();
    fixture.componentInstance.setMode(queue.overtime[0], 'payroll_payout');
    fixture.componentInstance.setApproved(queue.overtime[0], 30);

    expect(fixture.componentInstance.closable(queue.overtime[0])).toBe(true);
    expect(fixture.componentInstance.closable(queue.overtime[1])).toBe(false);

    fixture.componentInstance.confirmOpen.set(true);
    await fixture.componentInstance.closeMonth();

    expect(api['closeMonth']).toHaveBeenCalledWith({
      year: fixture.componentInstance.store.year(),
      month: fixture.componentInstance.store.month(),
      employee_ids: ['e-1'],
      default_mode: 'time_bank_gleitzeit',
      allocations: [{ employee_id: 'e-1', mode: 'payroll_payout', approved_minutes: 30 }],
    });
    expect(fixture.componentInstance.confirmOpen()).toBe(false);
    expect(messageSpy.success).toHaveBeenCalledWith('ATTENDANCE.MSG_MONTH_CLOSED');
  });

  it('shows the closed and the blocked employees, the blocked ones with the text of their code', async () => {
    api['closeMonth'].mockReturnValue(
      of(
        wrap({
          closed: [
            {
              employee_id: 'e-1',
              closure_id: 'cl-1',
              approved_overtime_minutes: 60,
              compensation_mode: 'time_bank_gleitzeit',
              payout_minutes: 0,
            },
          ],
          blocked: [
            {
              employee_id: 'e-2',
              code: 'month_has_anomalies',
              context: { count: 2, dates: ['2026-02-03'] },
            },
          ],
        }),
      ),
    );
    translateSpy.instant.mockImplementation(
      (key: string, params?: Record<string, string | number>) =>
        params ? `${key} ${JSON.stringify(params)}` : key,
    );
    const fixture = await render();
    fixture.componentInstance.tab = 2;

    await fixture.componentInstance.closeMonth();
    fixture.detectChanges();

    expect(messageSpy.success).toHaveBeenCalledWith('ATTENDANCE.MSG_MONTH_CLOSED_PARTIALLY');
    expect(
      fixture.componentInstance.blockedText('month_has_anomalies', { count: 2, dates: ['x'] }),
    ).toBe('ATTENDANCE.ERR.month_has_anomalies {"count":2}');
    translateSpy.instant.mockImplementation((key: string) => key);
  });

  it('filters the queue by jurisdiction and moves between months', async () => {
    const fixture = await render();

    fixture.componentInstance.filter('IT');
    await vi.waitFor(() =>
      expect(api['getApprovals']).toHaveBeenLastCalledWith(
        fixture.componentInstance.store.year(),
        fixture.componentInstance.store.month(),
        'IT',
      ),
    );

    fixture.componentInstance.filter('');
    await vi.waitFor(() =>
      expect(api['getApprovals']).toHaveBeenLastCalledWith(
        fixture.componentInstance.store.year(),
        fixture.componentInstance.store.month(),
        undefined,
      ),
    );
  });
});
