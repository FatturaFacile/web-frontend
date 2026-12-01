import { Component, effect, inject, input, model } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { TranslatePipe } from '@shared';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { MpsHorizon, MpsHorizonPayload } from './mps.models';
import { MpsStore } from './mps.store';
import { GRANULARITIES, GRANULARITY_KEYS, RULE_KEYS, RULES } from './mps.utils';

const today = (): string => new Date().toISOString().slice(0, 10);

/**
 * The horizon configuration drawer: code and name, window and anchor date, the bucket granularity, the three time fences
 * (frozen, slushy, liquid days), the forecast consumption rule with its backward and forward windows. Creates a horizon when
 * `horizon` is null, otherwise updates it; the server re-cuts the buckets and recalculates the plan.
 */
@Component({
  selector: 'app-mps-horizon-drawer',
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    NzButtonModule,
    NzDrawerModule,
    NzFormModule,
    NzInputModule,
    NzInputNumberModule,
    NzSelectModule,
    NzSwitchModule,
  ],
  template: `
    <nz-drawer
      [nzVisible]="open()"
      [nzTitle]="(horizon() === null ? 'MPS.H_TITLE_NEW' : 'MPS.H_TITLE_EDIT') | translate"
      [nzWidth]="460"
      (nzOnClose)="open.set(false)"
    >
      <ng-container *nzDrawerContent>
        <form
          nz-form
          nzLayout="vertical"
          [formGroup]="form"
          data-testid="horizon-form"
          (ngSubmit)="submit()"
        >
          <nz-form-item>
            <nz-form-label nzRequired nzFor="mps-h-code">{{
              'MPS.H_CODE' | translate
            }}</nz-form-label>
            <nz-form-control [nzErrorTip]="'MPS.ERR_REQUIRED' | translate">
              <input
                nz-input
                id="mps-h-code"
                data-testid="h-code"
                formControlName="code"
                maxlength="48"
              />
            </nz-form-control>
          </nz-form-item>
          <nz-form-item>
            <nz-form-label nzRequired nzFor="mps-h-name">{{
              'MPS.H_NAME' | translate
            }}</nz-form-label>
            <nz-form-control [nzErrorTip]="'MPS.ERR_REQUIRED' | translate">
              <input
                nz-input
                id="mps-h-name"
                data-testid="h-name"
                formControlName="name"
                maxlength="160"
              />
            </nz-form-control>
          </nz-form-item>
          <nz-form-item>
            <nz-form-label nzRequired nzFor="mps-h-start">{{
              'MPS.H_START' | translate
            }}</nz-form-label>
            <nz-form-control [nzErrorTip]="'MPS.ERR_REQUIRED' | translate">
              <input nz-input id="mps-h-start" type="date" formControlName="horizon_start" />
            </nz-form-control>
          </nz-form-item>
          <nz-form-item>
            <nz-form-label nzFor="mps-h-end">{{ 'MPS.H_END' | translate }}</nz-form-label>
            <nz-form-control [nzExtra]="'MPS.H_END_HELP' | translate">
              <input nz-input id="mps-h-end" type="date" formControlName="horizon_end" />
            </nz-form-control>
          </nz-form-item>
          <nz-form-item>
            <nz-form-label nzRequired nzFor="mps-h-anchor">{{
              'MPS.H_ANCHOR' | translate
            }}</nz-form-label>
            <nz-form-control [nzErrorTip]="'MPS.ERR_REQUIRED' | translate">
              <input nz-input id="mps-h-anchor" type="date" formControlName="anchor_date" />
            </nz-form-control>
          </nz-form-item>
          <nz-form-item>
            <nz-form-label nzRequired nzFor="mps-h-granularity">{{
              'MPS.H_GRANULARITY' | translate
            }}</nz-form-label>
            <nz-form-control>
              <nz-select
                nzId="mps-h-granularity"
                data-testid="h-granularity"
                formControlName="bucket_granularity"
              >
                @for (granularity of granularities; track granularity) {
                  <nz-option
                    [nzValue]="granularity"
                    [nzLabel]="granularityKeys[granularity] | translate"
                  ></nz-option>
                }
              </nz-select>
            </nz-form-control>
          </nz-form-item>

          <p class="help">{{ 'MPS.H_HELP_FENCES' | translate }}</p>
          <nz-form-item>
            <nz-form-label nzRequired nzFor="mps-h-frozen">{{
              'MPS.H_FROZEN' | translate
            }}</nz-form-label>
            <nz-form-control>
              <nz-input-number
                nzId="mps-h-frozen"
                data-testid="h-frozen"
                formControlName="frozen_time_fence_days"
                [nzMin]="0"
                [nzMax]="3650"
                [nzStep]="1"
              ></nz-input-number>
            </nz-form-control>
          </nz-form-item>
          <nz-form-item>
            <nz-form-label nzRequired nzFor="mps-h-slushy">{{
              'MPS.H_SLUSHY' | translate
            }}</nz-form-label>
            <nz-form-control>
              <nz-input-number
                nzId="mps-h-slushy"
                data-testid="h-slushy"
                formControlName="slushy_time_fence_days"
                [nzMin]="0"
                [nzMax]="3650"
                [nzStep]="1"
              ></nz-input-number>
            </nz-form-control>
          </nz-form-item>
          <nz-form-item>
            <nz-form-label nzRequired nzFor="mps-h-liquid">{{
              'MPS.H_LIQUID' | translate
            }}</nz-form-label>
            <nz-form-control>
              <nz-input-number
                nzId="mps-h-liquid"
                data-testid="h-liquid"
                formControlName="liquid_time_fence_days"
                [nzMin]="0"
                [nzMax]="3650"
                [nzStep]="1"
              ></nz-input-number>
            </nz-form-control>
          </nz-form-item>

          <nz-form-item>
            <nz-form-label nzRequired nzFor="mps-h-rule">{{
              'MPS.H_RULE' | translate
            }}</nz-form-label>
            <nz-form-control>
              <nz-select
                nzId="mps-h-rule"
                data-testid="h-rule"
                formControlName="net_demand_consumption_rule"
              >
                @for (rule of rules; track rule) {
                  <nz-option [nzValue]="rule" [nzLabel]="ruleKeys[rule] | translate"></nz-option>
                }
              </nz-select>
            </nz-form-control>
          </nz-form-item>
          @if (
            form.controls.net_demand_consumption_rule.value === 'BackwardForwardForecastConsumption'
          ) {
            <nz-form-item>
              <nz-form-label nzFor="mps-h-back">{{ 'MPS.H_BACKWARD' | translate }}</nz-form-label>
              <nz-form-control>
                <nz-input-number
                  nzId="mps-h-back"
                  formControlName="consumption_backward_buckets"
                  [nzMin]="0"
                  [nzMax]="12"
                  [nzStep]="1"
                ></nz-input-number>
              </nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label nzFor="mps-h-forward">{{ 'MPS.H_FORWARD' | translate }}</nz-form-label>
              <nz-form-control>
                <nz-input-number
                  nzId="mps-h-forward"
                  formControlName="consumption_forward_buckets"
                  [nzMin]="0"
                  [nzMax]="12"
                  [nzStep]="1"
                ></nz-input-number>
              </nz-form-control>
            </nz-form-item>
          }
          <nz-form-item>
            <nz-form-label nzFor="mps-h-active">{{ 'MPS.H_ACTIVE' | translate }}</nz-form-label>
            <nz-form-control>
              <nz-switch nzId="mps-h-active" formControlName="is_active"></nz-switch>
            </nz-form-control>
          </nz-form-item>

          <div class="actions">
            <button nz-button type="button" (click)="open.set(false)">
              {{ 'MPS.CANCEL' | translate }}
            </button>
            <button
              nz-button
              nzType="primary"
              type="submit"
              data-testid="h-save"
              [nzLoading]="store.saving()"
              [disabled]="form.invalid"
            >
              {{ 'MPS.SAVE' | translate }}
            </button>
          </div>
        </form>
      </ng-container>
    </nz-drawer>
  `,
  styles: `
    .help {
      color: var(--ant-text-color-secondary, rgba(0, 0, 0, 0.45));
      margin: 8px 0;
    }
    .actions {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
    }
  `,
})
export class MpsHorizonDrawerComponent {
  protected readonly store = inject(MpsStore);
  private readonly fb = inject(FormBuilder).nonNullable;

