import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  OnInit,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  FormArray,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { RouterLink } from '@angular/router';
import { I18nService } from '@core/i18n/i18n.service';
import {
  BLOCK_MODES,
  BlockMode,
  RatingSettings,
} from '@domain/procurement/supplier-master.models';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSkeletonModule } from 'ng-zorro-antd/skeleton';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { startWith } from 'rxjs';
import {
  applyFieldErrors,
  messageKeyOf,
  normaliseAlertDays,
  tiersOrdered,
  weightsSum,
} from './supplier-master.helpers';
import { SupplierMasterStore } from './supplier-master.store';

const MAX_ALERT_DAYS = 10;

const num = (value: number | null, min: number, max: number): FormControl<number | null> =>
  new FormControl<number | null>(value, {
    validators: [Validators.required, Validators.min(min), Validators.max(max)],
  });

const mode = (value: BlockMode): FormControl<BlockMode> =>
  new FormControl<BlockMode>(value, { nonNullable: true, validators: [Validators.required] });

/**
 * Rating settings of the company: weights (they must add up to 100), minimum score, tier thresholds, the purchase
 * order block policy per stage, the certification alert days and the on-time-in-full tolerances.
 */
@Component({
  selector: 'app-supplier-master-settings-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [SupplierMasterStore],
  imports: [
    ReactiveFormsModule,
    RouterLink,
    PageHeaderComponent,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzFormModule,
    NzIconModule,
    NzInputNumberModule,
    NzPopconfirmModule,
    NzProgressModule,
    NzSelectModule,
    NzSkeletonModule,
    NzSwitchModule,
  ],
  template: `
    <app-page-header
      [title]="'supplier_master.settings.title' | translate"
      [subtitle]="'supplier_master.settings.subtitle' | translate"
    >
      <a nz-button routerLink="/procurement/supplier-master">
        <span nz-icon nzType="arrow-left" aria-hidden="true"></span>
        {{ 'supplier_master.detail.back' | translate }}
      </a>
      <button
        nz-button
        type="button"
        nz-popconfirm
        [nzPopconfirmTitle]="'supplier_master.settings.recalculateConfirm' | translate"
        (nzOnConfirm)="store.recalculateAll()"
        [nzLoading]="store.recalculating()"
        data-testid="recalculate-all"
      >
        <span nz-icon nzType="sync" aria-hidden="true"></span>
        {{ 'supplier_master.settings.recalculate' | translate }}
      </button>
    </app-page-header>

    @if (store.settingsForbidden()) {
      <nz-alert nzType="warning" nzShowIcon class="gap" [nzMessage]="'supplier_master.forbidden' | translate" data-testid="settings-forbidden" />
    } @else if (store.error()) {
      <nz-alert
        nzType="error"
        nzShowIcon
        class="gap"
        [nzMessage]="'supplier_master.settings.error' | translate"
        [nzDescription]="store.error()"
      />
    }
    @if (store.recalculated() !== null) {
      <nz-alert
        nzType="success"
        nzShowIcon
        class="gap"
        [nzMessage]="'supplier_master.settings.recalculated' | translate: { count: store.recalculated() ?? 0 }"
        data-testid="recalculated"
      />
    }

    @if (store.settingsLoading() && !store.settings()) {
      <nz-skeleton [nzActive]="true" />
    } @else {
      <form nz-form nzLayout="vertical" [formGroup]="form" (ngSubmit)="save()" data-testid="settings-form">
        <nz-card [nzTitle]="'supplier_master.settings.weights' | translate" class="gap">
          <div class="grid">
            @for (field of weightFields; track field.name) {
              <nz-form-item>
                <nz-form-label nzRequired [nzFor]="field.name">{{ field.label | translate }}</nz-form-label>
                <nz-form-control [nzErrorTip]="tip(field.name)">
                  <nz-input-number [nzId]="field.name" [formControlName]="field.name" [nzMin]="0" [nzMax]="100" [nzPrecision]="0" class="full" />
                </nz-form-control>
              </nz-form-item>
            }
          </div>
          <div class="sum" data-testid="weights-sum">
            <nz-progress
              [nzPercent]="sum()"
              [nzStatus]="sum() === 100 ? 'success' : 'exception'"
              [nzFormat]="sumFormat"
            />
            @if (sum() !== 100) {
              <div class="bad" data-testid="weights-error">
                {{ 'supplier_master.settings.weightsSum' | translate: { sum: sum() } }}
              </div>
            }
          </div>
        </nz-card>

        <nz-card [nzTitle]="'supplier_master.settings.tiers' | translate" class="gap">
          <div class="grid">
            <nz-form-item>
              <nz-form-label nzRequired nzFor="minimum_score">{{ 'supplier_master.settings.minimumScore' | translate }}</nz-form-label>
              <nz-form-control [nzErrorTip]="tip('minimum_score')">
                <nz-input-number nzId="minimum_score" formControlName="minimum_score" [nzMin]="0" [nzMax]="100" class="full" />
              </nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label nzRequired nzFor="tier_a_threshold">{{ 'supplier_master.settings.tierA' | translate }}</nz-form-label>
              <nz-form-control [nzErrorTip]="tip('tier_a_threshold')">
                <nz-input-number nzId="tier_a_threshold" formControlName="tier_a_threshold" [nzMin]="1" [nzMax]="100" [nzPrecision]="0" class="full" />
              </nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label nzRequired nzFor="tier_b_threshold">{{ 'supplier_master.settings.tierB' | translate }}</nz-form-label>
              <nz-form-control [nzErrorTip]="tip('tier_b_threshold')">
                <nz-input-number nzId="tier_b_threshold" formControlName="tier_b_threshold" [nzMin]="1" [nzMax]="100" [nzPrecision]="0" class="full" />
              </nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label nzRequired nzFor="tier_c_threshold">{{ 'supplier_master.settings.tierC' | translate }}</nz-form-label>
              <nz-form-control [nzErrorTip]="tip('tier_c_threshold')">
                <nz-input-number nzId="tier_c_threshold" formControlName="tier_c_threshold" [nzMin]="1" [nzMax]="100" [nzPrecision]="0" class="full" />
              </nz-form-control>
            </nz-form-item>
          </div>
          @if (!tiersValid()) {
            <div class="bad" data-testid="tiers-error">{{ 'supplier_master.settings.tiersOrder' | translate }}</div>
          }
        </nz-card>

        <nz-card [nzTitle]="'supplier_master.settings.blocking' | translate" class="gap">
          <div class="grid">
            @for (field of modeFields; track field.name) {
              <nz-form-item>
                <nz-form-label nzRequired [nzFor]="field.name">{{ field.label | translate }}</nz-form-label>
                <nz-form-control [nzErrorTip]="tip(field.name)">
                  <nz-select [nzId]="field.name" [formControlName]="field.name">
                    @for (blockMode of blockModes; track blockMode) {
                      <nz-option [nzValue]="blockMode" [nzLabel]="'supplier_master.blockMode.' + blockMode | translate" />
                    }
                  </nz-select>
                </nz-form-control>
              </nz-form-item>
            }
          </div>
          <div class="grid">
            @for (field of switchFields; track field.name) {
              <nz-form-item>
                <nz-form-label [nzFor]="field.name">{{ field.label | translate }}</nz-form-label>
                <nz-form-control>
                  <nz-switch [nzId]="field.name" [formControlName]="field.name" />
                </nz-form-control>
              </nz-form-item>
            }
          </div>
        </nz-card>

        <nz-card [nzTitle]="'supplier_master.settings.alerts' | translate" class="gap">
          <p class="muted">{{ 'supplier_master.settings.alertDaysHint' | translate }}</p>
          <div formArrayName="alert_days" class="days" data-testid="alert-days">
            @for (control of alertDays.controls; track control; let i = $index) {
              <div class="day">
                <nz-input-number
                  [formControlName]="i"
                  [nzMin]="0"
                  [nzMax]="365"
                  [nzPrecision]="0"
                  [attr.aria-label]="'supplier_master.settings.alertDay' | translate"
                />
                <button nz-button nzSize="small" nzType="link" nzDanger type="button" (click)="removeDay(i)" [disabled]="alertDays.length <= 1">
                  <span nz-icon nzType="delete" aria-hidden="true"></span>
                  <span class="sr">{{ 'supplier_master.action.remove' | translate }}</span>
                </button>
                @if (tip('alert_days.' + i); as message) {
                  <div class="bad">{{ message }}</div>
                }
              </div>
            }
          </div>
          @if (tip('alert_days'); as message) {
            <div class="bad">{{ message }}</div>
          }
          <button nz-button type="button" (click)="addDay()" [disabled]="alertDays.length >= maxAlertDays" data-testid="add-alert-day">
            <span nz-icon nzType="plus" aria-hidden="true"></span>
            {{ 'supplier_master.settings.addAlertDay' | translate }}
          </button>
        </nz-card>

        <nz-card [nzTitle]="'supplier_master.settings.otif' | translate" class="gap">
          <div class="grid">
            <nz-form-item>
              <nz-form-label nzRequired nzFor="otif_tolerance_days">{{ 'supplier_master.settings.toleranceDays' | translate }}</nz-form-label>
              <nz-form-control [nzErrorTip]="tip('otif_tolerance_days')">
                <nz-input-number nzId="otif_tolerance_days" formControlName="otif_tolerance_days" [nzMin]="0" [nzMax]="60" [nzPrecision]="0" class="full" />
              </nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label nzRequired nzFor="otif_tolerance_percent">{{ 'supplier_master.settings.tolerancePercent' | translate }}</nz-form-label>
              <nz-form-control [nzErrorTip]="tip('otif_tolerance_percent')">
                <nz-input-number nzId="otif_tolerance_percent" formControlName="otif_tolerance_percent" [nzMin]="0" [nzMax]="50" [nzStep]="0.5" class="full" />
              </nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label nzRequired nzFor="evaluation_months">{{ 'supplier_master.settings.evaluationMonths' | translate }}</nz-form-label>
              <nz-form-control [nzErrorTip]="tip('evaluation_months')">
                <nz-input-number nzId="evaluation_months" formControlName="evaluation_months" [nzMin]="1" [nzMax]="60" [nzPrecision]="0" class="full" />
              </nz-form-control>
            </nz-form-item>
          </div>
        </nz-card>

        <button
          nz-button
          nzType="primary"
          type="submit"
          [nzLoading]="store.settingsSaving()"
          [disabled]="store.settingsForbidden()"
          data-testid="save-settings"
        >
          {{ 'supplier_master.action.save' | translate }}
        </button>
      </form>
    }
  `,
  styles: `
    .gap {
      display: block;
      margin-bottom: 16px;
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: 0 16px;
    }
    .full {
      width: 100%;
    }
    .sum {
      max-width: 420px;
    }
    .bad {
      color: #cf1322;
      font-size: 12px;
    }
    .muted {
      color: rgba(0, 0, 0, 0.45);
    }
    .days {
      display: flex;
      gap: 12px;
      flex-wrap: wrap;
      margin-bottom: 12px;
    }
    .day {
      display: flex;
      align-items: center;
      gap: 4px;
      flex-wrap: wrap;
    }
    .sr {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip: rect(0 0 0 0);
    }
  `,
})
export class SupplierMasterSettingsPageComponent implements OnInit {
  protected readonly store = inject(SupplierMasterStore);
  private readonly i18n = inject(I18nService);
  private readonly message = inject(NzMessageService);

