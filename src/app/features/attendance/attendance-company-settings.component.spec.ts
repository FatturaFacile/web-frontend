import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AttendanceApiService, TranslateService } from '@core';
import { NzMessageService } from 'ng-zorro-antd/message';
import { AttendanceCompanySettingsComponent } from './attendance-company-settings.component';
import { wrap } from './attendance.testing';

describe('AttendanceCompanySettingsComponent', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;

  beforeEach(async () => {
    api = {
      getSettings: vi.fn(() =>
        of(
          wrap({
            id: 'set-1',
            is_default: false,
            default_country_regime: 'CH',
            standard_daily_minutes: 504,
            standard_weekly_minutes: 2520,
            annual_overtime_cap_minutes: 15000,
            geofence_enforcement_mode: 'warn_only',
            gps_privacy_disclosure_key: 'TIMBRATURE.PRIVACY.GPS_DISCLOSURE',
            retention_lock_years: 5,
          }),
        ),
      ),
      updateSettings: vi.fn(() => of(wrap({}))),
    };

    await TestBed.configureTestingModule({
      imports: [AttendanceCompanySettingsComponent],
      providers: [
        { provide: AttendanceApiService, useValue: api },
        { provide: TranslateService, useValue: { instant: (k: string) => k, translate: (k: string) => k } },
        { provide: NzMessageService, useValue: { success: vi.fn(), error: vi.fn() } },
      ],
    }).compileComponents();
  });

  it('loads company attendance settings on init and saves updates', async () => {
    const fixture = TestBed.createComponent(AttendanceCompanySettingsComponent);
    fixture.detectChanges();
    await fixture.whenStable();

    const comp = fixture.componentInstance;
    expect(comp.form.controls.default_country_regime.value).toBe('CH');
    expect(comp.form.controls.retention_lock_years.value).toBe(5);

    comp.form.patchValue({ default_country_regime: 'IT', geofence_enforcement_mode: 'strict_block' });
    await comp.save();

    expect(api['updateSettings']).toHaveBeenCalledWith(
      expect.objectContaining({
        default_country_regime: 'IT',
        geofence_enforcement_mode: 'strict_block',
      }),
    );
  });
});
