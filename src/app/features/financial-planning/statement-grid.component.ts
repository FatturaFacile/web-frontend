import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzBadgeModule } from 'ng-zorro-antd/badge';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzRadioModule } from 'ng-zorro-antd/radio';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSkeletonModule } from 'ng-zorro-antd/skeleton';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { SfpScenario, SfpSimulation, SfpStatementKind, TranslateService } from '@core';
import { TranslatePipe } from '@shared';
import { FinancialPlanningStore } from './financial-planning.store';
import { buildStatementRows, buildVarianceRows, scenarioLabel, StatementRow, VarianceRow, visibleRows } from './financial-planning.util';
import { SfpNumberPipe } from './sfp-number.pipe';

export type StatementPeriodicity = 'monthly' | 'annual';

const KINDS: readonly SfpStatementKind[] = ['income', 'balance', 'cashflow', 'debt'];

/**
 * Interactive three statement grid: income statement, balance sheet (with the live balance check), cash flow statement and debt lines,
 * monthly or annual, with collapsible hierarchical rows and the side by side variance against a second scenario.
 */
@Component({
  selector: 'app-sfp-statement-grid',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    SfpNumberPipe,
    TranslatePipe,
    NzBadgeModule,
    NzEmptyModule,
    NzRadioModule,
    NzSelectModule,
    NzSkeletonModule,
    NzSwitchModule,
    NzTableModule,
    NzTagModule,
  ],
  template: `
    <section data-testid="sfp-statement-grid">
      <div class="controls">
        <nz-radio-group [ngModel]="kind()" (ngModelChange)="kind.set($event)" data-testid="sfp-statement-kind">
          @for (item of kinds; track item) {
            <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
            <label nz-radio-button [nzValue]="item">{{ 'sfp.stmt.' + item | translate }}</label>
          }
        </nz-radio-group>
        <nz-radio-group [ngModel]="periodicity()" (ngModelChange)="periodicity.set($event)" data-testid="sfp-periodicity">
          <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
          <label nz-radio-button nzValue="monthly">{{ 'sfp.view.monthly' | translate }}</label>
          <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
          <label nz-radio-button nzValue="annual">{{ 'sfp.view.annual' | translate }}</label>
        </nz-radio-group>
        <span class="variance">
          <nz-switch
            nzSize="small"
            [ngModel]="varianceOn()"
            (ngModelChange)="toggleVariance($event)"
            [attr.aria-label]="'sfp.view.variance' | translate"
            data-testid="sfp-variance-toggle"
          ></nz-switch>
          <span>{{ 'sfp.view.variance' | translate }}</span>
        </span>
        @if (varianceOn()) {
          <label class="compare" for="sfp-variance-select">
            <span>{{ 'sfp.view.compare_with' | translate }}</span>
            <nz-select nzId="sfp-variance-select" class="select" [ngModel]="store.varianceScenarioId()" (ngModelChange)="store.setVarianceScenario($event)" data-testid="sfp-variance-select">
              @for (scenario of otherScenarios(); track scenario.id) {
                <nz-option [nzValue]="scenario.id" [nzLabel]="labelOf(scenario)"></nz-option>
              }
            </nz-select>
          </label>
        }
        @if (store.balanced() !== null) {
          <nz-tag [nzColor]="store.balanced() ? 'success' : 'error'" data-testid="sfp-balance-badge" role="status">
            {{ (store.balanced() ? 'sfp.scenario.balanced' : 'sfp.scenario.unbalanced') | translate }}
          </nz-tag>
        }
      </div>

      @if (store.simulation() === null) {
        <nz-skeleton [nzActive]="true" [nzParagraph]="{ rows: 10 }" />
      } @else {
        <nz-table
          #table
          class="grid"
          nzSize="small"
          [nzData]="shown()"
          [nzFrontPagination]="false"
          [nzScroll]="{ x: scrollWidth() }"
          [nzLoading]="store.simulating()"
        >
          <thead>
            <tr>
              <th nzLeft nzWidth="320px">{{ 'sfp.view.line' | translate }}</th>
              @for (period of periods(); track period) {
                <th class="num">{{ period }}</th>
              }
            </tr>
          </thead>
          <tbody>
            @for (row of shown(); track row.id) {
              <tr [class.section]="row.kind === 'section'" [class.total]="row.kind === 'total'">
                <td nzLeft [style.padding-left.px]="12 + row.level * 18">
                  @if (row.hasChildren) {
                    <button type="button" class="toggle" [attr.aria-expanded]="!collapsed().has(row.id)" [attr.aria-label]="row.labelKey | translate" (click)="toggle(row.id)">
                      <i class="fa-solid" [class.fa-chevron-down]="!collapsed().has(row.id)" [class.fa-chevron-right]="collapsed().has(row.id)"></i>
                    </button>
                  }
                  {{ row.labelKey | translate }}
                </td>
                @if (varianceActive()) {
                  @for (cell of asVariance(row).cells; track $index) {
                    <td class="num" [class.neg]="(cell.abs ?? 0) < 0">
                      {{ cell.abs | sfpNumber }}
                      @if (cell.pct !== null) {
                        <small class="pct">{{ cell.pct | sfpNumber: 1 }} %</small>
                      }
                    </td>
                  }
                } @else {
                  @for (value of asStatement(row).values; track $index) {
                    <td class="num" [class.neg]="(value ?? 0) < 0">{{ value | sfpNumber }}</td>
                  }
                }
              </tr>
            }
          </tbody>
        </nz-table>
      }
    </section>
  `,
  styles: `
    .controls {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 12px;
      margin-bottom: 12px;
    }
    .variance,
    .compare {
      display: inline-flex;
      align-items: center;
      gap: 8px;
    }
    .select {
      min-width: 200px;
    }
    .num {
      text-align: right;
      white-space: nowrap;
      font-variant-numeric: tabular-nums;
    }
    .neg {
      color: var(--ant-error-color, #f5222d);
    }
    .pct {
      display: block;
      opacity: 0.7;
    }
    tr.section td {
      font-weight: 600;
      background: var(--ant-background-color-light, rgba(0, 0, 0, 0.03));
    }
    tr.total td {
      font-weight: 600;
    }
    .toggle {
      border: 0;
      background: none;
      cursor: pointer;
      padding: 0 6px 0 0;
    }
  `,
})
export class StatementGridComponent {
  protected readonly store = inject(FinancialPlanningStore);
  private readonly translate = inject(TranslateService);