  protected readonly blockModes = BLOCK_MODES;
  protected readonly maxAlertDays = MAX_ALERT_DAYS;

  protected readonly weightFields = [
    { name: 'weight_otif', label: 'supplier_master.component.otif' },
    { name: 'weight_quality', label: 'supplier_master.component.quality' },
    { name: 'weight_price', label: 'supplier_master.component.price' },
    { name: 'weight_compliance', label: 'supplier_master.component.compliance' },
  ] as const;

  protected readonly modeFields = [
    { name: 'block_mode_create', label: 'supplier_master.settings.modeCreate' },
    { name: 'block_mode_approve', label: 'supplier_master.settings.modeApprove' },
    { name: 'block_mode_issue', label: 'supplier_master.settings.modeIssue' },
    { name: 'block_mode_payment', label: 'supplier_master.settings.modePayment' },
  ] as const;

  protected readonly switchFields = [
    { name: 'block_on_certifications', label: 'supplier_master.settings.blockOnCertifications' },
    { name: 'block_on_rating', label: 'supplier_master.settings.blockOnRating' },
    { name: 'block_on_status', label: 'supplier_master.settings.blockOnStatus' },
  ] as const;

  protected readonly alertDays = new FormArray<FormControl<number | null>>([]);

  protected readonly form = new FormGroup({
    weight_otif: num(35, 0, 100),
    weight_quality: num(30, 0, 100),
    weight_price: num(20, 0, 100),
    weight_compliance: num(15, 0, 100),
    minimum_score: num(60, 0, 100),
    tier_a_threshold: num(85, 1, 100),
    tier_b_threshold: num(70, 1, 100),
    tier_c_threshold: num(50, 1, 100),
    block_mode_create: mode('warn'),
    block_mode_approve: mode('warn'),
    block_mode_issue: mode('block'),
    block_mode_payment: mode('warn'),
    block_on_certifications: new FormControl(true, { nonNullable: true }),
    block_on_rating: new FormControl(true, { nonNullable: true }),
    block_on_status: new FormControl(true, { nonNullable: true }),
    alert_days: this.alertDays,
    otif_tolerance_days: num(0, 0, 60),
    otif_tolerance_percent: num(0, 0, 50),
    evaluation_months: num(12, 1, 60),
  });

