import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FxPricingApiService, FxpRoundingProfilePayload, I18nService } from '@core';
import { en_US, provideNzI18n } from 'ng-zorro-antd/i18n';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { icons } from '../../icons-provider';
import { FxProfileFormComponent } from './fx-pricing-profile-form.component';
import { profile, roundingPreview, translateSpy, wrap } from './fx-pricing.testing';
import { duplicateProfileForm, FxpProfileFormValue, profileFormOf } from './fx-pricing.util';

interface FormShape {
  form: {
    controls: Record<string, { setValue: (value: unknown) => void }>;
    getRawValue: () => Record<string, unknown>;
    disabled: boolean;
  };
  tiers: () => { key: string; from: number | null; to: number | null; strategy: string }[];
  updateTier: (key: string, patch: Record<string, unknown>) => void;
}

describe('FxProfileFormComponent', () => {
  let fixture: ComponentFixture<FxProfileFormComponent>;
  let api: { previewRounding: ReturnType<typeof vi.fn> };

  const root = () => fixture.nativeElement as HTMLElement;
  const shape = () => fixture.componentInstance as unknown as FormShape;
  const set = (name: string, value: unknown) => {
    shape().form.controls[name].setValue(value);
    fixture.detectChanges();
  };
  const q = (key: string) => root().querySelector<HTMLElement>(`[data-test="${key}"]`);
  const save = () => q('save') as HTMLButtonElement | null;

  function create(initial: FxpProfileFormValue | null = null, readOnly = false): void {
    fixture = TestBed.createComponent(FxProfileFormComponent);
    fixture.componentRef.setInput('initial', initial);
    fixture.componentRef.setInput('readOnly', readOnly);
    fixture.detectChanges();
  }

  beforeEach(() => {
    api = { previewRounding: vi.fn().mockReturnValue(wrap(roundingPreview())) };

    TestBed.configureTestingModule({
      imports: [FxProfileFormComponent],
      providers: [
        provideNzIcons(icons),
        provideNzI18n(en_US),
        { provide: FxPricingApiService, useValue: api },
        { provide: I18nService, useValue: translateSpy() },
      ],
    });
  });

  it('starts blank and enables the save button once the code and the name are typed', () => {
    create();
    expect(save()?.disabled).toBe(true);

    set('code', 'RETAIL_X');
    set('name', 'Retail X');

    expect(save()?.disabled).toBe(false);
  });

  it('emits the payload of the rules typed in the form', () => {
    create();
    const submitted: FxpRoundingProfilePayload[] = [];
    fixture.componentInstance.submitted.subscribe((payload) => submitted.push(payload));
    set('code', 'RETAIL_X');
    set('name', 'Retail X');
    set('currency_code', 'CHF');
    set('strategy', 'PSYCHOLOGICAL_95');
    set('direction', 'UP');
    set('decimal_places', 2);

    save()?.click();

    expect(submitted).toEqual([
      {
        code: 'RETAIL_X',
        name: 'Retail X',
        currency_code: 'CHF',
        strategy: 'PSYCHOLOGICAL_95',
        direction: 'UP',
        step_value: null,
        decimal_places: 2,
        price_tiers: [],
        is_default: false,
        is_active: true,
      },
    ]);
  });

  it('asks for the step only with the custom step strategy and requires it', () => {
    create();
    set('code', 'X');
    set('name', 'X');
    expect(q('profile-step')).toBeNull();

    set('strategy', 'CUSTOM_STEP');
    expect(q('profile-step')).not.toBeNull();
    expect(save()?.disabled).toBe(true);

    set('step_value', 0.25);
    expect(save()?.disabled).toBe(false);
  });

  it('adds and removes price tiers', () => {
    create();
    expect(root().querySelectorAll('[data-test="tier-row"]')).toHaveLength(0);

    q('add-tier')?.click();
    q('add-tier')?.click();
    fixture.detectChanges();
    expect(root().querySelectorAll('[data-test="tier-row"]')).toHaveLength(2);

    q('remove-tier')?.click();
    fixture.detectChanges();
    expect(root().querySelectorAll('[data-test="tier-row"]')).toHaveLength(1);
  });

  it('warns about tiers that overlap and keeps the save button off until they are fixed', () => {
    create();
    set('code', 'X');
    set('name', 'X');
    q('add-tier')?.click();
    q('add-tier')?.click();
    fixture.detectChanges();
    const [first, second] = shape().tiers();
    shape().updateTier(first.key, { from: 0, to: 50 });
    shape().updateTier(second.key, { from: 40, to: 100 });
    fixture.detectChanges();

    expect(q('tiers-error')).not.toBeNull();
    expect(save()?.disabled).toBe(true);

    shape().updateTier(second.key, { from: 50, to: 100 });
    fixture.detectChanges();

    expect(q('tiers-error')).toBeNull();
    expect(save()?.disabled).toBe(false);
  });

  it('sends the tiers with the profile', () => {
    create();
    const submitted: FxpRoundingProfilePayload[] = [];
    fixture.componentInstance.submitted.subscribe((payload) => submitted.push(payload));
    set('code', 'X');
    set('name', 'X');
    q('add-tier')?.click();
    fixture.detectChanges();
    const [tier] = shape().tiers();
    shape().updateTier(tier.key, { from: 0, to: 50, strategy: 'PSYCHOLOGICAL_95' });
    fixture.detectChanges();

    save()?.click();

    expect(submitted[0].price_tiers).toEqual([
      {
        from: 0,
        to: 50,
        strategy: 'PSYCHOLOGICAL_95',
        step_value: null,
        decimal_places: null,
        direction: null,
      },
    ]);
  });

  it('edits a stored profile with its tiers', () => {
    create(
      profileFormOf(
        profile({
          is_global: false,
          price_tiers: [
            {
              from: 0,
              to: 50,
              strategy: 'PSYCHOLOGICAL_95',
              step_value: null,
              decimal_places: null,
              direction: null,
            },
          ],
        }),
      ),
    );

    expect(shape().form.getRawValue()['code']).toBe('CHF_5_RAPPEN');
    expect(shape().tiers()).toHaveLength(1);
    expect(save()?.disabled).toBe(false);
  });

  it('opens the duplicate of a shipped profile as a new profile under another code', () => {
    create(duplicateProfileForm(profile()));

    expect(shape().form.getRawValue()['code']).toBe('CHF_5_RAPPEN_COPY');
    expect(shape().form.getRawValue()['is_default']).toBe(false);
    expect(save()?.disabled).toBe(false);
  });

  it('shows a shipped profile read-only: no save button, no tier editing and the explanation', () => {
    create(profileFormOf(profile()), true);

    expect(shape().form.disabled).toBe(true);
    expect(save()).toBeNull();
    expect(q('add-tier')).toBeNull();
    expect(q('read-only')?.textContent).toContain('FXP.ERR.rounding_profile_read_only');
  });

  it('tries the rules being typed with the live rounding tester', () => {
    create();

    expect(root().querySelector('[data-test="rounding-tester"]')).not.toBeNull();
  });
});
