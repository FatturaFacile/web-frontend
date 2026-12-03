import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  linkedSignal,
  output,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  AI_CURRENCIES,
  AI_RESIDENCY_MODES,
  AiBudgetPayload,
  AiCapability,
  AiConsumption,
  AiCurrency,
  AiProviderCatalogEntry,
  AiResidencyMode,
  AiRoutingPolicy,
} from '@core';
import { TranslatePipe } from '@shared';
import { budgetStatus, formatMoney, residencyConflicts } from './ai-orchestrator.util';

/**
 * Data sovereignty and budget of the whole company: the residency mode with its compliance indicators (Swiss nLPD art. 16, GDPR), the
 * monthly spend cap, the consumption of the month against it, and the switch that degrades to a local model when the cap is reached.
 * The residency mode is applied to every capability; it is refused while one still routes to a provider the mode does not allow.
 */
@Component({
  selector: 'app-ai-sovereignty-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzInputNumberModule,
    NzProgressModule,
    NzSelectModule,
    NzSwitchModule,
    NzTagModule,
    TranslatePipe,
  ],
  template: `
    <nz-card [nzTitle]="'AI_ORCH.UI.sovereignty.title' | translate" data-test="sovereignty-card">
      <p class="lead">{{ 'AI_ORCH.UI.sovereignty.subtitle' | translate }}</p>

      <div class="indicators" data-test="compliance">
        <nz-tag [nzColor]="complianceColor()">{{
          'AI_ORCH.UI.sovereignty.nlpd' | translate
        }}</nz-tag>
        <nz-tag [nzColor]="complianceColor()">{{
          'AI_ORCH.UI.sovereignty.gdpr' | translate
        }}</nz-tag>
        <nz-tag>{{ 'AI_ORCH.UI.sovereignty.level.' + selectedMode() | translate }}</nz-tag>
      </div>

      <div class="grid">
        <section>
          <h4>{{ 'AI_ORCH.UI.sovereignty.modeLabel' | translate }}</h4>
          <nz-select
            class="full"
            data-test="residency-mode"
            [ngModel]="selectedMode()"
            (ngModelChange)="selectedMode.set($event)"
          >
            @for (option of modes; track option) {
              <nz-option
                [nzValue]="option"
                [nzLabel]="'AI_ORCH.V.mode.' + option | translate"
              ></nz-option>
            }
          </nz-select>
          <p class="hint">{{ 'AI_ORCH.UI.sovereignty.help.' + selectedMode() | translate }}</p>

          @if (conflicts().length > 0) {
            <nz-alert
              nzType="warning"
              nzShowIcon
              data-test="residency-conflicts"
              [nzMessage]="'AI_ORCH.UI.sovereignty.conflicts' | translate"
              [nzDescription]="conflictNames()"
            ></nz-alert>
          }

          <button
            nz-button
            nzType="primary"
            data-test="residency-apply"
            [disabled]="!residencyChanged() || conflicts().length > 0 || saving()"
            [nzLoading]="saving()"
            (click)="applyResidency()"
          >
            {{ 'AI_ORCH.UI.sovereignty.apply' | translate }}
          </button>
        </section>

        <section>
          <h4>{{ 'AI_ORCH.UI.budget.title' | translate }}</h4>
          <div class="row">
            <nz-input-number
              data-test="budget-cap"
              [ngModel]="cap()"
              [nzMin]="0.01"
              [nzStep]="10"
              [nzPrecision]="2"
              [nzPlaceHolder]="'AI_ORCH.UI.budget.noCap' | translate"
              (ngModelChange)="cap.set($event)"
            ></nz-input-number>
            <nz-select
              class="currency"
              data-test="budget-currency"
              [ngModel]="currency()"
              (ngModelChange)="currency.set($event)"
            >
              @for (option of currencies; track option) {
                <nz-option [nzValue]="option" [nzLabel]="option"></nz-option>
              }
            </nz-select>
          </div>

          <label class="switch">
            <nz-switch
              data-test="budget-degrade"
              [ngModel]="degrade()"
              (ngModelChange)="degrade.set($event)"
            ></nz-switch>
            <span>{{ 'AI_ORCH.UI.budget.degrade' | translate }}</span>
          </label>
          <p class="hint">{{ 'AI_ORCH.UI.budget.degradeHelp' | translate }}</p>

          @if (consumption(); as usage) {
            <div class="usage" data-test="budget-usage">
              <div>
                {{
                  'AI_ORCH.UI.budget.spent'
                    | translate
                      : {
                          spent: money(usage.budget.month_spend, usage.budget.currency),
                          cap: money(usage.budget.monthly_cap, usage.budget.currency),
                        }
                }}
              </div>
              <nz-progress
                [nzPercent]="usage.budget.utilization_percent ?? 0"
                [nzStatus]="status(usage.budget.utilization_percent)"
                [nzFormat]="percentFormat"
              ></nz-progress>
              @if (usage.budget.exceeded) {
                <nz-alert
                  nzType="error"
                  nzShowIcon
                  [nzMessage]="'AI_ORCH.UI.budget.exceeded' | translate"
                ></nz-alert>
              }
            </div>
          }

          <button
            nz-button
            nzType="primary"
            data-test="budget-save"
            [disabled]="!budgetChanged() || saving()"
            [nzLoading]="saving()"
            (click)="saveBudget()"
          >
            {{ 'AI_ORCH.UI.budget.save' | translate }}
          </button>
        </section>
      </div>
    </nz-card>
  `,
  styles: `
    :host {
      display: block;
      margin-bottom: 16px;
    }
    .lead {
      margin: 0 0 8px;
    }
    .indicators {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
      margin-bottom: 16px;
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
      gap: 24px;
    }
    .full {
      width: 100%;
    }
    .row {
      display: flex;
      gap: 8px;
    }
    .currency {
      width: 96px;
    }
    .switch {
      display: flex;
      align-items: center;
      gap: 8px;
      margin: 12px 0 0;
    }
    .hint {
      margin: 8px 0 12px;
      opacity: 0.7;
    }
    .usage {
      margin: 12px 0;
    }
  `,
})
export class AiSovereigntyCardComponent {
  readonly mode = input.required<AiResidencyMode>();
  readonly policies = input<readonly AiRoutingPolicy[]>([]);
  readonly catalog = input<readonly AiProviderCatalogEntry[]>([]);
  readonly budgetCap = input<string | null>(null);
  readonly budgetCurrency = input<AiCurrency>('CHF');
  readonly degradeToLocal = input<boolean>(true);
  readonly consumption = input<AiConsumption | null>(null);
  readonly saving = input<boolean>(false);

