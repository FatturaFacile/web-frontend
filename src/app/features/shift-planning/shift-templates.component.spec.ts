import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { NzMessageService } from 'ng-zorro-antd/message';
import { Subject, of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ShiftPlanningApiService, ShiftTemplate, TranslateService } from '@core';
import { icons } from '../../icons-provider';
import { ShiftTemplatesComponent } from './shift-templates.component';

const night: ShiftTemplate = {
  id: 't-night',
  code: 'NOT',
  name: { it: 'Notte', en: 'Night', de: 'Nacht', fr: 'Nuit' },
  start_time: '22:00',
  end_time: '06:00',
  break_minutes: 30,
  color_hex: '#722ED1',
  night_surcharge_applicable: true,
  is_on_call: true,
  is_active: false,
};

const wrap = <T>(data: T) => ({ success: true, message: 'ok', data });

describe('ShiftTemplatesComponent', () => {
  const translateSpy = {
    instant: vi.fn((key: string) => key),
    translate: vi.fn((key: string) => key),
    currentLanguage: signal('en'),
  };
  const messageSpy = { success: vi.fn(), error: vi.fn() };
  let api: Record<string, ReturnType<typeof vi.fn>>;

  beforeEach(() => {
    vi.clearAllMocks();
    api = {
      getTemplates: vi.fn(() => of(wrap([night]))),
      createTemplate: vi.fn(() => of(wrap(night))),
      updateTemplate: vi.fn(() => of(wrap(night))),
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: ShiftPlanningApiService, useValue: api },
        { provide: NzMessageService, useValue: messageSpy },
        { provide: TranslateService, useValue: translateSpy },
        provideRouter([]),
        provideNzIcons(icons),
      ],
    });
  });

  async function render() {
    const fixture = TestBed.createComponent(ShiftTemplatesComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  function fillNames(component: ShiftTemplatesComponent): void {
    component.form.patchValue({
      code: 'MOR',
      name: { it: 'Mattina', de: 'Morgen', fr: 'Matin', en: 'Morning' },
    });
  }

  it('lists the templates with their flags, all texts being translation keys', async () => {
    const fixture = await render();
    const text = fixture.nativeElement.textContent as string;

    expect(api['getTemplates']).toHaveBeenCalledTimes(1);
    expect(text).toContain('NOT');
    expect(text).toContain('Night');
    expect(text).toContain('22:00-06:00');
    expect(text).toContain('SHIFT_PLANNING.TEMPLATES_TITLE');
    expect(text).toContain('SHIFT_PLANNING.EDIT');
    expect(text).toContain('SHIFT_PLANNING.TAG_NIGHT');
    expect(text).toContain('SHIFT_PLANNING.TAG_ON_CALL');
    expect(text).toContain('SHIFT_PLANNING.INACTIVE');
  });

  it('renders no template row when there is none', async () => {
    api['getTemplates'].mockReturnValue(of(wrap([])));

    const fixture = await render();

    expect(fixture.componentInstance.templates()).toEqual([]);
    expect(fixture.nativeElement.textContent).not.toContain('NOT');
  });

  it('shows the loading state until the templates arrive', () => {
    const pending = new Subject<ReturnType<typeof wrap<ShiftTemplate[]>>>();
    api['getTemplates'].mockReturnValue(pending);

    const fixture = TestBed.createComponent(ShiftTemplatesComponent);
    fixture.detectChanges();

    expect(fixture.componentInstance.loading()).toBe(true);

    pending.next(wrap([night]));

    expect(fixture.componentInstance.loading()).toBe(false);
    expect(fixture.componentInstance.templates()).toEqual([night]);
  });

  it('reports a failed load with a translated message', async () => {
    api['getTemplates'].mockReturnValue(throwError(() => new Error('down')));

    const fixture = await render();

    expect(fixture.componentInstance.loading()).toBe(false);
    expect(messageSpy.error).toHaveBeenCalledWith('SHIFT_PLANNING.LOAD_ERROR');
  });

  it('opens an empty form for a new template and a filled one to edit', async () => {
    const component = (await render()).componentInstance;

    component.openForm(null);
    expect(component.formOpen()).toBe(true);
    expect(component.form.invalid).toBe(true);
    expect(component.form.getRawValue().start_time).toBe('06:00');

    component.openForm(night);
    expect(component.form.getRawValue()).toMatchObject({
      code: 'NOT',
      color_hex: '#722ed1',
      night_surcharge_applicable: true,
      is_on_call: true,
      is_active: false,
      name: { it: 'Notte', de: 'Nacht', fr: 'Nuit', en: 'Night' },
    });
    expect(component.form.valid).toBe(true);
  });

  it('creates a template, confirms it and reloads the list', async () => {
    const component = (await render()).componentInstance;

    component.openForm(null);
    fillNames(component);
    component.save();

    expect(api['createTemplate']).toHaveBeenCalledWith(
      expect.objectContaining({ code: 'MOR', name: expect.objectContaining({ en: 'Morning' }) }),
    );
    expect(messageSpy.success).toHaveBeenCalledWith('SHIFT_PLANNING.TEMPLATE_SAVED');
    expect(component.formOpen()).toBe(false);
    expect(api['getTemplates']).toHaveBeenCalledTimes(2);
  });

  it('updates the template being edited', async () => {
    const component = (await render()).componentInstance;

    component.openForm(night);
    component.save();

    expect(api['updateTemplate']).toHaveBeenCalledWith('t-night', expect.objectContaining({ code: 'NOT' }));
    expect(api['createTemplate']).not.toHaveBeenCalled();
  });

  it('shows the detail of the API on a failed save and a translated message otherwise', async () => {
    const component = (await render()).componentInstance;
    component.openForm(null);
    fillNames(component);

    api['createTemplate'].mockReturnValueOnce(
      throwError(() => new HttpErrorResponse({ status: 422, error: { detail: 'Code already used' } })),
    );
    component.save();
    expect(messageSpy.error).toHaveBeenLastCalledWith('Code already used');

    api['createTemplate'].mockReturnValueOnce(throwError(() => new Error('down')));
    component.save();
    expect(messageSpy.error).toHaveBeenLastCalledWith('SHIFT_PLANNING.SAVE_ERROR');
    expect(component.formOpen()).toBe(true);
  });
});
