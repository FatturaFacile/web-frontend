import {
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import {
  PW_CALCULATION_MODES,
  PW_DOSING_TARGETS,
  PW_DOSING_UNITS,
  PwCalculationMode,
  PwChemicalDefinition,
  PwDosingRule,
  PwDosingRulePayload,
  PwDosingTarget,
  PwDosingUnit,
} from '@core';
import { TranslatePipe } from '@shared';
import { PoolProductSelectComponent } from './pool-product-select.component';
import { PoolWellnessLookupStore } from './pool-wellness.stores';
import { blankToNull, PwFeedback } from './pool-wellness.util';

/** What the dosing rule form holds. */
export interface PwDosingRuleDraft {
  code: string;
  chemical_code: string | null;
  product_id: string | null;
  product_name: string;
  concentration_percent: number | null;
  target: PwDosingTarget | null;
  calculation_mode: PwCalculationMode;
  amount_per_m3: number | null;
  per_delta: number | null;
  unit: PwDosingUnit;
  is_active: boolean;
}

export function blankRule(): PwDosingRuleDraft {
  return {
    code: '',
    chemical_code: null,
    product_id: null,
    product_name: '',
    concentration_percent: null,
    target: null,
    calculation_mode: 'PER_DELTA',
    amount_per_m3: null,
    per_delta: null,
    unit: 'G',
    is_active: true,
  };
}

/** The draft of a rule; a global rule starts a tenant override, so its code is kept and it is saved as a new row. */
export function draftOfRule(rule: PwDosingRule | null): PwDosingRuleDraft {
  if (rule === null) {
    return blankRule();
  }
  return {
    code: rule.code,
    chemical_code: rule.chemical_code,
    product_id: rule.product_id,
    product_name: rule.product_name ?? '',
    concentration_percent: rule.concentration_percent,
    target: rule.target,
    calculation_mode: rule.calculation_mode,
    amount_per_m3: rule.amount_per_m3,
    per_delta: rule.per_delta,
    unit: rule.unit,
    is_active: rule.is_active,
  };
}

/** What a chemical of the catalog brings to a rule: its target, unit and concentration. */
export function applyChemical(
  draft: PwDosingRuleDraft,
  chemical: PwChemicalDefinition | undefined,
): PwDosingRuleDraft {
  return chemical === undefined
    ? draft
    : {
        ...draft,
        chemical_code: chemical.code,
        target: chemical.target,
        unit: chemical.default_unit,
        concentration_percent: chemical.concentration_percent,
      };
}

/** The write payload; null while the code, the chemical, the target or the amounts are missing. */
export function rulePayloadOf(draft: PwDosingRuleDraft): PwDosingRulePayload | null {
  if (
    draft.code.trim() === '' ||
    draft.chemical_code === null ||
    draft.target === null ||
    draft.amount_per_m3 === null ||
    draft.per_delta === null
  ) {
    return null;
  }
  return {
    code: draft.code.trim(),
    chemical_code: draft.chemical_code,
    product_id: draft.product_id,
    product_name: blankToNull(draft.product_name),
    concentration_percent: draft.concentration_percent,
    target: draft.target,
    calculation_mode: draft.calculation_mode,
    amount_per_m3: draft.amount_per_m3,
    per_delta: draft.per_delta,
    unit: draft.unit,
    is_active: draft.is_active,
  };
}

/** Editor of a dosing rule: which chemical (and ERP product) serves a target, and how the amount is computed. */
@Component({
  selector: 'app-pool-dosing-rule-drawer',
  imports: [
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzDrawerModule,
    NzInputModule,
    NzInputNumberModule,
    NzSelectModule,
    NzSwitchModule,
    PoolProductSelectComponent,
    TranslatePipe,
  ],
  styleUrl: './pool-wellness.scss',
  template: `
    <nz-drawer
      nzPlacement="right"
      [nzWidth]="520"
      [nzVisible]="open()"
      [nzTitle]="'POOL.UI.rule.title' | translate"
      (nzOnClose)="closed.emit()"
    >
      <ng-container *nzDrawerContent>
        @if (override()) {
          <nz-alert
            class="feedback"
            data-test="override-hint"
            nzType="info"
            nzShowIcon
            [nzMessage]="'POOL.UI.rule.overrideHint' | translate"
          ></nz-alert>
        }
        @if (feedback(); as f) {
          <nz-alert
            class="feedback"
            data-test="rule-error"
            [nzType]="f.type"
            nzShowIcon
            [nzMessage]="f.text ?? (f.key | translate: f.params)"
          ></nz-alert>
        }
        @if (showErrors() && payload() === null) {
          <nz-alert
            class="feedback"
            data-test="rule-required"
            nzType="error"
            nzShowIcon
            [nzMessage]="'POOL.UI.rule.requiredFields' | translate"
          ></nz-alert>
        }

        <div class="form-grid single">
          <label class="field" for="pw-rule-code">
            <span>{{ 'POOL.UI.rule.code' | translate }} *</span>
            <input
              nz-input
              id="pw-rule-code"
              data-test="rule-code"
              [ngModel]="draft().code"
              (ngModelChange)="patch({ code: $event })"
            />
          </label>
          <label class="field" for="pw-rule-chemical">
            <span>{{ 'POOL.UI.rule.chemical' | translate }} *</span>
            <nz-select
              nzShowSearch
              nzId="pw-rule-chemical"
              data-test="rule-chemical"
              [ngModel]="draft().chemical_code"
              (ngModelChange)="chooseChemical($event ?? null)"
            >
              @for (chemical of lookup.chemicals(); track chemical.code) {
                <nz-option
                  [nzValue]="chemical.code"
                  [nzLabel]="'POOL.CHEM.' + chemical.code | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="pw-rule-product">
            <span>{{ 'POOL.UI.rule.product' | translate }}</span>
            <app-pool-product-select
              inputId="pw-rule-product"
              [value]="draft().product_id"
              [label]="draft().product_name"
              (picked)="pickProduct($event)"
            ></app-pool-product-select>
          </label>
          <label class="field" for="pw-rule-product-name">
            <span>{{ 'POOL.UI.rule.productName' | translate }}</span>
            <input
              nz-input
              id="pw-rule-product-name"
              [ngModel]="draft().product_name"
              (ngModelChange)="patch({ product_name: $event })"
            />
          </label>
          <label class="field" for="pw-rule-target">
            <span>{{ 'POOL.UI.rule.target' | translate }} *</span>
            <nz-select
              nzId="pw-rule-target"
              [ngModel]="draft().target"
              (ngModelChange)="patch({ target: $event ?? null })"
            >
              @for (target of targets; track target) {
                <nz-option
                  [nzValue]="target"
                  [nzLabel]="'POOL.V.' + target | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="pw-rule-mode">
            <span>{{ 'POOL.UI.rule.mode' | translate }} *</span>
            <nz-select
              nzId="pw-rule-mode"
              [ngModel]="draft().calculation_mode"
              (ngModelChange)="patch({ calculation_mode: $event })"
            >
              @for (mode of modes; track mode) {
                <nz-option [nzValue]="mode" [nzLabel]="'POOL.V.' + mode | translate"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="pw-rule-amount">
            <span>{{ 'POOL.UI.rule.amountPerM3' | translate }} *</span>
            <nz-input-number
              nzId="pw-rule-amount"
              data-test="rule-amount"
              [nzMin]="0"
              [nzStep]="0.1"
              [ngModel]="draft().amount_per_m3"
              (ngModelChange)="patch({ amount_per_m3: $event })"
            ></nz-input-number>
          </label>
          <label class="field" for="pw-rule-delta">
            <span>{{ 'POOL.UI.rule.perDelta' | translate }} *</span>
            <nz-input-number
              nzId="pw-rule-delta"
              [nzMin]="0"
              [nzStep]="0.1"
              [ngModel]="draft().per_delta"
              (ngModelChange)="patch({ per_delta: $event })"
            ></nz-input-number>
          </label>
          <label class="field" for="pw-rule-unit">
            <span>{{ 'POOL.UI.rule.unit' | translate }} *</span>
            <nz-select
              nzId="pw-rule-unit"
              [ngModel]="draft().unit"
              (ngModelChange)="patch({ unit: $event })"
            >
              @for (unit of units; track unit) {
                <nz-option
                  [nzValue]="unit"
                  [nzLabel]="'POOL.UI.unit.' + unit | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="pw-rule-concentration">
            <span>{{ 'POOL.UI.rule.concentration' | translate }}</span>
            <nz-input-number
              nzId="pw-rule-concentration"
              [nzMin]="0"
              [nzMax]="100"
              [nzStep]="0.5"
              [ngModel]="draft().concentration_percent"
              (ngModelChange)="patch({ concentration_percent: $event })"
            ></nz-input-number>
          </label>
          <label for="pw-rule-active">
            <nz-switch
              nzId="pw-rule-active"
              [ngModel]="draft().is_active"
              (ngModelChange)="patch({ is_active: $event })"
            ></nz-switch>
            {{ 'POOL.UI.field.isActive' | translate }}
          </label>
        </div>

        <div class="toolbar section-title">
          <button
            nz-button
            nzType="primary"
            data-test="rule-save"
            [nzLoading]="saving()"
            (click)="submit()"
          >
            {{ 'POOL.UI.action.save' | translate }}
          </button>
          <button nz-button (click)="closed.emit()">
            {{ 'POOL.UI.action.cancel' | translate }}
          </button>
        </div>
      </ng-container>
    </nz-drawer>
  `,
})
export class PoolDosingRuleDrawerComponent {
  protected readonly lookup = inject(PoolWellnessLookupStore);

  readonly open = input(false);
  /** The rule being edited (a tenant rule) or overridden (a global rule); null to create one. */
  readonly rule = input<PwDosingRule | null>(null);
  readonly saving = input(false);
  readonly feedback = input<PwFeedback | null>(null);
  readonly save = output<PwDosingRulePayload>();
  readonly closed = output<void>();

  protected readonly targets = PW_DOSING_TARGETS;
  protected readonly modes = PW_CALCULATION_MODES;
  protected readonly units = PW_DOSING_UNITS;
  protected readonly draft = signal<PwDosingRuleDraft>(blankRule());
  protected readonly showErrors = signal(false);
  protected readonly payload = computed(() => rulePayloadOf(this.draft()));
  protected readonly override = computed(() => this.rule()?.is_global === true);

  constructor() {
    effect(() => {
      const rule = this.rule();
      if (this.open()) {
        untracked(() => {
          this.draft.set(draftOfRule(rule));
          this.showErrors.set(false);
        });
      }
    });
  }

  protected patch(change: Partial<PwDosingRuleDraft>): void {
    this.draft.update((draft) => ({ ...draft, ...change }));
  }

  protected chooseChemical(code: string | null): void {
    const chemical = this.lookup.chemicals().find((item) => item.code === code);
    this.draft.update((draft) =>
      chemical === undefined ? { ...draft, chemical_code: code } : applyChemical(draft, chemical),
    );
  }

  protected pickProduct(product: { id: string; name: string } | null): void {
    this.patch({
      product_id: product?.id ?? null,
      ...(product === null ? {} : { product_name: product.name }),
    });
  }

  protected submit(): void {
    const payload = this.payload();
    if (payload === null) {
      this.showErrors.set(true);
      return;
    }
    this.save.emit(payload);
  }
}
