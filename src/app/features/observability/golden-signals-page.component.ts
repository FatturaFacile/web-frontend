import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, OnDestroy, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzSegmentedModule } from 'ng-zorro-antd/segmented';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { PageHeaderComponent } from '@shared/ui/page-header/page-header.component';
import { TranslatePipe } from '@shared/pipes/translate.pipe';
import { OpsSloStatus } from '../../core/models/observability-ops.model';
import { LineChartComponent } from './line-chart.component';
import { formatMs, formatPercent } from './observability.util';
import { SIGNALS_WINDOWS, SignalsStore } from './signals.store';

const SLO_COLORS: Record<OpsSloStatus, string> = { meeting: 'green', at_risk: 'gold', breached: 'red', no_data: 'default' };

/** Golden signals dashboard (latency p50/p95/p99, traffic, errors, saturation) refreshed every 30 s, with the SLO and error budget of each component. */
@Component({
  selector: 'app-observability-golden-signals-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzProgressModule,
    NzSegmentedModule,
    NzSpinModule,
    NzStatisticModule,
    NzTableModule,
    NzTagModule,
    LineChartComponent,
    PageHeaderComponent,
    TranslatePipe,
  ],
  providers: [SignalsStore],
  styleUrl: './observability.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.OBSERVABILITY_SIGNALS' | translate"
      [subtitle]="'OBSERVABILITY.OPS.SIGNALS.SUBTITLE' | translate"
    />

    <div class="admin-bar">
      <nz-segmented [nzOptions]="windowOptions()" [ngModel]="store.windowMinutes()" (ngModelChange)="changeWindow($event)" data-test="window" />
      <button nz-button type="button" data-test="reload" [nzLoading]="store.loading()" (click)="store.loadAll()">
        {{ 'OBSERVABILITY.ACTION.RELOAD' | translate }}
      </button>
    </div>

    @if (store.error(); as error) {
      <nz-alert class="feedback" nzType="error" nzShowIcon [nzMessage]="error | translate"></nz-alert>
    }

    <nz-spin [nzSpinning]="store.loading()">
      @if (!store.hasData() && !store.loading()) {
        <nz-alert class="feedback" nzType="info" nzShowIcon data-test="no-data" [nzMessage]="'OBSERVABILITY.OPS.SIGNALS.NO_DATA' | translate"></nz-alert>
      }

      @if (store.current(); as now) {
        <div class="kpi-grid">
          <div class="kpi"><nz-statistic [nzTitle]="'OBSERVABILITY.OPS.SIGNALS.P50' | translate" [nzValue]="ms(now.p50_ms)" [nzSuffix]="'OBSERVABILITY.UNIT.MS' | translate"></nz-statistic></div>
          <div class="kpi"><nz-statistic [nzTitle]="'OBSERVABILITY.OPS.SIGNALS.P95' | translate" [nzValue]="ms(now.p95_ms)" [nzSuffix]="'OBSERVABILITY.UNIT.MS' | translate"></nz-statistic></div>
          <div class="kpi"><nz-statistic [nzTitle]="'OBSERVABILITY.OPS.SIGNALS.P99' | translate" [nzValue]="ms(now.p99_ms)" [nzSuffix]="'OBSERVABILITY.UNIT.MS' | translate"></nz-statistic></div>
          <div class="kpi"><nz-statistic [nzTitle]="'OBSERVABILITY.OPS.SIGNALS.TRAFFIC' | translate" [nzValue]="now.requests_per_second"></nz-statistic></div>
          <div class="kpi"><nz-statistic data-test="error-rate" [nzTitle]="'OBSERVABILITY.OPS.SIGNALS.ERROR_RATE' | translate" [nzValue]="pct(now.error_rate_percent)"></nz-statistic></div>
          <div class="kpi"><nz-statistic [nzTitle]="'OBSERVABILITY.OPS.SIGNALS.QUEUE_DEPTH' | translate" [nzValue]="now.queue_depth"></nz-statistic></div>
          <div class="kpi"><nz-statistic [nzTitle]="'OBSERVABILITY.OPS.SIGNALS.WORKERS' | translate" [nzValue]="now.workers_active"></nz-statistic></div>
          <div class="kpi"><nz-statistic [nzTitle]="'OBSERVABILITY.OPS.SIGNALS.CACHE_HIT' | translate" [nzValue]="now.cache_hit_ratio === null ? '—' : pct(now.cache_hit_ratio * 100)"></nz-statistic></div>
        </div>

        <div class="chart-grid">
          <section>
            <h4>{{ 'OBSERVABILITY.OPS.SIGNALS.LATENCY' | translate }}</h4>
            <app-obs-line-chart [series]="latencySeries()" [label]="'OBSERVABILITY.OPS.SIGNALS.LATENCY' | translate" />
          </section>
          <section>
            <h4>{{ 'OBSERVABILITY.OPS.SIGNALS.TRAFFIC_AND_ERRORS' | translate }}</h4>
            <app-obs-line-chart [series]="trafficSeries()" [label]="'OBSERVABILITY.OPS.SIGNALS.TRAFFIC_AND_ERRORS' | translate" />
          </section>
          <section>
            <h4>{{ 'OBSERVABILITY.OPS.SIGNALS.SATURATION' | translate }}</h4>
            <app-obs-line-chart [series]="saturationSeries()" [label]="'OBSERVABILITY.OPS.SIGNALS.SATURATION' | translate" />
            @if (now.db_saturation_percent !== null) {
              <nz-progress [nzPercent]="now.db_saturation_percent" nzSize="small" [nzStatus]="now.db_saturation_percent > 80 ? 'exception' : 'normal'"></nz-progress>
            }
          </section>
        </div>
      }

      <div class="incident-strip" data-test="open-incidents">
        <nz-tag nzColor="red">{{ 'OBSERVABILITY.OPS.SEVERITY.CRITICAL' | translate }}: {{ store.openIncidents().critical }}</nz-tag>
        <nz-tag nzColor="gold">{{ 'OBSERVABILITY.OPS.SEVERITY.WARNING' | translate }}: {{ store.openIncidents().warning }}</nz-tag>
        <nz-tag nzColor="blue">{{ 'OBSERVABILITY.OPS.SEVERITY.INFO' | translate }}: {{ store.openIncidents().info }}</nz-tag>
        @if (store.signals()?.last_snapshot_at; as at) {
          <span class="muted">{{ 'OBSERVABILITY.OPS.SIGNALS.LAST_SNAPSHOT' | translate }} {{ at | date: 'medium' }}</span>
        }
      </div>

      <h3>{{ 'OBSERVABILITY.OPS.SLO.TITLE' | translate }}</h3>
      <nz-table nzSize="small" #slo [nzData]="store.slo()" [nzShowPagination]="false">
        <thead>
          <tr>
            <th scope="col">{{ 'OBSERVABILITY.OPS.COL.COMPONENT' | translate }}</th>
            <th scope="col" class="num">{{ 'OBSERVABILITY.OPS.SLO.AVAILABILITY' | translate }}</th>
            <th scope="col" class="num">{{ 'OBSERVABILITY.OPS.SLO.TARGET' | translate }}</th>
            <th scope="col" class="num">{{ 'OBSERVABILITY.OPS.SLO.LATENCY_COMPLIANCE' | translate }}</th>
            <th scope="col">{{ 'OBSERVABILITY.OPS.SLO.ERROR_BUDGET' | translate }}</th>
            <th scope="col">{{ 'OBSERVABILITY.OPS.COL.STATUS' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (report of slo.data; track report.component) {
            <tr [attr.data-test]="'slo-' + report.component">
              <td>{{ 'OBSERVABILITY.OPS.COMPONENT.' + report.component.toUpperCase() | translate }}</td>
              <td class="num">{{ pct(report.availability_percent, 3) }}</td>
              <td class="num">{{ pct(report.objective.availability_target, 2) }}</td>
              <td class="num">{{ pct(report.latency_compliance_percent) }}</td>
              <td>
                <nz-progress [nzPercent]="report.error_budget.remaining_percent" nzSize="small" [nzStatus]="report.error_budget.remaining_percent < 25 ? 'exception' : 'success'"></nz-progress>
              </td>
              <td><nz-tag [nzColor]="sloColor(report.status)">{{ 'OBSERVABILITY.OPS.SLO.STATUS.' + report.status.toUpperCase() | translate }}</nz-tag></td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-spin>
  `,
})
export class GoldenSignalsPageComponent implements OnInit, OnDestroy {
  protected readonly store = inject(SignalsStore);

  protected readonly windowOptions = computed(() => SIGNALS_WINDOWS.map((minutes) => ({ value: minutes, label: minutes >= 60 ? `${minutes / 60} h` : `${minutes} min` })));

  protected readonly latencySeries = computed(() => [
    { label: 'p50', color: '#52c41a', values: this.store.series().map((point) => point.p50_ms) },
    { label: 'p95', color: '#faad14', values: this.store.series().map((point) => point.p95_ms) },
    { label: 'p99', color: '#f5222d', values: this.store.series().map((point) => point.p99_ms) },
  ]);

  protected readonly trafficSeries = computed(() => [
    { label: 'req/s', color: '#1677ff', values: this.store.series().map((point) => point.requests_per_second) },
    { label: '5xx %', color: '#f5222d', values: this.store.series().map((point) => point.error_rate_percent) },
  ]);

  protected readonly saturationSeries = computed(() => [
    { label: 'queue', color: '#722ed1', values: this.store.series().map((point) => point.queue_depth) },
    { label: 'db %', color: '#13c2c2', values: this.store.series().map((point) => point.db_saturation_percent) },
  ]);

  ngOnInit(): void {
    void this.store.loadAll();
    this.store.startPolling();
  }

  ngOnDestroy(): void {
    this.store.stopPolling();
  }

  protected changeWindow(minutes: number): void {
    void this.store.setWindow(minutes);
  }

  protected ms(value: number | null): string {
    return formatMs(value);
  }

  protected pct(value: number | null, digits = 1): string {
    return formatPercent(value, digits);
  }

  protected sloColor(status: OpsSloStatus): string {
    return SLO_COLORS[status] ?? 'default';
  }
}
