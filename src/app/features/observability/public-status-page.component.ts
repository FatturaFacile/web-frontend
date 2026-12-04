import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, OnDestroy, OnInit } from '@angular/core';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NzTimelineModule } from 'ng-zorro-antd/timeline';
import { TranslatePipe } from '@shared/pipes/translate.pipe';
import { OpsComponentStatus } from '../../core/models/observability-ops.model';
import { formatPercent, statusColor, statusKey } from './observability.util';
import { StatusPageStore } from './status-page.store';

/** Colour of one day of the uptime history: grey without data, green from 99.9 %, gold from 99 %, red below. */
export function uptimeBarColor(availability: number | null): string {
  if (availability === null) {
    return '#d9d9d9';
  }
  if (availability >= 99.9) {
    return '#52c41a';
  }
  return availability >= 99 ? '#faad14' : '#f5222d';
}

/** Public status page (no login, no application shell): live component health, 90-day uptime, SLO standing, incidents and maintenance. */
@Component({
  selector: 'app-observability-public-status-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, NzAlertModule, NzCardModule, NzEmptyModule, NzSpinModule, NzTagModule, NzTimelineModule, TranslatePipe],
  providers: [StatusPageStore],
  styleUrl: './observability.scss',
  template: `
    <main class="public-status">
      <h1>{{ 'OBSERVABILITY.OPS.STATUS_PAGE.TITLE' | translate }}</h1>

      <nz-spin [nzSpinning]="store.loading()">
        @if (store.loaded()) {
          <nz-alert
            data-test="overall"
            [nzType]="alertType(store.overall())"
            nzShowIcon
            [nzMessage]="'OBSERVABILITY.OPS.STATUS_PAGE.OVERALL.' + store.overall().toUpperCase() | translate"
          ></nz-alert>
        } @else if (store.error()) {
          <nz-alert data-test="unavailable" nzType="warning" nzShowIcon [nzMessage]="'OBSERVABILITY.OPS.STATUS_PAGE.UNAVAILABLE' | translate"></nz-alert>
        }

        @for (incident of store.activeIncidents(); track incident.id) {
          <nz-alert class="feedback" nzType="warning" nzShowIcon [attr.data-test]="'active-incident-' + incident.id" [nzMessage]="incident.title" [nzDescription]="incident.message ?? ''"></nz-alert>
        }
        @for (window of store.activeMaintenance(); track window.id) {
          <nz-alert class="feedback" nzType="info" nzShowIcon [attr.data-test]="'active-maintenance-' + window.id" [nzMessage]="window.title" [nzDescription]="window.message ?? ''"></nz-alert>
        }

        <nz-card [nzTitle]="'OBSERVABILITY.OPS.STATUS_PAGE.COMPONENTS' | translate">
          @for (component of store.components(); track component.key) {
            <section class="component" [attr.data-test]="'component-' + component.key">
              <header>
                <strong>{{ 'OBSERVABILITY.OPS.COMPONENT.' + component.key.toUpperCase() | translate }}</strong>
                <nz-tag [nzColor]="color(component.status)">{{ key(component.status) | translate }}</nz-tag>
                <span class="muted">{{ pct(component.uptime_percent) }} · SLO {{ pct(component.slo_target_percent, 2) }}</span>
              </header>
              <div class="uptime-bars" role="img" [attr.aria-label]="'OBSERVABILITY.OPS.STATUS_PAGE.UPTIME_90' | translate">
                @for (day of component.history; track day.day) {
                  <i [style.background]="bar(day.availability_percent)" [attr.title]="day.day + ' · ' + pct(day.availability_percent, 2)"></i>
                }
              </div>
              <div class="muted">
                {{ 'OBSERVABILITY.OPS.STATUS_PAGE.ERROR_BUDGET' | translate }}: {{ component.error_budget_remaining_percent }}%
              </div>
            </section>
          }
        </nz-card>

        @if (store.upcomingMaintenance().length > 0) {
          <nz-card [nzTitle]="'OBSERVABILITY.OPS.STATUS_PAGE.UPCOMING_MAINTENANCE' | translate">
            @for (window of store.upcomingMaintenance(); track window.id) {
              <p [attr.data-test]="'upcoming-' + window.id"><strong>{{ window.title }}</strong> — {{ window.starts_at | date: 'medium' }} → {{ window.ends_at | date: 'medium' }}</p>
            }
          </nz-card>
        }

        <nz-card [nzTitle]="'OBSERVABILITY.OPS.STATUS_PAGE.INCIDENT_HISTORY' | translate">
          @if (store.recentIncidents().length === 0 && store.activeIncidents().length === 0) {
            <nz-empty data-test="no-incidents" [nzNotFoundContent]="'OBSERVABILITY.OPS.STATUS_PAGE.NO_INCIDENTS' | translate"></nz-empty>
          } @else {
            <nz-timeline>
              @for (incident of store.activeIncidents(); track incident.id) {
                <nz-timeline-item nzColor="red">
                  <strong>{{ incident.title }}</strong> <span class="muted">{{ incident.opened_at | date: 'medium' }}</span>
                  @if (incident.message) { <div>{{ incident.message }}</div> }
                </nz-timeline-item>
              }
              @for (incident of store.recentIncidents(); track incident.id) {
                <nz-timeline-item nzColor="green" [attr.data-test]="'past-incident-' + incident.id">
                  <strong>{{ incident.title }}</strong>
                  <span class="muted">{{ incident.opened_at | date: 'medium' }} → {{ incident.resolved_at | date: 'medium' }}</span>
                  @if (incident.message) { <div>{{ incident.message }}</div> }
                </nz-timeline-item>
              }
            </nz-timeline>
          }
        </nz-card>
      </nz-spin>
    </main>
  `,
})
export class PublicStatusPageComponent implements OnInit, OnDestroy {
  protected readonly store = inject(StatusPageStore);

  ngOnInit(): void {
    void this.store.load();
    this.store.startPolling();
  }

  ngOnDestroy(): void {
    this.store.stopPolling();
  }

  protected color(status: OpsComponentStatus): string {
    return statusColor(status);
  }

  protected key(status: OpsComponentStatus): string {
    return statusKey(status);
  }

  protected pct(value: number | null, digits = 2): string {
    return formatPercent(value, digits);
  }

  protected bar(value: number | null): string {
    return uptimeBarColor(value);
  }

  protected alertType(status: OpsComponentStatus): 'success' | 'warning' | 'error' | 'info' {
    return { operational: 'success', degraded: 'warning', outage: 'error', maintenance: 'info' }[status] as 'success' | 'warning' | 'error' | 'info';
  }
}
