import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { QmcAlert, QmcApiService, QmcOverview } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { alertRoute, qmcErrorText } from './qmc.util';

/** KPI and alert dashboard of the integrated QMS + CMMS: first pass yield, open NCR, overdue CAPA and 8D, MTBF, MTTR, availability, PM compliance, COPQ. */
@Component({
  selector: 'app-qmc-overview',
  imports: [
    FormsModule,
    RouterLink,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzEmptyModule,
    NzInputModule,
    NzSpinModule,
    NzStatisticModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  styleUrl: './qmc.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.QMC_OVERVIEW' | translate"
      [subtitle]="'QMC.UI.overview.subtitle' | translate"
    ></app-page-header>

    <div class="toolbar">
      <label class="field" for="qmc-ov-from">
        <span>{{ 'QMC.UI.common.from' | translate }}</span>
        <input
          nz-input
          id="qmc-ov-from"
          type="date"
          [ngModel]="from()"
          (ngModelChange)="from.set($event)"
        />
      </label>
      <label class="field" for="qmc-ov-to">
        <span>{{ 'QMC.UI.common.to' | translate }}</span>
        <input
          nz-input
          id="qmc-ov-to"
          type="date"
          [ngModel]="to()"
          (ngModelChange)="to.set($event)"
        />
      </label>
      <button nz-button nzType="primary" data-test="apply" (click)="load()">
        {{ 'QMC.UI.common.apply' | translate }}
      </button>
    </div>

    @if (error() !== null) {
      <nz-alert
        class="feedback"
        data-test="load-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="error() || ('QMC.UI.common.error' | translate)"
      ></nz-alert>
    }

    <div class="inline-row section-title" data-test="quick-actions">
      <a nz-button nzType="primary" routerLink="/qmc/inspections" [queryParams]="{ new: 1 }">{{
        'QMC.UI.overview.newInspection' | translate
      }}</a>
      <a nz-button routerLink="/qmc/ncrs" [queryParams]="{ new: 1 }">{{
        'QMC.UI.overview.reportNcr' | translate
      }}</a>
      <a nz-button routerLink="/qmc/work-orders" [queryParams]="{ new: 'breakdown' }">{{
        'QMC.UI.overview.reportBreakdown' | translate
      }}</a>
      <a nz-button routerLink="/qmc/eight-d">{{ 'QMC.UI.overview.open8d' | translate }}</a>
      <a nz-button routerLink="/qmc/instruments">{{
        'QMC.UI.overview.checkInstruments' | translate
      }}</a>
    </div>

    <nz-spin [nzSpinning]="loading()">
      <div class="kpi-grid" data-test="kpis">
        <nz-card data-test="kpi-fpy">
          <nz-statistic
            [nzTitle]="'QMC.UI.kpi.fpy' | translate"
            [nzValue]="number(overview()?.qms.fpy_pct)"
            [nzSuffix]="'%'"
          ></nz-statistic>
        </nz-card>
        <nz-card data-test="kpi-open-ncr" [class.kpi-alert]="openNcr() > 0">
          <nz-statistic
            [nzTitle]="'QMC.UI.kpi.openNcr' | translate"
            [nzValue]="openNcr()"
          ></nz-statistic>
          <span class="hint">{{ ncrBreakdown() }}</span>
        </nz-card>
        <nz-card
          data-test="kpi-overdue"
          [class.kpi-alert]="(overview()?.qms.overdue_capa_8d ?? 0) > 0"
        >
          <nz-statistic
            [nzTitle]="'QMC.UI.kpi.overdueCapa' | translate"
            [nzValue]="overview()?.qms.overdue_capa_8d ?? 0"
          ></nz-statistic>
        </nz-card>
        <nz-card data-test="kpi-copq">
          <nz-statistic
            [nzTitle]="'QMC.UI.kpi.copq' | translate"
            [nzValue]="number(overview()?.qms.copq.total)"
          ></nz-statistic>
        </nz-card>
        <nz-card data-test="kpi-mtbf">
          <nz-statistic
            [nzTitle]="'QMC.UI.kpi.mtbf' | translate"
            [nzValue]="number(overview()?.cmms.mtbf_hours)"
            [nzSuffix]="'QMC.UI.unit.hours' | translate"
          ></nz-statistic>
        </nz-card>
        <nz-card data-test="kpi-mttr">
          <nz-statistic
            [nzTitle]="'QMC.UI.kpi.mttr' | translate"
            [nzValue]="number(overview()?.cmms.mttr_hours)"
            [nzSuffix]="'QMC.UI.unit.hours' | translate"
          ></nz-statistic>
        </nz-card>
        <nz-card data-test="kpi-availability">
          <nz-statistic
            [nzTitle]="'QMC.UI.kpi.availability' | translate"
            [nzValue]="number(overview()?.cmms.availability_pct)"
            [nzSuffix]="'%'"
          ></nz-statistic>
        </nz-card>
        <nz-card data-test="kpi-pm">
          <nz-statistic
            [nzTitle]="'QMC.UI.kpi.pmCompliance' | translate"
            [nzValue]="number(overview()?.cmms.pm_compliance_pct)"
            [nzSuffix]="'%'"
          ></nz-statistic>
        </nz-card>
      </div>
    </nz-spin>

    <h2 class="section-title">{{ 'QMC.UI.overview.alerts' | translate }}</h2>
    <nz-card>
      <nz-table
        #table
        [nzData]="alerts()"
        [nzLoading]="loading()"
        nzSize="small"
        [nzShowPagination]="false"
        data-test="alerts"
      >
        <thead>
          <tr>
            <th>{{ 'QMC.UI.overview.alertType' | translate }}</th>
            <th>{{ 'QMC.UI.overview.alertReference' | translate }}</th>
            <th>{{ 'QMC.UI.overview.alertSeverity' | translate }}</th>
            <th>{{ 'QMC.UI.common.dueDate' | translate }}</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          @for (alert of table.data; track alert.type + alert.reference_id) {
            <tr>
              <td>{{ alert.label_key | translate }}</td>
              <td>{{ alert.reference_label ?? '-' }}</td>
              <td>
                <nz-tag [nzColor]="alert.severity === 'critical' ? 'red' : 'orange'">{{
                  'QMC.UI.alertSeverity.' + alert.severity | translate
                }}</nz-tag>
              </td>
              <td>{{ alert.due_date ?? '-' }}</td>
              <td>
                <a nz-button nzType="link" [routerLink]="route(alert)">{{
                  'QMC.UI.common.open' | translate
                }}</a>
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
      @if (!loading() && alerts().length === 0 && error() === null) {
        <nz-empty
          data-test="no-alerts"
          [nzNotFoundContent]="'QMC.UI.overview.noAlerts' | translate"
        ></nz-empty>
      }
    </nz-card>
  `,
})
export class QmcOverviewComponent implements OnInit {
  private readonly api = inject(QmcApiService);

  readonly overview = signal<QmcOverview | null>(null);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly from = signal('');
  readonly to = signal('');

  readonly alerts = computed<QmcAlert[]>(() => this.overview()?.alerts ?? []);

  /** Open NCRs of every severity. */
  readonly openNcr = computed(() => {
    const bySeverity = this.overview()?.qms.open_ncr_by_severity;
    return bySeverity ? bySeverity.minor + bySeverity.major + bySeverity.critical : 0;
  });

  readonly ncrBreakdown = computed(() => {
    const bySeverity = this.overview()?.qms.open_ncr_by_severity;
    return bySeverity ? `${bySeverity.critical} / ${bySeverity.major} / ${bySeverity.minor}` : '';
  });

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.api.getOverview(this.from() || null, this.to() || null).subscribe({
      next: (overview) => {
        this.overview.set(overview);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.error.set(qmcErrorText(error) ?? '');
      },
    });
  }

  /** The value of a statistic: a dash while the KPI has no data. */
  number(value: number | null | undefined): string | number {
    return value === null || value === undefined ? '-' : Math.round(value * 100) / 100;
  }

  route(alert: QmcAlert): string {
    return alertRoute(alert);
  }
}
