import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { PermissionsService, PsAlert, PsDashboardShift } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { PsOperationsStore } from './private-security.stores';
import {
  feedbackOf,
  PS_MODULE_DISPATCH,
  PsFeedback,
  severityColor,
} from './private-security.util';

/** Something the operator acknowledges: a queued alert or the man-down emergency of a shift. */
export interface PsAckTarget {
  kind: 'alert' | 'manDown';
  id: string;
  alert: PsAlert | null;
  label: string;
}

/** The dashboard refreshes by itself: an emergency must not wait for somebody to press a button. */
export const PS_REFRESH_MS = 30_000;

/**
 * Central operations room console (Centrale Operativa): the live KPIs of the H24 service, the critical alert feed (man-down emergencies, missed NFC
 * checkpoints, SLA breaches, blocked credential attempts) with one-click acknowledgement, and the active shifts with the progress of their patrol.
 */
@Component({
  selector: 'app-ps-operations-room',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzInputModule,
    NzModalModule,
    NzProgressModule,
    NzSpinModule,
    NzStatisticModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    RouterLink,
    TranslatePipe,
  ],
  providers: [PsOperationsStore],
  styleUrl: './private-security.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.PRIVATE_SECURITY_OPERATIONS' | translate"
      [subtitle]="'PRIVATE_SECURITY.UI.operations.subtitle' | translate"
    ></app-page-header>

    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        data-test="load-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="error.message ?? ('PRIVATE_SECURITY.UI.error.unknown' | translate)"
      ></nz-alert>
    }

    @if (feedback(); as f) {
      <nz-alert
        class="feedback"
        data-test="feedback"
        [nzType]="f.type === 'success' ? 'success' : 'error'"
        nzShowIcon
        nzCloseable
        [nzMessage]="f.text ?? (f.key | translate)"
        (nzOnClose)="feedback.set(null)"
      ></nz-alert>
    }

    <div class="toolbar">
      <button nz-button data-test="refresh" (click)="store.load()">
        {{ 'PRIVATE_SECURITY.UI.action.refresh' | translate }}
      </button>
      <span class="spacer"></span>
      <a nz-button routerLink="/private-security/shifts">{{ 'NAV.PRIVATE_SECURITY_SHIFTS' | translate }}</a>
      <a nz-button routerLink="/private-security/patrols">{{ 'NAV.PRIVATE_SECURITY_PATROLS' | translate }}</a>
      <a nz-button routerLink="/private-security/alarms">{{ 'NAV.PRIVATE_SECURITY_ALARMS' | translate }}</a>
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      @for (shift of manDownShifts(); track shift.id) {
        <nz-alert
          class="man-down-banner"
          data-test="man-down-banner"
          nzType="error"
          nzShowIcon
          [nzMessage]="
            'PRIVATE_SECURITY.UI.operations.manDown'
              | translate: { guard: shift.guard_name ?? '', site: shift.site_name ?? '' }
          "
          [nzAction]="manDownAction"
        ></nz-alert>
        <ng-template #manDownAction>
          @if (canDispatch()) {
            <button
              nz-button
              nzDanger
              nzType="primary"
              data-test="acknowledge-man-down"
              (click)="openAck({ kind: 'manDown', id: shift.id, alert: null, label: shift.guard_name ?? '' })"
            >
              {{ 'PRIVATE_SECURITY.UI.action.acknowledge' | translate }}
            </button>
          }
        </ng-template>
      }

      @if (store.kpis(); as kpis) {
        <div class="kpi-grid">
          <nz-card data-test="kpi-active-shifts">
            <nz-statistic
              [nzTitle]="'PRIVATE_SECURITY.UI.kpi.activeShifts' | translate"
              [nzValue]="kpis.active_shifts"
            ></nz-statistic>
          </nz-card>
          <nz-card data-test="kpi-active-patrols">
            <nz-statistic
              [nzTitle]="'PRIVATE_SECURITY.UI.kpi.activePatrols' | translate"
              [nzValue]="kpis.active_patrols"
            ></nz-statistic>
          </nz-card>
          <nz-card data-test="kpi-open-alarms">
            <nz-statistic
              [nzTitle]="'PRIVATE_SECURITY.UI.kpi.openAlarms' | translate"
              [nzValue]="kpis.open_alarms"
            ></nz-statistic>
          </nz-card>
          <nz-card data-test="kpi-sla">
            <nz-statistic
              [nzTitle]="'PRIVATE_SECURITY.UI.kpi.slaCompliance' | translate"
              [nzValue]="kpis.sla_compliance_percent ?? '—'"
              nzSuffix="%"
            ></nz-statistic>
          </nz-card>
          <nz-card data-test="kpi-credentials">
            <nz-statistic
              [nzTitle]="'PRIVATE_SECURITY.UI.kpi.credentials' | translate"
              [nzValue]="kpis.expiring_credentials + kpis.expired_credentials"
            ></nz-statistic>
            <small class="hint">
              {{
                'PRIVATE_SECURITY.UI.kpi.credentialsDetail'
                  | translate: { expiring: kpis.expiring_credentials, expired: kpis.expired_credentials }
              }}
            </small>
          </nz-card>
          <nz-card data-test="kpi-blocked">
            <nz-statistic
              [nzTitle]="'PRIVATE_SECURITY.UI.kpi.blockedGuards' | translate"
              [nzValue]="kpis.blocked_guards"
            ></nz-statistic>
          </nz-card>
          <nz-card data-test="kpi-alerts">
            <nz-statistic
              [nzTitle]="'PRIVATE_SECURITY.UI.kpi.unacknowledgedAlerts' | translate"
              [nzValue]="kpis.unacknowledged_alerts"
            ></nz-statistic>
          </nz-card>
        </div>
      }
    </nz-spin>

    <h3 class="section-title">{{ 'PRIVATE_SECURITY.UI.operations.alertFeed' | translate }}</h3>
    <nz-table
      #alerts
      nzSize="small"
      [nzData]="store.alerts()"
      [nzShowPagination]="false"
      [nzNoResult]="'PRIVATE_SECURITY.UI.empty.alerts' | translate"
    >
      <thead>
        <tr>
          <th>{{ 'PRIVATE_SECURITY.UI.column.severity' | translate }}</th>
          <th>{{ 'PRIVATE_SECURITY.UI.column.alert' | translate }}</th>
          <th>{{ 'PRIVATE_SECURITY.UI.column.detail' | translate }}</th>
          <th>{{ 'PRIVATE_SECURITY.UI.column.raisedAt' | translate }}</th>
          <th></th>
        </tr>
      </thead>
      <tbody>
        @for (alert of alerts.data; track alert.id) {
          <tr data-test="alert-row">
            <td>
              <nz-tag [nzColor]="color(alert)">{{
                'PRIVATE_SECURITY.V.alert_severity.' + alert.severity | translate
              }}</nz-tag>
            </td>
            <td>{{ alert.title_key | translate }}</td>
            <td>{{ alert.message ?? '—' }}</td>
            <td>{{ alert.created_at | date: 'short' }}</td>
            <td>
              @if (canDispatch()) {
                <button
                  nz-button
                  nzSize="small"
                  data-test="acknowledge-alert"
                  (click)="openAck({ kind: 'alert', id: alert.id, alert, label: alert.message ?? '' })"
                >
                  {{ 'PRIVATE_SECURITY.UI.action.acknowledge' | translate }}
                </button>
              }
            </td>
          </tr>
        }
      </tbody>
    </nz-table>

    <h3 class="section-title">{{ 'PRIVATE_SECURITY.UI.operations.activeShifts' | translate }}</h3>
    <nz-table
      #shifts
      nzSize="small"
      [nzData]="store.activeShifts()"
      [nzShowPagination]="false"
      [nzNoResult]="'PRIVATE_SECURITY.UI.empty.activeShifts' | translate"
    >
      <thead>
        <tr>
          <th>{{ 'PRIVATE_SECURITY.UI.column.guard' | translate }}</th>
          <th>{{ 'PRIVATE_SECURITY.UI.column.site' | translate }}</th>
          <th>{{ 'PRIVATE_SECURITY.UI.column.service' | translate }}</th>
          <th>{{ 'PRIVATE_SECURITY.UI.column.until' | translate }}</th>
          <th>{{ 'PRIVATE_SECURITY.UI.column.patrol' | translate }}</th>
        </tr>
      </thead>
      <tbody>
        @for (shift of shifts.data; track shift.id) {
          <tr data-test="active-shift-row">
            <td>
              {{ shift.guard_name }}
              <small class="hint">{{ shift.badge_number }}</small>
            </td>
            <td>{{ shift.site_name ?? '—' }}</td>
            <td>{{ 'PRIVATE_SECURITY.V.service_type.' + shift.service_type | translate }}</td>
            <td>{{ shift.scheduled_end_at | date: 'short' }}</td>
            <td>
              @if (shift.patrol; as patrol) {
                <nz-progress
                  nzSize="small"
                  [nzPercent]="progressOf(shift)"
                  [nzStatus]="patrol.missed > 0 ? 'exception' : 'active'"
                ></nz-progress>
                <small>
                  {{
                    'PRIVATE_SECURITY.UI.operations.patrolProgress'
                      | translate: { scanned: patrol.scanned, total: patrol.checkpoints, missed: patrol.missed }
                  }}
                </small>
              } @else {
                —
              }
            </td>
          </tr>
        }
      </tbody>
    </nz-table>

    <nz-modal
      [nzVisible]="ackTarget() !== null"
      [nzTitle]="'PRIVATE_SECURITY.UI.operations.ackTitle' | translate"
      [nzOkText]="'PRIVATE_SECURITY.UI.action.acknowledge' | translate"
      [nzCancelText]="'PRIVATE_SECURITY.UI.action.cancel' | translate"
      [nzOkLoading]="saving()"
      (nzOnOk)="confirmAck()"
      (nzOnCancel)="ackTarget.set(null)"
    >
      <ng-container *nzModalContent>
        <p>{{ ackTarget()?.label }}</p>
        <label class="field" for="ps-ack-notes">
          <span>{{ 'PRIVATE_SECURITY.UI.field.resolutionNotes' | translate }}</span>
          <textarea
            nz-input
            id="ps-ack-notes"
            rows="3"
            [ngModel]="ackNotes()"
            (ngModelChange)="ackNotes.set($event)"
          ></textarea>
        </label>
      </ng-container>
    </nz-modal>
  `,
})
export class PsOperationsRoomComponent implements OnInit {
  protected readonly store = inject(PsOperationsStore);
  private readonly permissions = inject(PermissionsService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly feedback = signal<PsFeedback | null>(null);
  protected readonly ackTarget = signal<PsAckTarget | null>(null);
  protected readonly ackNotes = signal('');
  protected readonly saving = signal(false);

  ngOnInit(): Promise<void> {
    const timer = setInterval(() => void this.store.load(true), PS_REFRESH_MS);
    this.destroyRef.onDestroy(() => clearInterval(timer));
    return this.store.load();
  }

  protected canDispatch(): boolean {
    return this.permissions.canWrite(PS_MODULE_DISPATCH);
  }

  protected manDownShifts(): PsDashboardShift[] {
    return this.store.activeShifts().filter((shift) => shift.man_down_alert_active);
  }

  protected color(alert: PsAlert): string {
    return severityColor(alert.severity);
  }

  protected progressOf(shift: PsDashboardShift): number {
    const patrol = shift.patrol;
    return patrol === null || patrol.checkpoints === 0
      ? 0
      : Math.round((patrol.scanned / patrol.checkpoints) * 100);
  }

  protected openAck(target: PsAckTarget): void {
    this.ackNotes.set('');
    this.ackTarget.set(target);
  }

  protected async confirmAck(): Promise<void> {
    const target = this.ackTarget();
    if (target === null) {
      return;
    }
    this.saving.set(true);
    const notes = this.ackNotes().trim() || null;
    const outcome =
      target.kind === 'alert' && target.alert !== null
        ? await this.store.acknowledgeAlert(target.alert, notes)
        : await this.store.acknowledgeManDown(target.id, notes);
    this.saving.set(false);
    this.feedback.set(feedbackOf(outcome, 'PRIVATE_SECURITY.UI.operations.acknowledged'));
    if (outcome.ok) {
      this.ackTarget.set(null);
    }
  }
}
