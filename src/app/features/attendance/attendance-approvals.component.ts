import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  ATTENDANCE_JURISDICTIONS,
  ATTENDANCE_OVERTIME_MODES,
  AttendanceAnomaly,
  AttendanceJurisdiction,
  AttendanceOvertimeMode,
  AttendanceOvertimeRow,
  AttendancePendingCorrection,
  AttendanceTimesheet,
  TranslateService,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { ApprovalsStore } from './attendance-approvals.store';
import { AttendanceDirectory } from './attendance-directory.service';
import {
  anomalyKey,
  anomalyParams,
  anomalyTitleKey,
  codeMessage,
  enumKey,
  errorMessage,
  formatClock,
  formatMinutes,
  formatSignedMinutes,
  monthLabel,
  punchTimeline,
  zoneOfJurisdiction,
} from './attendance.util';

const ALL = '';

/** The two sides of a correction request: what was recorded and what the employee asks for. */
export interface CorrectionView {
  item: AttendancePendingCorrection;
  employeeName: string;
  original: string;
  requested: string;
  zone: string;
}

/**
 * The personnel office's queue of a month: pending corrections, days with labour law findings, and the overtime that is
 * approved and split between the time bank and payroll before the month is locked.
 */
@Component({
  selector: 'app-attendance-approvals',
  imports: [
    FormsModule,
    PageHeaderComponent,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzEmptyModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTabsModule,
    NzTagModule,
  ],
  providers: [ApprovalsStore],
  styles: `
    .toolbar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 12px;
      margin-bottom: 16px;
    }
    .month {
      min-width: 160px;
      text-align: center;
      text-transform: capitalize;
    }
    .field {
      display: flex;
      flex-direction: column;
      gap: 4px;
      min-width: 200px;
    }
    .compare {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 16px;
      margin: 12px 0;
    }
    .compare h5 {
      margin: 0 0 4px;
    }
    .actions {
      display: flex;
      gap: 8px;
    }
    .num {
      text-align: right;
      font-variant-numeric: tabular-nums;
    }
    td,
    th {
      white-space: nowrap;
    }
    .findings {
      white-space: normal;
      min-width: 260px;
    }
    .findings div {
      margin-bottom: 4px;
    }
    .result {
      margin-top: 16px;
    }
    .item {
      margin-bottom: 16px;
    }
  `,
  template: `
    <app-page-header
      [title]="'ATTENDANCE.APPROVALS_TITLE' | translate"
      [subtitle]="'ATTENDANCE.APPROVALS_SUBTITLE' | translate"
    ></app-page-header>

    <nz-card>
      <div class="toolbar">
        <button nz-button nzSize="small" data-test="previous" (click)="store.navigate(-1)">
          {{ 'ATTENDANCE.PREVIOUS' | translate }}
        </button>
        <strong class="month" data-test="month">{{ label() }}</strong>
        <button nz-button nzSize="small" data-test="next" (click)="store.navigate(1)">
          {{ 'ATTENDANCE.NEXT' | translate }}
        </button>
        <div class="field">
          <label for="approvals-jurisdiction">{{
            'ATTENDANCE.FILTER_JURISDICTION' | translate
          }}</label>
          <nz-select
            nzId="approvals-jurisdiction"
            [ngModel]="store.jurisdiction() ?? all"
            (ngModelChange)="filter($event)"
          >
            <nz-option [nzValue]="all" [nzLabel]="'ATTENDANCE.FILTER_ALL' | translate"></nz-option>
            @for (jurisdiction of jurisdictions; track jurisdiction) {
              <nz-option
                [nzValue]="jurisdiction"
                [nzLabel]="jurisdictionKey(jurisdiction) | translate"
              ></nz-option>
            }
          </nz-select>
        </div>
      </div>

      @if (store.loadError(); as failure) {
        <nz-alert
          nzType="error"
          nzShowIcon
          [nzMessage]="describe(failure)"
          data-test="load-error"
        ></nz-alert>
      }

      <nz-spin [nzSpinning]="store.loading()">
        <nz-tabs [(nzSelectedIndex)]="tab">
          <nz-tab
            [nzTitle]="
              ('ATTENDANCE.TAB_CORRECTIONS' | translate) + ' (' + store.corrections().length + ')'
            "
          >
            @for (view of correctionViews(); track view.item.request.id) {
              <nz-card class="item" data-test="correction" [nzTitle]="view.employeeName">
                <div>
                  <nz-tag>{{ view.item.request.work_date }}</nz-tag>
                  <nz-tag>{{ reasonKey(view.item.request.reason_code) | translate }}</nz-tag>
                  <nz-tag>{{ modeKey(view.item.request.requested_work_mode) | translate }}</nz-tag>
                </div>
                @if (view.item.request.notes) {
                  <p>{{ view.item.request.notes }}</p>
                }
                <div class="compare">
                  <div data-test="original">
                    <h5>{{ 'ATTENDANCE.CORRECTION_ORIGINAL' | translate }}</h5>
                    {{ view.original || ('ATTENDANCE.NO_PUNCHES_TODAY' | translate) }}
                  </div>
                  <div data-test="requested">
                    <h5>{{ 'ATTENDANCE.CORRECTION_REQUESTED' | translate }}</h5>
                    {{ view.requested }}
                  </div>
                </div>
                <div class="actions">
                  <button
                    nz-button
                    nzType="primary"
                    data-test="approve"
                    [disabled]="store.saving()"
                    (click)="approve(view.item)"
                  >
                    {{ 'ATTENDANCE.APPROVE' | translate }}
                  </button>
                  <button
                    nz-button
                    nzDanger
                    data-test="reject"
                    [disabled]="store.saving()"
                    (click)="startReject(view.item)"
                  >
                    {{ 'ATTENDANCE.REJECT' | translate }}
                  </button>
                </div>
              </nz-card>
            } @empty {
              <nz-empty [nzNotFoundContent]="'ATTENDANCE.NO_CORRECTIONS' | translate"></nz-empty>
            }
          </nz-tab>

          <nz-tab
            [nzTitle]="
              ('ATTENDANCE.TAB_ANOMALIES' | translate) + ' (' + store.anomalies().length + ')'
            "
          >
            <nz-table
              nzSize="small"
              [nzData]="store.anomalies()"
              [nzShowPagination]="false"
              [nzPageSize]="500"
              [nzNoResult]="'ATTENDANCE.NO_ANOMALIES' | translate"
            >
              <thead>
                <tr>
                  <th>{{ 'ATTENDANCE.EMPLOYEE' | translate }}</th>
                  <th>{{ 'ATTENDANCE.COL_DATE' | translate }}</th>
                  <th>{{ 'ATTENDANCE.COL_COMPLIANCE' | translate }}</th>
                  <th>{{ 'ATTENDANCE.COL_FINDINGS' | translate }}</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                @for (sheet of store.anomalies(); track sheet.id) {
                  <tr data-test="anomaly-row">
                    <td>{{ sheet.employee?.full_name ?? directory.nameOf(sheet.employee_id) }}</td>
                    <td>{{ sheet.work_date }}</td>
                    <td>
                      <nz-tag
                        [nzColor]="sheet.compliance_status === 'violation' ? 'red' : 'orange'"
                        >{{ complianceKey(sheet.compliance_status) | translate }}</nz-tag
                      >
                    </td>
                    <td class="findings">
                      @for (anomaly of sheet.compliance_anomalies; track anomaly.code) {
                        <div>
                          <strong>{{ titleKey(anomaly.code) | translate }}</strong>:
                          {{ describeKey(anomaly.code) | translate: params(anomaly) }}
                        </div>
                      }
                    </td>
                    <td>
                      @if (sheet.status === 'validated') {
                        <nz-tag nzColor="blue">{{ statusKey(sheet.status) | translate }}</nz-tag>
                      } @else {
                        <button
                          nz-button
                          nzSize="small"
                          data-test="acknowledge"
                          [disabled]="store.saving()"
                          (click)="startAcknowledge(sheet)"
                        >
                          {{ 'ATTENDANCE.ACKNOWLEDGE' | translate }}
                        </button>
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </nz-table>
          </nz-tab>

          <nz-tab [nzTitle]="'ATTENDANCE.TAB_OVERTIME' | translate">
            <div class="toolbar">
              <div class="field">
                <label for="approvals-default-mode">{{
                  'ATTENDANCE.DEFAULT_MODE' | translate
                }}</label>
                <nz-select
                  nzId="approvals-default-mode"
                  [ngModel]="store.defaultMode()"
                  (ngModelChange)="store.setDefaultMode($event)"
                >
                  @for (mode of overtimeModes; track mode) {
                    <nz-option
                      [nzValue]="mode"
                      [nzLabel]="overtimeModeKey(mode) | translate"
                    ></nz-option>
                  }
                </nz-select>
              </div>
              <button
                nz-button
                nzType="primary"
                data-test="close-month"
                [disabled]="store.closable().length === 0 || store.saving()"
                (click)="confirmOpen.set(true)"
              >
                {{ 'ATTENDANCE.CLOSE_MONTH' | translate }}
              </button>
            </div>

            <nz-table
              nzSize="small"
              [nzData]="store.overtime()"
              [nzShowPagination]="false"
              [nzPageSize]="500"
              [nzScroll]="{ x: '1100px' }"
              [nzNoResult]="'ATTENDANCE.NO_OVERTIME' | translate"
            >
              <thead>
                <tr>
                  <th>{{ 'ATTENDANCE.EMPLOYEE' | translate }}</th>
                  <th class="num">{{ 'ATTENDANCE.COL_WORKED' | translate }}</th>
                  <th class="num">{{ 'ATTENDANCE.COL_SCHEDULED' | translate }}</th>
                  <th class="num">{{ 'ATTENDANCE.COL_FLEXTIME' | translate }}</th>
                  <th class="num">{{ 'ATTENDANCE.COL_UEBERSTUNDEN' | translate }}</th>
                  <th class="num">{{ 'ATTENDANCE.COL_UEBERZEIT' | translate }}</th>
                  <th class="num">{{ 'ATTENDANCE.COL_OVERTIME_IT' | translate }}</th>
                  <th>{{ 'ATTENDANCE.COL_ALLOCATION' | translate }}</th>
                  <th>{{ 'ATTENDANCE.COL_APPROVED_MINUTES' | translate }}</th>
                  <th>{{ 'ATTENDANCE.COL_STATUS' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                @for (row of store.overtime(); track row.employee.id) {
                  <tr data-test="overtime-row">
                    <td>
                      {{ row.employee.full_name }}
                      <nz-tag>{{ jurisdictionKey(row.jurisdiction) | translate }}</nz-tag>
                    </td>
                    <td class="num">{{ format(row.worked_minutes) }}</td>
                    <td class="num">{{ format(row.scheduled_minutes) }}</td>
                    <td class="num">{{ signed(row.delta_flextime_minutes) }}</td>
                    <td class="num">{{ format(row.ueberstunden_minutes) }}</td>
                    <td class="num">{{ format(row.ueberzeit_minutes) }}</td>
                    <td class="num">{{ format(row.italian_overtime_minutes) }}</td>
                    <td>
                      <nz-select
                        nzSize="small"
                        style="min-width: 220px"
                        data-test="allocation"
                        [attr.aria-label]="'ATTENDANCE.COL_ALLOCATION' | translate"
                        [nzDisabled]="!closable(row)"
                        [ngModel]="store.allocationOf()(row.employee.id).mode"
                        (ngModelChange)="setMode(row, $event)"
                      >
                        @for (mode of overtimeModes; track mode) {
                          <nz-option
                            [nzValue]="mode"
                            [nzLabel]="overtimeModeKey(mode) | translate"
                          ></nz-option>
                        }
                      </nz-select>
                    </td>
                    <td>
                      <nz-input-number
                        nzSize="small"
                        data-test="approved"
                        [attr.aria-label]="'ATTENDANCE.COL_APPROVED_MINUTES' | translate"
                        [nzMin]="0"
                        [nzMax]="row.overtime_minutes"
                        [nzStep]="15"
                        [nzDisabled]="!closable(row)"
                        [nzPlaceHolder]="format(row.overtime_minutes)"
                        [ngModel]="store.allocationOf()(row.employee.id).approvedMinutes"
                        (ngModelChange)="setApproved(row, $event)"
                      ></nz-input-number>
                    </td>
                    <td>
                      @if (row.closed) {
                        <nz-tag nzColor="purple">{{
                          'ATTENDANCE.CLOSED_FOR_PAYROLL' | translate
                        }}</nz-tag>
                      } @else if (row.can_close) {
                        <nz-tag nzColor="green">{{
                          'ATTENDANCE.READY_TO_CLOSE' | translate
                        }}</nz-tag>
                      } @else {
                        @if (row.anomaly_days > 0) {
                          <nz-tag nzColor="orange">{{
                            'ATTENDANCE.BLOCKER_ANOMALIES' | translate: { count: row.anomaly_days }
                          }}</nz-tag>
                        }
                        @if (row.pending_corrections > 0) {
                          <nz-tag nzColor="gold">{{
                            'ATTENDANCE.BLOCKER_CORRECTIONS'
                              | translate: { count: row.pending_corrections }
                          }}</nz-tag>
                        }
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </nz-table>

            @if (store.closeResult(); as result) {
              <div class="result" data-test="close-result">
                @if (result.closed.length > 0) {
                  <nz-alert
                    nzType="success"
                    nzShowIcon
                    [nzMessage]="
                      'ATTENDANCE.CLOSE_DONE' | translate: { count: result.closed.length }
                    "
                    [nzDescription]="closedList()"
                    data-test="closed-list"
                  ></nz-alert>
                }
                @for (blocked of result.blocked; track blocked.employee_id) {
                  <nz-alert
                    nzType="warning"
                    nzShowIcon
                    style="margin-top: 8px"
                    data-test="blocked-item"
                    [nzMessage]="directory.nameOf(blocked.employee_id)"
                    [nzDescription]="blockedText(blocked.code, blocked.context)"
                  ></nz-alert>
                }
              </div>
            }
          </nz-tab>
        </nz-tabs>
      </nz-spin>
    </nz-card>

    <nz-modal
      [nzVisible]="rejecting() !== null"
      [nzTitle]="'ATTENDANCE.REJECT_TITLE' | translate"
      [nzOkText]="'ATTENDANCE.REJECT' | translate"
      [nzCancelText]="'ATTENDANCE.CANCEL' | translate"
      [nzOkDanger]="true"
      [nzOkDisabled]="reason().trim().length < 3 || store.saving()"
      (nzOnCancel)="rejecting.set(null)"
      (nzOnOk)="reject()"
    >
      <ng-container *nzModalContent>
        <label for="approvals-reject-reason">{{ 'ATTENDANCE.REJECT_REASON' | translate }}</label>
        <textarea
          nz-input
          id="approvals-reject-reason"
          rows="3"
          maxlength="1000"
          data-test="reject-reason"
          [ngModel]="reason()"
          (ngModelChange)="reason.set($event)"
        ></textarea>
      </ng-container>
    </nz-modal>

    <nz-modal
      [nzVisible]="acknowledging() !== null"
      [nzTitle]="'ATTENDANCE.ACKNOWLEDGE_TITLE' | translate"
      [nzOkText]="'ATTENDANCE.ACKNOWLEDGE' | translate"
      [nzCancelText]="'ATTENDANCE.CANCEL' | translate"
      [nzOkDisabled]="store.saving()"
      (nzOnCancel)="acknowledging.set(null)"
      (nzOnOk)="acknowledge()"
    >
      <ng-container *nzModalContent>
        <label for="approvals-ack-note">{{ 'ATTENDANCE.ACKNOWLEDGE_NOTE' | translate }}</label>
        <textarea
          nz-input
          id="approvals-ack-note"
          rows="3"
          maxlength="1000"
          data-test="ack-note"
          [ngModel]="reason()"
          (ngModelChange)="reason.set($event)"
        ></textarea>
      </ng-container>
    </nz-modal>

    <nz-modal
      [nzVisible]="confirmOpen()"
      [nzTitle]="'ATTENDANCE.CLOSE_CONFIRM_TITLE' | translate"
      [nzOkText]="'ATTENDANCE.CLOSE_MONTH' | translate"
      [nzCancelText]="'ATTENDANCE.CANCEL' | translate"
      [nzOkLoading]="store.saving()"
      (nzOnCancel)="confirmOpen.set(false)"
      (nzOnOk)="closeMonth()"
    >
      <ng-container *nzModalContent>
        <p data-test="close-confirm">
          {{
            'ATTENDANCE.CLOSE_CONFIRM_TEXT'
              | translate: { count: store.closable().length, month: label() }
          }}
        </p>
        <ul>
          @for (row of store.closable(); track row.employee.id) {
            <li>
              {{ row.employee.full_name }}:
              {{ overtimeModeKey(store.allocationOf()(row.employee.id).mode) | translate }}
            </li>
          }
        </ul>
        <nz-alert
          nzType="warning"
          nzShowIcon
          [nzMessage]="'ATTENDANCE.CLOSE_IRREVERSIBLE' | translate"
        ></nz-alert>
      </ng-container>
    </nz-modal>
  `,
})
export class AttendanceApprovalsComponent implements OnInit {
  readonly store = inject(ApprovalsStore);
  readonly directory = inject(AttendanceDirectory);
  private readonly translate = inject(TranslateService);
  private readonly message = inject(NzMessageService);

