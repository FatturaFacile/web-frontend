import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  EmployeeResource,
  GenerateRosterPayload,
  HrApiService,
  RosterPeriod,
  ShiftPlanningApiService,
  ShiftTemplate,
  TranslateService,
} from '@core';
import { icons } from '../../icons-provider';
import { RosterGenerateModalComponent } from './roster-generate-modal.component';

const period: RosterPeriod = {
  id: 'p-1',
  location_or_department_id: null,
  production_line_id: null,
  period_type: 'weekly',
  jurisdiction: 'IT',
  start_date: '2026-03-02',
  end_date: '2026-03-08',
  status: 'draft',
  published_at: null,
  locked_at: null,
};

const template: ShiftTemplate = {
  id: 't-1',
  code: 'MOR',
  name: { it: 'Mattina', en: 'Morning' },
  start_time: '06:00',
  end_time: '14:00',
  break_minutes: 30,
  color_hex: '#1890ff',
  night_surcharge_applicable: false,
  is_on_call: false,
  is_active: true,
};

const employee = { id: 'e-1', full_name: 'Anna Rossi' } as EmployeeResource;
const wrap = <T>(data: T) => ({ success: true, message: 'ok', data });

describe('RosterGenerateModalComponent', () => {
  const translateSpy = {
    instant: vi.fn((key: string) => key),
    translate: vi.fn((key: string) => key),
    currentLanguage: signal('en'),
  };
  let hr: { getEmployees: ReturnType<typeof vi.fn> };
  let shiftApi: { getPeriods: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    vi.clearAllMocks();
    hr = { getEmployees: vi.fn(() => of({ data: [employee] })) };
    shiftApi = { getPeriods: vi.fn(() => of(wrap([period]))) };
    TestBed.configureTestingModule({
      providers: [
        { provide: HrApiService, useValue: hr },
        { provide: ShiftPlanningApiService, useValue: shiftApi },
        { provide: TranslateService, useValue: translateSpy },
        provideNzIcons(icons),
      ],
    });
  });

  async function render(open: boolean) {
    const fixture = TestBed.createComponent(RosterGenerateModalComponent);
    fixture.componentRef.setInput('templates', [template]);
    fixture.componentRef.setInput('open', open);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  it('loads nothing while it is closed', async () => {
    const fixture = await render(false);

    expect(hr.getEmployees).not.toHaveBeenCalled();
    expect(shiftApi.getPeriods).not.toHaveBeenCalled();
    expect(fixture.componentInstance.employees()).toEqual([]);
  });

  it('loads the team and the periods once opened and shows translation keys only', async () => {
    const fixture = await render(true);
    const text = document.body.textContent as string;

    expect(hr.getEmployees).toHaveBeenCalledWith({ per_page: 200 });
    expect(shiftApi.getPeriods).toHaveBeenCalledTimes(1);
    expect(fixture.componentInstance.employees()).toEqual([employee]);
    expect(fixture.componentInstance.periods()).toEqual([period]);
    expect(text).toContain('SHIFT_PLANNING.MODE_PATTERN');
    expect(text).toContain('SHIFT_PLANNING.MODE_CLONE');
    expect(text).toContain('SHIFT_PLANNING.PERIOD_TYPE');
    expect(text).toContain('SHIFT_PLANNING.PATTERN');
  });

  it('keeps an empty team when the lookups fail', async () => {
    hr.getEmployees.mockReturnValue(throwError(() => new Error('down')));
    shiftApi.getPeriods.mockReturnValue(throwError(() => new Error('down')));

    const fixture = await render(true);

    expect(fixture.componentInstance.employees()).toEqual([]);
    expect(fixture.componentInstance.periods()).toEqual([]);
    expect(fixture.componentInstance.canSubmit()).toBe(false);
  });

  it('needs a team and templates in pattern mode and a source period in clone mode', async () => {
    const component = (await render(true)).componentInstance;

    expect(component.canSubmit()).toBe(false);

    component.form.patchValue({ employee_ids: ['e-1'] });
    expect(component.canSubmit()).toBe(false);

    component.form.patchValue({ shift_template_ids: ['t-1'] });
    expect(component.canSubmit()).toBe(true);

    component.form.patchValue({ mode: 'clone' });
    expect(component.canSubmit()).toBe(false);

    component.form.patchValue({ source_period_id: 'p-1' });
    expect(component.canSubmit()).toBe(true);

    component.form.patchValue({ start_date: '' });
    expect(component.canSubmit()).toBe(false);
  });

  it('emits the pattern payload with the start moved to the Monday of the week', async () => {
    const component = (await render(true)).componentInstance;
    const generated = vi.fn<(payload: GenerateRosterPayload) => void>();
    component.generated.subscribe(generated);

    component.form.patchValue({
      start_date: '2026-03-04',
      pattern: '6x6',
      employee_ids: ['e-1'],
      shift_template_ids: ['t-1'],
    });
    component.submit();

    expect(generated).toHaveBeenCalledWith({
      period_type: 'weekly',
      start_date: '2026-03-02',
      pattern: '6x6',
      employee_ids: ['e-1'],
      shift_template_ids: ['t-1'],
    });
  });

  it('emits a copy of a previous period, anchored to the first day of the month', async () => {
    const component = (await render(true)).componentInstance;
    const generated = vi.fn<(payload: GenerateRosterPayload) => void>();
    component.generated.subscribe(generated);

    component.form.patchValue({
      mode: 'clone',
      period_type: 'monthly',
      start_date: '2026-04-15',
      source_period_id: 'p-1',
    });
    component.submit();

    expect(generated).toHaveBeenCalledWith({
      period_type: 'monthly',
      start_date: '2026-04-01',
      source_period_id: 'p-1',
    });
  });

  it('labels a template with the active language and falls back to English', async () => {
    const component = (await render(false)).componentInstance;

    expect(component.label(template)).toBe('Morning');

    translateSpy.currentLanguage.set('it');
    expect(component.label(template)).toBe('Mattina');

    translateSpy.currentLanguage.set('fr');
    expect(component.label(template)).toBe('Morning');
    translateSpy.currentLanguage.set('en');
  });
});
