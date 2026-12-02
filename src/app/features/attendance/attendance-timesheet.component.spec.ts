import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AttendanceApiService, PermissionsService, TranslateService } from '@core';
import { icons } from '../../icons-provider';
import { AttendanceDirectory } from './attendance-directory.service';
import { AttendanceTimesheetComponent } from './attendance-timesheet.component';
import { correction, day, grid, profile, timesheet, wrap } from './attendance.testing';

const translateSpy = {
  instant: vi.fn((key: string) => key),
  translate: vi.fn((key: string) => key),
  currentLanguage: signal('en'),
  locale: signal('en-GB'),
};
const messageSpy = { success: vi.fn(), error: vi.fn(), warning: vi.fn() };

describe('AttendanceTimesheetComponent', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let canManage: boolean;

  beforeEach(() => {
    vi.clearAllMocks();
    canManage = true;
    api = {
      getMonthlyTimesheet: vi.fn(() => of(wrap(grid()))),
      requestCorrection: vi.fn(() => of(wrap(correction()))),
      simplifiedDaily: vi.fn(() => of(wrap({}))),
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: AttendanceApiService, useValue: api },
        { provide: PermissionsService, useValue: { canRead: vi.fn(() => canManage) } },
        {
          provide: AttendanceDirectory,
          useValue: {
            employees: signal([
              { id: 'e-9', name: 'Bruno Bianchi', number: 'E-009', departmentId: null },
            ]),
            departments: signal([]),
            loading: signal(false),
            load: vi.fn(async () => undefined),
            nameOf: (id: string) => id,
          },
        },
        { provide: NzMessageService, useValue: messageSpy },
        { provide: TranslateService, useValue: translateSpy },
        provideNzIcons(icons),
      ],
    });
  });

  async function render() {
    const fixture = TestBed.createComponent(AttendanceTimesheetComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    await fixture.componentInstance.store.setPeriod(2026, 3);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  const text = (fixture: Awaited<ReturnType<typeof render>>): string =>
    fixture.nativeElement.textContent as string;

  it('shows a row per day with the punch timeline in the time zone of the establishment', async () => {
    const fixture = await render();
    const rows = fixture.nativeElement.querySelectorAll('[data-test="day-row"]');

    expect(rows).toHaveLength(2);
    expect(fixture.nativeElement.querySelector('[data-test="timeline"]').textContent).toBe(
      '08:30 → 12:30 | 13:30 → 17:30',
    );
    // 8:12 scheduled, 8:00 worked, 1:00 break, flextime -0:12.
    expect(text(fixture)).toContain('8:12');
    expect(text(fixture)).toContain('-0:12');
    expect(rows[1].classList).toContain('weekend');
  });

  it('shows the SECO regime badge of the employee', async () => {
    const fixture = await render();

    expect(fixture.nativeElement.querySelector('[data-test="regime"]').textContent).toContain(
      'ATTENDANCE.ENUM.SECO_REGIME.full_art_73',
    );
  });

  it('adds the totals of the month and the meal voucher marker', async () => {
    const fixture = await render();

    expect(fixture.nativeElement.querySelector('[data-test="totals"]').textContent).toContain(
      '8:00',
    );
    expect(fixture.nativeElement.querySelectorAll('[data-test="meal-voucher"]')).toHaveLength(1);
  });

  it('marks the days with findings and keeps their explanation for the popover', async () => {
    api['getMonthlyTimesheet'].mockReturnValue(
      of(
        wrap(
          grid({
            days: [
              day({
                timesheet: timesheet({
                  compliance_status: 'violation',
                  compliance_anomalies: [
                    {
                      code: 'CH_ARG_ART15_BREAK_SHORTFALL',
                      severity: 'violation',
                      params: {
                        worked_minutes: 480,
                        required_minutes: 30,
                        recorded_minutes: 0,
                        shortfall_minutes: 30,
                        deducted_minutes: 0,
                      },
                    },
                  ],
                }),
              }),
            ],
          }),
        ),
      ),
    );
    const fixture = await render();

    const compliance = fixture.nativeElement.querySelector('[data-test="compliance"]');
    expect(compliance.textContent).toContain('ATTENDANCE.ENUM.COMPLIANCE_STATUS.violation');
    expect(fixture.componentInstance.rows()[0].anomalies[0].code).toBe(
      'CH_ARG_ART15_BREAK_SHORTFALL',
    );
    expect(
      fixture.componentInstance.params(fixture.componentInstance.rows()[0].anomalies[0]),
    ).toEqual({
      worked_minutes: '8:00',
      required_minutes: '0:30',
      recorded_minutes: '0:00',
      shortfall_minutes: '0:30',
      deducted_minutes: '0:00',
    });
  });

  it('marks a pending correction and locks a month closed for payroll', async () => {
    api['getMonthlyTimesheet'].mockReturnValue(
      of(
        wrap(
          grid({
            days: [day({ pending_corrections: [correction()] })],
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
    const fixture = await render();

    expect(fixture.nativeElement.querySelector('[data-test="pending-correction"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('[data-test="locked"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('[data-test="closed"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('[data-test="correct"]')).toBeNull();
  });

  it('moves to the previous month through the API', async () => {
    const fixture = await render();

    await fixture.componentInstance.store.navigate(-1);

    expect(api['getMonthlyTimesheet']).toHaveBeenLastCalledWith(2026, 2, undefined);
  });

  it('lets the personnel office read the timesheet of another employee', async () => {
    const fixture = await render();
    expect(fixture.nativeElement.querySelector('nz-select')).not.toBeNull();

    fixture.componentInstance.pickEmployee('e-9');
    await vi.waitFor(() =>
      expect(api['getMonthlyTimesheet']).toHaveBeenLastCalledWith(2026, 3, 'e-9'),
    );

    fixture.componentInstance.pickEmployee('');
    await vi.waitFor(() =>
      expect(api['getMonthlyTimesheet']).toHaveBeenLastCalledWith(2026, 3, undefined),
    );
  });

  it('offers no employee picker to an employee without the attendance module', async () => {
    canManage = false;
    const fixture = await render();

    expect(fixture.componentInstance.manager).toBe(false);
    expect(fixture.nativeElement.querySelector('#timesheet-employee')).toBeNull();
  });

  it('files the correction of a day from the dialog and closes it', async () => {
    const fixture = await render();
    fixture.componentInstance.openCorrection(fixture.componentInstance.rows()[0]);

    await fixture.componentInstance.submitCorrection({
      work_date: '2026-03-02',
      requested_event_type: 'clock_out',
      requested_timestamp: '2026-03-02T17:30',
      requested_work_mode: 'on_site_office',
      reason_code: 'forgot_to_clock',
      notes: null,
    });

    expect(api['requestCorrection']).toHaveBeenCalledWith(
      expect.objectContaining({ requested_timestamp: '2026-03-02T17:30' }),
    );
    expect(fixture.componentInstance.correctionOpen()).toBe(false);
    expect(messageSpy.success).toHaveBeenCalledWith('ATTENDANCE.MSG_CORRECTION_SENT');
  });

  it('keeps the dialog open and shows the refusal when the correction fails', async () => {
    api['requestCorrection'].mockReturnValue(throwError(() => new Error('refused')));
    const fixture = await render();
    fixture.componentInstance.openCorrection(fixture.componentInstance.rows()[0]);

    await fixture.componentInstance.submitCorrection({
      work_date: '2026-03-02',
      requested_event_type: 'clock_out',
      requested_timestamp: '2026-03-02T17:30',
      requested_work_mode: 'on_site_office',
      reason_code: 'other',
    });

    expect(fixture.componentInstance.correctionOpen()).toBe(true);
    expect(messageSpy.error).toHaveBeenCalledWith('ATTENDANCE.ERR.generic');
  });

  it('records the daily duration inline for an employee under the simplified recording', async () => {
    api['getMonthlyTimesheet'].mockReturnValue(
      of(
        wrap(
          grid({
            profile: profile({ effective_regime: 'simplified_art_73b' }),
            days: [day({ events: [] })],
          }),
        ),
      ),
    );
    const fixture = await render();
    const row = fixture.componentInstance.rows()[0];

    expect(fixture.nativeElement.querySelector('[data-test="day-hours"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('[data-test="timeline"]')).toBeNull();
    expect(fixture.componentInstance.hoursOf(row)).toBe(8);

    fixture.componentInstance.setHours('2026-03-02', 7.5);
    await fixture.componentInstance.saveDay(row);

    expect(api['simplifiedDaily']).toHaveBeenCalledWith({
      work_date: '2026-03-02',
      duration_minutes: 450,
      work_mode: 'on_site_office',
      channel: 'web',
    });
  });
});
