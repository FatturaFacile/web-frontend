import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToolCalculatorsApiService } from '@core/api/tool-calculators-api.service';
import { ToolDraftsApiService } from '@core/api/tool-drafts-api.service';
import { toolDraftsApiMock } from '../../../../testing/tool-drafts';
import { TOOL_CALCULATION_DELAY_MS } from '../tool-calculation';
import { TeleworkComponent } from './telework.component';

const totals = {
  month: null,
  work_days: 3,
  office_days: 3,
  home_days: 0,
  half_days: 0,
  trip_days: 0,
  off_days: 0,
  work_hours: 24,
  home_hours: 0,
  share_percent: 26,
  level: 'tax',
};

const result = {
  year: 2026,
  rules: {
    valid_from: '2024-01-01',
    tax_limit_percent: 25,
    social_security_threshold_percent: 50,
    maximum_non_return_days: 45,
  },
  totals,
  days_left: -1.5,
  hours_left: -12,
  trip_limit_exceeded: true,
  months: [{ ...totals, month: 3, share_percent: null }],
  calendar: [
    { date: '2026-03-05', kind: 'office', default_kind: 'office', holiday: false },
    { date: '2026-03-06', kind: 'office', default_kind: 'office', holiday: false },
    { date: '2026-03-07', kind: 'none', default_kind: 'none', holiday: true },
    { date: '2026-03-13', kind: 'office', default_kind: 'office', holiday: false },
  ],
};

describe('TeleworkComponent', () => {
  let fixture: ComponentFixture<TeleworkComponent>;
  let component: TeleworkComponent;
  let api: {
    calculateTelework: ReturnType<typeof vi.fn>;
    teleworkPdf: ReturnType<typeof vi.fn>;
  };

  const rest = async () => {
    fixture.detectChanges();
    await vi.advanceTimersByTimeAsync(TOOL_CALCULATION_DELAY_MS);
    fixture.detectChanges();
  };

  const element = () => fixture.nativeElement as HTMLElement;
  const day = (date: string) =>
    element().querySelector<HTMLButtonElement>(`button[data-date="${date}"]`);

  beforeEach(async () => {
    vi.useFakeTimers();
    api = {
      calculateTelework: vi.fn(() => of({ data: result })),
      teleworkPdf: vi.fn(() => of(new Blob(['%PDF']))),
    };
    await TestBed.configureTestingModule({
      imports: [TeleworkComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ToolCalculatorsApiService, useValue: api },
        { provide: ToolDraftsApiService, useValue: toolDraftsApiMock() },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(TeleworkComponent);
    component = fixture.componentInstance;
    component['patch']({ year: 2026 });
    await rest();
  });

  afterEach(() => vi.useRealTimers());

  it('always shows that it is not legal or tax advice', () => {
    expect(element().querySelector('[data-testid="telework-notice"]')).not.toBeNull();
    expect(element().querySelector('[data-testid="telework-level"]')).not.toBeNull();
    expect(element().textContent).toContain('TOOLS.TELEWORK.LEVEL_TAX');
    expect(element().textContent).toContain('TOOLS.TELEWORK.TRIPS_EXCEEDED');
  });

  it('paints a day with the brush and resets it', async () => {
    day('2026-03-05')?.click();
    await rest();

    expect(component['state']().days).toEqual({ '2026-03-05': 'home' });
    expect(day('2026-03-05')?.classList).toContain('kind-home');
    expect(api.calculateTelework).toHaveBeenLastCalledWith(
      expect.objectContaining({ year: 2026, days: [{ date: '2026-03-05', kind: 'home' }] }),
    );

    component['brush'].set('default');
    day('2026-03-05')?.click();
    expect(component['state']().days).toEqual({});
  });

  it('applies the brush to a weekday and clears the year', () => {
    component['weekday'].set(5);
    component['paintWeekday']();

    expect(Object.keys(component['state']().days)).toEqual(['2026-03-06', '2026-03-13']);

    component['patch']({ days: { ...component['state']().days, '2025-01-02': 'off' } });
    component['clearYear']();
    expect(component['state']().days).toEqual({ '2025-01-02': 'off' });
  });

  it('asks nothing with impossible hours or without workdays', async () => {
    api.calculateTelework.mockClear();

    component['patch']({ weeklyHours: '81' });
    await rest();
    expect(component['weeklyInvalid']()).toBe(true);

    component['patch']({ weeklyHours: '40' });
    for (const weekday of [1, 2, 3, 4, 5]) {
      component['toggleWorkday'](weekday, false);
    }
    await rest();

    expect(api.calculateTelework).not.toHaveBeenCalled();
    component['toggleWorkday'](2, true);
    component['toggleWorkday'](1, true);
    expect(component['state']().workdays).toEqual([1, 2]);
  });

  it('downloads the PDF and reports a refusal', () => {
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);
    URL.createObjectURL = vi.fn(() => 'blob:x');
    URL.revokeObjectURL = vi.fn();

    component['exportPdf']();
    expect(click).toHaveBeenCalled();

    api.teleworkPdf.mockReturnValue(throwError(() => new Error('refused')));
    component['exportPdf']();
    expect(component['exportFailed']()).toBe(true);
    click.mockRestore();
  });

  it('refills from a draft and drops unknown kinds', () => {
    component['restore']({ workdays: [1, 9], days: { '2026-03-05': 'half', '2026-03-06': 'x' } });

    expect(component['state']().workdays).toEqual([1]);
    expect(component['state']().days).toEqual({ '2026-03-05': 'half' });
  });
});
