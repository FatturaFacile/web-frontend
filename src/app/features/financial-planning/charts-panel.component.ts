import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzBadgeModule } from 'ng-zorro-antd/badge';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSkeletonModule } from 'ng-zorro-antd/skeleton';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { formatRegionalNumber } from '@core/i18n';
import { SFP_TORNADO_METRICS, SfpTornadoMetric, TranslateService } from '@core';
import { TranslatePipe } from '@shared';
import { FinancialPlanningStore } from './financial-planning.store';
import {
  buildCashBridge,
  cashTrajectoryOption,
  covenantThreshold,
  dscrTrajectoryOption,
  monthsOfYear,
  probabilityPct,
  rankTornado,
  scenarioLabel,
  tornadoOption,
  TrajectoryLabels,
  waterfallOption,
  BridgeStepKey,
} from './financial-planning.util';
import { SfpChartComponent } from './sfp-chart.component';
import { SfpNumberPipe } from './sfp-number.pipe';

const ALL_YEARS = 0;
const STEP_KEYS: BridgeStepKey[] = ['opening', 'operating', 'working_capital', 'capex', 'debt_service', 'ending'];

/** Visualizations: cash flow bridge, driver tornado and the multi-scenario trajectory with the Monte Carlo fan. */
@Component({
  selector: 'app-sfp-charts-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    SfpChartComponent,
    SfpNumberPipe,
    TranslatePipe,
    NzBadgeModule,
    NzButtonModule,
    NzCardModule,
    NzInputNumberModule,
    NzSelectModule,
    NzSkeletonModule,
    NzTagModule,
  ],
  template: `
    <section class="charts" data-testid="sfp-charts-panel">
      @if (store.simulation(); as simulation) {
        <nz-card [nzTitle]="'sfp.chart.waterfall' | translate" [nzExtra]="yearPicker" data-testid="sfp-bridge-card">
          <ng-template #yearPicker>
            <nz-select class="picker" [ngModel]="year()" (ngModelChange)="year.set($event)" [attr.aria-label]="'sfp.view.year' | translate" data-testid="sfp-bridge-year">
              <nz-option [nzValue]="allYears" [nzLabel]="'sfp.view.all_years' | translate"></nz-option>
              @for (annual of simulation.annual; track annual.index) {
                <nz-option [nzValue]="annual.index" [nzLabel]="annual.label"></nz-option>
              }
            </nz-select>
          </ng-template>
          <app-sfp-chart [option]="bridgeOption()" [label]="'sfp.chart.waterfall' | translate" />
        </nz-card>

        <nz-card [nzTitle]="'sfp.chart.tornado' | translate" [nzExtra]="metricPicker" data-testid="sfp-tornado-card">
          <ng-template #metricPicker>
            <nz-select class="picker" [ngModel]="metric()" (ngModelChange)="metric.set($event)" [attr.aria-label]="'sfp.chart.tornado.metric' | translate" data-testid="sfp-tornado-metric">
              @for (item of metrics; track item) {
                <nz-option [nzValue]="item" [nzLabel]="'sfp.chart.tornado.' + item | translate"></nz-option>
              }
            </nz-select>
          </ng-template>
          @if (simulation.sensitivity !== null) {
            <app-sfp-chart [option]="tornadoChart()" [label]="'sfp.chart.tornado' | translate" />
          } @else {
            <p class="muted">{{ 'sfp.drivers.with_sensitivity' | translate }}</p>
          }
        </nz-card>
      } @else {
        <nz-skeleton [nzActive]="true" [nzParagraph]="{ rows: 8 }" />
      }

      <nz-card [nzTitle]="'sfp.chart.trajectory' | translate" data-testid="sfp-trajectory-card">
        <div class="mc-controls">
          <label for="sfp-mc-iterations">{{ 'sfp.chart.montecarlo.iterations' | translate }}</label>
          <nz-input-number
            nzId="sfp-mc-iterations"
            [nzMin]="minIterations()"
            [nzMax]="maxIterations()"
            [nzStep]="100"
            [ngModel]="iterations()"
            (ngModelChange)="iterations.set($event ?? 500)"
          ></nz-input-number>
          <label for="sfp-mc-seed">{{ 'sfp.chart.montecarlo.seed' | translate }}</label>
          <nz-input-number nzId="sfp-mc-seed" [nzMin]="0" [ngModel]="seed()" (ngModelChange)="seed.set($event)"></nz-input-number>
          <button nz-button type="button" data-testid="sfp-run-mc" [nzLoading]="store.simulating()" (click)="runMonteCarlo()">
            {{ 'sfp.action.run_monte_carlo' | translate }}
          </button>
          @if (store.monteCarlo(); as mc) {
            <nz-tag [nzColor]="mc.probability_liquidity_shortfall > 0.1 ? 'red' : 'green'" data-testid="sfp-mc-liquidity">
              {{ 'sfp.chart.montecarlo.p_liquidity' | translate }}: {{ probability(mc.probability_liquidity_shortfall) | sfpNumber: 1 }} %
            </nz-tag>
            <nz-tag [nzColor]="mc.probability_dscr_below_one > 0.1 ? 'red' : 'green'" data-testid="sfp-mc-dscr">
              {{ 'sfp.chart.montecarlo.p_dscr' | translate }}: {{ probability(mc.probability_dscr_below_one) | sfpNumber: 1 }} %
            </nz-tag>
          }
        </div>
        @if (store.comparison() !== null) {
          <h4>{{ 'sfp.chart.trajectory.cash' | translate }}</h4>
          <app-sfp-chart [option]="cashChart()" [label]="'sfp.chart.trajectory.cash' | translate" />
          <h4>{{ 'sfp.chart.trajectory.dscr' | translate }}</h4>
          <app-sfp-chart [option]="dscrChart()" [label]="'sfp.chart.trajectory.dscr' | translate" />
        } @else {
          <nz-skeleton [nzActive]="true" [nzParagraph]="{ rows: 6 }" />
        }
      </nz-card>
    </section>
  `,
  styles: `
    .charts {
      display: grid;
      gap: 16px;
    }
    .picker {
      min-width: 180px;
    }
    .mc-controls {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px 12px;
      margin-bottom: 12px;
    }
    .muted {
      opacity: 0.7;
    }
  `,
})
export class ChartsPanelComponent {
  protected readonly store = inject(FinancialPlanningStore);
  private readonly translate = inject(TranslateService);

