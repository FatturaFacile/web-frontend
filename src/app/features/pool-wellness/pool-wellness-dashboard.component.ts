import { DatePipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule } from 'ng-zorro-antd/table';
import { PwComplianceStatus, PwVisitStatus } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { PoolCampaignDrawerComponent } from './pool-campaign-drawer.component';
import { PoolTagComponent } from './pool-status-tag.component';
import { PoolWellnessDashboardStore, PoolWellnessLookupStore } from './pool-wellness.stores';
import { complianceColor, complianceIcon, visitStatusColor } from './pool-wellness.util';

/**
 * Control tower of the pool service company: the contracts, the openings and winterizations still to schedule, the installations
 * whose last water test is not compliant, the seasonal campaign planner and the zone-grouped board of the week.
 */
@Component({
  selector: 'app-pool-wellness-dashboard',
  imports: [
    DatePipe,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzProgressModule,
    NzSpinModule,
    NzStatisticModule,
    NzTableModule,
    PageHeaderComponent,
    PoolCampaignDrawerComponent,
    PoolTagComponent,
    RouterLink,
    TranslatePipe,
  ],
  providers: [PoolWellnessDashboardStore],
  styleUrl: './pool-wellness.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.POOL_WELLNESS_DASHBOARD' | translate"
      [subtitle]="'POOL.UI.dashboard.subtitle' | translate"
    ></app-page-header>

    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        data-test="load-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="error.message ?? ('POOL.UI.error.unknown' | translate)"
      ></nz-alert>
    }

    <div class="toolbar">
      <button nz-button nzType="primary" data-test="plan-campaign" (click)="openCampaign()">
        {{ 'POOL.UI.dashboard.planCampaign' | translate }}
      </button>
      <span class="spacer"></span>
      <a nz-button routerLink="/pool-wellness/installations">{{
        'NAV.POOL_WELLNESS_INSTALLATIONS' | translate
      }}</a>
      <a nz-button routerLink="/pool-wellness/calculator">{{
        'NAV.POOL_WELLNESS_CALCULATOR' | translate
      }}</a>
      <a nz-button routerLink="/pool-wellness/visits">{{
        'NAV.POOL_WELLNESS_VISITS' | translate
      }}</a>
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      @if (store.dashboard(); as dashboard) {
        @if (dashboard.non_compliant_count > 0) {
          <nz-alert
            class="feedback"
            data-test="non-compliant-banner"
            nzType="error"
            nzShowIcon
            [nzMessage]="
              'POOL.UI.dashboard.nonCompliantBanner'
                | translate: { count: dashboard.non_compliant_count }
            "
          ></nz-alert>
        }

        <div class="kpi-grid">
          <nz-card data-test="kpi-contracts">
            <nz-statistic
              [nzTitle]="'POOL.UI.dashboard.kpiContracts' | translate"
              [nzValue]="dashboard.active_contracts"
            ></nz-statistic>
          </nz-card>
          <nz-card data-test="kpi-openings">
            <nz-statistic
              [nzTitle]="'POOL.UI.dashboard.kpiOpenings' | translate"
              [nzValue]="dashboard.pending_openings"
            ></nz-statistic>
          </nz-card>
          <nz-card data-test="kpi-winterizations">
            <nz-statistic
              [nzTitle]="'POOL.UI.dashboard.kpiWinterizations' | translate"
              [nzValue]="dashboard.pending_winterizations"
            ></nz-statistic>
          </nz-card>
          <nz-card
            data-test="kpi-non-compliant"
            [class.kpi-alert]="dashboard.non_compliant_count > 0"
          >
            <nz-statistic
              [nzTitle]="'POOL.UI.dashboard.kpiNonCompliant' | translate"
              [nzValue]="dashboard.non_compliant_count"
            ></nz-statistic>
            @if (dashboard.non_compliant_count > 0) {
              <span class="status-tag error">
                <i class="fa-solid fa-circle-xmark" aria-hidden="true"></i>
                {{ 'POOL.V.NON_COMPLIANT_CRITICAL' | translate }}
              </span>
            }
          </nz-card>
          <nz-card data-test="kpi-installations">
            <nz-statistic
              [nzTitle]="'POOL.UI.dashboard.kpiInstallations' | translate"
              [nzValue]="dashboard.installations_total"
            ></nz-statistic>
          </nz-card>
        </div>

        @if (dashboard.non_compliant_installations.length > 0) {
          <h3 class="section-title">{{ 'POOL.UI.dashboard.nonCompliantTitle' | translate }}</h3>
          <nz-table
            #alerts
            nzSize="small"
            [nzData]="dashboard.non_compliant_installations"
            [nzShowPagination]="false"
          >
            <thead>
              <tr>
                <th>{{ 'POOL.UI.column.installation' | translate }}</th>
                <th>{{ 'POOL.UI.column.status' | translate }}</th>
                <th>{{ 'POOL.UI.column.loggedAt' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (item of alerts.data; track item.installation_id) {
                <tr data-test="non-compliant-row">
                  <td>
                    <a [routerLink]="['/pool-wellness/installations', item.installation_id]">{{
                      item.installation_name
                    }}</a>
                  </td>
                  <td>
                    <app-pool-tag
                      [value]="item.compliance_status"
                      [color]="statusColor(item.compliance_status)"
                      [icon]="statusIcon(item.compliance_status)"
                    ></app-pool-tag>
                  </td>
                  <td>{{ item.logged_at | date: 'short' }}</td>
                </tr>
              }
            </tbody>
          </nz-table>
        }
      }
    </nz-spin>

    <h3 class="section-title">{{ 'POOL.UI.dashboard.routeTitle' | translate }}</h3>
    <div class="week-nav">
      <button nz-button data-test="week-previous" (click)="store.shiftWeek(-1)">
        <i class="fa-solid fa-chevron-left" aria-hidden="true"></i>
        {{ 'POOL.UI.dashboard.previousWeek' | translate }}
      </button>
      <button nz-button data-test="week-current" (click)="store.loadRoute(currentWeek)">
        {{ 'POOL.UI.dashboard.thisWeek' | translate }}
      </button>
      <button nz-button data-test="week-next" (click)="store.shiftWeek(1)">
        {{ 'POOL.UI.dashboard.nextWeek' | translate }}
        <i class="fa-solid fa-chevron-right" aria-hidden="true"></i>
      </button>
      @if (store.route(); as route) {
        <strong data-test="week-range">{{
          'POOL.UI.dashboard.weekRange'
            | translate
              : {
                  from: (route.week_start | date: 'mediumDate') ?? '',
                  to: (route.week_end | date: 'mediumDate') ?? '',
                }
        }}</strong>
      }
    </div>

    <nz-spin [nzSpinning]="store.routeLoading()">
      @if (store.route(); as route) {
        <div class="feedback" data-test="route-progress">
          <nz-progress
            [nzPercent]="route.totals.progress_percent"
            [nzStrokeLinecap]="'round'"
          ></nz-progress>
          <span>{{
            'POOL.UI.dashboard.routeProgress'
              | translate: { completed: route.totals.completed, planned: route.totals.planned }
          }}</span>
        </div>

        @if (route.zones.length === 0) {
          <p class="hint" data-test="route-empty">{{ 'POOL.UI.empty.route' | translate }}</p>
        }
        <div class="zone-board">
          @for (zone of route.zones; track zone.zone) {
            <section class="zone-column" data-test="zone-column" [attr.aria-label]="zone.zone">
              <div class="zone-head">
                <h4>{{ zone.zone }}</h4>
                <span>{{
                  'POOL.UI.dashboard.zoneProgress'
                    | translate: { completed: zone.completed, planned: zone.planned }
                }}</span>
              </div>
              @for (visit of zone.visits; track visit.id) {
                <article
                  class="visit-card"
                  data-test="route-visit"
                  [class]="'status-' + visit.status"
                >
                  <div class="zone-head">
                    <strong>{{ visit.number }}</strong>
                    <app-pool-tag
                      [value]="visit.status"
                      [color]="visitColor(visit.status)"
                    ></app-pool-tag>
                  </div>
                  <a [routerLink]="['/pool-wellness/installations', visit.installation_id]">{{
                    visit.installation_name
                  }}</a>
                  <span class="hint"
                    >{{ visit.postal_code ?? '' }} {{ visit.municipality ?? '' }} ·
                    {{ visit.scheduled_date | date: 'EEE d MMM' }}</span
                  >
                  <span class="hint"
                    >{{ 'POOL.V.' + visit.visit_type | translate }}
                    @if (visit.technician_name) {
                      · {{ visit.technician_name }}
                    }
                  </span>
                </article>
              }
            </section>
          }
        </div>
      }
    </nz-spin>

    <app-pool-campaign-drawer
      [open]="campaignOpen()"
      (closed)="campaignOpen.set(false)"
    ></app-pool-campaign-drawer>
  `,
})
export class PoolWellnessDashboardComponent implements OnInit {
  protected readonly store = inject(PoolWellnessDashboardStore);
  private readonly lookup = inject(PoolWellnessLookupStore);

  protected readonly campaignOpen = signal(false);
  protected readonly currentWeek = this.store.weekStart();

  async ngOnInit(): Promise<void> {
    await Promise.all([this.store.load(), this.lookup.load()]);
  }

  protected openCampaign(): void {
    this.store.clearCampaign();
    this.campaignOpen.set(true);
  }

  protected statusColor(status: PwComplianceStatus): string {
    return complianceColor(status);
  }

  protected statusIcon(status: PwComplianceStatus): string {
    return complianceIcon(status);
  }

  protected visitColor(status: PwVisitStatus): string {
    return visitStatusColor(status);
  }
}