  readonly all = ALL;
  readonly jurisdictions = ATTENDANCE_JURISDICTIONS;
  readonly overtimeModes = ATTENDANCE_OVERTIME_MODES;
  tab = 0;

  readonly rejecting = signal<AttendancePendingCorrection | null>(null);
  readonly acknowledging = signal<AttendanceTimesheet | null>(null);
  readonly reason = signal('');
  readonly confirmOpen = signal(false);

  readonly label = computed(() =>
    monthLabel(this.store.year(), this.store.month(), this.translate.locale()),
  );

  readonly correctionViews = computed<CorrectionView[]>(() => {
    const jurisdictions = new Map(
      this.store.overtime().map((row) => [row.employee.id, row.jurisdiction] as const),
    );
    return this.store.corrections().map((item) => {
      const request = item.request;
      const zone =
        item.original_events[0]?.timezone ??
        zoneOfJurisdiction(jurisdictions.get(request.employee_id) ?? 'CH');
      return {
        item,
        employeeName: request.employee?.full_name ?? this.directory.nameOf(request.employee_id),
        original: punchTimeline(item.original_events, zone),
        requested: this.requestedText(
          request.requested_event_type,
          request.requested_timestamp,
          request.requested_duration_minutes,
          zone,
        ),
        zone,
      };
    });
  });

