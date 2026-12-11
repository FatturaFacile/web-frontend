import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { I18nService } from '@core/i18n/i18n.service';
import { SupplierMasterApiService } from '@data-access/procurement/supplier-master-api.service';
import { RatingSettings } from '@domain/procurement/supplier-master.models';
import { en_US, provideNzI18n } from 'ng-zorro-antd/i18n';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { icons } from '../../../icons-provider';
import { SupplierMasterSettingsPageComponent } from './supplier-master-settings-page.component';

interface SettingsInternals {
  form: {
    value: Record<string, unknown>;
    patchValue: (value: Record<string, unknown>) => void;
    get: (path: string) => { setValue: (value: unknown) => void } | null;
    dirty: boolean;
  };
  alertDays: { length: number; value: (number | null)[] };
  sum: () => number;
  tiersValid: () => boolean;
  addDay: () => void;
  removeDay: (index: number) => void;
  save: () => void;
}

const SETTINGS: RatingSettings = {
  weight_otif: 35,
  weight_quality: 30,
  weight_price: 20,
  weight_compliance: 15,
  minimum_score: 60,
  tier_a_threshold: 85,
  tier_b_threshold: 70,
  tier_c_threshold: 50,
  block_mode_create: 'warn',
  block_mode_approve: 'warn',
  block_mode_issue: 'block',
  block_mode_payment: 'warn',
  block_on_certifications: true,
  block_on_rating: true,
  block_on_status: true,
  alert_days: [30, 15, 0],
  otif_tolerance_days: 0,
  otif_tolerance_percent: 0,
  evaluation_months: 12,
};

describe('SupplierMasterSettingsPageComponent', () => {
  let fixture: ComponentFixture<SupplierMasterSettingsPageComponent>;
  let page: SettingsInternals;
  let api: { settings: ReturnType<typeof vi.fn>; saveSettings: ReturnType<typeof vi.fn> };
  let message: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    api = {
      settings: vi.fn().mockReturnValue(of(SETTINGS)),
      saveSettings: vi.fn((settings: RatingSettings) => of(settings)),
    };
    message = { success: vi.fn(), error: vi.fn() };

    TestBed.configureTestingModule({
      imports: [SupplierMasterSettingsPageComponent],
      providers: [
        provideRouter([]),
        provideNzIcons(icons),
        provideNzI18n(en_US),
        { provide: SupplierMasterApiService, useValue: api },
        { provide: NzMessageService, useValue: message },
        {
          provide: I18nService,
          useValue: {
            currentLanguage: signal<'en'>('en'),
            translate: vi.fn((key: string) => key),
            instant: vi.fn((key: string) => key),
          },
        },
      ],
    });

    fixture = TestBed.createComponent(SupplierMasterSettingsPageComponent);
    fixture.detectChanges();
    page = fixture.componentInstance as unknown as SettingsInternals;
  });

  it('loads the settings and fills the form, including the certification alert days', () => {
    expect(api.settings).toHaveBeenCalledTimes(1);
    expect(page.form.value['weight_otif']).toBe(35);
    expect(page.form.value['block_mode_issue']).toBe('block');
    expect(page.alertDays.value).toEqual([30, 15, 0]);
    expect(page.form.dirty).toBe(false);
  });

  it('shows the live sum of the four weights and flags a total different from 100', () => {
    expect(page.sum()).toBe(100);

    page.form.get('weight_price')?.setValue(30);

    expect(page.sum()).toBe(110);
  });

  it('requires the rating tiers to be strictly ordered', () => {
    expect(page.tiersValid()).toBe(true);

    page.form.get('tier_b_threshold')?.setValue(90);

    expect(page.tiersValid()).toBe(false);
  });

  it('does not save when the weights do not sum to 100', () => {
    page.form.get('weight_price')?.setValue(30);

    page.save();

    expect(api.saveSettings).not.toHaveBeenCalled();
    expect(message.error).toHaveBeenCalledWith('supplier_master.profile.invalid');
  });

  it('saves the settings, normalising the alert days, and confirms with a message', () => {
    page.form.get('minimum_score')?.setValue(65);

    page.save();

    expect(api.saveSettings).toHaveBeenCalledTimes(1);
    const saved = api.saveSettings.mock.calls[0][0] as RatingSettings;
    expect(saved.minimum_score).toBe(65);
    expect(saved.alert_days).toEqual([30, 15, 0]);
    expect(message.success).toHaveBeenCalledWith('supplier_master.settings.saved');
  });

  it('adds and removes alert days but keeps at least one', () => {
    page.addDay();
    expect(page.alertDays.length).toBe(4);
    expect(page.form.dirty).toBe(true);

    page.removeDay(0);
    page.removeDay(0);
    page.removeDay(0);
    page.removeDay(0);

    expect(page.alertDays.length).toBe(1);
  });
});