  protected readonly kinds = KINDS;
  protected readonly kind = signal<SfpStatementKind>('income');
  protected readonly periodicity = signal<StatementPeriodicity>('annual');
  protected readonly collapsed = signal<ReadonlySet<string>>(new Set());
  protected readonly varianceOn = signal(false);

  protected readonly otherScenarios = computed(() => this.store.scenarios().filter((scenario) => scenario.id !== this.store.scenarioId()));

  protected readonly periods = computed(() => {
    const simulation = this.store.simulation();
    if (simulation === null) {
      return [];
    }

    return this.periodicity() === 'monthly' ? simulation.months.map((month) => month.period) : simulation.annual.map((year) => year.label);
  });

  private readonly rows = computed(() => buildStatementRows(this.kind(), this.linesOf(this.store.simulation())));

  private readonly varianceRows = computed<VarianceRow[]>(() => {
    const other = this.store.varianceSimulation();

    return other === null ? [] : buildVarianceRows(this.rows(), buildStatementRows(this.kind(), this.linesOf(other)));
  });

  protected readonly varianceActive = computed(() => this.varianceOn() && this.store.varianceSimulation() !== null);

  protected readonly shown = computed<(StatementRow | VarianceRow)[]>(() => {
    const source: (StatementRow | VarianceRow)[] = this.varianceActive() ? this.varianceRows() : this.rows();

    return visibleRows(source, this.collapsed());
  });

  protected readonly scrollWidth = computed(() => `${320 + this.periods().length * 120}px`);

  private linesOf(simulation: SfpSimulation | null): Record<string, number>[] {
    if (simulation === null) {
      return [];
    }
    const kind = this.kind();

    return this.periodicity() === 'monthly' ? simulation.months.map((month) => month[kind]) : simulation.annual.map((year) => year[kind]);
  }

  protected labelOf(scenario: SfpScenario): string {
    return scenarioLabel(scenario, (key) => this.translate.instant(key));
  }

  protected toggle(id: string): void {
    this.collapsed.update((set) => {
      const next = new Set(set);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }

      return next;
    });
  }

  protected async toggleVariance(on: boolean): Promise<void> {
    this.varianceOn.set(on);
    if (!on) {
      await this.store.setVarianceScenario(null);

      return;
    }
    const first = this.otherScenarios()[0];
    if (first !== undefined && this.store.varianceScenarioId() === null) {
      await this.store.setVarianceScenario(first.id);
    }
  }

  protected asVariance(row: StatementRow | VarianceRow): VarianceRow {
    return row as VarianceRow;
  }

  protected asStatement(row: StatementRow | VarianceRow): StatementRow {
    return row as StatementRow;
  }
}
