import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AttendanceApiService, AttendancePosition, TranslateService } from '@core';
import { icons } from '../../icons-provider';
import { AttendanceClockWidgetComponent } from './attendance-clock-widget.component';
import { ATTENDANCE_POSITION_READER } from './attendance-position';
import { clockEvent, status, wrap } from './attendance.testing';

const translateSpy = {
  instant: vi.fn((key: string) => key),
  translate: vi.fn((key: string) => key),
  currentLanguage: signal('en'),
  locale: signal('en-GB'),
};
const messageSpy = { success: vi.fn(), error: vi.fn(), warning: vi.fn() };

const inside: AttendancePosition = { latitude: 46.0037, longitude: 8.9511, accuracy_meters: 12.4 };

describe('AttendanceClockWidgetComponent', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let reader: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
    vi.setSystemTime(new Date('2026-03-02T10:00:00Z'));
    reader = vi.fn(async () => inside);
    api = {
      getStatus: vi.fn(() => of(wrap(status()))),
      clock: vi.fn(() =>
        of(
          wrap({
            event: clockEvent({ is_within_geofence: true }),
            duplicate: false,
            timesheet: null,
          }),
        ),
      ),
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
    TestBed.configureTestingModule({
      providers: [
        { provide: AttendanceApiService, useValue: api },
        { provide: NzMessageService, useValue: messageSpy },
        { provide: TranslateService, useValue: translateSpy },
        { provide: ATTENDANCE_POSITION_READER, useValue: reader },
        provideNzIcons(icons),
      ],
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  async function render() {
    const fixture = TestBed.createComponent(AttendanceClockWidgetComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  const working = () =>
    status({
      state: 'working',
      work_mode: 'on_site_office',
      current_interval_started_at: '2026-03-02T09:00:00Z',
      closed_worked_minutes: 120,
      allowed_actions: ['break_start', 'clock_out'],
      server_time: '2026-03-02T10:00:00Z',
    });

  it('shows the live timer: closed minutes plus the open interval, ticking every second', async () => {
    api['getStatus'].mockReturnValue(of(wrap(working())));
    const fixture = await render();
    const timer = () =>
      fixture.nativeElement.querySelector('[data-test="timer"]').textContent.trim();

    expect(timer()).toBe('03:00:00');

    vi.advanceTimersByTime(5000);
    fixture.detectChanges();

    expect(timer()).toBe('03:00:05');
  });

  it('offers only the punches the status allows', async () => {
    const fixture = await render();
    const buttons = (): string[] =>
      [...fixture.nativeElement.querySelectorAll('[data-test="actions"] button')].map(
        (button: HTMLElement) => button.getAttribute('data-test') ?? '',
      );

    expect(buttons()).toEqual(['punch-clock_in']);

    api['getStatus'].mockReturnValue(of(wrap(working())));
    await fixture.componentInstance.store.load();
    fixture.detectChanges();

    expect(buttons()).toEqual(['punch-break_start', 'punch-clock_out']);
  });

  it('reads the position at the click and sends it with the punch', async () => {
    const fixture = await render();
    fixture.componentInstance.locationOn.set(true);

    await fixture.componentInstance.punch('clock_in');

    expect(reader).toHaveBeenCalledTimes(1);
    expect(api['clock']).toHaveBeenCalledWith({
      event_type: 'clock_in',
      work_mode: 'on_site_office',
      channel: 'web',
      latitude: 46.0037,
      longitude: 8.9511,
      accuracy_meters: 12,
    });
    expect(messageSpy.success).toHaveBeenCalledWith('ATTENDANCE.MSG_PUNCH_RECORDED');
    expect(fixture.componentInstance.badge()).toBe('inside');
  });

  it('does not read the position when the employee did not ask for it', async () => {
    const fixture = await render();
    fixture.componentInstance.locationOn.set(false);

    await fixture.componentInstance.punch('clock_in');

    expect(reader).not.toHaveBeenCalled();
    expect(api['clock'].mock.calls[0][0]).not.toHaveProperty('latitude');
  });

  it('never reads the position for remote working and says so', async () => {
    // After the punch the store reloads the status, which carries the remote mode of the shift just started.
    api['getStatus'].mockImplementation(() =>
      of(wrap(status({ work_mode: 'remote_smart_working' }))),
    );
    const fixture = await render();
    fixture.componentInstance.locationOn.set(true);
    fixture.componentInstance.mode.set('remote_smart_working');
    fixture.detectChanges();

    await fixture.componentInstance.punch('clock_in');
    await fixture.componentInstance.checkPosition();

    expect(fixture.componentInstance.usesLocation()).toBe(false);
    expect(fixture.nativeElement.querySelector('[data-test="check-position"]')).toBeNull();
    expect(
      fixture.nativeElement.querySelector('[data-test="privacy-notice"]').textContent,
    ).toContain('ATTENDANCE.LOCATION_REMOTE_NOTE');
    expect(api['clock'].mock.calls[0][0]).not.toHaveProperty('latitude');
  });

  it('punches without a position and warns when the browser refuses it', async () => {
    reader.mockResolvedValue(null);
    const fixture = await render();
    fixture.componentInstance.locationOn.set(true);

    await fixture.componentInstance.punch('clock_in');

    expect(messageSpy.warning).toHaveBeenCalledWith('ATTENDANCE.LOCATION_UNAVAILABLE');
    expect(api['clock']).toHaveBeenCalledTimes(1);
  });

  it('checks the position against the sites without punching', async () => {
    const fixture = await render();

    await fixture.componentInstance.checkPosition();
    fixture.detectChanges();

    expect(api['clock']).not.toHaveBeenCalled();
    expect(fixture.componentInstance.precheck()?.state).toBe('inside');
    expect(fixture.nativeElement.querySelector('[data-test="precheck"]')).not.toBeNull();
  });

  it('shows the privacy notice of the position', async () => {
    const fixture = await render();

    expect(
      fixture.nativeElement.querySelector('[data-test="privacy-notice"]').textContent,
    ).toContain('TIMBRATURE.PRIVACY.GPS_DISCLOSURE');
  });

  it('shows the refusal of the API through its dictionary key', async () => {
    api['clock'].mockReturnValue(
      throwError(
        () => new HttpErrorResponse({ status: 422, error: { code: 'already_clocked_in' } }),
      ),
    );
    translateSpy.instant.mockImplementation((key: string) => `text of ${key}`);
    const fixture = await render();

    await fixture.componentInstance.punch('clock_in');

    expect(messageSpy.error).toHaveBeenCalledWith('text of ATTENDANCE.ERR.already_clocked_in');
    translateSpy.instant.mockImplementation((key: string) => key);
  });

  it('asks for a daily duration instead of punches under the simplified recording', async () => {
    api['getStatus'].mockReturnValue(
      of(wrap(status({ simplified_entry: true, allowed_actions: ['simplified_daily_entry'] }))),
    );
    const fixture = await render();

    expect(fixture.nativeElement.querySelector('[data-test="simplified-hint"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('[data-test="actions"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('[data-test="timer"]')).toBeNull();

    fixture.componentInstance.dayDate.set('2026-03-02');
    fixture.componentInstance.dayHours.set(7.5);
    await fixture.componentInstance.recordDay();

    expect(api['simplifiedDaily']).toHaveBeenCalledWith({
      work_date: '2026-03-02',
      duration_minutes: 450,
      work_mode: 'on_site_office',
      channel: 'web',
    });
    expect(messageSpy.success).toHaveBeenCalledWith('ATTENDANCE.MSG_DAY_RECORDED');
  });

  it('does not record a daily duration without hours', async () => {
    api['getStatus'].mockReturnValue(
      of(wrap(status({ simplified_entry: true, allowed_actions: ['simplified_daily_entry'] }))),
    );
    const fixture = await render();

    await fixture.componentInstance.recordDay();

    expect(api['simplifiedDaily']).not.toHaveBeenCalled();
  });

  it('shows the telework quota with the colour of its tone only for a cross-border commuter', async () => {
    const fixture = await render();
    expect(fixture.nativeElement.querySelector('[data-test="telework"]')).toBeNull();

    api['getStatus'].mockReturnValue(
      of(
        wrap(
          status({
            telework: {
              applicable: true,
              telework_days: 15,
              working_days: 60,
              percentage: 26,
              maximum_percentage: 25,
              warning_percentage: 20,
              year: 2026,
            },
          }),
        ),
      ),
    );
    await fixture.componentInstance.store.load();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[data-test="telework"]')).not.toBeNull();
    expect(fixture.componentInstance.teleworkColor()).toBe('#f5222d');
    expect(fixture.componentInstance.teleworkPercent()).toBe(100);
  });

  it('shows the balances: flextime, meal vouchers and Ueberzeit for Switzerland', async () => {
    const fixture = await render();
    const kpis = fixture.nativeElement.querySelector('[data-test="kpis"]').textContent as string;

    expect(kpis).toContain('+1:30');
    expect(kpis).toContain('ATTENDANCE.KPI_FLEXTIME_CH');
    expect(kpis).toContain('ATTENDANCE.KPI_UEBERZEIT');
    expect(kpis).toContain('ATTENDANCE.KPI_MEAL_VOUCHERS');
  });
});
