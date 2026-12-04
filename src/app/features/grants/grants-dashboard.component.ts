import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { I18nService } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { GrantsPillarLightsComponent } from './grants-shared.components';
import { GrantsDashboardStore } from './grants.stores';
import { budgetPercent, enumKey, errorText, lightColor, lightCounts } from './grants.util';

/**
 * Cruscotto finanza agevolata: the KPI cards (subsidised investments, accrued tax credits, available F24 ceiling, blocked compliance alerts, Swiss
 * in-kind versus cash balance), the five pillar traffic light of every subsidised asset and the contribution balance of the Swiss projects.
 */
@Component({
  selector: 'app-grants-dashboard',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CurrencyPipe,
    DecimalPipe,
    GrantsPillarLightsComponent,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzProgressModule,
    NzSpinModule,
    NzStatisticModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    RouterLink,
    TranslatePipe,
  ],
  providers: [GrantsDashboardStore],
  styleUrl: './grants.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.GRANTS_DASHBOARD' | translate"
      [subtitle]="'GRANTS.DASH.subtitle' | translate"
    ></app-page-header>

    @if (errorMessage(); as message) {
      <nz-alert
        class="feedback"
        data-test="load-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="message"
      ></nz-alert>
    }

    <div class="toolbar">
      <a nz-button nzType="primary" data-test="projects" routerLink="/grants/projects">{{
        'NAV.GRANTS_PROJECTS' | translate
      }}</a>
      <a nz-button data-test="simulator" routerLink="/grants/simulator">{{
        'NAV.GRANTS_SIMULATOR' | translate
      }}</a>
      <a nz-button data-test="inspector" routerLink="/grants/inspector">{{
        'NAV.GRANTS_INSPECTOR' | translate
      }}</a>
      <a nz-button data-test="timesheets" routerLink="/grants/timesheets">{{
        'NAV.GRANTS_TIMESHEETS' | translate
      }}</a>
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      @if (store.dashboard(); as dashboard) {
        <div class="kpi-grid">
          <nz-card data-test="kpi-investments">
            <nz-statistic
              [nzTitle]="'GRANTS.KPI.investments' | translate"
              [nzValue]="
                (dashboard.kpis.subsidized_investments | currency: 'EUR' : 'symbol' : '1.0-0') ?? ''
              "
            ></nz-statistic>
          </nz-card>
          <nz-card data-test="kpi-credits">
            <nz-statistic
              [nzTitle]="'GRANTS.KPI.accruedCredits' | translate"
              [nzValue]="
                (dashboard.kpis.accrued_tax_credits | currency: 'EUR' : 'symbol' : '1.0-0') ?? ''
              "
            ></nz-statistic>
          </nz-card>
          <nz-card data-test="kpi-f24">
            <nz-statistic
              [nzTitle]="'GRANTS.KPI.availableF24' | translate"
              [nzValue]="
                (dashboard.kpis.available_f24_ceiling | currency: 'EUR' : 'symbol' : '1.0-0') ?? ''
              "
            ></nz-statistic>
            <div class="hint">
              {{ 'GRANTS.KPI.lockedF24' | translate }}:
              {{ dashboard.kpis.locked_f24_ceiling | currency: 'EUR' : 'symbol' : '1.0-0' }}
            </div>
          </nz-card>
          <nz-card data-test="kpi-alerts">
            <nz-statistic
              [nzTitle]="'GRANTS.KPI.blockedAlerts' | translate"
              [nzValue]="dashboard.kpis.blocked_compliance_alerts"
            ></nz-statistic>
            <div class="hint">
              {{ 'GRANTS.KPI.openAnomalies' | translate }}:
              {{ dashboard.kpis.open_invoice_anomalies }} ·
              {{ 'GRANTS.KPI.unverifiedHours' | translate }}:
              {{ dashboard.kpis.unverified_timesheets }}
            </div>
          </nz-card>
          <nz-card data-test="kpi-swiss">
            <div class="hint">{{ 'GRANTS.KPI.inKind' | translate }}</div>
            <nz-progress [nzPercent]="inKindPercent()" nzSize="small"></nz-progress>
            <div class="hint">
              {{ dashboard.kpis.ch_in_kind_booked | number: '1.0-0' }} /
              {{ dashboard.kpis.ch_in_kind_budget | number: '1.0-0' }} CHF
            </div>
            <div class="hint">{{ 'GRANTS.KPI.cash' | translate }}</div>
            <nz-progress [nzPercent]="cashPercent()" nzSize="small"></nz-progress>
            <div class="hint">
              {{ dashboard.kpis.ch_cash_paid | number: '1.0-0' }} /
              {{ dashboard.kpis.ch_cash_budget | number: '1.0-0' }} CHF
            </div>
          </nz-card>
        </div>

        <h3 class="section-title">{{ 'GRANTS.DASH.pillarsTitle' | translate }}</h3>
        <div class="legend" data-test="legend">
          @for (light of lights; track light) {
            <nz-tag [nzColor]="color(light)">
              {{ lightKey(light) | translate }}: {{ counts()[light] }}
            </nz-tag>
          }
        </div>

        <nz-table
          #assetTable
          nzSize="small"
          [nzData]="dashboard.assets"
          [nzShowPagination]="false"
          [nzNoResult]="'GRANTS.DASH.noAssets' | translate"
        >
          <thead>
            <tr>
              <th>{{ 'GRANTS.COL.project' | translate }}</th>
              <th class="numeric">{{ 'GRANTS.COL.investment' | translate }}</th>
              <th class="numeric">{{ 'GRANTS.COL.credit' | translate }}</th>
              <th>{{ 'GRANTS.COL.status' | translate }}</th>
              <th>{{ 'GRANTS.DASH.pillars' | translate }}</th>
              <th>{{ 'GRANTS.COL.actions' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (asset of assetTable.data; track asset.dossier_id) {
              <tr [attr.data-test]="'asset-' + asset.dossier_id">
                <td>{{ asset.project_code }} · {{ asset.project_title }}</td>
                <td class="numeric">
                  {{ asset.investment_amount | currency: 'EUR' : 'symbol' : '1.0-0' }}
                </td>
                <td class="numeric">
                  {{ asset.tax_credit_amount | currency: 'EUR' : 'symbol' : '1.0-0' }}
                </td>
                <td>
                  <nz-tag [nzColor]="color(asset.overall)">{{
                    lightKey(asset.overall) | translate
                  }}</nz-tag>
                </td>
                <td>
                  <app-grants-pillar-lights [pillars]="asset.pillars"></app-grants-pillar-lights>
                </td>
                <td>
                  <a [routerLink]="['/grants/projects', asset.project_id, 'dossier']">{{
                    'GRANTS.ACTION.openDossier' | translate
                  }}</a>
                  ·
                  <a [routerLink]="['/grants/schedule', asset.dossier_id]">{{
                    'GRANTS.ACTION.openSchedule' | translate
                  }}</a>
                </td>
              </tr>
            }
          </tbody>
        </nz-table>

        <h3 class="section-title">{{ 'GRANTS.DASH.swissTitle' | translate }}</h3>
        <nz-table
          #swissTable
          nzSize="small"
          [nzData]="dashboard.swiss_projects"
          [nzShowPagination]="false"
          [nzNoResult]="'GRANTS.DASH.noSwiss' | translate"
        >
          <thead>
            <tr>
              <th>{{ 'GRANTS.COL.project' | translate }}</th>
              <th>{{ 'GRANTS.KPI.inKind' | translate }}</th>
              <th>{{ 'GRANTS.KPI.cash' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (project of swissTable.data; track project.project_id) {
              <tr [attr.data-test]="'swiss-' + project.project_id">
                <td>{{ project.code }} · {{ project.title }}</td>
                <td>
                  <nz-progress
                    [nzPercent]="percent(project.in_kind_booked, project.in_kind_budget)"
                    nzSize="small"
                  ></nz-progress>
                </td>
                <td>
                  <nz-progress
                    [nzPercent]="percent(project.cash_paid, project.cash_budget)"
                    nzSize="small"
                  ></nz-progress>
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
      }
    </nz-spin>
  `,
})
export class GrantsDashboardComponent implements OnInit {
  protected readonly store = inject(GrantsDashboardStore);
  private readonly i18n = inject(I18nService);

  protected readonly lights = ['green', 'amber', 'red'] as const;
  protected readonly color = lightColor;
  protected readonly percent = budgetPercent;

  protected readonly counts = computed(() => lightCounts(this.store.dashboard()?.assets ?? []));
  protected readonly inKindPercent = computed(() => {
    const kpis = this.store.dashboard()?.kpis;
    return kpis ? budgetPercent(kpis.ch_in_kind_booked, kpis.ch_in_kind_budget) : 0;
  });
  protected readonly cashPercent = computed(() => {
    const kpis = this.store.dashboard()?.kpis;
    return kpis ? budgetPercent(kpis.ch_cash_paid, kpis.ch_cash_budget) : 0;
  });
  protected readonly errorMessage = computed(() => {
    const error = this.store.error();
    return error ? errorText(error, (key, params) => this.i18n.translate(key, params)) : null;
  });

  ngOnInit(): void {
    void this.store.load();
  }

  protected lightKey(light: 'green' | 'amber' | 'red'): string {
    return enumKey('LIGHT', light);
  }
}
