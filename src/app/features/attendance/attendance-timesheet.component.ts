import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzDescriptionsModule } from 'ng-zorro-antd/descriptions';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzPopoverModule } from 'ng-zorro-antd/popover';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NzTimelineModule } from 'ng-zorro-antd/timeline';
import {
  AttendanceAnomaly,
  AttendanceCorrectionPayload,
  AttendanceMonthlyDay,
  AttendanceWorkMode,
  PermissionsService,
  TranslateService,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { AttendanceCorrectionModalComponent } from './attendance-correction-modal.component';
import { AttendanceDirectory } from './attendance-directory.service';
import { TimesheetStore } from './attendance-timesheet.store';
import {
  anomalyKey,
  anomalyParams,
  anomalyTitleKey,
  dayLabel,
  enumKey,
  errorMessage,
  formatMinutes,
  formatSignedMinutes,
  hoursToMinutes,
  minutesToHours,
  monthLabel,
  punchTimeline,
  todayIn,
} from './attendance.util';

/** Everything the grid shows for a day, computed once per load. */
export interface TimesheetRow {
  day: AttendanceMonthlyDay;
  weekday: string;
  dayOfMonth: string;
  timeline: string;
  worked: number;
  breakMinutes: number;
  delta: number;
  ueberstunden: number;
  ueberzeit: number;
  italianOvertime: number;
  anomalies: AttendanceAnomaly[];
  locked: boolean;
  future: boolean;
  /** The work mode of the day: the one of the timesheet, otherwise of the first punch. */
  mode: AttendanceWorkMode | null;
}

const SELF = '';

/**
 * The monthly timesheet grid of an employee (and of any employee for the personnel office): punches, scheduled and
 * worked time, flextime, overtime, meal vouchers, the compliance findings and the corrections.
 */
@Component({
  selector: 'app-attendance-timesheet',
  imports: [
    FormsModule,
    PageHeaderComponent,
    TranslatePipe,
    AttendanceCorrectionModalComponent,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzDescriptionsModule,
    NzDrawerModule,
    NzInputModule,
    NzPopoverModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
    NzTimelineModule,
  ],
  providers: [TimesheetStore],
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
    .summary {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
      gap: 12px;
      margin-bottom: 16px;
    }
    .summary .label {
      display: block;
      font-size: 12px;
      opacity: 0.75;
    }
    .summary .value {
      font-size: 20px;
      font-weight: 600;
      font-variant-numeric: tabular-nums;
    }
    td,
    th {
      white-space: nowrap;
    }
    .num {
      text-align: right;
      font-variant-numeric: tabular-nums;
    }
    .weekend td,
    .holiday td {
      background: rgba(0, 0, 0, 0.03);
    }
    .negative {
      color: #cf1322;
    }
    .positive {
      color: #389e0d;
    }
    .totals td {
      font-weight: 600;
    }
    .anomaly {
      max-width: 360px;
      margin-bottom: 8px;
    }
    .plain {
      border: 0;
      background: transparent;
      padding: 0;
      cursor: pointer;
    }
    .hours-input {
      width: 80px;
    }
    .field {
      display: flex;
      flex-direction: column;
      gap: 4px;
      min-width: 240px;
    }
    .row-actions {
      display: flex;
      gap: 6px;
    }
    .drawer-section {
      margin-top: 20px;
    }
    .drawer-section h4 {
      margin-bottom: 10px;
    }
    .audit-meta {
      font-size: 12px;
      opacity: 0.75;
    }
  `,
  template: `
    <app-page-header
      [title]="'ATTENDANCE.TIMESHEET_TITLE' | translate"
      [subtitle]="'ATTENDANCE.TIMESHEET_SUBTITLE' | translate"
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
        <button nz-button nzSize="small" (click)="goToday()">
          {{ 'ATTENDANCE.THIS_MONTH' | translate }}
        </button>

        @if (manager) {
          <div class="field">
            <label for="timesheet-employee">{{ 'ATTENDANCE.EMPLOYEE' | translate }}</label>
            <nz-select
              nzId="timesheet-employee"
              nzShowSearch
              [nzLoading]="directory.loading()"
              [ngModel]="selected()"
              (ngModelChange)="pickEmployee($event)"
            >
              <nz-option
                [nzValue]="self"
                [nzLabel]="'ATTENDANCE.MY_TIMESHEET' | translate"
              ></nz-option>
              @for (employee of directory.employees(); track employee.id) {
                <nz-option
                  [nzValue]="employee.id"
                  [nzLabel]="employee.name + ' (' + employee.number + ')'"
                ></nz-option>
              }
            </nz-select>
          </div>
        }

        @if (store.profile()) {
          <nz-tag data-test="regime" [nzColor]="regimeColor()">{{
            regimeKey() | translate
          }}</nz-tag>
          <nz-tag>{{ jurisdictionKey() | translate }}</nz-tag>
        }
        @if (store.closure()) {
          <nz-tag nzColor="purple" data-test="closed">
            <i class="fa-solid fa-lock" aria-hidden="true"></i>
            {{ 'ATTENDANCE.CLOSED_FOR_PAYROLL' | translate }}
          </nz-tag>
        }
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
        @if (store.totals(); as totals) {
          <div class="summary" data-test="summary">
            <div>
              <span class="label">{{ flextimeKey() | translate }}</span>
              <span class="value">{{
                signed(store.timeBank()?.gleitzeit_balance_minutes ?? 0)
              }}</span>
            </div>
            @if (store.jurisdiction() === 'CH') {
              <div>
                <span class="label">{{ 'ATTENDANCE.KPI_UEBERZEIT' | translate }}</span>
                <span class="value">{{
                  signed(store.timeBank()?.ueberzeit_arg_balance_minutes ?? 0)
                }}</span>
              </div>
            }
            <div>
              <span class="label">{{ 'ATTENDANCE.KPI_MEAL_VOUCHERS' | translate }}</span>
              <span class="value">{{ totals.meal_vouchers }}</span>
            </div>
            <div>
              <span class="label">{{ 'ATTENDANCE.COL_ANOMALIES' | translate }}</span>
              <span class="value">{{ totals.anomaly_days }}</span>
            </div>
          </div>
        }

        <nz-table
          #table
          nzSize="small"
          [nzData]="rows()"
          [nzShowPagination]="false"
          [nzPageSize]="40"
          [nzScroll]="{ x: '1180px' }"
        >
          <thead>
            <tr>
              <th>{{ 'ATTENDANCE.COL_DATE' | translate }}</th>
              <th>{{ 'ATTENDANCE.WORK_MODE' | translate }}</th>
              <th>{{ 'ATTENDANCE.COL_PUNCHES' | translate }}</th>
              <th class="num">{{ 'ATTENDANCE.COL_SCHEDULED' | translate }}</th>
              <th class="num">{{ 'ATTENDANCE.COL_WORKED' | translate }}</th>
              <th class="num">{{ 'ATTENDANCE.COL_BREAK_TIME' | translate }}</th>
              <th class="num">{{ 'ATTENDANCE.COL_FLEXTIME' | translate }}</th>
              @if (store.jurisdiction() === 'CH') {
                <th class="num">{{ 'ATTENDANCE.COL_UEBERSTUNDEN' | translate }}</th>
                <th class="num">{{ 'ATTENDANCE.COL_UEBERZEIT' | translate }}</th>
              } @else {
                <th class="num">{{ 'ATTENDANCE.COL_OVERTIME_IT' | translate }}</th>
              }
              <th>{{ 'ATTENDANCE.COL_MEAL_VOUCHER' | translate }}</th>
              <th>{{ 'ATTENDANCE.COL_COMPLIANCE' | translate }}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            @for (row of table.data; track row.day.date) {
              <tr
                [class.weekend]="row.day.is_weekend"
                [class.holiday]="row.day.is_holiday"
                data-test="day-row"
              >
                <td>
                  <strong>{{ row.dayOfMonth }}</strong> {{ row.weekday }}
                  @if (row.day.is_holiday) {
                    <nz-tag nzColor="magenta">{{ 'ATTENDANCE.TAG_HOLIDAY' | translate }}</nz-tag>
                  } @else if (row.day.is_weekend) {
                    <nz-tag>{{ 'ATTENDANCE.TAG_WEEKEND' | translate }}</nz-tag>
                  }
                  @if (row.day.is_absent) {
                    <nz-tag nzColor="cyan">{{ 'ATTENDANCE.TAG_ABSENT' | translate }}</nz-tag>
                  }
                </td>
                <td>
                  @if (row.mode) {
                    <nz-tag data-test="mode-badge">{{ modeKey(row.mode) | translate }}</nz-tag>
                  }
                </td>
                <td>
                  @if (store.simplified()) {
                    @if (canEnterDay(row)) {
                      <input
                        nz-input
                        nzSize="small"
                        class="hours-input"
                        type="number"
                        min="0"
                        max="24"
                        step="0.25"
                        data-test="day-hours"
                        [attr.aria-label]="'ATTENDANCE.SIMPLIFIED_HOURS' | translate"
                        [ngModel]="hoursOf(row)"
                        (ngModelChange)="setHours(row.day.date, $event)"
                      />
                      <button
                        nz-button
                        nzSize="small"
                        nzType="primary"
                        data-test="day-save"
                        [disabled]="store.saving() || hoursOf(row) === null"
                        (click)="saveDay(row)"
                      >
                        {{ 'ATTENDANCE.SAVE' | translate }}
                      </button>
                    } @else if (row.worked > 0) {
                      {{ format(row.worked) }}
                    }
                  } @else {
                    <span data-test="timeline">{{ row.timeline }}</span>
                  }
                </td>
                <td class="num">{{ format(row.day.scheduled_minutes) }}</td>
                <td class="num">{{ row.day.timesheet ? format(row.worked) : '' }}</td>
                <td class="num">{{ row.day.timesheet ? format(row.breakMinutes) : '' }}</td>
                <td class="num" [class.negative]="row.delta < 0" [class.positive]="row.delta > 0">
                  {{ row.day.timesheet ? signed(row.delta) : '' }}
                </td>
                @if (store.jurisdiction() === 'CH') {
                  <td class="num">{{ row.ueberstunden > 0 ? format(row.ueberstunden) : '' }}</td>
                  <td class="num">{{ row.ueberzeit > 0 ? format(row.ueberzeit) : '' }}</td>
                } @else {
                  <td class="num">
                    {{ row.italianOvertime > 0 ? format(row.italianOvertime) : '' }}
                  </td>
                }
                <td>
                  @if (row.day.timesheet?.meal_voucher_eligible) {
                    <i
                      class="fa-solid fa-utensils"
                      role="img"
                      data-test="meal-voucher"
                      [attr.aria-label]="'ATTENDANCE.COL_MEAL_VOUCHER' | translate"
                    ></i>
                  }
                </td>
                <td>
                  @if (row.day.timesheet; as sheet) {
                    @if (row.anomalies.length > 0) {
                      <button
                        type="button"
                        class="plain"
                        data-test="compliance"
                        nz-popover
                        [nzPopoverTitle]="'ATTENDANCE.ANOMALIES_TITLE' | translate"
                        [nzPopoverContent]="anomalyContent"
                        nzPopoverTrigger="click"
                      >
                        <nz-tag [nzColor]="complianceColor(sheet.compliance_status)">{{
                          complianceKey(sheet.compliance_status) | translate
                        }}</nz-tag>
                      </button>
                      <ng-template #anomalyContent>
                        @for (anomaly of row.anomalies; track anomaly.code) {
                          <div class="anomaly" data-test="anomaly">
                            <nz-tag
                              [nzColor]="anomaly.severity === 'violation' ? 'red' : 'orange'"
                              >{{ severityKey(anomaly.severity) | translate }}</nz-tag
                            >
                            <strong>{{ titleKey(anomaly.code) | translate }}</strong>
                            <div>{{ describeKey(anomaly.code) | translate: params(anomaly) }}</div>
                          </div>
                        }
                      </ng-template>
                    } @else {
                      <nz-tag
                        [nzColor]="complianceColor(sheet.compliance_status)"
                        data-test="compliance"
                        >{{ complianceKey(sheet.compliance_status) | translate }}</nz-tag
                      >
                    }
                    @if (sheet.status === 'validated') {
                      <nz-tag nzColor="blue">{{ statusKey(sheet.status) | translate }}</nz-tag>
                    }
                  }
                  @if (row.day.pending_corrections.length > 0) {
                    <nz-tag nzColor="gold" data-test="pending-correction">
                      {{ 'ATTENDANCE.PENDING_CORRECTION' | translate }}
                    </nz-tag>
                  }
                  @if (row.locked) {
                    <i
                      class="fa-solid fa-lock"
                      role="img"
                      data-test="locked"
                      [attr.aria-label]="'ATTENDANCE.CLOSED_FOR_PAYROLL' | translate"
                    ></i>
                  }
                </td>
                <td>
                  <div class="row-actions">
                    <button
                      nz-button
                      nzSize="small"
                      data-test="details"
                      (click)="openDetails(row)"
                    >
                      <i class="fa-solid fa-eye"></i>
                    </button>
                    @if (!row.locked && !row.future) {
                      <button
                        nz-button
                        nzSize="small"
                        data-test="correct"
                        (click)="openCorrection(row)"
                      >
                        {{ 'ATTENDANCE.CORRECT' | translate }}
                      </button>
                    }
                  </div>
                </td>
              </tr>
            }
            @if (store.totals(); as totals) {
              <tr class="totals" data-test="totals">
                <td colspan="3">{{ 'ATTENDANCE.TOTALS' | translate }}</td>
                <td class="num">{{ format(totals.scheduled_minutes) }}</td>
                <td class="num">{{ format(totals.worked_minutes) }}</td>
                <td class="num">{{ format(totals.break_minutes) }}</td>
                <td class="num">{{ signed(totals.delta_flextime_minutes) }}</td>
                @if (store.jurisdiction() === 'CH') {
                  <td class="num">{{ format(totals.ueberstunden_minutes) }}</td>
                  <td class="num">{{ format(totals.ueberzeit_minutes) }}</td>
                } @else {
                  <td class="num">{{ format(totals.italian_overtime_minutes) }}</td>
                }
                <td>{{ totals.meal_vouchers }}</td>
                <td colspan="2">{{ totals.anomaly_days }}</td>
              </tr>
            }
          </tbody>
        </nz-table>
      </nz-spin>
    </nz-card>

    @if (correctionDay(); as day) {
      <app-attendance-correction-modal
        [(open)]="correctionOpen"
        [date]="day.day.date"
        [simplified]="store.simplified()"
        [saving]="store.saving()"
        [defaultMode]="day.mode ?? 'on_site_office'"
        (submitted)="submitCorrection($event)"
      ></app-attendance-correction-modal>
    }

    <nz-drawer
      [nzVisible]="drawerOpen()"
      [nzWidth]="560"
      [nzTitle]="drawerTitle()"
      (nzOnClose)="closeDrawer()"
    >
      <ng-container *nzDrawerContent>
        <nz-spin [nzSpinning]="store.loadingDayDetails()">
          @if (store.dayDetailsError(); as failure) {
            <nz-alert nzType="error" nzShowIcon [nzMessage]="describe(failure)"></nz-alert>
          }

          @if (store.selectedDayDetails(); as details) {
            @if (details.timesheet; as ts) {
              <nz-descriptions nzBordered nzSize="small" [nzColumn]="2">
                <nz-descriptions-item [nzTitle]="'ATTENDANCE.COL_SCHEDULED' | translate">
                  {{ format(ts.scheduled_minutes) }}
                </nz-descriptions-item>
                <nz-descriptions-item [nzTitle]="'ATTENDANCE.COL_WORKED' | translate">
                  {{ format(ts.actual_worked_minutes) }}
                </nz-descriptions-item>
                <nz-descriptions-item [nzTitle]="'ATTENDANCE.COL_BREAK_TIME' | translate">
                  {{ format(ts.break_minutes) }}
                </nz-descriptions-item>
                <nz-descriptions-item [nzTitle]="'ATTENDANCE.COL_FLEXTIME' | translate">
                  {{ signed(ts.delta_flextime_minutes) }}
                </nz-descriptions-item>
              </nz-descriptions>
            }

            <div class="drawer-section">
              <h4>{{ 'ATTENDANCE.COL_PUNCHES' | translate }}</h4>
              @if (details.events.length === 0) {
                <p class="audit-meta">{{ 'ATTENDANCE.NO_PUNCHES_TODAY' | translate }}</p>
              } @else {
                <nz-timeline>
                  @for (ev of details.events; track ev.id) {
                    <nz-timeline-item>
                      <strong>{{ ev.occurred_at_local }}</strong>
                      —
                      {{ eventTypeKey(ev.event_type) | translate }}
                      <nz-tag>{{ sourceKey(ev.channel) | translate }}</nz-tag>
                      @if (ev.is_manual_correction) {
                        <nz-tag nzColor="gold">{{
                          'TIMBRATURE.SOURCE.MANUAL_ADJUSTMENT' | translate
                        }}</nz-tag>
                      }
                    </nz-timeline-item>
                  }
                </nz-timeline>
              }
            </div>

            <div class="drawer-section" data-test="audit-log-section">
              <h4>{{ 'TIMBRATURE.AUDIT_LOG.TITLE' | translate }}</h4>
              @if (details.audit_logs.length === 0) {
                <p class="audit-meta">—</p>
              } @else {
                <nz-timeline>
                  @for (log of details.audit_logs; track log.id) {
                    <nz-timeline-item>
                      <nz-tag [nzColor]="auditActionColor(log.action)">
                        {{ auditActionKey(log.action) | translate }}
                      </nz-tag>
                      <span class="audit-meta">{{ log.performed_at }}</span>
                      @if (log.reason) {
                        <div>{{ 'TIMBRATURE.AUDIT_LOG.REASON' | translate }}: {{ log.reason }}</div>
                      }
                      @if (log.ip_address) {
                        <div class="audit-meta">IP: {{ log.ip_address }}</div>
                      }
                    </nz-timeline-item>
                  }
                </nz-timeline>
              }
            </div>

            @if (selectedDetailRow(); as detailRow) {
              @if (!detailRow.locked && !detailRow.future) {
                <div class="drawer-section">
                  <button
                    nz-button
                    nzType="primary"
                    data-test="drawer-correct"
                    (click)="openCorrectionFromDrawer(detailRow)"
                  >
                    {{ 'ATTENDANCE.CORRECT' | translate }}
                  </button>
                </div>
              }
            }
          }
        </nz-spin>
      </ng-container>
    </nz-drawer>
  `,
})
export class AttendanceTimesheetComponent implements OnInit {
  readonly store = inject(TimesheetStore);
  readonly directory = inject(AttendanceDirectory);
  private readonly permissions = inject(PermissionsService);
  private readonly translate = inject(TranslateService);
  private readonly message = inject(NzMessageService);

  /** The personnel office reads the timesheet of any employee. */
  readonly manager = this.permissions.canRead('attendance');
  readonly self = SELF;
  readonly selected = signal<string>(SELF);
  readonly correctionOpen = signal(false);
  readonly correctionDay = signal<TimesheetRow | null>(null);
  readonly drawerOpen = signal(false);
  readonly selectedDetailRow = signal<TimesheetRow | null>(null);
  readonly drawerTitle = computed(() => {
    const row = this.selectedDetailRow();
    return row ? `${row.dayOfMonth} ${row.weekday} (${row.day.date})` : '';
  });
  /** Hours typed in the inline entry of a day, by date. */
  readonly typedHours = signal<Record<string, number | null>>({});

  readonly label = computed(() =>
    monthLabel(this.store.year(), this.store.month(), this.translate.locale()),
  );

  readonly rows = computed<TimesheetRow[]>(() => {
    const zone = this.store.timeZone();
    const today = todayIn(zone);
    const locale = this.translate.locale();
    const lockedMonth = this.store.closed();
    return this.store.days().map((day) => {
      const sheet = day.timesheet;
      const labels = dayLabel(day.date, locale);
      return {
        day,
        weekday: labels.weekday,
        dayOfMonth: labels.day,
        timeline: punchTimeline(day.events, zone),
        worked: sheet?.actual_worked_minutes ?? 0,
        breakMinutes: sheet?.break_minutes ?? 0,
        delta: sheet?.delta_flextime_minutes ?? 0,
        ueberstunden: sheet?.swiss_ueberstunden_minutes ?? 0,
        ueberzeit: sheet?.swiss_ueberzeit_minutes ?? 0,
        italianOvertime: sheet?.italian_overtime_minutes ?? 0,
        anomalies: sheet?.compliance_anomalies ?? [],
        locked: lockedMonth || sheet?.status === 'closed_for_payroll',
        future: day.date > today,
        mode: sheet?.work_mode ?? day.events[0]?.work_mode ?? null,
      };
    });
  });

  readonly regimeKey = computed(() => {
    const regime = this.store.regime();
    return regime
      ? enumKey('SECO_REGIME', regime)
      : enumKey('JURISDICTION', this.store.jurisdiction());
  });
  readonly regimeColor = computed(() => {
    const regime = this.store.regime();
    return regime === 'full_art_73' ? 'blue' : regime === null ? 'default' : 'geekblue';
  });
  readonly jurisdictionKey = computed(() => enumKey('JURISDICTION', this.store.jurisdiction()));
  readonly flextimeKey = computed(() => `ATTENDANCE.KPI_FLEXTIME_${this.store.jurisdiction()}`);

  ngOnInit(): void {
    void this.store.load();
    if (this.manager) {
      void this.directory.load();
    }
  }

  pickEmployee(id: string): void {
    this.selected.set(id);
    void this.store.setEmployee(id === SELF ? null : id);
  }

  goToday(): void {
    const now = new Date();
    const zone = this.store.timeZone();
    const [year, month] = todayIn(zone, now).split('-').map(Number);
    void this.store.setPeriod(year, month);
  }

  format(minutes: number): string {
    return formatMinutes(minutes);
  }

  signed(minutes: number): string {
    return formatSignedMinutes(minutes);
  }

  modeKey(mode: string): string {
    return enumKey('WORK_MODE', mode);
  }

  statusKey(status: string): string {
    return enumKey('TIMESHEET_STATUS', status);
  }

  complianceKey(status: string): string {
    return enumKey('COMPLIANCE_STATUS', status);
  }

  severityKey(severity: string): string {
    return enumKey('ANOMALY_SEVERITY', severity);
  }

  complianceColor(status: string): string {
    return status === 'violation' ? 'red' : status === 'warning' ? 'orange' : 'green';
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

  /** The daily duration of the simplified recording is typed by the employee for the own days only. */
  canEnterDay(row: TimesheetRow): boolean {
    return this.selected() === SELF && !row.locked && !row.future;
  }

  hoursOf(row: TimesheetRow): number | null {
    const typed = this.typedHours()[row.day.date];
    if (typed !== undefined) {
      return typed;
    }
    return row.worked > 0 ? minutesToHours(row.worked) : null;
  }

  setHours(date: string, hours: number | null): void {
    this.typedHours.update((current) => ({ ...current, [date]: hours }));
  }

  async saveDay(row: TimesheetRow): Promise<void> {
    const hours = this.hoursOf(row);
    if (hours === null || hours < 0 || hours > 24) {
      return;
    }
    const result = await this.store.recordDay(
      row.day.date,
      hoursToMinutes(hours),
      row.mode ?? 'on_site_office',
    );
    if (result.ok) {
      this.typedHours.update((current) =>
        Object.fromEntries(Object.entries(current).filter(([date]) => date !== row.day.date)),
      );
      this.message.success(this.translate.instant('ATTENDANCE.MSG_DAY_RECORDED'));
    } else {
      this.message.error(this.describe(result.error));
    }
  }

  openDetails(row: TimesheetRow): void {
    this.selectedDetailRow.set(row);
    this.drawerOpen.set(true);
    void this.store.loadDayDetails(row.day.date);
  }

  closeDrawer(): void {
    this.drawerOpen.set(false);
    this.store.clearDayDetails();
  }

  openCorrectionFromDrawer(row: TimesheetRow): void {
    this.closeDrawer();
    this.openCorrection(row);
  }

  eventTypeKey(type: string): string {
    return enumKey('EVENT_TYPE', type);
  }

  sourceKey(channel: string): string {
    switch (channel) {
      case 'mobile_app':
        return 'TIMBRATURE.SOURCE.MOBILE';
      case 'kiosk_badge_nfc_qr':
      case 'hardware_terminal_api':
        return 'TIMBRATURE.SOURCE.BADGE_RFID';
      case 'correction':
        return 'TIMBRATURE.SOURCE.MANUAL_ADJUSTMENT';
      default:
        return 'TIMBRATURE.SOURCE.WEB';
    }
  }

  auditActionKey(action: string): string {
    return `TIMBRATURE.AUDIT_LOG.ACTION_${action.toUpperCase()}`;
  }

  auditActionColor(action: string): string {
    switch (action) {
      case 'approved':
        return 'green';
      case 'rejected':
        return 'red';
      case 'rectified':
        return 'gold';
      default:
        return 'blue';
    }
  }

  openCorrection(row: TimesheetRow): void {
    this.correctionDay.set(row);
    this.correctionOpen.set(true);
  }

  async submitCorrection(payload: AttendanceCorrectionPayload): Promise<void> {
    const result = await this.store.requestCorrection(payload);
    if (result.ok) {
      this.correctionOpen.set(false);
      this.message.success(this.translate.instant('ATTENDANCE.MSG_CORRECTION_SENT'));
    } else {
      this.message.error(this.describe(result.error));
    }
  }
}
