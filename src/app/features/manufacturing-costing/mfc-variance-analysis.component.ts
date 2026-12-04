import { DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzGridModule } from 'ng-zorro-antd/grid';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzSegmentedModule } from 'ng-zorro-antd/segmented';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { MfcParetoDimension, MfcReportFilters, TranslateService } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { MfcErrorComponent } from './mfc-error.component';
import { MfcExportButtonsComponent } from './mfc-export-buttons.component';
import { MfcParetoChartComponent } from './mfc-pareto-chart.component';
import { MfcWaterfallChartComponent } from './mfc-waterfall-chart.component';
import { ManufacturingCostingStore } from './manufacturing-costing.store';
import {
  MFC_CATEGORIES,
  MFC_PARETO_DIMENSIONS,
  paretoSort,
  toNumber,
  varianceClass,
  varianceKpis,
  waterfallSteps,
} from './manufacturing-costing.util';

/**
 * Production variance analysis: KPI cards (total, favorable against unfavorable, material against conversion, WIP balance), filters, a Pareto chart
 * of the variance by cause, work center, department or item, the standard-to-actual waterfall and the settled orders.
 */
@Component({
  selector: 'app-mfc-variance-analysis',
  imports: [
    DecimalPipe,
    FormsModule,
    MfcErrorComponent,
    MfcExportButtonsComponent,
    MfcParetoChartComponent,
    MfcWaterfallChartComponent,
    PageHeaderComponent,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzGridModule,
    NzInputModule,
    NzSegmentedModule,
    NzSelectModule,
    NzStatisticModule,
    NzTableModule,
    NzTagModule,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-page-header
      [title]="'manufacturing.costing.variance_analysis.title' | translate"
      [subtitle]="'manufacturing.costing.variance_analysis.subtitle' | translate"
    />
    <app-mfc-error />

    <div class="mfc-toolbar" data-testid="mfc-va-filters">
      <label class="mfc-date">
        <span>{{ 'manufacturing.costing.variance_analysis.filter.from' | translate }}</span>
        <input
          nz-input
          type="date"
          [ngModel]="store.filters().from"
          (ngModelChange)="store.setFilters({ from: $event })"
          data-testid="mfc-va-from"
        />
      </label>
      <label class="mfc-date">
        <span>{{ 'manufacturing.costing.variance_analysis.filter.to' | translate }}</span>
        <input
          nz-input
          type="date"
          [ngModel]="store.filters().to"
          (ngModelChange)="store.setFilters({ to: $event })"
          data-testid="mfc-va-to"
        />
      </label>
      <nz-select
        class="mfc-filter"
        nzAllowClear
        nzShowSearch
        [nzPlaceHolder]="'manufacturing.costing.variance_analysis.filter.work_center' | translate"
        [ngModel]="store.filters().work_center_id"
        (ngModelChange)="store.setFilters({ work_center_id: $event ?? null })"
        [attr.aria-label]="'manufacturing.costing.variance_analysis.filter.work_center' | translate"
        data-testid="mfc-va-work-center"
      >
        @for (center of store.workCenters(); track center.id) {
          <nz-option [nzValue]="center.id" [nzLabel]="center.code + ' · ' + center.name" />
        }
      </nz-select>
      <nz-select
        class="mfc-filter"
        nzAllowClear
        [nzPlaceHolder]="'manufacturing.costing.variance_analysis.filter.department' | translate"
        [ngModel]="store.filters().department_code"
        (ngModelChange)="store.setFilters({ department_code: $event ?? null })"
        [attr.aria-label]="'manufacturing.costing.variance_analysis.filter.department' | translate"
        data-testid="mfc-va-department"
      >
        @for (department of departments(); track department) {
          <nz-option [nzValue]="department" [nzLabel]="department" />
        }
      </nz-select>
      <nz-select
        class="mfc-filter"
        nzAllowClear
        nzShowSearch
        [nzPlaceHolder]="'manufacturing.costing.variance_analysis.filter.item' | translate"
        [ngModel]="store.filters().item_id"
        (ngModelChange)="store.setFilters({ item_id: $event ?? null })"
        [attr.aria-label]="'manufacturing.costing.variance_analysis.filter.item' | translate"
        data-testid="mfc-va-item"
      >
        @for (item of store.items(); track item.id) {
          <nz-option [nzValue]="item.id" [nzLabel]="item.code + ' · ' + item.name" />
        }
      </nz-select>
      <nz-select
        class="mfc-filter"
        nzAllowClear
        [nzPlaceHolder]="'manufacturing.costing.variance_analysis.filter.category' | translate"
        [ngModel]="store.filters().category"
        (ngModelChange)="store.setFilters({ category: $event ?? null })"
        [attr.aria-label]="'manufacturing.costing.variance_analysis.filter.category' | translate"
        data-testid="mfc-va-category"
      >
        @for (category of categories; track category) {
          <nz-option
            [nzValue]="category"
            [nzLabel]="'manufacturing.costing.bucket.' + category | translate"
          />
        }
      </nz-select>
      <button
        nz-button
        nzType="primary"
        [nzLoading]="store.loading()"
        (click)="apply()"
        data-testid="mfc-va-apply"
      >
        {{ 'manufacturing.costing.action.apply' | translate }}
      </button>
      <button nz-button (click)="reset()" data-testid="mfc-va-reset">
        {{ 'manufacturing.costing.action.reset' | translate }}
      </button>
      <app-mfc-export-buttons dataset="variance" [disabled]="store.report() === null" />
    </div>

    @if (store.report(); as report) {
      @if (kpis(); as k) {
        <div nz-row [nzGutter]="16" class="mfc-kpis" data-testid="mfc-kpis">
          <div nz-col [nzSpan]="6">
            <nz-card>
              <nz-statistic
                [nzTitle]="'manufacturing.costing.kpi.total' | translate"
                [nzValue]="(k.total.value | number: '1.2-2') ?? ''"
                [nzValueStyle]="{ color: color(k.total.tone) }"
                data-testid="mfc-kpi-total"
              />
              <nz-tag
                [nzColor]="
                  k.total.tone === 'favorable'
                    ? 'green'
                    : k.total.tone === 'unfavorable'
                      ? 'red'
                      : 'default'
                "
              >
                {{ 'manufacturing.costing.kpi.tone.' + k.total.tone | translate }}
              </nz-tag>
            </nz-card>
          </div>
          <div nz-col [nzSpan]="6">
            <nz-card>
              <nz-statistic
                [nzTitle]="'manufacturing.costing.kpi.favorable_vs_unfavorable' | translate"
                [nzValue]="k.favorable.toFixed(0) + ' / ' + k.unfavorable.toFixed(0)"
                data-testid="mfc-kpi-split"
              />
              <nz-tag nzColor="green">{{
                'manufacturing.costing.chart.favorable' | translate
              }}</nz-tag>
              <nz-tag nzColor="red">{{
                'manufacturing.costing.chart.unfavorable' | translate
              }}</nz-tag>
            </nz-card>
          </div>
          <div nz-col [nzSpan]="6">
            <nz-card>
              <nz-statistic
                [nzTitle]="'manufacturing.costing.kpi.material_vs_conversion' | translate"
                [nzValue]="k.material.toFixed(0) + ' / ' + k.conversion.toFixed(0)"
                data-testid="mfc-kpi-mix"
              />
            </nz-card>
          </div>
          <div nz-col [nzSpan]="6">
            <nz-card>
              <nz-statistic
                [nzTitle]="'manufacturing.costing.kpi.wip_balance' | translate"
                [nzValue]="(k.wip | number: '1.2-2') ?? ''"
                data-testid="mfc-kpi-wip"
              />
            </nz-card>
          </div>
        </div>
      }

      <nz-card
        class="mfc-card"
        [nzTitle]="'manufacturing.costing.variance_analysis.pareto.title' | translate"
      >
        <nz-segmented
          [nzOptions]="dimensionOptions()"
          [ngModel]="dimension()"
          (ngModelChange)="onDimension($event)"
          data-testid="mfc-pareto-dimension"
        />
        @if (pareto().length === 0) {
          <nz-alert
            nzType="info"
            nzShowIcon
            class="mfc-gap"
            [nzMessage]="'manufacturing.costing.variance_analysis.empty' | translate"
            data-testid="mfc-pareto-empty"
          />
        } @else {
          <app-mfc-pareto-chart
            [entries]="pareto()"
            [translateLabels]="dimension() === 'category'"
            [selectedKey]="picked()"
            [label]="'manufacturing.costing.variance_analysis.pareto.title' | translate"
            (picked)="picked.set($event)"
          />
          @if (pickedEntry(); as entry) {
            <p class="mfc-picked" data-testid="mfc-pareto-picked">
              <strong>{{ entry.label }}</strong>:
              {{ entry.value | number: '1.2-2' }}
              ({{ entry.cumulativePercentage | number: '1.0-1' }}%
              {{ 'manufacturing.costing.chart.cumulative' | translate }})
            </p>
          }
        }
      </nz-card>

      <nz-card
        class="mfc-card"
        [nzTitle]="'manufacturing.costing.variance_analysis.waterfall.title' | translate"
      >
        <app-mfc-waterfall-chart
          [steps]="waterfall()"
          [label]="'manufacturing.costing.variance_analysis.waterfall.title' | translate"
        />
      </nz-card>

      <nz-card
        class="mfc-card"
        [nzTitle]="'manufacturing.costing.variance_analysis.orders.title' | translate"
      >
        <nz-table
          [nzData]="report.orders"
          [nzShowPagination]="false"
          nzSize="small"
          [nzScroll]="{ x: '900px' }"
          data-testid="mfc-va-orders"
        >
          <thead>
            <tr>
              <th>{{ 'manufacturing.costing.variance_analysis.col.order' | translate }}</th>
              <th>{{ 'manufacturing.costing.variance_analysis.col.settled_on' | translate }}</th>
              <th>{{ 'manufacturing.costing.variance_analysis.col.department' | translate }}</th>
              <th class="num">{{ 'manufacturing.costing.variance.standard' | translate }}</th>
              <th class="num">{{ 'manufacturing.costing.variance.actual' | translate }}</th>
              <th class="num">{{ 'manufacturing.costing.variance.total_variance' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (order of report.orders; track order.production_order_id) {
              <tr data-testid="mfc-va-order-row">
                <td>{{ order.order_number }}</td>
                <td>{{ order.settled_on }}</td>
                <td>{{ order.department_code }}</td>
                <td class="num">{{ amount(order.standard_cost_for_output) | number: '1.2-2' }}</td>
                <td class="num">{{ amount(order.actual_cost) | number: '1.2-2' }}</td>
                <td class="num" [class]="tone(order.total_variance)">
                  {{ amount(order.total_variance) | number: '1.2-2' }}
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
      </nz-card>
    } @else {
      <nz-alert
        nzType="info"
        nzShowIcon
        [nzMessage]="'manufacturing.costing.variance_analysis.empty' | translate"
        data-testid="mfc-va-empty"
      />
    }
  `,
  styles: [
    '.mfc-toolbar{display:flex;flex-wrap:wrap;gap:12px;align-items:flex-end;margin-bottom:16px}.mfc-date{display:flex;flex-direction:column;font-size:12px;gap:2px}.mfc-filter{width:200px}.mfc-kpis{margin-bottom:16px}.mfc-card{display:block;margin-bottom:16px}.mfc-gap{display:block;margin-top:16px}.mfc-picked{margin:8px 0 0}.num{text-align:right;white-space:nowrap}.favorable{color:#389e0d}.unfavorable{color:#cf1322}',
  ],
})
export class MfcVarianceAnalysisComponent implements OnInit {
  protected readonly store = inject(ManufacturingCostingStore);
  private readonly i18n = inject(TranslateService);

  protected readonly categories = MFC_CATEGORIES;
  protected readonly dimension = signal<MfcParetoDimension>('category');
  protected readonly picked = signal<string | null>(null);

  protected readonly dimensionOptions = computed(() =>
    MFC_PARETO_DIMENSIONS.map((value) => ({
      value,
      label: this.i18n.translate(`manufacturing.costing.pareto_dimension.${value}`),
    })),
  );

  protected readonly kpis = computed(() => {
    const report = this.store.report();

    return report === null ? null : varianceKpis(report.kpis);
  });

  protected readonly pareto = computed(() => this.store.report()?.pareto[this.dimension()] ?? []);
  protected readonly pickedEntry = computed(
    () => paretoSort(this.pareto()).find((entry) => entry.key === this.picked()) ?? null,
  );
  protected readonly waterfall = computed(() =>
    waterfallSteps(this.store.report()?.waterfall ?? []),
  );
  protected readonly departments = computed(() =>
    [
      ...new Set(
        this.store
          .workCenters()
          .map((c) => c.department ?? '')
          .filter((d) => d !== ''),
      ),
    ].sort(),
  );

  async ngOnInit(): Promise<void> {
    await this.store.loadLookups();
    await this.store.loadVarianceReport();
  }

  protected amount(value: string | null): number {
    return toNumber(value);
  }

  protected tone(value: string | null): string {
    return varianceClass(toNumber(value));
  }

  protected color(tone: 'favorable' | 'unfavorable' | 'neutral'): string {
    return tone === 'favorable' ? '#389e0d' : tone === 'unfavorable' ? '#cf1322' : 'inherit';
  }

  protected onDimension(dimension: MfcParetoDimension): void {
    this.dimension.set(dimension);
    this.picked.set(null);
  }

  protected apply(): Promise<void> {
    this.picked.set(null);

    return this.store.loadVarianceReport();
  }

  protected reset(): Promise<void> {
    const cleared: MfcReportFilters = {
      from: null,
      to: null,
      department_code: null,
      work_center_id: null,
      item_id: null,
      category: null,
    };

    this.store.setFilters(cleared);

    return this.apply();
  }
}
