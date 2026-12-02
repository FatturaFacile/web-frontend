import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { PageHeaderComponent } from '@shared/ui/page-header/page-header.component';
import { TranslatePipe } from '@shared/pipes/translate.pipe';
import { SiemComplianceDrawerComponent } from './siem-compliance-drawer.component';
import { SiemStore } from './siem.store';

/**
 * "Security, active sessions and technical logs" console (Mod 113): the KPI cards of the last 24 hours, the tabs (access log and map, sessions,
 * technical logs) and the compliance drawer. Every text comes from the translations served by the API.
 */
@Component({
  selector: 'app-siem-shell',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    NzAlertModule,
    NzButtonModule,
    NzSpinModule,
    NzStatisticModule,
    PageHeaderComponent,
    RouterLink,
    RouterLinkActive,
    RouterOutlet,
    SiemComplianceDrawerComponent,
    TranslatePipe,
  ],
  styleUrl: './siem.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.SIEM' | translate"
      [subtitle]="'SIEM.SUBTITLE' | translate"
    />

    <div class="admin-bar">
      <button
        nz-button
        type="button"
        data-test="reload"
        [nzLoading]="store.dashboardLoading()"
        (click)="reload()"
      >
        {{ 'SIEM.ACTION.RELOAD' | translate }}
      </button>
      <button
        nz-button
        nzType="primary"
        type="button"
        data-test="open-compliance"
        (click)="complianceOpen.set(true)"
      >
        {{ 'SIEM.ACTION.COMPLIANCE' | translate }}
      </button>
    </div>

    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        nzType="error"
        nzShowIcon
        nzCloseable
        [nzMessage]="error | translate"
        data-test="error"
        (nzOnClose)="store.clearFeedback()"
      ></nz-alert>
    }

    <nz-spin [nzSpinning]="store.dashboardLoading() && store.kpis() === null">
      @if (store.kpis(); as kpis) {
        <div class="kpi-grid" data-test="kpis">
          <div class="kpi" data-test="kpi-sessions">
            <nz-statistic
              [nzTitle]="'SIEM.KPI.ACTIVE_SESSIONS' | translate"
              [nzValue]="kpis.active_sessions"
            ></nz-statistic>
          </div>
          <div class="kpi" data-test="kpi-failed-logins">
            <nz-statistic
              [nzTitle]="'SIEM.KPI.FAILED_LOGINS' | translate"
              [nzValue]="kpis.failed_logins_24h"
            ></nz-statistic>
          </div>
          <div class="kpi" [class.kpi-alert]="kpis.security_alerts_24h > 0" data-test="kpi-alerts">
            <nz-statistic
              [nzTitle]="'SIEM.KPI.SECURITY_ALERTS' | translate"
              [nzValue]="kpis.security_alerts_24h"
            ></nz-statistic>
            <span class="kpi-hint">
              {{
                'SIEM.KPI.ALERTS_DETAIL'
                  | translate
                    : { bruteForce: kpis.brute_force_24h, travel: kpis.impossible_travel_24h }
              }}
            </span>
          </div>
          <div class="kpi" data-test="kpi-http">
            <nz-statistic
              [nzTitle]="'SIEM.KPI.HTTP_ERRORS' | translate"
              [nzValue]="kpis.http_4xx_24h + '/' + kpis.http_5xx_24h"
            ></nz-statistic>
            <span class="kpi-hint">{{
              'SIEM.KPI.ERRORS_PER_HOUR' | translate: { rate: kpis.errors_per_hour }
            }}</span>
          </div>
          <div class="kpi" data-test="kpi-dlq">
            <nz-statistic
              [nzTitle]="'SIEM.KPI.DEAD_LETTER' | translate"
              [nzValue]="kpis.dead_letter_jobs_24h"
            ></nz-statistic>
          </div>
        </div>
      }
    </nz-spin>

    <nav class="siem-tabs" [attr.aria-label]="'SIEM.SUBTITLE' | translate">
      <a nz-button routerLink="access" routerLinkActive="ant-btn-primary" data-test="tab-access">{{
        'SIEM.TAB.ACCESS' | translate
      }}</a>
      <a
        nz-button
        routerLink="sessions"
        routerLinkActive="ant-btn-primary"
        data-test="tab-sessions"
        >{{ 'SIEM.TAB.SESSIONS' | translate }}</a
      >
      <a
        nz-button
        routerLink="technical"
        routerLinkActive="ant-btn-primary"
        data-test="tab-technical"
        >{{ 'SIEM.TAB.TECHNICAL' | translate }}</a
      >
    </nav>

    <router-outlet />

    <app-siem-compliance-drawer [open]="complianceOpen()" (closed)="complianceOpen.set(false)" />
  `,
})
export class SiemShellComponent implements OnInit {
  protected readonly store = inject(SiemStore);
  protected readonly complianceOpen = signal(false);

  ngOnInit(): void {
    void this.store.loadDashboard();
  }

  protected reload(): void {
    void this.store.loadDashboard();
  }
}
