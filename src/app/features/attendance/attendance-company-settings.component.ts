import { Component, inject, OnInit, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import {
  ATTENDANCE_GEOFENCE_ENFORCEMENT_MODES,
  ATTENDANCE_JURISDICTIONS,
  AttendanceApiService,
  AttendanceGeofenceEnforcementMode,
  AttendanceJurisdiction,
  TranslateService,
} from '@core';
import { TranslatePipe } from '@shared';
import { enumKey, errorMessage } from './attendance.util';

/**
 * Company-level attendance configuration: default legal regime (CH / IT), standard working hours,
 * annual overtime cap, geofence enforcement mode, and 5-year statutory retention lock.
 */
@Component({
  selector: 'app-attendance-company-settings',
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzFormModule,
    NzInputNumberModule,
    NzSelectModule,
    NzSpinModule,
  ],
  styles: `
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
      gap: 16px;
      margin-bottom: 16px;
    }
    .actions {
      display: flex;
      justify-content: flex-end;
      margin-top: 16px;
    }
  `,
  template: `
    <nz-spin [nzSpinning]="loading()">
      @if (loadError(); as failure) {
        <nz-alert
          nzType="error"
          nzShowIcon
          style="margin-bottom: 16px"
          [nzMessage]="describe(failure)"
        ></nz-alert>
      }

      <nz-alert
        nzType="info"
        nzShowIcon
        style="margin-bottom: 16px"
        [nzMessage]="'TIMBRATURE.COMPLIANCE.CH_RETENTION_5Y' | translate"
      ></nz-alert>

      <form nz-form nzLayout="vertical" [formGroup]="form" (ngSubmit)="save()">
        <div class="grid">
          <nz-form-item>
            <nz-form-label nzFor="cs-regime">{{
              'TIMBRATURE.SETTINGS.DEFAULT_REGIME' | translate
            }}</nz-form-label>
            <nz-form-control>
              <nz-select nzId="cs-regime" formControlName="default_country_regime">
                @for (j of jurisdictions; track j) {
                  <nz-option [nzValue]="j" [nzLabel]="jurisdictionKey(j) | translate"></nz-option>
                }
              </nz-select>
            </nz-form-control>
          </nz-form-item>

          <nz-form-item>
            <nz-form-label nzFor="cs-geofence">{{
              'TIMBRATURE.SETTINGS.GEOFENCE_MODE' | translate
            }}</nz-form-label>
            <nz-form-control>
              <nz-select nzId="cs-geofence" formControlName="geofence_enforcement_mode">
                @for (m of enforcementModes; track m) {
                  <nz-option [nzValue]="m" [nzLabel]="geofenceModeKey(m) | translate"></nz-option>
                }
              </nz-select>
            </nz-form-control>
          </nz-form-item>

          <nz-form-item>
            <nz-form-label nzFor="cs-daily">{{
              'TIMBRATURE.SETTINGS.STANDARD_DAILY_MINUTES' | translate
            }}</nz-form-label>
            <nz-form-control>
              <nz-input-number
                nzId="cs-daily"
                [nzMin]="60"
                [nzMax]="1440"
                formControlName="standard_daily_minutes"
              ></nz-input-number>
            </nz-form-control>
          </nz-form-item>

          <nz-form-item>
            <nz-form-label nzFor="cs-weekly">{{
              'TIMBRATURE.SETTINGS.STANDARD_WEEKLY_MINUTES' | translate
            }}</nz-form-label>
            <nz-form-control>
              <nz-input-number
                nzId="cs-weekly"
                [nzMin]="60"
                [nzMax]="3600"
                formControlName="standard_weekly_minutes"
              ></nz-input-number>
            </nz-form-control>
          </nz-form-item>

          <nz-form-item>
            <nz-form-label nzFor="cs-overtime-cap">{{
              'TIMBRATURE.SETTINGS.ANNUAL_OVERTIME_CAP' | translate
            }}</nz-form-label>
            <nz-form-control>
              <nz-input-number
                nzId="cs-overtime-cap"
                [nzMin]="0"
                [nzMax]="60000"
                formControlName="annual_overtime_cap_minutes"
              ></nz-input-number>
            </nz-form-control>
          </nz-form-item>

          <nz-form-item>
            <nz-form-label nzFor="cs-retention">{{
              'TIMBRATURE.SETTINGS.RETENTION_YEARS' | translate
            }}</nz-form-label>
            <nz-form-control>
              <nz-input-number
                nzId="cs-retention"
                [nzMin]="5"
                [nzMax]="50"
                formControlName="retention_lock_years"
              ></nz-input-number>
            </nz-form-control>
          </nz-form-item>
        </div>

        <div class="actions">
          <button
            nz-button
            nzType="primary"
            type="submit"
            data-test="save-company-settings"
            [nzLoading]="saving()"
            [disabled]="form.invalid || saving()"
          >
            {{ 'ATTENDANCE.SAVE' | translate }}
          </button>
        </div>
      </form>
    </nz-spin>
  `,
})
export class AttendanceCompanySettingsComponent implements OnInit {
  private readonly api = inject(AttendanceApiService);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);

  readonly jurisdictions = ATTENDANCE_JURISDICTIONS;
  readonly enforcementModes = ATTENDANCE_GEOFENCE_ENFORCEMENT_MODES;
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly loadError = signal<unknown>(null);

  readonly form = this.fb.group({
    default_country_regime: this.fb.control<AttendanceJurisdiction>('CH', [Validators.required]),
    standard_daily_minutes: this.fb.control<number>(504, [
      Validators.required,
      Validators.min(60),
      Validators.max(1440),
    ]),
    standard_weekly_minutes: this.fb.control<number>(2520, [
      Validators.required,
      Validators.min(60),
      Validators.max(3600),
    ]),
    annual_overtime_cap_minutes: this.fb.control<number>(15000, [
      Validators.required,
      Validators.min(0),
      Validators.max(60000),
    ]),
    geofence_enforcement_mode: this.fb.control<AttendanceGeofenceEnforcementMode>('warn_only', [
      Validators.required,
    ]),
    retention_lock_years: this.fb.control<number>(5, [
      Validators.required,
      Validators.min(5),
      Validators.max(50),
    ]),
  });

  ngOnInit(): void {
    void this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.loadError.set(null);
    try {
      const response = await firstValueFrom(this.api.getSettings());
      this.form.patchValue({
        default_country_regime: response.data.default_country_regime,
        standard_daily_minutes: response.data.standard_daily_minutes,
        standard_weekly_minutes: response.data.standard_weekly_minutes,
        annual_overtime_cap_minutes: response.data.annual_overtime_cap_minutes,
        geofence_enforcement_mode: response.data.geofence_enforcement_mode,
        retention_lock_years: response.data.retention_lock_years,
      });
    } catch (error) {
      this.loadError.set(error);
    } finally {
      this.loading.set(false);
    }
  }

  async save(): Promise<void> {
    if (this.form.invalid) {
      return;
    }
    this.saving.set(true);
    try {
      await firstValueFrom(this.api.updateSettings(this.form.getRawValue()));
      this.message.success(this.translate.instant('ATTENDANCE.SAVE'));
    } catch (error) {
      this.message.error(this.describe(error));
    } finally {
      this.saving.set(false);
    }
  }

  jurisdictionKey(jurisdiction: AttendanceJurisdiction): string {
    return enumKey('JURISDICTION', jurisdiction);
  }

  geofenceModeKey(mode: AttendanceGeofenceEnforcementMode): string {
    return `TIMBRATURE.GEOFENCE.MODE_${mode.toUpperCase()}`;
  }

  describe(error: unknown): string {
    return errorMessage(error, (key, params) => this.translate.instant(key, params));
  }
}
