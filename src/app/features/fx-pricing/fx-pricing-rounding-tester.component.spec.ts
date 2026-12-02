import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FxPricingApiService, I18nService } from '@core';
import { en_US, provideNzI18n } from 'ng-zorro-antd/i18n';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { icons } from '../../icons-provider';
import { FxRoundingTesterComponent } from './fx-pricing-shared.components';
import { roundingPreview, translateSpy, wrap } from './fx-pricing.testing';
import { PREVIEW_DEBOUNCE_MS } from './fx-pricing.util';

interface TesterShape {
  amount: { set: (value: number | null) => void };
}

describe('FxRoundingTesterComponent', () => {
  let fixture: ComponentFixture<FxRoundingTesterComponent>;
  let api: { previewRounding: ReturnType<typeof vi.fn> };

  const root = () => fixture.nativeElement as HTMLElement;
  const text = (key: string) => root().querySelector(`[data-test="${key}"]`)?.textContent ?? '';
  const type = (value: number | null) => {
    (fixture.componentInstance as unknown as TesterShape).amount.set(value);
    fixture.detectChanges();
  };

  beforeEach(() => {
    vi.useFakeTimers();
    api = { previewRounding: vi.fn().mockReturnValue(wrap(roundingPreview())) };

    TestBed.configureTestingModule({
      imports: [FxRoundingTesterComponent],
      providers: [
        provideNzIcons(icons),
        provideNzI18n(en_US),
        { provide: FxPricingApiService, useValue: api },
        { provide: I18nService, useValue: translateSpy() },
      ],
    });

    fixture = TestBed.createComponent(FxRoundingTesterComponent);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('asks for nothing without a stored profile or rules and invites to pick one', async () => {
    fixture.detectChanges();
    await vi.advanceTimersByTimeAsync(PREVIEW_DEBOUNCE_MS * 2);
    fixture.detectChanges();

    expect(api.previewRounding).not.toHaveBeenCalled();
    expect(root().querySelector('[data-test="tester-empty"]')).not.toBeNull();
  });

  it('tests a stored profile with the default amount after the debounce', async () => {
    fixture.componentRef.setInput('profileId', 'rp-1');
    fixture.detectChanges();
    await vi.advanceTimersByTimeAsync(PREVIEW_DEBOUNCE_MS + 10);
    fixture.detectChanges();

    expect(api.previewRounding).toHaveBeenCalledTimes(1);
    expect(api.previewRounding).toHaveBeenCalledWith({
      amount: 47.83,
      rounding_profile_id: 'rp-1',
    });
  });

  it('tests the rules typed in a form when there is no stored profile', async () => {
    fixture.componentRef.setInput('rules', {
      strategy: 'CUSTOM_STEP',
      direction: 'UP',
      step_value: 0.25,
      decimal_places: null,
      price_tiers: [],
    });
    fixture.detectChanges();
    await vi.advanceTimersByTimeAsync(PREVIEW_DEBOUNCE_MS + 10);

    expect(api.previewRounding).toHaveBeenCalledWith({
      amount: 47.83,
      strategy: 'CUSTOM_STEP',
      direction: 'UP',
      step_value: 0.25,
      decimal_places: null,
      price_tiers: [],
    });
  });

  it('waits for the typing to settle and asks once with the last amount', async () => {
    fixture.componentRef.setInput('profileId', 'rp-1');
    fixture.detectChanges();
    await vi.advanceTimersByTimeAsync(PREVIEW_DEBOUNCE_MS + 10);
    api.previewRounding.mockClear();

    type(48);
    await vi.advanceTimersByTimeAsync(PREVIEW_DEBOUNCE_MS / 2);
    type(48.2);
    await vi.advanceTimersByTimeAsync(PREVIEW_DEBOUNCE_MS / 2);
    expect(api.previewRounding).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(PREVIEW_DEBOUNCE_MS);

    expect(api.previewRounding).toHaveBeenCalledTimes(1);
    expect(api.previewRounding).toHaveBeenCalledWith({ amount: 48.2, rounding_profile_id: 'rp-1' });
  });

  it('shows the raw amount, the rounded amount, the difference and the strategy applied', async () => {
    fixture.componentRef.setInput('profileId', 'rp-1');
    fixture.detectChanges();
    await vi.advanceTimersByTimeAsync(PREVIEW_DEBOUNCE_MS + 10);
    fixture.detectChanges();

    expect(text('tester-raw')).toContain('47.83');
    expect(text('tester-rounded')).toContain('47.85');
    expect(text('tester-delta')).toContain('0.02');
    expect(text('tester-delta')).toContain('+0.0418 %');
    expect(text('tester-strategy')).toContain('FXP.V.ROUNDING_STRATEGY.SWISS_5_RAPPEN');
    expect(root().querySelector('[data-test="tester-tier"]')).toBeNull();
  });

  it('marks the result of a price tier', async () => {
    api.previewRounding.mockReturnValue(
      wrap(roundingPreview({ applied_strategy: 'PSYCHOLOGICAL_95', tier_applied: true })),
    );
    fixture.componentRef.setInput('profileId', 'rp-1');
    fixture.detectChanges();
    await vi.advanceTimersByTimeAsync(PREVIEW_DEBOUNCE_MS + 10);
    fixture.detectChanges();

    expect(text('tester-strategy')).toContain('FXP.V.ROUNDING_STRATEGY.PSYCHOLOGICAL_95');
    expect(root().querySelector('[data-test="tester-tier"]')).not.toBeNull();
  });

  it('clears the result when the amount is removed', async () => {
    fixture.componentRef.setInput('profileId', 'rp-1');
    fixture.detectChanges();
    await vi.advanceTimersByTimeAsync(PREVIEW_DEBOUNCE_MS + 10);
    fixture.detectChanges();
    expect(root().querySelector('[data-test="tester-rounded"]')).not.toBeNull();

    type(null);
    await vi.advanceTimersByTimeAsync(PREVIEW_DEBOUNCE_MS + 10);
    fixture.detectChanges();

    expect(root().querySelector('[data-test="tester-rounded"]')).toBeNull();
    expect(root().querySelector('[data-test="tester-empty"]')).not.toBeNull();
  });

  it('shows the dictionary text of the refusal of the API', async () => {
    api.previewRounding.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 422,
            error: { code: 'rounding_step_required', detail: 'Step required' },
          }),
      ),
    );
    fixture.componentRef.setInput('rules', { strategy: 'CUSTOM_STEP' });
    fixture.detectChanges();
    await vi.advanceTimersByTimeAsync(PREVIEW_DEBOUNCE_MS + 10);
    fixture.detectChanges();

    // The translation spy returns the key itself, so the text of the API is shown.
    expect(root().querySelector('[data-test="tester-error"]')).not.toBeNull();
    expect(root().textContent).toContain('Step required');
  });
});
