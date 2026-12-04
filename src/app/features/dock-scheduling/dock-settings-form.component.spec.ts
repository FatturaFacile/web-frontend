import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { DockSchedulingApiService, TranslateService } from '@core';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { settings, translateSpy, wrap } from './dock-scheduling.testing';
import { DockSettingsFormComponent } from './dock-settings-form.component';

describe('DockSettingsFormComponent', () => {
  let fixture: ComponentFixture<DockSettingsFormComponent>;
  const api = { getSettings: vi.fn(), saveSettings: vi.fn() };

  const root = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const input = (test: string): HTMLInputElement =>
    root().querySelector(`[data-test="${test}"] input`) as HTMLInputElement;
  const settle = async (): Promise<void> => {
    await fixture.whenStable();
    fixture.detectChanges();
  };
  const type = async (test: string, value: string): Promise<void> => {
    const field = input(test);
    field.value = value;
    field.dispatchEvent(new Event('input'));
    field.dispatchEvent(new Event('change'));
    await settle();
  };

  beforeEach(async () => {
    vi.resetAllMocks();
    api.getSettings.mockReturnValue(
      of(wrap(settings({ grace_period_minutes: 120, booking_link_ttl_hours: 48 }))),
    );
    api.saveSettings.mockImplementation((payload: object) =>
      of(wrap({ ...settings(), ...payload })),
    );
    await TestBed.configureTestingModule({
      imports: [DockSettingsFormComponent],
      providers: [
        { provide: DockSchedulingApiService, useValue: api },
        { provide: TranslateService, useValue: translateSpy() },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(DockSettingsFormComponent);
    fixture.detectChanges();
    await settle();
  });

  it('loads the settings of the company into the form', () => {
    expect(api.getSettings).toHaveBeenCalledTimes(1);
    expect(input('grace-period').value).toBe('120');
    expect(input('late-tolerance').value).toBe('15');
    expect(input('link-ttl').value).toBe('48');
  });

  it('keeps the save button disabled until a value changes', () => {
    const save = root().querySelector('[data-test="save-settings"]') as HTMLButtonElement;

    expect(save.disabled).toBe(true);
  });

  it('saves the three values and confirms it', async () => {
    await type('grace-period', '100');

    (root().querySelector('[data-test="save-settings"]') as HTMLButtonElement).click();
    await settle();

    expect(api.saveSettings).toHaveBeenCalledWith({
      grace_period_minutes: 100,
      late_arrival_tolerance_minutes: 15,
      booking_link_ttl_hours: 48,
    });
    expect(root().querySelector('[data-test="settings-saved"]')).not.toBeNull();
  });

  it('shows the refusal of the API', async () => {
    api.saveSettings.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 422,
            error: { code: 'VALIDATION', detail: 'Grace period too short' },
          }),
      ),
    );
    await type('grace-period', '100');

    (root().querySelector('[data-test="save-settings"]') as HTMLButtonElement).click();
    await settle();

    expect(root().querySelector('[data-test="settings-error"]')).not.toBeNull();
    expect(root().querySelector('[data-test="settings-saved"]')).toBeNull();
  });
});
