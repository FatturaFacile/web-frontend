import {
  Component,
  computed,
  DestroyRef,
  inject,
  linkedSignal,
  OnInit,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  ATTENDANCE_WORK_MODES,
  AttendancePosition,
  AttendancePunchType,
  AttendanceWorkMode,
  TranslateService,
} from '@core';
import { TranslatePipe } from '@shared';
import { ClockStore } from './attendance-clock.store';
import { ATTENDANCE_POSITION_READER } from './attendance-position';
import {
  checkGeofence,
  enumKey,
  errorMessage,
  formatMinutes,
  formatSignedMinutes,
  formatTimer,
  geofenceBadge,
  GeofenceCheck,
  hoursToMinutes,
  openIntervalSeconds,
  punchTimeline,
  teleworkFill,
  teleworkTone,
  todayIn,
  workedSeconds,
} from './attendance.util';

const TONE_COLORS = { normal: '#52c41a', warning: '#faad14', exceeded: '#f5222d' } as const;

/**
 * The quick clock of an employee: a live timer, the punch buttons, the work mode, the optional position check and the
 * balances. Used by `/attendance/clock` and reusable as a dashboard widget. The position is read only when a button is
 * clicked and is never kept: the API stores what it needs to verify the geofence.
 */
@Component({
  selector: 'app-attendance-clock-widget',
  imports: [
    FormsModule,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzInputModule,
    NzProgressModule,
    NzSelectModule,
    NzSpinModule,
    NzStatisticModule,
    NzSwitchModule,
    NzTagModule,
  ],
  providers: [ClockStore],
  styles: `
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
      gap: 16px;
      margin-top: 16px;
    }
    .timer {
      font-size: 48px;
      font-weight: 600;
      font-variant-numeric: tabular-nums;
      line-height: 1.2;
    }
    .clock-header {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      margin-bottom: 12px;
    }
    .digital-clock {
      font-size: 24px;
      font-weight: 600;
      font-variant-numeric: tabular-nums;
      opacity: 0.85;
    }
    .row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 12px;
      margin-bottom: 12px;
    }
    .field {
      display: flex;
      flex-direction: column;
      gap: 4px;
      min-width: 220px;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin: 16px 0;
    }
    .actions button {
      min-width: 150px;
      height: 44px;
    }
    .notice {
      font-size: 12px;
      opacity: 0.75;
      margin: 4px 0 0;
    }
    .switch-row {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .timeline {
      font-variant-numeric: tabular-nums;
    }
  `,
  template: `
    <nz-spin [nzSpinning]="store.loading()">
      @if (store.loadError(); as failure) {
        <nz-alert
          nzType="error"
          nzShowIcon
          class="feedback"
          [nzMessage]="describe(failure)"
          data-test="load-error"
        ></nz-alert>
        <button nz-button class="retry" (click)="store.load()">
          {{ 'ATTENDANCE.RETRY' | translate }}
        </button>
      }

      @if (store.status(); as status) {
        <nz-card>
          <div class="clock-header">
            <div class="row" style="margin-bottom: 0">
              <nz-tag [nzColor]="stateColor()" data-test="state">{{ stateKey() | translate }}</nz-tag>
              <nz-tag>{{ regimeKey() | translate }}</nz-tag>
              <span>{{ status.employee.full_name }}</span>
            </div>
            <div class="digital-clock" data-test="digital-clock">{{ digitalClock() }}</div>
          </div>

          @if (store.simplified()) {
            <nz-alert
              nzType="info"
              nzShowIcon
              [nzMessage]="'ATTENDANCE.SIMPLIFIED_TITLE' | translate"
              [nzDescription]="'ATTENDANCE.SIMPLIFIED_HINT' | translate"
              data-test="simplified-hint"
            ></nz-alert>
            <div class="row" style="margin-top: 16px">
              <div class="field">
                <label for="clock-day-date">{{ 'ATTENDANCE.SIMPLIFIED_DATE' | translate }}</label>
                <input
                  nz-input
                  id="clock-day-date"
                  type="date"
                  [max]="today()"
                  [ngModel]="dayDate()"
                  (ngModelChange)="dayDate.set($event)"
                />
              </div>
              <div class="field">
                <label for="clock-day-hours">{{ 'ATTENDANCE.SIMPLIFIED_HOURS' | translate }}</label>
                <input
                  nz-input
                  id="clock-day-hours"
                  type="number"
                  min="0"
                  max="24"
                  step="0.25"
                  [ngModel]="dayHours()"
                  (ngModelChange)="dayHours.set($event)"
                />
              </div>
              <div class="field">
                <label for="clock-work-mode">{{ 'ATTENDANCE.WORK_MODE' | translate }}</label>
                <nz-select
                  nzId="clock-work-mode"
                  [ngModel]="mode()"
                  (ngModelChange)="mode.set($event)"
                >
                  @for (option of modes(); track option.value) {
                    <nz-option
                      [nzValue]="option.value"
                      [nzLabel]="option.key | translate"
                      [nzDisabled]="option.disabled"
                    ></nz-option>
                  }
                </nz-select>
              </div>
              <button
                nz-button
                nzType="primary"
                data-test="record-day"
                [disabled]="!dayValid() || store.acting()"
                (click)="recordDay()"
              >
                {{ 'ATTENDANCE.SIMPLIFIED_SAVE' | translate }}
              </button>
            </div>
          } @else {
            <div
              class="timer"
              role="timer"
              data-test="timer"
              [attr.aria-label]="'ATTENDANCE.TIMER_LABEL' | translate"
            >
              {{ timer() }}
            </div>
            @if (store.state() === 'on_break') {
              <p class="notice" data-test="break-timer">
                {{ 'ATTENDANCE.BREAK_RUNNING' | translate: { elapsed: breakTimer() } }}
              </p>
            }
            @if (status.required_break_minutes > 0) {
              <p class="notice" data-test="break-info">
                @if (status.remaining_break_minutes > 0) {
                  {{
                    'ATTENDANCE.BREAK_REMAINING'
                      | translate
                        : {
                            required: format(status.required_break_minutes),
                            remaining: format(status.remaining_break_minutes),
                          }
                  }}
                } @else {
                  {{
                    'ATTENDANCE.BREAK_DONE'
                      | translate: { required: format(status.required_break_minutes) }
                  }}
                }
              </p>
            }

            <div class="row" style="margin-top: 16px">
              <div class="field">
                <label for="clock-work-mode">{{ 'ATTENDANCE.WORK_MODE' | translate }}</label>
                <nz-select
                  nzId="clock-work-mode"
                  [ngModel]="mode()"
                  (ngModelChange)="mode.set($event)"
                >
                  @for (option of modes(); track option.value) {
                    <nz-option
                      [nzValue]="option.value"
                      [nzLabel]="option.key | translate"
                      [nzDisabled]="option.disabled"
                    ></nz-option>
                  }
                </nz-select>
              </div>
              @if (usesLocation()) {
                <label class="switch-row" for="clock-use-location">
                  <nz-switch
                    nzId="clock-use-location"
                    [ngModel]="locationOn()"
                    (ngModelChange)="locationOn.set($event)"
                  ></nz-switch>
                  {{ 'ATTENDANCE.LOCATION_USE' | translate }}
                </label>
                <button
                  nz-button
                  data-test="check-position"
                  [disabled]="checking()"
                  (click)="checkPosition()"
                >
                  {{ 'ATTENDANCE.LOCATION_CHECK' | translate }}
                </button>
              }
            </div>

            <p class="notice" data-test="privacy-notice">
              {{
                (usesLocation() ? 'TIMBRATURE.PRIVACY.GPS_DISCLOSURE' : 'ATTENDANCE.LOCATION_REMOTE_NOTE')
                  | translate
              }}
            </p>

            @if (usesLocation() && locationOn() && !store.gpsConsentAccepted()) {
              <nz-alert
                nzType="info"
                nzShowIcon
                style="margin-top: 8px"
                data-test="gps-consent-banner"
                [nzMessage]="'TIMBRATURE.PRIVACY.GPS_DISCLOSURE' | translate"
                [nzAction]="consentAction"
              ></nz-alert>
              <ng-template #consentAction>
                <button
                  nz-button
                  nzSize="small"
                  nzType="primary"
                  data-test="accept-gps-consent"
                  [disabled]="store.acting()"
                  (click)="acceptGpsConsent()"
                >
                  {{ 'TIMBRATURE.PRIVACY.ACCEPT_CONSENT' | translate }}
                </button>
              </ng-template>
            }

            @if (precheck(); as check) {
              <nz-alert
                class="feedback"
                [nzType]="check.state === 'inside' ? 'success' : 'warning'"
                nzShowIcon
                [nzMessage]="precheckText(check)"
                data-test="precheck"
              ></nz-alert>
            }

            <div class="actions" data-test="actions">
              @for (action of store.allowedActions(); track action) {
                <button
                  nz-button
                  [nzType]="action === 'clock_in' || action === 'break_end' ? 'primary' : 'default'"
                  [nzDanger]="action === 'clock_out'"
                  [attr.data-test]="'punch-' + action"
                  [disabled]="store.acting()"
                  (click)="punch(action)"
                >
                  {{ eventKey(action) | translate }}
                </button>
              }
            </div>
          }

          @if (store.lastEvent(); as event) {
            <div class="row" data-test="last-punch">
              <span>{{ 'ATTENDANCE.LAST_PUNCH' | translate }}:</span>
              <strong>{{ eventKey(event.event_type) | translate }}</strong>
              <nz-tag [nzColor]="badgeColor()" data-test="geofence-badge">{{
                badgeKey() | translate
              }}</nz-tag>
            </div>
          }

          <div class="row">
            <span>{{ 'ATTENDANCE.TODAY_PUNCHES' | translate }}:</span>
            <span class="timeline" data-test="timeline">{{
              timeline() || ('ATTENDANCE.NO_PUNCHES_TODAY' | translate)
            }}</span>
          </div>
        </nz-card>

        <div class="grid" data-test="kpis">
          <nz-card>
            <nz-statistic
              [nzTitle]="'ATTENDANCE.COL_WORKED' | translate"
              [nzValue]="format(status.live_worked_minutes)"
            ></nz-statistic>
          </nz-card>
          <nz-card>
            <nz-statistic
              [nzTitle]="'ATTENDANCE.COL_SCHEDULED' | translate"
              [nzValue]="format(store.contractualDailyMinutes())"
            ></nz-statistic>
          </nz-card>
          <nz-card>
            <nz-statistic
              [nzTitle]="flextimeKey() | translate"
              [nzValue]="signed(status.time_bank.gleitzeit_balance_minutes)"
            ></nz-statistic>
            <p class="notice">{{ 'ATTENDANCE.KPI_BALANCE_HINT' | translate }}</p>
          </nz-card>
          @if (
            status.profile.jurisdiction === 'CH' ||
            status.time_bank.ueberzeit_arg_balance_minutes !== 0
          ) {
            <nz-card>
              <nz-statistic
                [nzTitle]="'ATTENDANCE.KPI_UEBERZEIT' | translate"
                [nzValue]="signed(status.time_bank.ueberzeit_arg_balance_minutes)"
              ></nz-statistic>
            </nz-card>
          }
          <nz-card>
            <nz-statistic
              [nzTitle]="'ATTENDANCE.KPI_MEAL_VOUCHERS' | translate"
              [nzValue]="status.meal_vouchers_month"
            ></nz-statistic>
          </nz-card>
          @if (status.telework.applicable) {
            <nz-card data-test="telework">
              <div>{{ 'ATTENDANCE.KPI_TELEWORK' | translate }}</div>
              <nz-progress
                [nzPercent]="teleworkPercent()"
                [nzStrokeColor]="teleworkColor()"
                [nzFormat]="teleworkFormat"
                [attr.aria-label]="'ATTENDANCE.KPI_TELEWORK' | translate"
              ></nz-progress>
              <p class="notice">
                {{
                  'ATTENDANCE.KPI_TELEWORK_HINT'
                    | translate
                      : {
                          percentage: status.telework.percentage,
                          maximum: status.telework.maximum_percentage,
                          days: status.telework.telework_days,
                          working: status.telework.working_days,
                        }
                }}
              </p>
            </nz-card>
          }
        </div>
      }
    </nz-spin>
  `,
})
export class AttendanceClockWidgetComponent implements OnInit {
  readonly store = inject(ClockStore);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);
  private readonly readPosition = inject(ATTENDANCE_POSITION_READER);

  /** Ticks every second so the timer runs without polling the API. */
  readonly now = signal(Date.now());
  /** The work mode of the next punch: the one of the running shift, otherwise the office. */
  readonly mode = linkedSignal<AttendanceWorkMode>(
    () => this.store.status()?.work_mode ?? 'on_site_office',
  );
  /** Whether the position is read at the click; on by default when the establishment requires it on site. */
  readonly locationOn = linkedSignal<boolean>(() => this.store.geofencingRequired());
  readonly checking = signal(false);
  readonly precheck = signal<GeofenceCheck | null>(null);
  readonly dayDate = linkedSignal<string>(() => todayIn(this.store.timeZone()));
  readonly dayHours = signal<number | null>(null);

  readonly today = computed(() => todayIn(this.store.timeZone()));

  readonly modes = computed(() => {
    const remoteAllowed = this.store.remoteAllowed();
    return ATTENDANCE_WORK_MODES.map((value) => ({
      value,
      key: enumKey('WORK_MODE', value),
      disabled: value === 'remote_smart_working' && !remoteAllowed,
    }));
  });

  /** The position is never asked for remote working. */
  readonly usesLocation = computed(() => this.mode() !== 'remote_smart_working');

  readonly timer = computed(() => {
    const status = this.store.status();
    return status
      ? formatTimer(workedSeconds(status, this.now(), this.store.serverOffsetMs()))
      : formatTimer(0);
  });

  readonly digitalClock = computed(() => {
    const serverNow = this.now() + this.store.serverOffsetMs();
    try {
      return new Intl.DateTimeFormat(undefined, {
        timeZone: this.store.timeZone(),
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
      }).format(new Date(serverNow));
    } catch {
      return new Date(serverNow).toISOString().slice(11, 19);
    }
  });

  readonly breakTimer = computed(() => {
    const status = this.store.status();
    return status
      ? formatTimer(openIntervalSeconds(status, this.now(), this.store.serverOffsetMs()))
      : '';
  });

  readonly timeline = computed(() => {
    const status = this.store.status();
    return status ? punchTimeline(status.events, status.timezone) : '';
  });

  readonly dayValid = computed(() => {
    const hours = this.dayHours();
    return hours !== null && hours >= 0 && hours <= 24 && this.dayDate() !== '';
  });

  readonly stateKey = computed(() => enumKey('CLOCK_STATE', this.store.state()));
  readonly stateColor = computed(() => {
    const state = this.store.state();
    return state === 'working' ? 'green' : state === 'on_break' ? 'orange' : 'default';
  });
  readonly regimeKey = computed(() => {
    const regime = this.store.status()?.seco_regime;
    return regime
      ? enumKey('SECO_REGIME', regime)
      : enumKey('JURISDICTION', this.store.status()?.profile.jurisdiction ?? 'CH');
  });
  readonly flextimeKey = computed(
    () => `ATTENDANCE.KPI_FLEXTIME_${this.store.status()?.profile.jurisdiction ?? 'CH'}`,
  );

  readonly badge = computed(() => geofenceBadge(this.store.lastEvent()));
  readonly badgeKey = computed(() => enumKey('GEOFENCE_BADGE', this.badge()));
  readonly badgeColor = computed(() => {
    const badge = this.badge();
    return badge === 'inside' || badge === 'wifi'
      ? 'green'
      : badge === 'outside'
        ? 'red'
        : 'default';
  });

  readonly teleworkPercent = computed(() => {
    const telework = this.store.status()?.telework;
    return telework ? teleworkFill(telework) : 0;
  });
  readonly teleworkColor = computed(() => {
    const telework = this.store.status()?.telework;
    return telework ? TONE_COLORS[teleworkTone(telework)] : TONE_COLORS.normal;
  });
  /** The label inside the bar shows the quota used: the numbers are not text of the interface. */
  readonly teleworkFormat = (): string => {
    const telework = this.store.status()?.telework;
    return telework ? `${telework.percentage}% / ${telework.maximum_percentage}%` : '';
  };

  constructor() {
    const timerId = setInterval(() => this.now.set(Date.now()), 1000);
    inject(DestroyRef).onDestroy(() => clearInterval(timerId));
  }

  ngOnInit(): void {
    void this.store.load();
  }

  eventKey(type: string): string {
    return enumKey('EVENT_TYPE', type);
  }

  format(minutes: number): string {
    return formatMinutes(minutes);
  }

  signed(minutes: number): string {
    return formatSignedMinutes(minutes);
  }

  describe(error: unknown): string {
    return errorMessage(error, (key, params) => this.translate.instant(key, params));
  }

  precheckText(check: GeofenceCheck): string {
    if (check.state === 'no_sites' || check.site === null) {
      return this.translate.instant('ATTENDANCE.PRECHECK_NO_SITES');
    }
    return this.translate.instant(
      check.state === 'inside' ? 'ATTENDANCE.PRECHECK_INSIDE' : 'ATTENDANCE.PRECHECK_OUTSIDE',
      {
        site: check.site.name,
        distance: check.distance_meters ?? 0,
        radius: check.site.radius_meters,
      },
    );
  }

  /** Reads the position once (a click) and compares it with the active sites; nothing is kept but the verdict. */
  async checkPosition(): Promise<void> {
    this.checking.set(true);
    const position = await this.readPosition();
    this.checking.set(false);
    if (position === null) {
      this.precheck.set(null);
      this.message.warning(this.translate.instant('ATTENDANCE.LOCATION_UNAVAILABLE'));
      return;
    }
    this.precheck.set(checkGeofence(position, this.store.sites()));
  }

  async acceptGpsConsent(): Promise<void> {
    const result = await this.store.acceptGpsConsent();
    if (result.ok) {
      this.message.success(this.translate.instant('TIMBRATURE.PRIVACY.ACCEPT_CONSENT'));
    } else {
      this.message.error(this.describe(result.error));
    }
  }

  async punch(action: AttendancePunchType | 'simplified_daily_entry'): Promise<void> {
    if (action === 'simplified_daily_entry') {
      return;
    }
    const mode = this.mode();
    let position: AttendancePosition | null = null;
    if (this.usesLocation() && this.locationOn()) {
      position = await this.readPosition();
      if (position === null) {
        this.message.warning(this.translate.instant('ATTENDANCE.LOCATION_UNAVAILABLE'));
      }
    }
    const result = await this.store.punch(action, mode, position);
    if (result.ok) {
      this.precheck.set(null);
      this.message.success(
        this.translate.instant(
          this.store.lastDuplicate()
            ? 'ATTENDANCE.MSG_PUNCH_DUPLICATE'
            : 'ATTENDANCE.MSG_PUNCH_RECORDED',
        ),
      );
    } else {
      this.message.error(this.describe(result.error));
    }
  }

  async recordDay(): Promise<void> {
    const hours = this.dayHours();
    if (hours === null || !this.dayValid()) {
      return;
    }
    const result = await this.store.recordDay(this.dayDate(), hoursToMinutes(hours), this.mode());
    if (result.ok) {
      this.dayHours.set(null);
      this.message.success(this.translate.instant('ATTENDANCE.MSG_DAY_RECORDED'));
    } else {
      this.message.error(this.describe(result.error));
    }
  }
}