  private readonly values = toSignal(this.form.valueChanges.pipe(startWith(this.form.getRawValue())), {
    initialValue: this.form.getRawValue(),
  });

  /** The sum of the four weights, shown live; the API requires 100. */
  protected readonly sum = computed(() => {
    const value = this.values();
    return weightsSum({
      weight_otif: value.weight_otif ?? null,
      weight_quality: value.weight_quality ?? null,
      weight_price: value.weight_price ?? null,
      weight_compliance: value.weight_compliance ?? null,
    });
  });

  protected readonly tiersValid = computed(() => {
    const value = this.values();
    return tiersOrdered(
      value.tier_a_threshold ?? null,
      value.tier_b_threshold ?? null,
      value.tier_c_threshold ?? null,
    );
  });

  protected readonly sumFormat = (percent: number): string => `${percent} / 100`;

  constructor() {
    effect(() => {
      const settings = this.store.settings();
      if (settings) {
        untracked(() => this.apply(settings));
      }
    });
    effect(() => {
      const errors = this.store.settingsFieldErrors();
      if (Object.keys(errors).length > 0) {
        untracked(() => applyFieldErrors(this.form, errors));
      }
    });
  }

  ngOnInit(): void {
    this.store.loadSettings();
  }

  private apply(settings: RatingSettings): void {
    this.alertDays.clear({ emitEvent: false });
    for (const day of settings.alert_days) {
      this.alertDays.push(new FormControl<number | null>(day, [Validators.required, Validators.min(0), Validators.max(365)]), {
        emitEvent: false,
      });
    }
    const { alert_days: _days, ...scalars } = settings;
    this.form.patchValue(scalars);
    this.form.markAsPristine();
  }