  readonly closedList = computed(() =>
    (this.store.closeResult()?.closed ?? [])
      .map((entry) => this.directory.nameOf(entry.employee_id))
      .join(', '),
  );

  ngOnInit(): void {
    void this.store.load();
    void this.directory.load();
  }

  filter(value: string): void {
    void this.store.setJurisdiction(value === ALL ? null : (value as AttendanceJurisdiction));
  }

  format(minutes: number): string {
    return formatMinutes(minutes);
  }

  signed(minutes: number): string {
    return formatSignedMinutes(minutes);
  }

  jurisdictionKey(value: string): string {
    return enumKey('JURISDICTION', value);
  }

  overtimeModeKey(value: string): string {
    return enumKey('OVERTIME_MODE', value);
  }

  reasonKey(value: string): string {
    return enumKey('CORRECTION_REASON', value);
  }

  modeKey(value: string): string {
    return enumKey('WORK_MODE', value);
  }

  complianceKey(value: string): string {
    return enumKey('COMPLIANCE_STATUS', value);
  }

  statusKey(value: string): string {
    return enumKey('TIMESHEET_STATUS', value);
  }

  titleKey(code: string): string {
    return anomalyTitleKey(code);
  }

  describeKey(code: string): string {
    return anomalyKey(code);
  }

