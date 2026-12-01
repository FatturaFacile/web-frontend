import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule } from 'ng-zorro-antd/table';
import { AppMoneyPipe, PageHeaderComponent, TranslatePipe } from '@shared';
import { MspHoursBarComponent } from './components/msp-hours-bar.component';
import { MspNoticeComponent } from './components/msp-notice.component';
import { MspTagComponent } from './components/msp-tag.component';
import { MspTrendChartComponent } from './components/msp-trend-chart.component';
import { MspDashboardStore } from './msp.stores';
import { feedbackOf, MspFeedback, warrantyColor, warrantyIcon } from './msp.util';

/** Executive dashboard of the MSP: recurring revenue, churn, SLA compliance, hours burn rate, leakage and the pending work. */
@Component({
  selector: 'app-msp-dashboard',
  imports: [
    AppMoneyPipe,
    DatePipe,
    DecimalPipe,
    MspHoursBarComponent,
    MspNoticeComponent,
    MspTagComponent,
    MspTrendChartComponent,
    NzButtonModule,
    NzCardModule,
    NzEmptyModule,
    NzSpinModule,
    NzStatisticModule,
    NzTableModule,
    PageHeaderComponent,
    RouterLink,
    TranslatePipe,
  ],
  providers: [MspDashboardStore],
  styleUrl: './msp.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.MSP_DASHBOARD' | translate"
      [subtitle]="'MSP.UI.dashboard.subtitle' | translate"
    ></app-page-header>

    <app-msp-notice [error]="store.error()" [feedback]="feedback()"></app-msp-notice>

    <div class="toolbar">
      <button
        nz-button
        nzType="primary"
        data-test="take-snapshot"
        [nzLoading]="store.snapshotting()"
        (click)="snapshot()"
      >
        <i class="fa-solid fa-camera" aria-hidden="true"></i>
        {{ 'MSP.UI.dashboard.takeSnapshot' | translate }}
      </button>
      <span class="spacer"></span>
      <a nz-button routerLink="/msp/contracts">{{ 'NAV.MSP_CONTRACTS' | translate }}</a>
      <a nz-button routerLink="/msp/sla">{{ 'NAV.MSP_SLA' | translate }}</a>
      <a nz-button routerLink="/msp/cloud">{{ 'NAV.MSP_CLOUD' | translate }}</a>
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      @if (store.dashboard(); as dashboard) {
        <div class="kpi-grid">
          <nz-card data-test="kpi-mrr">
            <nz-statistic
              [nzTitle]="'MSP.UI.kpi.mrr' | translate"
              [nzValue]="dashboard.kpis.mrr | appMoney: dashboard.currency"
            ></nz-statistic>
          </nz-card>
          <nz-card data-test="kpi-arr">
            <nz-statistic
              [nzTitle]="'MSP.UI.kpi.arr' | translate"
              [nzValue]="dashboard.kpis.arr | appMoney: dashboard.currency"
            ></nz-statistic>
          </nz-card>
          <nz-card data-test="kpi-logo-churn">
            <nz-statistic
              [nzTitle]="'MSP.UI.kpi.logoChurn' | translate"
              [nzValue]="(dashboard.kpis.logo_churn_percent | number: '1.0-1') + '%'"
            ></nz-statistic>
          </nz-card>
          <nz-card data-test="kpi-net-churn">
            <nz-statistic
              [nzTitle]="'MSP.UI.kpi.netRevenueChurn' | translate"
              [nzValue]="(dashboard.kpis.net_revenue_churn_percent | number: '1.0-1') + '%'"
            ></nz-statistic>
          </nz-card>
          <nz-card data-test="kpi-sla" [class.kpi-warn]="dashboard.kpis.open_sla_breaches > 0">
            <nz-statistic
              [nzTitle]="'MSP.UI.kpi.slaCompliance' | translate"
              [nzValue]="(dashboard.kpis.sla_compliance_percent | number: '1.0-1') + '%'"
            ></nz-statistic>
          </nz-card>
          <nz-card data-test="kpi-burn">
            <nz-statistic
              [nzTitle]="'MSP.UI.kpi.burnRate' | translate"
              [nzValue]="(dashboard.kpis.burn_rate_hours_30d | number: '1.0-1') + ' h'"
            ></nz-statistic>
          </nz-card>
          <nz-card data-test="kpi-leakage" [class.kpi-alert]="dashboard.kpis.unbilled_leakage > 0">
            <nz-statistic
              [nzTitle]="'MSP.UI.kpi.unbilledLeakage' | translate"
              [nzValue]="dashboard.kpis.unbilled_leakage | appMoney: dashboard.currency"
            ></nz-statistic>
            @if (dashboard.kpis.unbilled_leakage > 0) {
              <a routerLink="/msp/reconciliation">{{ 'MSP.UI.kpi.reviewLeakage' | translate }}</a>
            }
          </nz-card>
          <nz-card
            data-test="kpi-low-balance"
            [class.kpi-warn]="dashboard.kpis.low_balance_contracts > 0"
          >
            <nz-statistic
              [nzTitle]="'MSP.UI.kpi.lowBalance' | translate"
              [nzValue]="dashboard.kpis.low_balance_contracts"
            ></nz-statistic>
          </nz-card>
        </div>

        <nz-card [nzTitle]="'MSP.UI.dashboard.trendTitle' | translate">
          @if (dashboard.trend.length > 0) {
            <app-msp-trend-chart
              [trend]="dashboard.trend"
              [label]="'MSP.UI.dashboard.trendLabel' | translate"
              [mrrLabel]="'MSP.UI.kpi.mrr' | translate"
              [arrLabel]="'MSP.UI.kpi.arr' | translate"
            ></app-msp-trend-chart>
          } @else {
            <nz-empty
              data-test="trend-empty"
              [nzNotFoundContent]="'MSP.UI.dashboard.trendEmpty' | translate"
            ></nz-empty>
          }
        </nz-card>

        <div class="two-column section-title">
          <nz-card [nzTitle]="'MSP.UI.dashboard.balancesTitle' | translate">
            @for (contract of dashboard.hours_balances; track contract.id) {
              <div class="balance-row" data-test="balance-row">
                <div class="balance-head">
                  <a [routerLink]="['/msp/contracts', contract.id]">{{ contract.name }}</a>
                  <span class="hint">{{ contract.customer_name }}</span>
                </div>
                <app-msp-hours-bar [contract]="contract"></app-msp-hours-bar>
              </div>
            } @empty {
              <nz-empty
                [nzNotFoundContent]="'MSP.UI.dashboard.balancesEmpty' | translate"
              ></nz-empty>
            }
          </nz-card>

          <nz-card [nzTitle]="'MSP.UI.dashboard.warrantiesTitle' | translate">
            @if (dashboard.expiring_assets.length > 0) {
              <nz-table
                #warranties
                nzSize="small"
                [nzData]="dashboard.expiring_assets"
                [nzShowPagination]="false"
              >
                <thead>
                  <tr>
                    <th>{{ 'MSP.UI.column.asset' | translate }}</th>
                    <th>{{ 'MSP.UI.column.customer' | translate }}</th>
                    <th>{{ 'MSP.UI.column.warrantyExpires' | translate }}</th>
                    <th>{{ 'MSP.UI.column.coverage' | translate }}</th>
                  </tr>
                </thead>
                <tbody>
                  @for (asset of warranties.data; track asset.id) {
                    <tr data-test="expiring-asset-row">
                      <td>
                        <a
                          [routerLink]="['/msp/assets']"
                          [queryParams]="{ search: asset.asset_tag }"
                          >{{ asset.name }}</a
                        >
                      </td>
                      <td>{{ asset.customer_name }}</td>
                      <td>{{ asset.warranty_expires_on | date: 'mediumDate' }}</td>
                      <td>
                        <app-msp-tag
                          enumName="warranty_state"
                          [value]="asset.warranty_state"
                          [color]="warrantyColor(asset.warranty_state)"
                          [icon]="warrantyIcon(asset.warranty_state)"
                        ></app-msp-tag>
                      </td>
                    </tr>
                  }
                </tbody>
              </nz-table>
            } @else {
              <nz-empty
                [nzNotFoundContent]="'MSP.UI.dashboard.warrantiesEmpty' | translate"
              ></nz-empty>
            }
          </nz-card>
        </div>
      }
    </nz-spin>
  `,
})
export class MspDashboardComponent implements OnInit {
  protected readonly store = inject(MspDashboardStore);
  protected readonly feedback = signal<MspFeedback | null>(null);
  protected readonly warrantyColor = warrantyColor;
  protected readonly warrantyIcon = warrantyIcon;

  ngOnInit(): void {
    void this.store.load();
  }

  protected async snapshot(): Promise<void> {
    const outcome = await this.store.takeSnapshot();
    this.feedback.set(feedbackOf(outcome, 'MSP.UI.dashboard.snapshotTaken'));
  }
}
