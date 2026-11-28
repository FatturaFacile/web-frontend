import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import type { EChartsCoreOption } from 'echarts/core';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { ForecastChartComponent } from '../ai-forecasting/forecast-chart.component';
import { OliveDashboardStore } from './olive-mill.stores';
import { categoryColor, deliveryStatusColor, deadlineColor } from './olive-mill.util';

/**
 * Control tower of the campaign: quintals milled, average yield, oil kept by the mill as molenda, the SIAN deadline banner (operations
 * not transmitted within six days), the yield trend, the stock by oil category and what each hopper is crushing now.
 */
@Component({
  selector: 'app-olive-mill-dashboard',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    DecimalPipe,
    ForecastChartComponent,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzEmptyModule,
    NzInputNumberModule,
    NzProgressModule,
    NzSpinModule,
    NzStatisticModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    RouterLink,
    TranslatePipe,
  ],
  providers: [OliveDashboardStore],
  styleUrl: './olive-mill.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.OLIVE_MILL_DASHBOARD' | translate"
      [subtitle]="'oliveMill.section.dashboardSubtitle' | translate"
    ></app-page-header>

    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        nzType="error"
        nzShowIcon
        [nzMessage]="error | translate"
      ></nz-alert>
    }

    <div class="toolbar">
      <label class="field" for="om-campaign">
        <span>{{ 'oliveMill.filter.campaign' | translate }}</span>
        <nz-input-number
          nzId="om-campaign"
          [nzMin]="2000"
          [nzMax]="2100"
          [ngModel]="store.stats()?.campaign_year ?? null"
          (ngModelChange)="changeCampaign($event)"
        ></nz-input-number>
      </label>
      <span class="spacer"></span>
      <a nz-button routerLink="../deliveries">{{ 'NAV.OLIVE_MILL_DELIVERIES' | translate }}</a>
      <a nz-button routerLink="../sian">{{ 'NAV.OLIVE_MILL_SIAN' | translate }}</a>
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      @if (store.stats(); as stats) {
        @if (stats.sian.overdue > 0) {
          <nz-alert
            class="feedback"
            data-test="sian-overdue-banner"
            nzType="error"
            nzShowIcon
            [nzMessage]="'oliveMill.alert.sianOverdue' | translate: { count: stats.sian.overdue }"
          ></nz-alert>
        }
        @if (stats.sian.due_soon > 0) {
          <nz-alert
            class="feedback"
            data-test="sian-due-soon-banner"
            nzType="warning"
            nzShowIcon
            [nzMessage]="'oliveMill.alert.sianDueSoon' | translate: { count: stats.sian.due_soon }"
            [nzDescription]="alertList"
          ></nz-alert>
          <ng-template #alertList>
            @for (item of stats.sian.alerts; track item.id) {
              <nz-tag [nzColor]="deadline(item.alert_level)"
                >#{{ item.progressive }} · {{ 'oliveMill.causal.' + item.causal | translate }} ·
                {{ item.transmission_deadline | date: 'shortDate' }}</nz-tag
              >
            }
          </ng-template>
        }

        <div class="kpi-grid">
          <nz-card data-test="kpi-quintals">
            <nz-statistic
              [nzTitle]="'oliveMill.kpi.quintalsMilled' | translate"
              [nzValue]="(stats.olives_milled_quintals | number: '1.0-2')!"
            ></nz-statistic>
          </nz-card>
          <nz-card data-test="kpi-yield">
            <nz-statistic
              [nzTitle]="'oliveMill.kpi.averageYield' | translate"
              [nzValue]="(stats.average_yield_percent | number: '1.0-2')!"
              nzSuffix="%"
            ></nz-statistic>
          </nz-card>
          <nz-card data-test="kpi-oil">
            <nz-statistic
              [nzTitle]="'oliveMill.kpi.oilProduced' | translate"
              [nzValue]="(stats.oil_produced_kg | number: '1.0-0')!"
              nzSuffix="kg"
            ></nz-statistic>
          </nz-card>
          <nz-card data-test="kpi-molenda">
            <nz-statistic
              [nzTitle]="'oliveMill.kpi.molendaRetained' | translate"
              [nzValue]="(stats.molenda_retained_kg | number: '1.0-0')!"
              nzSuffix="kg"
            ></nz-statistic>
          </nz-card>
          <nz-card data-test="kpi-grain">
            <nz-statistic
              [nzTitle]="'oliveMill.kpi.grainMilled' | translate"
              [nzValue]="(stats.grain_milled_kg | number: '1.0-0')!"
              nzSuffix="kg"
            ></nz-statistic>
          </nz-card>
          <nz-card data-test="kpi-cold">
            <nz-statistic
              [nzTitle]="'oliveMill.kpi.coldExtraction' | translate"
              [nzValue]="stats.cold_extraction_cycles"
            ></nz-statistic>
          </nz-card>
          <nz-card data-test="kpi-sian">
            <nz-statistic
              [nzTitle]="'oliveMill.kpi.sianPending' | translate"
              [nzValue]="stats.sian.overdue + stats.sian.due_soon"
            ></nz-statistic>
          </nz-card>
        </div>

        <h3 class="section-title">{{ 'oliveMill.section.yieldTrend' | translate }}</h3>
        @if (stats.yield_trend.length > 0) {
          <app-forecast-chart
            class="trend-chart"
            testId="olive-mill-yield-trend"
            [label]="'oliveMill.section.yieldTrend' | translate"
            [option]="trendOption()"
          ></app-forecast-chart>
        } @else {
          <nz-empty [nzNotFoundContent]="'oliveMill.empty.trend' | translate"></nz-empty>
        }

        <h3 class="section-title">{{ 'oliveMill.section.hoppers' | translate }}</h3>
        <nz-table #hoppers nzSize="small" [nzData]="stats.hoppers" [nzShowPagination]="false">
          <thead>
            <tr>
              <th scope="col">{{ 'oliveMill.column.line' | translate }}</th>
              <th scope="col">{{ 'oliveMill.column.lot' | translate }}</th>
              <th scope="col">{{ 'oliveMill.column.startedAt' | translate }}</th>
              <th scope="col" class="numeric">{{ 'oliveMill.column.netWeight' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (row of hoppers.data; track row.cycle_id) {
              <tr>
                <td>{{ row.line === '' ? '-' : row.line }}</td>
                <td>{{ row.lot_code }}</td>
                <td>{{ row.started_at | date: 'short' }}</td>
                <td class="numeric">{{ row.input_net_kg | number: '1.0-3' }}</td>
              </tr>
            } @empty {
              <tr>
                <td colspan="4">{{ 'oliveMill.empty.hoppers' | translate }}</td>
              </tr>
            }
          </tbody>
        </nz-table>

        <h3 class="section-title">{{ 'oliveMill.section.stockByCategory' | translate }}</h3>
        <div class="gauge-grid">
          @for (row of stats.oil_stock_by_category; track row.category) {
            <nz-card [attr.data-test]="'stock-' + row.category">
              <div class="gauge">
                @if (row.category === 'EMPTY') {
                  <nz-tag>{{ 'oliveMill.tag.emptyTanks' | translate }}</nz-tag>
                } @else {
                  <nz-tag [nzColor]="color(row.category)">{{
                    'oliveMill.category.' + row.category | translate
                  }}</nz-tag>
                }
                <nz-progress
                  nzType="dashboard"
                  [nzPercent]="percent(row.stock_kg, row.capacity_kg)"
                ></nz-progress>
                <span
                  >{{ row.stock_kg | number: '1.0-0' }} /
                  {{ row.capacity_kg | number: '1.0-0' }} kg</span
                >
              </div>
            </nz-card>
          } @empty {
            <nz-empty [nzNotFoundContent]="'oliveMill.empty.tanks' | translate"></nz-empty>
          }
        </div>

        <h3 class="section-title">{{ 'oliveMill.section.deliveriesByStatus' | translate }}</h3>
        <div class="badge-row">
          @for (entry of statusEntries(); track entry[0]) {
            <nz-tag [nzColor]="statusColor(entry[0])"
              >{{ 'oliveMill.deliveryStatus.' + entry[0] | translate }}: {{ entry[1] }}</nz-tag
            >
          }
        </div>

        <h3 class="section-title">{{ 'oliveMill.section.byproducts' | translate }}</h3>
        <div class="kpi-grid">
          <nz-card>
            <nz-statistic
              [nzTitle]="'oliveMill.byproduct.SANSA_VERGINE' | translate"
              [nzValue]="(stats.byproducts_produced.sansa_kg | number: '1.0-0')!"
              nzSuffix="kg"
            ></nz-statistic>
          </nz-card>
          <nz-card>
            <nz-statistic
              [nzTitle]="'oliveMill.byproduct.NOCCIOLINO' | translate"
              [nzValue]="(stats.byproducts_produced.nocciolino_kg | number: '1.0-0')!"
              nzSuffix="kg"
            ></nz-statistic>
          </nz-card>
          <nz-card>
            <nz-statistic
              [nzTitle]="'oliveMill.byproduct.ACQUE_VEGETAZIONE' | translate"
              [nzValue]="(stats.byproducts_produced.vegetation_water_l | number: '1.0-0')!"
              nzSuffix="L"
            ></nz-statistic>
          </nz-card>
          <nz-card>
            <nz-statistic
              [nzTitle]="'oliveMill.byproduct.CRUSCA' | translate"
              [nzValue]="(stats.byproducts_produced.bran_kg | number: '1.0-0')!"
              nzSuffix="kg"
            ></nz-statistic>
          </nz-card>
        </div>
      }
    </nz-spin>
  `,
})
export class OliveMillDashboardComponent implements OnInit {
  protected readonly store = inject(OliveDashboardStore);

  protected readonly color = categoryColor;
  protected readonly deadline = deadlineColor;
  protected readonly statusColor = deliveryStatusColor;

  protected readonly statusEntries = computed(() =>
    Object.entries(this.store.stats()?.deliveries_by_status ?? {}).filter(([, count]) => count > 0),
  );

  protected readonly trendOption = computed<EChartsCoreOption | null>(() => {
    const trend = this.store.stats()?.yield_trend ?? [];

    return trend.length === 0
      ? null
      : {
          tooltip: { trigger: 'axis' },
          grid: { left: 40, right: 16, top: 16, bottom: 32 },
          xAxis: { type: 'category', data: trend.map((point) => point.date) },
          yAxis: { type: 'value', axisLabel: { formatter: '{value} %' } },
          series: [
            {
              type: 'line',
              smooth: true,
              areaStyle: {},
              data: trend.map((point) => point.yield_percent),
            },
          ],
        };
  });

  ngOnInit(): void {
    void this.store.load(null);
  }

  protected changeCampaign(year: number | null): void {
    void this.store.load(year);
  }

  protected percent(stock: number, capacity: number): number {
    return capacity > 0 ? Math.round((stock / capacity) * 100) : 0;
  }
}
