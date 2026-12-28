import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToolCalculatorsApiService } from '@core/api/tool-calculators-api.service';
import { ToolDraftsApiService } from '@core/api/tool-drafts-api.service';
import { toolDraftsApiMock } from '../../../../testing/tool-drafts';
import { TOOL_CALCULATION_DELAY_MS } from '../tool-calculation';
import { WorkingHoursComponent } from './working-hours.component';

const day = (date: string, extra: object = {}) => ({
  date,
  weekend: false,
  holiday: false,
  status: 'empty',
  minutes: null,
  ...extra,
});

const result = {
  from: '2026-03-02',
  to: '2026-03-08',
  days: [
    day('2026-03-02', { status: 'ok', minutes: 480 }),
    day('2026-03-03'),
    day('2026-03-04', { status: 'same_time' }),
    day('2026-03-05', { holiday: true }),
    day('2026-03-07', { weekend: true }),
  ],
  total_minutes: 480,
  total_decimal_hours: 8,
  days_worked: 1,
  holiday_count: 1,
  target_minutes: 2400,
  balance_minutes: -1920,
  wage: {
    hourly_rate: 25,
    vacation_percent: 8.33,
    holiday_percent: 0,
    thirteenth_percent: 0,
    base: 200,
    vacation: 16.66,
    holiday: 0,
    thirteenth: 0,
    gross: 216.66,
    effective_hourly_rate: 27.08,
  },
};

describe('WorkingHoursComponent', () => {
  let fixture: ComponentFixture<WorkingHoursComponent>;
  let component: WorkingHoursComponent;
  let api: {
    calculateWorkingHours: ReturnType<typeof vi.fn>;
    workingHoursPdf: ReturnType<typeof vi.fn>;
  };

  const rest = async () => {
    fixture.detectChanges();
    await vi.advanceTimersByTimeAsync(TOOL_CALCULATION_DELAY_MS);
    fixture.detectChanges();
  };

  const element = () => fixture.nativeElement as HTMLElement;
  const sent = () => api.calculateWorkingHours.mock.lastCall?.[0];

  beforeEach(async () => {
    vi.useFakeTimers();
    api = {
      calculateWorkingHours: vi.fn(() => of({ data: result })),
      workingHoursPdf: vi.fn(() => of(new Blob(['%PDF']))),
    };
    await TestBed.configureTestingModule({
      imports: [WorkingHoursComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ToolCalculatorsApiService, useValue: api },
        { provide: ToolDraftsApiService, useValue: toolDraftsApiMock() },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(WorkingHoursComponent);
    component = fixture.componentInstance;
    component['patch']({ anchor: '2026-03-04' });
    await rest();
  });

  afterEach(() => vi.useRealTimers());

  it('shows the days, the totals and the pay', () => {
    expect(element().querySelectorAll('tbody tr[data-date]')).toHaveLength(5);
    expect(element().querySelector('[data-testid="hours-result"]')).not.toBeNull();
    expect(element().textContent).toContain('TOOLS.WORKING_HOURS.STATUS_SAME_TIME');
    expect(element().textContent).toContain('TOOLS.WORKING_HOURS.PUBLIC_HOLIDAY');
  });

  it('sends the entries of the period with parsed numbers', async () => {
    component['patchDay']('2026-03-02', { start: '08:00', end: '17:00', pause: '1:00' });
    component['patchDay']('2026-03-03', { start: '08:00', pause: 'x' });
    component['patchDay']('2026-04-01', { start: '08:00', end: '09:00' });
    component['patch']({ contractHours: '40', rate: '25.5', holidayPercent: '51' });
    await rest();

    expect(sent()).toEqual(
      expect.objectContaining({
        days: [{ date: '2026-03-02', start: '08:00', end: '17:00', pause_minutes: 60 }],
        contract_weekly_hours: 40,
        hourly_rate: 25.5,
        holiday_percent: null,
      }),
    );
    expect(component['invalid']()).toEqual({ contract: false, rate: false, holiday: true });
  });

  it('copies the first hours to the empty working days and clears the period', () => {
    component['fillWeekdays']();
    expect(component['state']().days).toEqual({});

    component['patchDay']('2026-03-02', { start: '08:00', end: '17:00' });
    fixture.detectChanges();
    component['fillWeekdays']();

    expect(Object.keys(component['state']().days).sort()).toEqual([
      '2026-03-02',
      '2026-03-03',
      '2026-03-04',
    ]);

    component['patchDay']('2026-04-01', { start: '08:00' });
    component['clearPeriod']();
    expect(Object.keys(component['state']().days)).toEqual(['2026-04-01']);
  });

  it('moves between periods', () => {
    component['move'](1);

    expect(component['state']().anchor).toBe('2026-03-11');
  });

  it('asks nothing without a date', async () => {
    api.calculateWorkingHours.mockClear();

    component['patch']({ anchor: '' });
    await rest();

    expect(api.calculateWorkingHours).not.toHaveBeenCalled();
  });

  it('downloads the PDF and reports a refusal', () => {
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);
    URL.createObjectURL = vi.fn(() => 'blob:x');
    URL.revokeObjectURL = vi.fn();

    component['exportPdf']();
    expect(click).toHaveBeenCalled();
    expect(component['exporting']()).toBeNull();

    api.workingHoursPdf.mockReturnValue(throwError(() => new Error('refused')));
    component['exportPdf']();
    expect(component['exportFailed']()).toBe(true);
    click.mockRestore();
  });

  it('refills from a draft', () => {
    component['restore']({ canton: 'ZH', days: { '2026-03-02': { start: '07:00', end: 3 } } });

    expect(component['state']().canton).toBe('ZH');
    expect(component['state']().days['2026-03-02']).toEqual({ start: '07:00', end: '', pause: '' });
  });
});