  protected readonly allYears = ALL_YEARS;
  protected readonly metrics = SFP_TORNADO_METRICS;
  protected readonly year = signal(ALL_YEARS);
  protected readonly metric = signal<SfpTornadoMetric>('ending_cash');
  protected readonly iterations = signal(500);
  protected readonly seed = signal<number | null>(null);
  protected readonly probability = probabilityPct;

  protected readonly minIterations = computed(() => this.store.meta()?.monte_carlo.min_iterations ?? 100);
  protected readonly maxIterations = computed(() => this.store.meta()?.monte_carlo.max_iterations ?? 5000);

  private readonly format = (value: number): string =>
    formatRegionalNumber(value, this.translate.locale(), Math.abs(value) >= 1000 ? 0 : 2, this.translate.formatOverrides() ?? undefined);

  protected readonly bridgeOption = computed(() => {
    const simulation = this.store.simulation();
    if (simulation === null) {
      return null;
    }
    const steps = buildCashBridge(monthsOfYear(simulation, this.year() === ALL_YEARS ? null : this.year()));
    const labels = Object.fromEntries(STEP_KEYS.map((key) => [key, this.translate.instant(`sfp.chart.waterfall.${key}`)])) as Record<BridgeStepKey, string>;

    return steps.length === 0 ? null : waterfallOption(steps, { title: this.translate.instant('sfp.chart.waterfall'), steps: labels }, this.format);
  });

  protected readonly tornadoChart = computed(() => {
    const sensitivity = this.store.simulation()?.sensitivity ?? null;
    const bars = rankTornado(sensitivity, this.metric());
    const drivers = Object.fromEntries(bars.map((bar) => [bar.driver, this.translate.instant(`sfp.driver.${bar.driver}`)]));

    return bars.length === 0
      ? null
      : tornadoOption(
          bars,
          {
            title: this.translate.instant(`sfp.chart.tornado.${this.metric()}`),
            low: this.translate.instant('sfp.chart.tornado.low'),
            high: this.translate.instant('sfp.chart.tornado.high'),
            drivers,
          },
          this.format,
        );
  });

  private readonly trajectoryLabels = computed<TrajectoryLabels>(() => ({
    title: this.translate.instant('sfp.chart.trajectory'),
    threshold: this.translate.instant('sfp.chart.trajectory.threshold'),
    band: this.translate.instant('sfp.chart.montecarlo.band'),
    median: this.translate.instant('sfp.chart.montecarlo.median'),
    scenarios: Object.fromEntries(this.store.scenarios().map((scenario) => [scenario.id, scenarioLabel(scenario, (key) => this.translate.instant(key))])),
  }));

  protected readonly cashChart = computed(() => {
    const compare = this.store.comparison();

    return compare === null ? null : cashTrajectoryOption(compare, this.store.monteCarlo(), this.trajectoryLabels(), this.format);
  });

  protected readonly dscrChart = computed(() => {
    const compare = this.store.comparison();
    if (compare === null) {
      return null;
    }
    const threshold = covenantThreshold(this.store.plan()?.covenants ?? [], 'dscr_12m');

    return dscrTrajectoryOption(compare, threshold, this.store.monteCarlo(), this.trajectoryLabels(), this.format);
  });

  constructor() {
    // The comparison feeds the trajectory charts: load it when the plan changes or a write invalidated it.
    effect(() => {
      if (this.store.plan() !== null && this.store.comparison() === null) {
        untracked(() => void this.store.loadComparison());
      }
    });
  }

  protected runMonteCarlo(): void {
    void this.store.runMonteCarlo({ iterations: this.iterations(), seed: this.seed() });
  }
}
