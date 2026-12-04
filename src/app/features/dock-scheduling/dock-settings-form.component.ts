import { Component, effect, inject, OnInit, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { TranslatePipe } from '@shared';
import { DockSettingsStore } from './dock-settings.store';

/** Limits enforced by the API (SaveSettingsRequest). */
export const DOCK_SETTINGS_LIMITS = {
  grace_period_minutes: { min: 30, max: 480 },
  late_arrival_tolerance_minutes: { min: 0, max: 240 },
  booking_link_ttl_hours: { min: 1, max: 720 },
} as const;

/**
 * Settings form of the dock scheduling module: the free time before demurrage starts (D.Lgs. 286/2005), the tolerance for a carrier that arrives
 * late and how long the booking link sent to the carrier stays valid.
 */
@Component({
  selector: 'app-dock-settings-form',
  imports: [
    NzAlertModule,
    NzButtonModule,
    NzInputNumberModule,
    NzSpinModule,
    ReactiveFormsModule,
    TranslatePipe,
  ],
  providers: [DockSettingsStore],
  styleUrl: './dock-scheduling.scss',
  template: `
    <section class="settings-card" data-test="settings">
      <h3>{{ 'DOCK_SCHEDULING.UI.settings_title' | translate }}</h3>
      <p class="hint">{{ 'DOCK_SCHEDULING.UI.settings_hint' | translate }}</p>

      @if (store.error(); as problem) {
        <nz-alert
          class="feedback"
          data-test="settings-error"
          nzType="error"
          nzShowIcon
          [nzMessage]="problem.detail ?? ('DOCK_SCHEDULING.UI.save_error' | translate)"
        ></nz-alert>
      }
      @if (saved()) {
        <nz-alert
          class="feedback"
          data-test="settings-saved"
          nzType="success"
          nzShowIcon
          nzCloseable
          [nzMessage]="'DOCK_SCHEDULING.UI.saved' | translate"
          (nzOnClose)="saved.set(false)"
        ></nz-alert>
      }

      <nz-spin [nzSpinning]="store.loading()">
        <form class="form-grid" [formGroup]="form" data-test="settings-form">
          <label class="field">
            <span>{{ 'DOCK_SCHEDULING.UI.grace_period_minutes' | translate }}</span>
            <nz-input-number
              formControlName="grace_period_minutes"
              data-test="grace-period"
              [nzMin]="limits.grace_period_minutes.min"
              [nzMax]="limits.grace_period_minutes.max"
            ></nz-input-number>
          </label>
          <label class="field">
            <span>{{ 'DOCK_SCHEDULING.UI.late_arrival_tolerance_minutes' | translate }}</span>
            <nz-input-number
              formControlName="late_arrival_tolerance_minutes"
              data-test="late-tolerance"
              [nzMin]="limits.late_arrival_tolerance_minutes.min"
              [nzMax]="limits.late_arrival_tolerance_minutes.max"
            ></nz-input-number>
          </label>
          <label class="field">
            <span>{{ 'DOCK_SCHEDULING.UI.booking_link_ttl_hours' | translate }}</span>
            <nz-input-number
              formControlName="booking_link_ttl_hours"
              data-test="link-ttl"
              [nzMin]="limits.booking_link_ttl_hours.min"
              [nzMax]="limits.booking_link_ttl_hours.max"
            ></nz-input-number>
          </label>
        </form>
        <div class="row-actions">
          <button
            nz-button
            nzType="primary"
            type="button"
            data-test="save-settings"
            [disabled]="form.invalid || form.pristine || store.saving()"
            [nzLoading]="store.saving()"
            (click)="save()"
          >
            {{ 'DOCK_SCHEDULING.UI.save' | translate }}
          </button>
        </div>
      </nz-spin>
    </section>
  `,
})
export class DockSettingsFormComponent implements OnInit {
  private readonly fb = inject(NonNullableFormBuilder);
  protected readonly store = inject(DockSettingsStore);
  protected readonly limits = DOCK_SETTINGS_LIMITS;
  protected readonly saved = signal(false);

  protected readonly form = this.fb.group({
    grace_period_minutes: [
      90,
      [
        Validators.required,
        Validators.min(DOCK_SETTINGS_LIMITS.grace_period_minutes.min),
        Validators.max(DOCK_SETTINGS_LIMITS.grace_period_minutes.max),
      ],
    ],
    late_arrival_tolerance_minutes: [
      15,
      [
        Validators.required,
        Validators.min(DOCK_SETTINGS_LIMITS.late_arrival_tolerance_minutes.min),
        Validators.max(DOCK_SETTINGS_LIMITS.late_arrival_tolerance_minutes.max),
      ],
    ],
    booking_link_ttl_hours: [
      72,
      [
        Validators.required,
        Validators.min(DOCK_SETTINGS_LIMITS.booking_link_ttl_hours.min),
        Validators.max(DOCK_SETTINGS_LIMITS.booking_link_ttl_hours.max),
      ],
    ],
  });

  constructor() {
    effect(() => {
      const settings = this.store.settings();
      if (settings !== null) {
        this.form.reset(settings);
      }
    });
  }

  ngOnInit(): void {
    void this.store.load();
  }

  protected async save(): Promise<void> {
    this.saved.set(false);
    if (this.form.invalid) {
      return;
    }
    this.saved.set(await this.store.save(this.form.getRawValue()));
  }
}