  /** The horizon to edit, null to create one. */
  readonly horizon = input<MpsHorizon | null>(null);
  readonly open = model(false);

  protected readonly granularities = GRANULARITIES;
  protected readonly granularityKeys = GRANULARITY_KEYS;
  protected readonly rules = RULES;
  protected readonly ruleKeys = RULE_KEYS;

  protected readonly form = this.fb.group({
    code: ['', [Validators.required, Validators.maxLength(48)]],
    name: ['', [Validators.required, Validators.maxLength(160)]],
    is_active: [true],
    horizon_start: [today(), Validators.required],
    horizon_end: [''],
    anchor_date: [today(), Validators.required],
    bucket_granularity: ['Weekly' as MpsHorizonPayload['bucket_granularity'], Validators.required],
    frozen_time_fence_days: [7, [Validators.required, Validators.min(0)]],
    slushy_time_fence_days: [21, [Validators.required, Validators.min(0)]],
    liquid_time_fence_days: [120, [Validators.required, Validators.min(0)]],
    net_demand_consumption_rule: [
      'MaxOfForecastOrActual' as MpsHorizonPayload['net_demand_consumption_rule'],
      Validators.required,
    ],
    consumption_backward_buckets: [1],
    consumption_forward_buckets: [1],
  });

  constructor() {
    effect(() => {
      const horizon = this.horizon();

      if (this.open() && horizon !== null) {
        this.form.reset({ ...horizon, horizon_end: horizon.horizon_end });
      } else if (this.open()) {
        this.form.reset({
          ...this.form.getRawValue(),
          code: '',
          name: '',
          horizon_start: today(),
          horizon_end: '',
          anchor_date: today(),
        });
      }
    });
  }

  protected submit(): void {
    if (this.form.invalid) {
      return;
    }

    const value = this.form.getRawValue();
    const payload: MpsHorizonPayload = {
      ...value,
      horizon_end: value.horizon_end === '' ? null : value.horizon_end,
      working_calendar_id: this.horizon()?.working_calendar_id ?? null,
    };

    this.store.saveHorizon(payload, this.horizon()?.id ?? null).subscribe((saved) => {
      if (saved !== null) {
        this.open.set(false);
      }
    });
  }
}
