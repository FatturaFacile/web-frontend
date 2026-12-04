import { Component, computed, effect, inject, model, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import {
  IO_CRITERIA,
  IO_QUADRANTS,
  IoAbcCriterion,
  IoPolicy,
  IoPolicyPayload,
  IoQuadrant,
} from '@core';
import { TranslatePipe } from '@shared';
import { InventoryOptimizationStore } from './io.store';
import { normalizeLevels, policyErrors } from './io.util';

type NumericField =
  | 'abc_a_pct'
  | 'abc_b_pct'
  | 'abc_c_pct'
  | 'lookback_months'
  | 'xyz_x_max_cv'
  | 'xyz_y_max_cv'
  | 'intermittent_zero_ratio'
  | 'croston_alpha'
  | 'excess_stock_days'
  | 'ordering_cost'
  | 'holding_cost_rate_pct'
  | 'review_period_days'
  | 'default_lead_time_days';

interface NumericInput {
  field: NumericField;
  label: string;
  min: number;
  max: number;
  step: number;
}

/** Drawer to configure the optimization policy: the default of the tenant or the policy of one warehouse. */
@Component({
  selector: 'app-io-policy-drawer',
  imports: [
    FormsModule,
    NzButtonModule,
    NzDrawerModule,
    NzInputNumberModule,
    NzSelectModule,
    NzSwitchModule,
    TranslatePipe,
  ],
  styleUrl: './io.scss',
  template: `
    <nz-drawer
      [nzVisible]="open()"
      [nzTitle]="'MEIO.UI.policy.title' | translate"
      nzPlacement="right"
      [nzWidth]="'min(720px, 100vw)'"
      (nzOnClose)="open.set(false)"
    >
      <ng-container *nzDrawerContent>
        @if (draft(); as policy) {
          <div class="form-grid">
            <div class="field">
              <label for="io-pol-scope">{{ 'MEIO.UI.policy.scope' | translate }}</label>
              <nz-select
                nzId="io-pol-scope"
                [ngModel]="scope()"
                (ngModelChange)="selectScope($event)"
              >
                <nz-option
                  [nzValue]="''"
                  [nzLabel]="'MEIO.UI.policy.scopeDefault' | translate"
                ></nz-option>
                @for (warehouse of store.warehouses(); track warehouse.id) {
                  <nz-option [nzValue]="warehouse.id" [nzLabel]="warehouse.label"></nz-option>
                }
              </nz-select>
            </div>
            <div class="field">
              <span id="io-pol-active-label">{{ 'MEIO.UI.policy.active' | translate }}</span>
              <nz-switch
                aria-labelledby="io-pol-active-label"
                [ngModel]="policy.is_active"
                (ngModelChange)="patch({ is_active: $event })"
              ></nz-switch>
            </div>
          </div>

          <h4 class="section-title">{{ 'MEIO.UI.policy.sectionAbc' | translate }}</h4>
          <div class="form-grid">
            <div class="field">
              <label for="io-pol-criterion">{{ 'MEIO.UI.policy.criterion' | translate }}</label>
              <nz-select
                nzId="io-pol-criterion"
                [ngModel]="policy.abc_criterion"
                (ngModelChange)="patch({ abc_criterion: $event })"
              >
                @for (criterion of criteria; track criterion) {
                  <nz-option
                    [nzValue]="criterion"
                    [nzLabel]="'MEIO.V.criterion_' + criterion | translate"
                  ></nz-option>
                }
              </nz-select>
            </div>
            @for (input of abcInputs; track input.field) {
              <div class="field">
                <label [for]="'io-pol-' + input.field">{{ input.label | translate }}</label>
                <nz-input-number
                  [nzId]="'io-pol-' + input.field"
                  [nzMin]="input.min"
                  [nzMax]="input.max"
                  [nzStep]="input.step"
                  [ngModel]="policy[input.field]"
                  (ngModelChange)="patchNumber(input.field, $event)"
                ></nz-input-number>
              </div>
            }
          </div>

          <h4 class="section-title">{{ 'MEIO.UI.policy.sectionXyz' | translate }}</h4>
          <div class="form-grid">
            @for (input of xyzInputs; track input.field) {
              <div class="field">
                <label [for]="'io-pol-' + input.field">{{ input.label | translate }}</label>
                <nz-input-number
                  [nzId]="'io-pol-' + input.field"
                  [nzMin]="input.min"
                  [nzMax]="input.max"
                  [nzStep]="input.step"
                  [ngModel]="policy[input.field]"
                  (ngModelChange)="patchNumber(input.field, $event)"
                ></nz-input-number>
              </div>
            }
          </div>

          <h4 class="section-title">{{ 'MEIO.UI.policy.sectionService' | translate }}</h4>
          <div class="form-grid">
            @for (quadrant of quadrants; track quadrant) {
              <div class="field">
                <label [for]="'io-pol-sl-' + quadrant">
                  {{ 'MEIO.UI.policy.serviceLevel' | translate: { quadrant } }}
                </label>
                <nz-input-number
                  [nzId]="'io-pol-sl-' + quadrant"
                  [nzMin]="50"
                  [nzMax]="99.99"
                  [nzStep]="0.5"
                  [ngModel]="policy.service_levels[quadrant]"
                  (ngModelChange)="patchLevel(quadrant, $event)"
                ></nz-input-number>
              </div>
            }
          </div>

          <h4 class="section-title">{{ 'MEIO.UI.policy.sectionCosts' | translate }}</h4>
          <div class="form-grid">
            @for (input of costInputs; track input.field) {
              <div class="field">
                <label [for]="'io-pol-' + input.field">{{ input.label | translate }}</label>
                <nz-input-number
                  [nzId]="'io-pol-' + input.field"
                  [nzMin]="input.min"
                  [nzMax]="input.max"
                  [nzStep]="input.step"
                  [ngModel]="policy[input.field]"
                  (ngModelChange)="patchNumber(input.field, $event)"
                ></nz-input-number>
              </div>
            }
          </div>

          @for (error of errors(); track error) {
            <p class="field-error" role="alert" data-test="policy-error">
              {{ error | translate }}
            </p>
          }

          <div class="toolbar" style="margin-top: 24px">
            <button nz-button (click)="open.set(false)">
              {{ 'MEIO.UI.common.cancel' | translate }}
            </button>
            <button
              nz-button
              nzType="primary"
              data-test="policy-save"
              [nzLoading]="store.busy()"
              [disabled]="errors().length > 0"
              (click)="save()"
            >
              {{ 'MEIO.UI.common.save' | translate }}
            </button>
          </div>
        }
      </ng-container>
    </nz-drawer>
  `,
})
export class IoPolicyDrawerComponent {
  protected readonly store = inject(InventoryOptimizationStore);
  readonly open = model(false);

  protected readonly criteria: readonly IoAbcCriterion[] = IO_CRITERIA;
  protected readonly quadrants: readonly IoQuadrant[] = IO_QUADRANTS;
  protected readonly scope = signal('');
  protected readonly draft = signal<IoPolicyPayload | null>(null);
  protected readonly errors = computed(() => {
    const draft = this.draft();
    return draft === null ? [] : policyErrors(draft);
  });

  protected readonly abcInputs: NumericInput[] = [
    { field: 'abc_a_pct', label: 'MEIO.UI.policy.abcA', min: 1, max: 98, step: 1 },
    { field: 'abc_b_pct', label: 'MEIO.UI.policy.abcB', min: 1, max: 98, step: 1 },
    { field: 'abc_c_pct', label: 'MEIO.UI.policy.abcC', min: 1, max: 98, step: 1 },
    { field: 'lookback_months', label: 'MEIO.UI.policy.lookback', min: 1, max: 60, step: 1 },
  ];
  protected readonly xyzInputs: NumericInput[] = [
    { field: 'xyz_x_max_cv', label: 'MEIO.UI.policy.xyzX', min: 0.01, max: 10, step: 0.05 },
    { field: 'xyz_y_max_cv', label: 'MEIO.UI.policy.xyzY', min: 0.01, max: 10, step: 0.05 },
    {
      field: 'intermittent_zero_ratio',
      label: 'MEIO.UI.policy.intermittent',
      min: 0.05,
      max: 1,
      step: 0.05,
    },
    { field: 'croston_alpha', label: 'MEIO.UI.policy.croston', min: 0.1, max: 0.3, step: 0.05 },
  ];
  protected readonly costInputs: NumericInput[] = [
    { field: 'excess_stock_days', label: 'MEIO.UI.policy.excessDays', min: 1, max: 730, step: 1 },
    { field: 'ordering_cost', label: 'MEIO.UI.policy.orderingCost', min: 0, max: 1000000, step: 1 },
    {
      field: 'holding_cost_rate_pct',
      label: 'MEIO.UI.policy.holdingCost',
      min: 0.1,
      max: 100,
      step: 0.5,
    },
    {
      field: 'review_period_days',
      label: 'MEIO.UI.policy.reviewPeriod',
      min: 1,
      max: 365,
      step: 1,
    },
    {
      field: 'default_lead_time_days',
      label: 'MEIO.UI.policy.defaultLeadTime',
      min: 1,
      max: 365,
      step: 1,
    },
  ];

  constructor() {
    // Each time the drawer opens, the form starts from the policy of the selected warehouse.
    effect(() => {
      if (this.open()) {
        const warehouseId = this.store.warehouseId() ?? '';
        untracked(() => this.selectScope(warehouseId));
      }
    });
  }

  protected selectScope(scope: string): void {
    this.scope.set(scope);
    const policies = this.store.policies();
    if (policies === null) {
      return;
    }
    const own =
      scope === ''
        ? policies.default
        : policies.warehouses.find((policy) => policy.warehouse_id === scope);
    this.draft.set(toPayload(own ?? policies.default, scope === '' ? null : scope));
  }

  protected patch(changes: Partial<IoPolicyPayload>): void {
    this.draft.update((draft) => (draft === null ? draft : { ...draft, ...changes }));
  }

  protected patchNumber(field: NumericField, value: number | null): void {
    this.patch({ [field]: value ?? 0 });
  }

  protected patchLevel(quadrant: IoQuadrant, value: number | null): void {
    this.draft.update((draft) =>
      draft === null
        ? draft
        : { ...draft, service_levels: { ...draft.service_levels, [quadrant]: value ?? 0 } },
    );
  }

  protected async save(): Promise<void> {
    const draft = this.draft();
    if (draft === null || this.errors().length > 0) {
      return;
    }
    if (await this.store.savePolicy(draft)) {
      this.open.set(false);
    }
  }
}

/** The editable part of a policy; a warehouse without its own policy starts from the default. */
function toPayload(policy: IoPolicy, warehouseId: string | null): IoPolicyPayload {
  const { id: _id, ...rest } = policy;
  return {
    ...rest,
    warehouse_id: warehouseId,
    service_levels: normalizeLevels(policy.service_levels),
  };
}