  params(anomaly: AttendanceAnomaly): Record<string, string | number> {
    return anomalyParams(anomaly);
  }

  describe(error: unknown): string {
    return errorMessage(error, (key, params) => this.translate.instant(key, params));
  }

  blockedText(code: string, context: Record<string, unknown> | []): string {
    return codeMessage(code, context, (key, params) => this.translate.instant(key, params));
  }

  /** Only a month without findings or pending corrections can be closed for the employee. */
  closable(row: AttendanceOvertimeRow): boolean {
    return row.can_close && !row.closed;
  }

  setMode(row: AttendanceOvertimeRow, mode: AttendanceOvertimeMode): void {
    this.store.setAllocation(row.employee.id, { mode });
  }

  setApproved(row: AttendanceOvertimeRow, minutes: number | null): void {
    this.store.setAllocation(row.employee.id, { approvedMinutes: minutes });
  }

  async approve(item: AttendancePendingCorrection): Promise<void> {
    const result = await this.store.approve(item.request.id);
    if (result.ok) {
      this.message.success(this.translate.instant('ATTENDANCE.MSG_CORRECTION_APPROVED'));
    } else {
      this.message.error(this.describe(result.error));
    }
  }

  startReject(item: AttendancePendingCorrection): void {
    this.reason.set('');
    this.rejecting.set(item);
  }

