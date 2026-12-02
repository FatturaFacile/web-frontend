import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzSegmentedModule } from 'ng-zorro-antd/segmented';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { CMMS_ASSET_LEVELS, CMMS_PARETO_MODES, CmmsAssetLevel, CmmsParetoMode } from '@core';
import { I18nService } from '@core/i18n/i18n.service';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { CmmsChartComponent } from './cmms-chart.component';
import { CmmsAssetSelectComponent } from './cmms-selects.component';
import { CmmsReliabilityStore } from './cmms.stores';
import { activeFilters, costOption, currentMonthRange, isoDate, paretoOption } from './cmms.util';

/** Reliability and cost dashboard: MTBF, MTTR, availability, failure Pareto, maintenance costs and the reliability of every asset rolled up the hierarchy. */
@Component({
  selector: 'app-cmms-dashboard',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CmmsAssetSelectComponent,
    CmmsChartComponent,
    DecimalPipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzDatePickerModule,
    NzSegmentedModule,
    NzSelectModule,
    NzSpinModule,
    NzStatisticModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  providers: [CmmsReliabilityStore],
  styleUrl: './cmms.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.CMMS_DASHBOARD' | translate"
      [subtitle]="'CMMS.UI.dashboard_hint' | translate"
    >
      <button nz-button type="button" header-actions data-test="refresh" (click)="reload()">
        {{ 'CMMS.UI.refresh' | translate }}
      </button>
    </app-page-header>

    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        data-test="load-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="error.detail ?? ('CMMS.UI.load_error' | translate)"
      ></nz-alert>
    }

    <div class="toolbar">
      <label class="field">
        <span>{{ 'CMMS.UI.range_from' | translate }}</span>
        <nz-date-picker data-test="range-from" [(ngModel)]="from" />
      </label>
      <label class="field">
        <span>{{ 'CMMS.UI.range_to' | translate }}</span>
        <nz-date-picker data-test="range-to" [(ngModel)]="to" />
      </label>
      <div class="field">
        <span>{{ 'CMMS.UI.col_asset' | translate }}</span>
        <app-cmms-asset-select
          testId="dashboard-asset"
          [value]="assetId"
          (valueChange)="assetId = $event"
        />
      </div>
      <label class="field">
        <span>{{ 'CMMS.UI.col_level' | translate }}</span>
        <nz-select nzAllowClear data-test="dashboard-level" [(ngModel)]="level">
          @for (value of levels; track value) {
            <nz-option
              [nzValue]="value"
              [nzLabel]="'CMMS.V.ASSET_LEVEL.' + value | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      <button nz-button nzType="primary" type="button" data-test="apply" (click)="reload()">
        {{ 'CMMS.UI.search' | translate }}
      </button>
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      @if (store.dashboard(); as dashboard) {
        <div class="kpi-grid" data-test="kpis">
          <nz-card nzSize="small" data-test="kpi-mtbf">
            <nz-statistic
              [nzTitle]="'CMMS.UI.kpi_mtbf' | translate"
              [nzValue]="
                dashboard.mtbf_hours === null ? '—' : (dashboard.mtbf_hours | number: '1.1-1')
              "
              nzSuffix="h"
            ></nz-statistic>
            <p class="hint">{{ 'CMMS.UI.kpi_mtbf_hint' | translate }}</p>
          </nz-card>
          <nz-card nzSize="small" data-test="kpi-mttr">
            <nz-statistic
              [nzTitle]="'CMMS.UI.kpi_mttr' | translate"
              [nzValue]="
                dashboard.mttr_hours === null ? '—' : (dashboard.mttr_hours | number: '1.1-1')
              "
              nzSuffix="h"
            ></nz-statistic>
            <p class="hint">{{ 'CMMS.UI.kpi_mttr_hint' | translate }}</p>
          </nz-card>
          <nz-card nzSize="small" data-test="kpi-availability">
            <nz-statistic
              [nzTitle]="'CMMS.UI.kpi_availability' | translate"
              [nzValue]="
                dashboard.availability_percentage === null
                  ? '—'
                  : (dashboard.availability_percentage | number: '1.2-2')
              "
              nzSuffix="%"
            ></nz-statistic>
          </nz-card>
          <nz-card nzSize="small" data-test="kpi-failures">
            <nz-statistic
              [nzTitle]="'CMMS.UI.kpi_failures' | translate"
              [nzValue]="dashboard.failures_count"
            ></nz-statistic>
            <p class="hint">
              {{ 'CMMS.UI.kpi_downtime_hours' | translate: { hours: downtimeHours() } }}
            </p>
          </nz-card>
          <nz-card
            nzSize="small"
            [class.warn]="dashboard.open_work_orders > 0"
            data-test="kpi-open"
          >
            <nz-statistic
              [nzTitle]="'CMMS.UI.kpi_open_wo' | translate"
              [nzValue]="dashboard.open_work_orders"
            ></nz-statistic>
          </nz-card>
          <nz-card
            nzSize="small"
            [class.danger]="dashboard.overdue_work_orders > 0"
            data-test="kpi-overdue"
          >
            <nz-statistic
              [nzTitle]="'CMMS.UI.kpi_overdue_wo' | translate"
              [nzValue]="dashboard.overdue_work_orders"
            ></nz-statistic>
          </nz-card>
          <nz-card nzSize="small" data-test="kpi-preventive">
            <nz-statistic
              [nzTitle]="'CMMS.UI.kpi_preventive_ratio' | translate"
              [nzValue]="
                dashboard.preventive_ratio === null
                  ? '—'
                  : (dashboard.preventive_ratio | number: '1.0-0')
              "
              nzSuffix="%"
            ></nz-statistic>
          </nz-card>
          <nz-card nzSize="small" data-test="kpi-cost">
            <nz-statistic
              [nzTitle]="'CMMS.UI.kpi_total_cost' | translate"
              [nzValue]="(dashboard.maintenance_cost.total | number: '1.2-2') ?? ''"
            ></nz-statistic>
            <p class="hint">
              {{ 'CMMS.UI.labor_cost' | translate }}:
              {{ dashboard.maintenance_cost.labor | number: '1.2-2' }} ·
              {{ 'CMMS.UI.parts_cost' | translate }}:
              {{ dashboard.maintenance_cost.parts | number: '1.2-2' }}
            </p>
          </nz-card>
        </div>
      }

      <div class="kpi-grid two">
        <nz-card nzSize="small" [nzTitle]="'CMMS.UI.pareto_title' | translate">
          <nz-segmented
            data-test="pareto-mode"
            [nzOptions]="paretoOptions()"
            [ngModel]="store.paretoMode()"
            (ngModelChange)="setMode($event)"
          ></nz-segmented>
          <app-cmms-chart
            testId="pareto-chart"
            [label]="'CMMS.UI.pareto_title' | translate"
            [option]="pareto()"
          />
        </nz-card>
        <nz-card nzSize="small" [nzTitle]="'CMMS.UI.cost_title' | translate">
          <app-cmms-chart
            testId="cost-chart"
            [label]="'CMMS.UI.cost_title' | translate"
            [option]="cost()"
          />
        </nz-card>
      </div>

      <h3 class="section-title">{{ 'CMMS.UI.reliability_by_asset' | translate }}</h3>
      <nz-table
        nzSize="small"
        data-test="reliability-table"
        [nzData]="store.rows()"
        [nzPageSize]="20"
        [nzNoResult]="'CMMS.UI.empty' | translate"
      >
        <thead>
          <tr>
            <th>{{ 'CMMS.UI.col_code' | translate }}</th>
            <th>{{ 'CMMS.UI.col_name' | translate }}</th>
            <th>{{ 'CMMS.UI.col_level' | translate }}</th>
            <th class="num">{{ 'CMMS.UI.kpi_failures' | translate }}</th>
            <th class="num">{{ 'CMMS.UI.downtime_minutes' | translate }}</th>
            <th class="num">{{ 'CMMS.UI.kpi_mtbf' | translate }}</th>
            <th class="num">{{ 'CMMS.UI.kpi_mttr' | translate }}</th>
            <th class="num">{{ 'CMMS.UI.kpi_availability' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (row of store.rows(); track row.asset_id) {
            <tr>
              <td>{{ row.code }}</td>
              <td>{{ row.name }}</td>
              <td>{{ 'CMMS.V.ASSET_LEVEL.' + row.asset_level | translate }}</td>
              <td class="num">{{ row.failures_count }}</td>
              <td class="num">{{ row.downtime_minutes | number: '1.0-0' }}</td>
              <td class="num">
                {{ row.mtbf_hours === null ? '—' : (row.mtbf_hours | number: '1.1-1') }}
              </td>
              <td class="num">
                {{ row.mttr_hours === null ? '—' : (row.mttr_hours | number: '1.1-1') }}
              </td>
              <td class="num">
                @if (row.availability_percentage === null) {
                  —
                } @else {
                  <nz-tag
                    [nzColor]="
                      row.availability_percentage >= 95
                        ? 'green'
                        : row.availability_percentage >= 85
                          ? 'orange'
                          : 'red'
                    "
                  >
                    {{ row.availability_percentage | number: '1.1-1' }} %
                  </nz-tag>
                }
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-spin>
  `,
})
export class CmmsDashboardComponent implements OnInit {
  protected readonly store = inject(CmmsReliabilityStore);
  private readonly i18n = inject(I18nService);

  protected readonly levels = CMMS_ASSET_LEVELS;
  protected from: Date | null = null;
  protected to: Date | null = null;
  protected assetId: string | null = null;
  protected level: CmmsAssetLevel | null = null;

  protected readonly downtimeHours = computed(
    () => Math.round(((this.store.dashboard()?.downtime_minutes ?? 0) / 60) * 10) / 10,
  );
  protected readonly paretoOptions = computed(() =>
    CMMS_PARETO_MODES.map((mode) => ({
      label: this.i18n.translate(`CMMS.V.PARETO_BY.${mode}`),
      value: mode,
    })),
  );
  protected readonly pareto = computed(() =>
    paretoOption(
      this.store.pareto(),
      this.i18n.translate('CMMS.UI.chart_failures'),
      this.i18n.translate('CMMS.UI.chart_cumulative'),
    ),
  );
  protected readonly cost = computed(() =>
    costOption(
      this.store.costs(),
      this.i18n.translate('CMMS.UI.labor_cost'),
      this.i18n.translate('CMMS.UI.parts_cost'),
    ),
  );

  ngOnInit(): void {
    const range = currentMonthRange();
    this.from = new Date(range.from);
    this.to = new Date(range.to);
    void this.reload();
  }

  protected reload(): Promise<void> {
    return this.store.load(
      activeFilters({
        from: this.from ? isoDate(this.from) : undefined,
        to: this.to ? isoDate(this.to) : undefined,
        asset_id: this.assetId ?? undefined,
        asset_level: this.level ?? undefined,
      }),
    );
  }

  protected setMode(mode: CmmsParetoMode | string | number): void {
    void this.store.setParetoMode(mode as CmmsParetoMode);
  }
}
