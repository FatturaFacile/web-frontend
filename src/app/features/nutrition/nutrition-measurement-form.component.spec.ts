import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { en_US, provideNzI18n } from 'ng-zorro-antd/i18n';
import { of, Subject } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { icons } from '../../icons-provider';
import { I18nService, NuMeasurementPayload, NutritionApiService } from '@core';
import { NutritionMeasurementFormComponent } from './nutrition-measurement-form.component';
import { translateSpy, wrap } from './nutrition.testing';
import { PREVIEW_DEBOUNCE_MS } from './nutrition.util';

interface FormShape {
  form: {
    controls: {
      numbers: { controls: Record<string, { setValue: (value: number | null) => void }> };
      skinfolds: { controls: Record<string, { setValue: (value: number | null) => void }> };
    };
  };
}

describe('NutritionMeasurementFormComponent', () => {
  let fixture: ComponentFixture<NutritionMeasurementFormComponent>;
  let api: { previewMeasurement: ReturnType<typeof vi.fn> };

  const preview = {
    measured_at: '2028-03-01 12:00:00',
    weight_kg: 70,
    bmi: 24.8,
    whr: 0.82,
    skinfold_fat_pct_jp3: 21.5,
    bmr_mifflin_kcal: 1420,
    bmr_harris_benedict_kcal: 1435,
    bmr_katch_mcardle_kcal: 1490,
    tdee_kcal: 2310,
    ecw_tbw_ratio: 0.378,
    phase_angle_deg: 6.4,
    phase_angle_percentile: 55,
    hydration_status: 'balanced',
    derived: {
      age: 36,
      pal: 1.55,
      bmi_class: 'normal',
      whr_risk: 'low',
      whtr_risk: 'low',
      tdee_basis: 'katch_mcardle',
    },
  };

  const numbers = () =>
    (fixture.componentInstance as unknown as FormShape).form.controls.numbers.controls;
  const skinfolds = () =>
    (fixture.componentInstance as unknown as FormShape).form.controls.skinfolds.controls;
  const root = () => fixture.nativeElement as HTMLElement;

  async function typeWeight(value: number): Promise<void> {
    numbers()['weight_kg'].setValue(value);
    fixture.detectChanges();
  }

  beforeEach(() => {
    vi.useFakeTimers();
    api = { previewMeasurement: vi.fn().mockReturnValue(wrap(preview)) };

    TestBed.configureTestingModule({
      imports: [NutritionMeasurementFormComponent],
      providers: [
        provideNzIcons(icons),
        provideNzI18n(en_US),
        { provide: NutritionApiService, useValue: api },
        { provide: I18nService, useValue: translateSpy() },
      ],
    });

    fixture = TestBed.createComponent(NutritionMeasurementFormComponent);
    fixture.componentRef.setInput('recordId', 'r-1');
    fixture.componentRef.setInput('heightCm', 168);
    fixture.detectChanges();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('does not ask for the calculation before the weight is typed', async () => {
    await vi.advanceTimersByTimeAsync(PREVIEW_DEBOUNCE_MS * 2);

    expect(api.previewMeasurement).not.toHaveBeenCalled();
    expect(root().querySelector('[data-test="preview-empty"]')).not.toBeNull();
    expect(root().querySelector<HTMLButtonElement>('[data-test="save"]')?.disabled).toBe(true);
  });

  it('starts the visit with the height of the patient', async () => {
    await typeWeight(70);
    await vi.advanceTimersByTimeAsync(PREVIEW_DEBOUNCE_MS + 10);

    const payload = api.previewMeasurement.mock.calls[0][1] as NuMeasurementPayload;
    expect(payload.height_cm).toBe(168);
    expect(payload.weight_kg).toBe(70);
  });

  it('waits for the typing to settle and asks the API once with the last value', async () => {
    await typeWeight(70);
    await vi.advanceTimersByTimeAsync(PREVIEW_DEBOUNCE_MS / 2);
    await typeWeight(71);
    await vi.advanceTimersByTimeAsync(PREVIEW_DEBOUNCE_MS / 2);
    expect(api.previewMeasurement).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(PREVIEW_DEBOUNCE_MS);

    expect(api.previewMeasurement).toHaveBeenCalledTimes(1);
    expect((api.previewMeasurement.mock.calls[0][1] as NuMeasurementPayload).weight_kg).toBe(71);
  });

  it('shows the calculated values: BMI and class, risks, skinfold body fat, the three BMR equations, TDEE, hydration and phase angle', async () => {
    await typeWeight(70);
    await vi.advanceTimersByTimeAsync(PREVIEW_DEBOUNCE_MS + 10);
    fixture.detectChanges();

    const text = (key: string) => root().querySelector(`[data-test="${key}"]`)?.textContent ?? '';
    expect(text('bmi-class')).toContain('NUTRITION.V.BMI_CLASS.normal');
    expect(text('whr-risk')).toContain('NUTRITION.V.RISK_LEVEL.low');
    expect(text('hydration')).toContain('NUTRITION.V.HYDRATION_STATUS.balanced');
    expect(text('metric-bmi')).toContain('24.8');
    expect(text('metric-skinfold_fat_pct_jp3')).toContain('21.5');
    expect(text('metric-bmr_mifflin_kcal')).toContain('1,420');
    expect(text('metric-bmr_harris_benedict_kcal')).toContain('1,435');
    expect(text('metric-bmr_katch_mcardle_kcal')).toContain('1,490');
    expect(text('metric-tdee_kcal')).toContain('2,310');
    expect(text('metric-phase_angle_percentile')).toContain('55');
    expect(text('metric-ecw_tbw_ratio')).toContain('0.38');
    expect(root().querySelector('[data-test="tdee-basis"]')).not.toBeNull();
  });

  it('sends the skinfold sites and the BIA values with the calculation', async () => {
    numbers()['weight_kg'].setValue(70);
    skinfolds()['triceps'].setValue(12);
    numbers()['resistance_rz_ohm'].setValue(520);
    numbers()['reactance_xc_ohm'].setValue(58);
    fixture.detectChanges();
    await vi.advanceTimersByTimeAsync(PREVIEW_DEBOUNCE_MS + 10);

    const payload = api.previewMeasurement.mock.calls.at(-1)?.[1] as NuMeasurementPayload;
    expect(payload.skinfolds).toEqual({ triceps: 12 });
    expect(payload.resistance_rz_ohm).toBe(520);
    expect(payload.reactance_xc_ohm).toBe(58);
  });

  it('cancels the request in flight when the values change again', async () => {
    const first = new Subject<unknown>();
    api.previewMeasurement
      .mockReturnValueOnce(first)
      .mockReturnValueOnce(of({ success: true, message: 'ok', data: preview }));

    await typeWeight(70);
    await vi.advanceTimersByTimeAsync(PREVIEW_DEBOUNCE_MS + 10);
    expect(first.observed).toBe(true);

    await typeWeight(72);
    await vi.advanceTimersByTimeAsync(PREVIEW_DEBOUNCE_MS + 10);

    expect(first.observed).toBe(false);
    expect(api.previewMeasurement).toHaveBeenCalledTimes(2);
  });

  it('clears the calculation when the weight is removed', async () => {
    await typeWeight(70);
    await vi.advanceTimersByTimeAsync(PREVIEW_DEBOUNCE_MS + 10);
    fixture.detectChanges();
    expect(root().querySelector('[data-test="metric-bmi"]')).not.toBeNull();

    numbers()['weight_kg'].setValue(null);
    fixture.detectChanges();
    await vi.advanceTimersByTimeAsync(PREVIEW_DEBOUNCE_MS + 10);
    fixture.detectChanges();

    expect(root().querySelector('[data-test="metric-bmi"]')).toBeNull();
    expect(root().querySelector('[data-test="preview-empty"]')).not.toBeNull();
  });

  it('submits the visit payload without the blank fields', async () => {
    const submitted: NuMeasurementPayload[] = [];
    fixture.componentInstance.submitted.subscribe((payload) => submitted.push(payload));

    await typeWeight(70);
    numbers()['waist_cm'].setValue(80);
    fixture.detectChanges();
    root().querySelector<HTMLButtonElement>('[data-test="save"]')?.click();

    expect(submitted).toHaveLength(1);
    expect(submitted[0].weight_kg).toBe(70);
    expect(submitted[0].waist_cm).toBe(80);
    expect(submitted[0]).not.toHaveProperty('hip_cm');
  });
});