  protected addDay(): void {
    if (this.alertDays.length >= MAX_ALERT_DAYS) {
      return;
    }
    this.alertDays.push(new FormControl<number | null>(7, [Validators.required, Validators.min(0), Validators.max(365)]));
    this.form.markAsDirty();
  }

  protected removeDay(index: number): void {
    if (this.alertDays.length > 1) {
      this.alertDays.removeAt(index);
      this.form.markAsDirty();
    }
  }

  protected tip(path: string): string {
    this.store.settingsFieldErrors();
    const errors = this.form.get(path)?.errors;
    if (!errors) {
      return '';
    }
    const server: unknown = errors['serverError'];
    if (typeof server === 'string') {
      const key = messageKeyOf(server);
      return key ? this.i18n.translate(key) : server;
    }
    return errors['required']
      ? this.i18n.translate('supplier_master.validation.required')
      : this.i18n.translate('supplier_master.validation.range');
  }

  protected save(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.sum() !== 100 || !this.tiersValid()) {
      this.message.error(this.i18n.translate('supplier_master.profile.invalid'));
      return;
    }
    const value = this.form.getRawValue();
    const days = normaliseAlertDays(value.alert_days);
    if (days.length === 0) {
      return;
    }

    this.store.saveSettings(
      {
        weight_otif: value.weight_otif ?? 0,
        weight_quality: value.weight_quality ?? 0,
        weight_price: value.weight_price ?? 0,
        weight_compliance: value.weight_compliance ?? 0,
        minimum_score: value.minimum_score ?? 0,
        tier_a_threshold: value.tier_a_threshold ?? 0,
        tier_b_threshold: value.tier_b_threshold ?? 0,
        tier_c_threshold: value.tier_c_threshold ?? 0,
        block_mode_create: value.block_mode_create,
        block_mode_approve: value.block_mode_approve,
        block_mode_issue: value.block_mode_issue,
        block_mode_payment: value.block_mode_payment,
        block_on_certifications: value.block_on_certifications,
        block_on_rating: value.block_on_rating,
        block_on_status: value.block_on_status,
        alert_days: days,
        otif_tolerance_days: value.otif_tolerance_days ?? 0,
        otif_tolerance_percent: value.otif_tolerance_percent ?? 0,
        evaluation_months: value.evaluation_months ?? 1,
      },
      () => this.message.success(this.i18n.translate('supplier_master.settings.saved')),
    );
  }
}
