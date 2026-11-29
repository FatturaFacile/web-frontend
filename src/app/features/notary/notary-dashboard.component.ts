import { CurrencyPipe, DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NtRiskLevel } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { NotaryDashboardStore } from './notary.stores';
import { deadlineColor, riskColor, toNumber } from './notary.util';

/**
 * Notary desk (Scrivania del Notaio): the KPIs of the practice (active dossiers, repertory of the month, balance of the dedicated account, MUI filings
 * to complete, price deposits still held), the next stipulations and the compliance alerts (AML checks missing, MUI deadlines).
 */
@Component({
  selector: 'app-notary-dashboard',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CurrencyPipe,
    DatePipe,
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
  providers: [NotaryDashboardStore],
  styleUrl: './notary.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.NOTARY_DASHBOARD' | translate"
      [subtitle]="'NOTARY.UI.dashboard.subtitle' | translate"
    ></app-page-header>

    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        data-test="load-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="error.message ?? ('NOTARY.UI.error.unknown' | translate)"
      ></nz-alert>
    }

    <div class="toolbar">
      <a nz-button nzType="primary" routerLink="/notary/dossiers">{{
        'NOTARY.UI.dashboard.newDossier' | translate
      }}</a>
      <a nz-button routerLink="/notary/simulator">{{ 'NAV.NOTARY_SIMULATOR' | translate }}</a>
      <a nz-button routerLink="/notary/repertory">{{ 'NAV.NOTARY_REPERTORY' | translate }}</a>
      <a nz-button routerLink="/notary/ledger">{{ 'NAV.NOTARY_LEDGER' | translate }}</a>
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      @if (store.dashboard(); as dashboard) {
        <div class="kpi-grid">
          <nz-card data-test="kpi-active">
            <nz-statistic
              [nzTitle]="'NOTARY.UI.kpi.activeDossiers' | translate"
              [nzValue]="dashboard.kpis.active_dossiers"
            ></nz-statistic>
          </nz-card>
          <nz-card data-test="kpi-repertory">
            <nz-statistic
              [nzTitle]="'NOTARY.UI.kpi.monthlyRepertory' | translate"
              [nzValue]="dashboard.kpis.monthly_repertory_count"
            ></nz-statistic>
          </nz-card>
          <nz-card data-test="kpi-balance">
            <nz-statistic
              [nzTitle]="'NOTARY.UI.kpi.dedicatedBalance' | translate"
              [nzValue]="(balance(dashboard.kpis.dedicated_account_balance) | currency: 'EUR') ?? ''"
            ></nz-statistic>
          </nz-card>
          <nz-card data-test="kpi-mui">
            <nz-statistic
              [nzTitle]="'NOTARY.UI.kpi.pendingMui' | translate"
              [nzValue]="dashboard.kpis.pending_mui_filings"
            ></nz-statistic>
          </nz-card>
          <nz-card data-test="kpi-escrow">
            <nz-statistic
              [nzTitle]="'NOTARY.UI.kpi.unreleasedEscrows' | translate"
              [nzValue]="dashboard.kpis.unreleased_escrows"
            ></nz-statistic>
          </nz-card>
        </div>

        <div class="two-columns">
          <nz-card [nzTitle]="'NOTARY.UI.dashboard.upcoming' | translate">
            <nz-table
              nzSize="small"
              [nzData]="dashboard.upcoming_stipulations"
              [nzShowPagination]="false"
              [nzNoResult]="'NOTARY.UI.empty.upcoming' | translate"
            >
              <thead>
                <tr>
                  <th>{{ 'NOTARY.UI.column.dossier' | translate }}</th>
                  <th>{{ 'NOTARY.UI.column.category' | translate }}</th>
                  <th>{{ 'NOTARY.UI.column.stipulation' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                @for (item of dashboard.upcoming_stipulations; track item.dossier_id) {
                  <tr data-test="upcoming-row">
                    <td>
                      <a [routerLink]="['/notary/dossiers', item.dossier_id]">{{
                        item.dossier_code
                      }}</a>
                    </td>
                    <td>{{ 'NOTARY.V.' + item.category | translate }}</td>
                    <td>{{ item.stipulation_at | date: 'short' }}</td>
                  </tr>
                }
              </tbody>
            </nz-table>
          </nz-card>

          <nz-card [nzTitle]="'NOTARY.UI.dashboard.muiDeadlines' | translate">
            <nz-table
              nzSize="small"
              [nzData]="dashboard.alerts.mui"
              [nzShowPagination]="false"
              [nzNoResult]="'NOTARY.UI.empty.muiAlerts' | translate"
            >
              <thead>
                <tr>
                  <th>{{ 'NOTARY.UI.column.dossier' | translate }}</th>
                  <th>{{ 'NOTARY.UI.column.dueDate' | translate }}</th>
                  <th>{{ 'NOTARY.UI.column.daysLeft' | translate }}</th>
                  <th>{{ 'NOTARY.UI.column.status' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                @for (item of dashboard.alerts.mui; track item.dossier_id) {
                  <tr data-test="mui-alert-row">
                    <td>
                      <a [routerLink]="['/notary/dossiers', item.dossier_id]">{{
                        item.dossier_code
                      }}</a>
                    </td>
                    <td>{{ item.due_date }}</td>
                    <td>
                      <nz-tag [nzColor]="deadline(item.days_left)">{{ item.days_left }}</nz-tag>
                    </td>
                    <td>{{ 'NOTARY.V.' + item.status | translate }}</td>
                  </tr>
                }
              </tbody>
            </nz-table>
          </nz-card>
        </div>

        <nz-card [nzTitle]="'NOTARY.UI.dashboard.amlAlerts' | translate">
          @if (dashboard.alerts.aml.length > 0) {
            <nz-alert
              data-test="aml-banner"
              nzType="warning"
              nzShowIcon
              [nzMessage]="
                'NOTARY.UI.dashboard.amlMissing' | translate: { count: dashboard.alerts.aml.length }
              "
            ></nz-alert>
          }
          <nz-table
            nzSize="small"
            [nzData]="dashboard.alerts.aml"
            [nzShowPagination]="false"
            [nzNoResult]="'NOTARY.UI.empty.amlAlerts' | translate"
          >
            <thead>
              <tr>
                <th>{{ 'NOTARY.UI.column.dossier' | translate }}</th>
                <th>{{ 'NOTARY.UI.column.dueDiligence' | translate }}</th>
                <th>{{ 'NOTARY.UI.column.risk' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (item of dashboard.alerts.aml; track item.dossier_id) {
                <tr data-test="aml-alert-row">
                  <td>
                    <a [routerLink]="['/notary/dossiers', item.dossier_id]">{{
                      item.dossier_code
                    }}</a>
                  </td>
                  <td>{{ 'NOTARY.V.' + item.aml_status | translate }}</td>
                  <td>
                    <nz-tag [nzColor]="risk(item.aml_risk_level)">{{
                      'NOTARY.V.' + item.aml_risk_level | translate
                    }}</nz-tag>
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
        </nz-card>
      }
    </nz-spin>
  `,
})
export class NotaryDashboardComponent implements OnInit {
  protected readonly store = inject(NotaryDashboardStore);

  ngOnInit(): Promise<void> {
    return this.store.load();
  }

  protected balance(value: string): number {
    return toNumber(value);
  }

  protected deadline(daysLeft: number): string {
    return deadlineColor(daysLeft);
  }

  protected risk(level: NtRiskLevel): string {
    return riskColor(level);
  }
}