  readonly residencyApply = output<AiResidencyMode>();
  readonly budgetSave = output<AiBudgetPayload>();

  protected readonly modes = AI_RESIDENCY_MODES;
  protected readonly currencies = AI_CURRENCIES;

  protected readonly selectedMode = linkedSignal<AiResidencyMode>(() => this.mode());
  protected readonly cap = linkedSignal<number | null>(() => {
    const cap = this.budgetCap();

    return cap === null ? null : Number(cap);
  });
  protected readonly currency = linkedSignal<AiCurrency>(() => this.budgetCurrency());
  protected readonly degrade = linkedSignal<boolean>(() => this.degradeToLocal());

  /** The capabilities the selected mode would refuse. */
  protected readonly conflicts = computed<AiCapability[]>(() =>
    residencyConflicts(this.selectedMode(), this.policies(), this.catalog()),
  );
  protected readonly conflictNames = computed(() => this.conflicts().join(', '));
  protected readonly residencyChanged = computed(() => this.selectedMode() !== this.mode());
  protected readonly budgetChanged = computed(
    () =>
      this.cap() !== (this.budgetCap() === null ? null : Number(this.budgetCap())) ||
      this.currency() !== this.budgetCurrency() ||
      this.degrade() !== this.degradeToLocal(),
  );
  protected readonly complianceColor = computed(() => {
    switch (this.selectedMode()) {
      case 'StrictLocalOnPremiseOnly':
        return 'green';
      case 'EuChRegionOnly':
        return 'blue';
      default:
        return 'orange';
    }
  });

  protected readonly money = formatMoney;
  protected readonly status = budgetStatus;
  protected readonly percentFormat = (percent: number): string => `${percent}%`;

  protected applyResidency(): void {
    this.residencyApply.emit(this.selectedMode());
  }

  protected saveBudget(): void {
    this.budgetSave.emit({
      monthly_token_budget_cap_amount: this.cap(),
      budget_currency: this.currency(),
      degrade_to_local_on_budget_exceeded: this.degrade(),
    });
  }
}