  /** A rejection needs a reason of at least three characters, as the API demands. */
  async reject(): Promise<void> {
    const item = this.rejecting();
    const reason = this.reason().trim();
    if (item === null || reason.length < 3) {
      return;
    }
    const result = await this.store.reject(item.request.id, reason);
    if (result.ok) {
      this.rejecting.set(null);
      this.message.success(this.translate.instant('ATTENDANCE.MSG_CORRECTION_REJECTED'));
    } else {
      this.message.error(this.describe(result.error));
    }
  }

  startAcknowledge(sheet: AttendanceTimesheet): void {
    this.reason.set('');
    this.acknowledging.set(sheet);
  }

  async acknowledge(): Promise<void> {
    const sheet = this.acknowledging();
    if (sheet === null) {
      return;
    }
    const result = await this.store.acknowledge(sheet.id, this.reason());
    if (result.ok) {
      this.acknowledging.set(null);
      this.message.success(this.translate.instant('ATTENDANCE.MSG_DAY_ACKNOWLEDGED'));
    } else {
      this.message.error(this.describe(result.error));
    }
  }

  async closeMonth(): Promise<void> {
    const ids = this.store.closable().map((row) => row.employee.id);
    const result = await this.store.closeMonth(ids);
    this.confirmOpen.set(false);
    if (result.ok) {
      const outcome = this.store.closeResult();
      this.message.success(
        this.translate.instant(
          outcome && outcome.blocked.length > 0
            ? 'ATTENDANCE.MSG_MONTH_CLOSED_PARTIALLY'
            : 'ATTENDANCE.MSG_MONTH_CLOSED',
        ),
      );
    } else {
      this.message.error(this.describe(result.error));
    }
  }

  private requestedText(
    type: string,
    timestamp: string | null,
    duration: number | null,
    zone: string,
  ): string {
    const label = this.translate.instant(enumKey('EVENT_TYPE', type));
    if (type === 'simplified_daily_entry') {
      return `${label}: ${formatMinutes(duration ?? 0)}`;
    }
    return timestamp === null ? label : `${label}: ${formatClock(timestamp, zone)}`;
  }
}
