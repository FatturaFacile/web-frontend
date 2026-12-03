import { DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  untracked,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { EamCatalogService, EamEventsService } from './eam-catalog.service';
import { EamChartComponent } from './eam-chart.component';
import { EamDowntimeTimerComponent } from './eam-downtime-timer.component';
import { EamTPipe, EamTranslationService } from './eam-translation.service';
import { EAM_ASSET_STATUSES, EAM_WO_STATUSES, EamWorkOrderStatus } from './eam.models';
import { EamDashboardStore } from './eam.stores';
import { availabilityColor, barOption, formatMinutes, isTerminal } from './eam.util';

/** KPI cockpit: fleet availability, MTBF / MTTR, open breakdowns with the live downtime, overdue plans, critical spares, due inspections and cost-vs-replacement alerts. */
@Component({
  selector: 'app-eam-dashboard',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DecimalPipe,
    EamChartComponent,
    EamDowntimeTimerComponent,
    EamTPipe,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzSpinModule,
    NzStatisticModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    RouterLink,
    TranslatePipe,
  ],
  providers: [EamDashboardStore],
  styleUrl: './eam.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.EAM_DASHBOARD' | translate"
      [subtitle]="'EAM.UI.dashboard_hint' | eamT"
    >
      <button nz-button type="button" header-actions data-test="refresh" (click)="store.load()">
        {{ 'EAM.UI.refresh' | eamT }}
      </button>
    </app-page-header>

    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        data-test="load-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="error.detail ?? ('EAM.UI.load_error' | eamT)"
      ></nz-alert>
    }

    <nz-spin [nzSpinning]="store.loading()">
      @if (store.dashboard(); as dashboard) {
        <div class="kpi-grid" data-test="kpis">
          <nz-card nzSize="small" data-test="kpi-availability">
            <nz-statistic
              [nzTitle]="'EAM.UI.kpi_availability' | eamT"
              [nzValue]="(dashboard.fleet_availability_percentage | number: '1.1-1') ?? '—'"
              nzSuffix="%"
            ></nz-statistic>
            <p class="hint">
              <nz-tag [nzColor]="availabilityTone(dashboard.fleet_availability_percentage)">
                {{ 'EAM.UI.kpi_assets_total' | eamT: { count: dashboard.assets_total } }}
              </nz-tag>
              {{ 'EAM.UI.kpi_availability_hint' | eamT }}
            </p>
          </nz-card>
          <nz-card nzSize="small" data-test="kpi-mtbf">
            <nz-statistic
              [nzTitle]="'EAM.UI.kpi_mtbf' | eamT"
              [nzValue]="(dashboard.mean_mtbf_hours | number: '1.1-1') ?? '—'"
              nzSuffix="h"
            ></nz-statistic>
            <p class="hint">{{ 'EAM.UI.kpi_mtbf_hint' | eamT }}</p>
          </nz-card>
          <nz-card nzSize="small" data-test="kpi-mttr">
            <nz-statistic
              [nzTitle]="'EAM.UI.kpi_mttr' | eamT"
              [nzValue]="(dashboard.mean_mttr_minutes | number: '1.0-0') ?? '—'"
              nzSuffix="min"
            ></nz-statistic>
            <p class="hint">{{ 'EAM.UI.kpi_mttr_hint' | eamT }}</p>
          </nz-card>
          <nz-card
            nzSize="small"
            [class.danger]="dashboard.open_breakdowns > 0"
            data-test="kpi-breakdowns"
          >
            <nz-statistic
              [nzTitle]="'EAM.UI.kpi_open_breakdowns' | eamT"
              [nzValue]="dashboard.open_breakdowns"
            ></nz-statistic>
          </nz-card>
          <nz-card
            nzSize="small"
            [class.warn]="dashboard.overdue_preventive_plans > 0"
            data-test="kpi-overdue-plans"
          >
            <nz-statistic
              [nzTitle]="'EAM.UI.kpi_overdue_plans' | eamT"
              [nzValue]="dashboard.overdue_preventive_plans"
            ></nz-statistic>
          </nz-card>
          <nz-card
            nzSize="small"
            [class.danger]="dashboard.critical_spares_below_min > 0"
            data-test="kpi-spares"
          >
            <nz-statistic
              [nzTitle]="'EAM.UI.kpi_spares_below_min' | eamT"
              [nzValue]="dashboard.critical_spares_below_min"
            ></nz-statistic>
          </nz-card>
          <nz-card
            nzSize="small"
            [class.warn]="dashboard.due_inspections_30d > 0"
            data-test="kpi-inspections"
          >
            <nz-statistic
              [nzTitle]="'EAM.UI.kpi_due_inspections' | eamT"
              [nzValue]="dashboard.due_inspections_30d"
            ></nz-statistic>
            <p class="hint">{{ 'EAM.UI.kpi_due_inspections_hint' | eamT }}</p>
          </nz-card>
        </div>

        <div class="kpi-grid two">
          <nz-card nzSize="small" [nzTitle]="'EAM.UI.chart_assets_by_status' | eamT">
            <app-eam-chart
              testId="assets-chart"
              [label]="'EAM.UI.chart_assets_by_status' | eamT"
              [option]="assetsChart()"
            />
          </nz-card>
          <nz-card nzSize="small" [nzTitle]="'EAM.UI.chart_open_wo_by_status' | eamT">
            <app-eam-chart
              testId="work-orders-chart"
              [label]="'EAM.UI.chart_open_wo_by_status' | eamT"
              [option]="workOrdersChart()"
            />
          </nz-card>
        </div>

        <div class="kpi-grid two">
          <nz-card nzSize="small" [nzTitle]="'EAM.UI.live_breakdowns_title' | eamT">
            @for (breakdown of dashboard.recent_breakdowns; track breakdown.id) {
              <div class="breakdown-live" data-test="live-breakdown">
                <a [routerLink]="['/eam/work-orders']" [queryParams]="{ open: breakdown.id }">{{
                  breakdown.work_order_number
                }}</a>
                <span>{{ breakdown.asset_code }} — {{ breakdown.asset_name }}</span>
                @if (isLive(breakdown.status)) {
                  <app-eam-downtime-timer [stoppedAt]="breakdown.machine_stopped_at" />
                } @else {
                  <span>{{ formatDowntime(breakdown.running_downtime_minutes) }}</span>
                }
              </div>
            } @empty {
              <p class="hint" data-test="no-live-breakdowns">
                {{ 'EAM.UI.no_live_breakdowns' | eamT }}
              </p>
            }
          </nz-card>

          <nz-card nzSize="small" [nzTitle]="'EAM.UI.cost_alerts_title' | eamT">
            <p class="hint">{{ 'EAM.UI.cost_alerts_hint' | eamT }}</p>
            <nz-table
              nzSize="small"
              data-test="cost-alerts"
              [nzData]="dashboard.cost_ratio_alerts"
              [nzShowPagination]="false"
              [nzNoResult]="'EAM.UI.no_cost_alerts' | eamT"
            >
              <thead>
                <tr>
                  <th>{{ 'EAM.UI.col_asset' | eamT }}</th>
                  <th class="num">{{ 'EAM.UI.col_annual_cost' | eamT }}</th>
                  <th class="num">{{ 'EAM.UI.col_replacement_value' | eamT }}</th>
                  <th class="num">{{ 'EAM.UI.col_cost_ratio' | eamT }}</th>
                </tr>
              </thead>
              <tbody>
                @for (alert of dashboard.cost_ratio_alerts; track alert.asset_id) {
                  <tr>
                    <td>{{ alert.asset_code }} — {{ alert.name }}</td>
                    <td class="num">{{ alert.annual_cost | number: '1.2-2' }}</td>
                    <td class="num">{{ alert.replacement_value | number: '1.2-2' }}</td>
                    <td class="num">
                      <nz-tag nzColor="red"
                        >{{ alert.ratio_percentage | number: '1.1-1' }} %</nz-tag
                      >
                    </td>
                  </tr>
                }
              </tbody>
            </nz-table>
          </nz-card>
        </div>
      }
    </nz-spin>
  `,
})
export class EamDashboardComponent {
  protected readonly store = inject(EamDashboardStore);
  private readonly events = inject(EamEventsService);
  private readonly catalog = inject(EamCatalogService);
  private readonly texts = inject(EamTranslationService);

  protected readonly assetsChart = computed(() => {
    const counts = this.store.dashboard()?.assets_by_status ?? {};
    return barOption(
      EAM_ASSET_STATUSES.map((status) => ({
        label: this.catalog.enumLabel('assetStatus', status),
        value: counts[status] ?? 0,
      })),
      this.texts.t('EAM.UI.chart_series_assets'),
    );
  });

  protected readonly workOrdersChart = computed(() => {
    const counts = this.store.dashboard()?.open_work_orders_by_status ?? {};
    return barOption(
      EAM_WO_STATUSES.map((status) => ({
        label: this.catalog.enumLabel('workOrderStatus', status),
        value: counts[status] ?? 0,
      })),
      this.texts.t('EAM.UI.chart_series_work_orders'),
    );
  });

  constructor() {
    // Loads on creation and whenever a breakdown / work order changed somewhere in the EAM area.
    effect(() => {
      this.events.changes();
      untracked(() => void this.store.load());
    });
  }

  protected availabilityTone(percentage: number | null): string {
    return availabilityColor(percentage);
  }

  /** A breakdown whose work order is still before completion keeps a running clock. */
  protected isLive(status: EamWorkOrderStatus): boolean {
    return status !== 'Completed' && !isTerminal(status);
  }

  protected formatDowntime(minutes: number | null): string {
    return formatMinutes(minutes);
  }
}
