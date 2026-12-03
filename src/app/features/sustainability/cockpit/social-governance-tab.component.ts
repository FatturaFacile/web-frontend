import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  EsgApiService,
  EsgSocialGovernance,
  EsgSocialGovernanceOverride,
  EsgWhistleblowingStatus,
  TranslateService,
} from '@core';
import { TranslatePipe } from '@shared';
import { apiErrorText } from '../sustainability.util';
import { toNumber } from './esg-cockpit.util';

const WHISTLEBLOWING_STATUSES: readonly EsgWhistleblowingStatus[] = ['not_available', 'not_audited', 'compliant', 'findings_open'];

const WHISTLEBLOWING_COLORS: Readonly<Record<EsgWhistleblowingStatus, string>> = {
  not_available: 'default',
  not_audited: 'orange',
  compliant: 'green',
  findings_open: 'red',
};

/**
 * Social (S) and governance (G) metrics of the period synced from HR, health and safety, training and the compliance modules:
 * workforce and FTE, gender distribution and pay gap, turnover, training, injury rates, Model 231 / ICS compliance and
 * whistleblowing status. A manual override records the reason for metrics the ERP does not hold.
 */
@Component({
  selector: 'app-social-governance-tab',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DecimalPipe,
    ReactiveFormsModule,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzEmptyModule,
    NzFormModule,
    NzInputModule,
    NzModalModule,
    NzProgressModule,
    NzSelectModule,
    NzStatisticModule,
    NzTagModule,
  ],
  template: `
    <div class="toolbar">
      @if (snapshot(); as data) {
        <span class="muted">{{ 'ESG_COCKPIT.SG_SNAPSHOT_DATE' | translate }}: {{ data.snapshot_date }}</span>
        @if (data.is_manual_override) {
          <nz-tag nzColor="orange">{{ 'ESG_COCKPIT.SG_OVERRIDE' | translate }}</nz-tag>
        }
        @if (data.verified_at) {
          <nz-tag nzColor="green">{{ 'ESG_COCKPIT.VERIFIED' | translate }}</nz-tag>
        }
      }
      <span class="spacer"></span>
      @if (editable()) {
        <button nz-button (click)="openOverride()" [disabled]="snapshot() === null">{{ 'ESG_COCKPIT.SG_OVERRIDE_ACTION' | translate }}</button>
        <button nz-button nzType="primary" data-testid="sg-sync" [nzLoading]="syncing()" (click)="sync()">{{ 'ESG_COCKPIT.SG_SYNC' | translate }}</button>
      }
    </div>

    @if (snapshot(); as data) {
      @if (data.is_manual_override && data.override_reason) {
        <nz-alert class="gap" nzType="warning" nzShowIcon [nzMessage]="'ESG_COCKPIT.SG_OVERRIDE_REASON' | translate" [nzDescription]="data.override_reason"></nz-alert>
      }

      <h4>{{ 'ESG_COCKPIT.SG_SOCIAL' | translate }}</h4>
      <div class="cards">
        <nz-card><nz-statistic [nzValue]="data.headcount" [nzTitle]="'ESG_COCKPIT.SG_HEADCOUNT' | translate"></nz-statistic></nz-card>
        <nz-card><nz-statistic [nzValue]="(data.fte | number: '1.0-2') ?? ''" [nzTitle]="'ESG_COCKPIT.SG_FTE' | translate"></nz-statistic></nz-card>
        <nz-card>
          <nz-statistic [nzValue]="femaleShare() + ' %'" [nzTitle]="'ESG_COCKPIT.SG_GENDER' | translate"></nz-statistic>
          <nz-progress [nzPercent]="femaleShare()" nzSize="small" [nzShowInfo]="false"></nz-progress>
          <span class="muted">{{ 'ESG_COCKPIT.SG_FEMALE' | translate }} {{ data.female_count }} · {{ 'ESG_COCKPIT.SG_MALE' | translate }} {{ data.male_count }} · {{ 'ESG_COCKPIT.SG_OTHER' | translate }} {{ data.other_gender_count }}</span>
        </nz-card>
        <nz-card><nz-statistic [nzValue]="percent(data.gender_pay_gap_unadjusted_percent)" [nzTitle]="'ESG_COCKPIT.SG_PAY_GAP' | translate"></nz-statistic></nz-card>
        <nz-card><nz-statistic [nzValue]="percent(data.gender_pay_gap_adjusted_percent)" [nzTitle]="'ESG_COCKPIT.SG_PAY_GAP_ADJUSTED' | translate"></nz-statistic></nz-card>
        <nz-card><nz-statistic [nzValue]="percent(data.turnover_rate_percent)" [nzTitle]="'ESG_COCKPIT.SG_TURNOVER' | translate"></nz-statistic></nz-card>
        <nz-card><nz-statistic [nzValue]="number(data.training_hours_per_employee)" [nzTitle]="'ESG_COCKPIT.SG_TRAINING' | translate"></nz-statistic></nz-card>
      </div>

      <h4>{{ 'ESG_COCKPIT.SG_SAFETY' | translate }}</h4>
      <div class="cards">
        <nz-card><nz-statistic [nzValue]="number(data.ltifr)" [nzTitle]="'ESG_COCKPIT.SG_LTIFR' | translate"></nz-statistic></nz-card>
        <nz-card><nz-statistic [nzValue]="number(data.severity_rate)" [nzTitle]="'ESG_COCKPIT.SG_SEVERITY' | translate"></nz-statistic></nz-card>
        <nz-card>
          <nz-statistic [nzValue]="data.recordable_injuries" [nzTitle]="'ESG_COCKPIT.SG_INJURIES' | translate"></nz-statistic>
          <span class="muted">{{ data.lost_days }} {{ 'ESG_COCKPIT.SG_LOST_DAYS' | translate }} · {{ data.hours_worked | number: '1.0-0' }} {{ 'ESG_COCKPIT.SG_HOURS' | translate }}</span>
        </nz-card>
      </div>

      <h4>{{ 'ESG_COCKPIT.SG_GOVERNANCE' | translate }}</h4>
      <div class="cards">
        <nz-card>
          <nz-statistic [nzValue]="percent(data.model_231_compliance_score)" [nzTitle]="'ESG_COCKPIT.SG_MODEL_231' | translate"></nz-statistic>
          <nz-progress [nzPercent]="toNumber(data.model_231_compliance_score)" nzSize="small" [nzShowInfo]="false"></nz-progress>
        </nz-card>
        <nz-card>
          <div class="ant-statistic-title">{{ 'ESG_COCKPIT.SG_WHISTLEBLOWING' | translate }}</div>
          <nz-tag [nzColor]="whistleblowingColor()">{{ 'ESG_COCKPIT.SG_WB_' + data.whistleblowing_audit_status.toUpperCase() | translate }}</nz-tag>
        </nz-card>
        <nz-card><nz-statistic [nzValue]="percent(data.board_female_percent)" [nzTitle]="'ESG_COCKPIT.SG_BOARD' | translate"></nz-statistic></nz-card>
      </div>
    } @else if (!loading()) {
      <nz-empty [nzNotFoundContent]="'ESG_COCKPIT.SG_EMPTY' | translate"></nz-empty>
    }

    <nz-modal [nzVisible]="overrideVisible()" [nzTitle]="'ESG_COCKPIT.SG_OVERRIDE_TITLE' | translate" [nzWidth]="720" (nzOnCancel)="overrideVisible.set(false)">
      <ng-container *nzModalContent>
        <form nz-form [formGroup]="overrideForm" nzLayout="vertical">
          <nz-form-item>
            <nz-form-label nzRequired>{{ 'ESG_COCKPIT.SG_OVERRIDE_REASON' | translate }}</nz-form-label>
            <nz-form-control><textarea nz-input rows="2" formControlName="reason" maxlength="1000"></textarea></nz-form-control>
          </nz-form-item>
          <div class="grid">
            @for (field of overrideFields; track field.name) {
              <nz-form-item>
                <nz-form-label>{{ field.label | translate }}</nz-form-label>
                <nz-form-control><input nz-input type="number" step="any" [formControlName]="field.name" /></nz-form-control>
              </nz-form-item>
            }
            <nz-form-item>
              <nz-form-label>{{ 'ESG_COCKPIT.SG_WHISTLEBLOWING' | translate }}</nz-form-label>
              <nz-form-control>
                <nz-select formControlName="whistleblowing_audit_status" nzAllowClear>
                  @for (status of whistleblowingStatuses; track status) {
                    <nz-option [nzValue]="status" [nzLabel]="'ESG_COCKPIT.SG_WB_' + status.toUpperCase() | translate"></nz-option>
                  }
                </nz-select>
              </nz-form-control>
            </nz-form-item>
          </div>
        </form>
      </ng-container>
      <ng-container *nzModalFooter>
        <button nz-button (click)="overrideVisible.set(false)">{{ 'ESG_COCKPIT.CANCEL' | translate }}</button>
        <button nz-button nzType="primary" data-testid="sg-override-save" [nzLoading]="saving()" [disabled]="overrideForm.invalid" (click)="saveOverride()">{{ 'ESG_COCKPIT.SAVE' | translate }}</button>
      </ng-container>
    </nz-modal>
  `,
  styles: `
    .toolbar {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 8px;
      margin-bottom: 16px;
    }

    .spacer {
      flex: 1;
    }

    .cards {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: 16px;
      margin-bottom: 16px;
    }

    .grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 0 16px;
    }

    .gap {
      margin-bottom: 16px;
    }

    .muted {
      color: var(--text-secondary);
      font-size: 13px;
    }
  `,
})
export class SocialGovernanceTabComponent {
  private readonly api = inject(EsgApiService);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);
  private readonly fb = inject(NonNullableFormBuilder);

  readonly periodId = input.required<string | null>();
  readonly editable = input<boolean>(true);
  readonly changed = output<void>();

  readonly whistleblowingStatuses = WHISTLEBLOWING_STATUSES;
  readonly snapshot = signal<EsgSocialGovernance | null>(null);
  readonly loading = signal(false);
  readonly syncing = signal(false);
  readonly saving = signal(false);
  readonly overrideVisible = signal(false);

  readonly overrideFields = [
    { name: 'headcount', label: 'ESG_COCKPIT.SG_HEADCOUNT' },
    { name: 'fte', label: 'ESG_COCKPIT.SG_FTE' },
    { name: 'female_count', label: 'ESG_COCKPIT.SG_FEMALE' },
    { name: 'male_count', label: 'ESG_COCKPIT.SG_MALE' },
    { name: 'gender_pay_gap_unadjusted_percent', label: 'ESG_COCKPIT.SG_PAY_GAP' },
    { name: 'gender_pay_gap_adjusted_percent', label: 'ESG_COCKPIT.SG_PAY_GAP_ADJUSTED' },
    { name: 'turnover_rate_percent', label: 'ESG_COCKPIT.SG_TURNOVER' },
    { name: 'training_hours_per_employee', label: 'ESG_COCKPIT.SG_TRAINING' },
    { name: 'ltifr', label: 'ESG_COCKPIT.SG_LTIFR' },
    { name: 'severity_rate', label: 'ESG_COCKPIT.SG_SEVERITY' },
    { name: 'model_231_compliance_score', label: 'ESG_COCKPIT.SG_MODEL_231' },
    { name: 'board_female_percent', label: 'ESG_COCKPIT.SG_BOARD' },
  ] as const;

  readonly overrideForm = this.fb.group({
    reason: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(1000)]],
    headcount: [''],
    fte: [''],
    female_count: [''],
    male_count: [''],
    gender_pay_gap_unadjusted_percent: [''],
    gender_pay_gap_adjusted_percent: [''],
    turnover_rate_percent: [''],
    training_hours_per_employee: [''],
    ltifr: [''],
    severity_rate: [''],
    model_231_compliance_score: [''],
    board_female_percent: [''],
    whistleblowing_audit_status: [null as EsgWhistleblowingStatus | null],
  });

  readonly femaleShare = computed(() => {
    const data = this.snapshot();
    return data !== null && data.headcount > 0 ? Math.round((data.female_count / data.headcount) * 10000) / 100 : 0;
  });

  readonly whistleblowingColor = computed(() => WHISTLEBLOWING_COLORS[this.snapshot()?.whistleblowing_audit_status ?? 'not_available']);

  constructor() {
    effect(() => {
      this.periodId();
      untracked(() => this.load());
    });
  }

  toNumber(value: string | null | undefined): number {
    return toNumber(value);
  }

  /** A percentage the ERP may not hold: "-" when missing. */
  percent(value: string | null): string {
    return value === null ? '-' : `${value} %`;
  }

  number(value: string | null): string {
    return value === null ? '-' : value;
  }

  load(): void {
    const id = this.periodId();
    if (id === null) {
      this.snapshot.set(null);
      return;
    }

    this.loading.set(true);
    this.api.getSocialGovernance(id).subscribe({
      next: (response) => {
        this.snapshot.set(response.data);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.message.error(this.translate.instant('ESG_COCKPIT.ACTION_ERROR'));
      },
    });
  }

  sync(): void {
    const id = this.periodId();
    if (id === null) {
      return;
    }

    this.syncing.set(true);
    this.api.syncSocialGovernance(id).subscribe({
      next: (response) => {
        this.syncing.set(false);
        this.snapshot.set(response.data);
        this.message.success(this.translate.instant('ESG_COCKPIT.SG_SYNCED'));
        this.changed.emit();
      },
      error: (error: unknown) => {
        this.syncing.set(false);
        this.message.error(apiErrorText(error) ?? this.translate.instant('ESG_COCKPIT.ACTION_ERROR'));
      },
    });
  }

  openOverride(): void {
    const data = this.snapshot();
    this.overrideForm.reset({
      reason: '',
      headcount: data === null ? '' : String(data.headcount),
      fte: data?.fte ?? '',
      female_count: data === null ? '' : String(data.female_count),
      male_count: data === null ? '' : String(data.male_count),
      gender_pay_gap_unadjusted_percent: data?.gender_pay_gap_unadjusted_percent ?? '',
      gender_pay_gap_adjusted_percent: data?.gender_pay_gap_adjusted_percent ?? '',
      turnover_rate_percent: data?.turnover_rate_percent ?? '',
      training_hours_per_employee: data?.training_hours_per_employee ?? '',
      ltifr: data?.ltifr ?? '',
      severity_rate: data?.severity_rate ?? '',
      model_231_compliance_score: data?.model_231_compliance_score ?? '',
      board_female_percent: data?.board_female_percent ?? '',
      whistleblowing_audit_status: data?.whistleblowing_audit_status ?? null,
    });
    this.overrideVisible.set(true);
  }

  saveOverride(): void {
    const id = this.periodId();
    if (id === null || this.overrideForm.invalid) {
      return;
    }

    const value = this.overrideForm.getRawValue();
    const text = (input: string): string | null => (input === '' ? null : String(input));
    const whole = (input: string): number | null => (input === '' ? null : Math.round(Number(input)));
    const payload: EsgSocialGovernanceOverride = {
      reason: value.reason,
      headcount: whole(value.headcount),
      fte: text(value.fte),
      female_count: whole(value.female_count),
      male_count: whole(value.male_count),
      gender_pay_gap_unadjusted_percent: text(value.gender_pay_gap_unadjusted_percent),
      gender_pay_gap_adjusted_percent: text(value.gender_pay_gap_adjusted_percent),
      turnover_rate_percent: text(value.turnover_rate_percent),
      training_hours_per_employee: text(value.training_hours_per_employee),
      ltifr: text(value.ltifr),
      severity_rate: text(value.severity_rate),
      model_231_compliance_score: text(value.model_231_compliance_score),
      board_female_percent: text(value.board_female_percent),
      whistleblowing_audit_status: value.whistleblowing_audit_status,
    };

    this.saving.set(true);
    this.api.overrideSocialGovernance(id, payload).subscribe({
      next: (response) => {
        this.saving.set(false);
        this.overrideVisible.set(false);
        this.snapshot.set(response.data);
        this.message.success(this.translate.instant('ESG_COCKPIT.SG_OVERRIDDEN'));
        this.changed.emit();
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.message.error(apiErrorText(error) ?? this.translate.instant('ESG_COCKPIT.ACTION_ERROR'));
      },
    });
  }
}
