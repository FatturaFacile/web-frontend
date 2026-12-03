import { Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  ATTENDANCE_PRESENCE_STATES,
  AttendanceApiService,
  AttendanceManualEntryPayload,
  AttendancePresence,
  AttendancePresenceEmployee,
  AttendancePresenceState,
  TranslateService,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { AttendanceAuditDrawerComponent } from './attendance-audit-drawer.component';
import { AttendanceDirectory } from './attendance-directory.service';
import { AttendanceManualEntryModalComponent } from './attendance-manual-entry-modal.component';
import { errorMessage, formatClock } from './attendance.util';

/** The presence board refreshes by itself, so the personnel office always sees the state of the last minute. */
export const PRESENCE_REFRESH_MS = 60_000;

const ALL = '';

const STATE_COLORS: Readonly<Record<AttendancePresenceState, string>> = {
  working: 'green',
  break: 'orange',
  out: 'default',
};

/**
 * Live presence of the team (personnel office): who is working, on a break or out, with the position check of the last
 * punch. From a row the office enters a missed punch (reason mandatory) or opens the immutable audit trail.
 */
@Component({
  selector: 'app-attendance-presence',
  imports: [
    FormsModule,
    TranslatePipe,
    PageHeaderComponent,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzSelectModule,
    NzSpinModule,
    NzStatisticModule,
    NzTableModule,
    NzTagModule,
    AttendanceAuditDrawerComponent,
    AttendanceManualEntryModalComponent,
  ],
  styles: `
    .totals {
      display: flex;
      gap: 24px;
      flex-wrap: wrap;
      margin-bottom: 16px;
    }
    .totals nz-statistic {
      cursor: pointer;
    }
    .toolbar {
      display: flex;
      gap: 12px;
      align-items: end;
      flex-wrap: wrap;
      margin-bottom: 16px;
    }
    .field {
      display: flex;
      flex-direction: column;
      gap: 4px;
      min-width: 200px;
    }
    .actions {
      display: flex;
      gap: 8px;
    }
  `,
  template: `
    <app-page-header
      [title]="'TIMBRATURE.PRESENCE.TITLE' | translate"
      [subtitle]="'TIMBRATURE.PRESENCE.SUBTITLE' | translate"
    ></app-page-header>

    <nz-card>
      @if (error(); as message) {
        <nz-alert nzType="error" [nzMessage]="message" data-test="presence-error"></nz-alert>
      }

      <div class="totals">
        @for (state of states; track state) {
          <nz-statistic
            [attr.data-test]="'total-' + state"
            [nzTitle]="stateKey(state) | translate"
            [nzValue]="totals()[state]"
            (click)="selectState(state)"
          ></nz-statistic>
        }
      </div>

      <div class="toolbar">
        <div class="field">
          <label for="presence-state">{{ 'TIMBRATURE.PRESENCE.FILTER_STATE' | translate }}</label>
          <nz-select
            nzId="presence-state"
            [ngModel]="state()"
            (ngModelChange)="selectState($event)"
          >
            <nz-option [nzValue]="all" [nzLabel]="'ATTENDANCE.FILTER_ALL' | translate"></nz-option>
            @for (option of states; track option) {
              <nz-option [nzValue]="option" [nzLabel]="stateKey(option) | translate"></nz-option>
            }
          </nz-select>
        </div>
        <div class="field">
          <label for="presence-department">{{
            'TIMBRATURE.PRESENCE.FILTER_DEPARTMENT' | translate
          }}</label>
          <nz-select
            nzId="presence-department"
            [ngModel]="departmentId()"
            (ngModelChange)="selectDepartment($event)"
          >
            <nz-option [nzValue]="all" [nzLabel]="'ATTENDANCE.FILTER_ALL' | translate"></nz-option>
            @for (department of directory.departments(); track department.id) {
              <nz-option [nzValue]="department.id" [nzLabel]="department.name"></nz-option>
            }
          </nz-select>
        </div>
        <button nz-button data-test="refresh" [nzLoading]="loading()" (click)="refresh()">
          {{ 'TIMBRATURE.PRESENCE.REFRESH' | translate }}
        </button>
      </div>

      <nz-spin [nzSpinning]="loading()">
        <nz-table
          #table
          nzSize="small"
          [nzData]="employees()"
          [nzShowPagination]="employees().length > 20"
          [nzPageSize]="20"
          [nzNoResult]="'TIMBRATURE.PRESENCE.EMPTY' | translate"
        >
          <thead>
            <tr>
              <th>{{ 'TIMBRATURE.PRESENCE.COL_EMPLOYEE' | translate }}</th>
              <th>{{ 'TIMBRATURE.PRESENCE.COL_STATE' | translate }}</th>
              <th>{{ 'TIMBRATURE.PRESENCE.COL_SINCE' | translate }}</th>
              <th>{{ 'TIMBRATURE.PRESENCE.COL_GEOFENCE' | translate }}</th>
              <th>{{ 'TIMBRATURE.PRESENCE.COL_ACTIONS' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (row of table.data; track row.employee_id) {
              <tr data-test="presence-row">
                <td>
                  {{ row.full_name }}
                  @if (row.employee_number) {
                    <small>({{ row.employee_number }})</small>
                  }
                </td>
                <td>
                  <nz-tag [nzColor]="color(row.state)" data-test="presence-state">{{
                    stateKey(row.state) | translate
                  }}</nz-tag>
                </td>
                <td>{{ since(row) }}</td>
                <td>
                  @if (row.is_within_geofence === true) {
                    <nz-tag nzColor="green">{{
                      'TIMBRATURE.PRESENCE.GEOFENCE_INSIDE' | translate
                    }}</nz-tag>
                  } @else if (row.is_within_geofence === false) {
                    <nz-tag nzColor="red">{{
                      'TIMBRATURE.PRESENCE.GEOFENCE_OUTSIDE' | translate
                    }}</nz-tag>
                  } @else {
                    –
                  }
                </td>
                <td>
                  <div class="actions">
                    <button
                      nz-button
                      nzSize="small"
                      data-test="add-punch"
                      (click)="openManual(row)"
                    >
                      {{ 'TIMBRATURE.PRESENCE.ADD_PUNCH' | translate }}
                    </button>
                    <button
                      nz-button
                      nzSize="small"
                      data-test="view-audit"
                      (click)="openAudit(row)"
                    >
                      {{ 'TIMBRATURE.PRESENCE.VIEW_AUDIT' | translate }}
                    </button>
                  </div>
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
      </nz-spin>
    </nz-card>

    @if (selected(); as employee) {
      <app-attendance-manual-entry-modal
        [(open)]="manualOpen"
        [employeeId]="employee.employee_id"
        [employeeName]="employee.full_name"
        [saving]="saving()"
        (submitted)="saveManual($event)"
      ></app-attendance-manual-entry-modal>
      <app-attendance-audit-drawer
        [(open)]="auditOpen"
        [employeeId]="employee.employee_id"
        [employeeName]="employee.full_name"
      ></app-attendance-audit-drawer>
    }
  `,
})
export class AttendancePresenceComponent implements OnInit {
  private readonly api = inject(AttendanceApiService);
  private readonly translate = inject(TranslateService);
  private readonly message = inject(NzMessageService);
  private readonly destroyRef = inject(DestroyRef);
  readonly directory = inject(AttendanceDirectory);

  readonly states = ATTENDANCE_PRESENCE_STATES;
  readonly all = ALL;

  readonly presence = signal<AttendancePresence | null>(null);
  readonly state = signal<AttendancePresenceState | typeof ALL>(ALL);
  readonly departmentId = signal(ALL);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly selected = signal<AttendancePresenceEmployee | null>(null);
  readonly manualOpen = signal(false);
  readonly auditOpen = signal(false);

  readonly employees = computed(() => this.presence()?.employees ?? []);
  readonly totals = computed(() => this.presence()?.totals ?? { working: 0, break: 0, out: 0 });

  ngOnInit(): void {
    void this.directory.load();
    this.refresh();
    const timer = setInterval(() => this.refresh(), PRESENCE_REFRESH_MS);
    this.destroyRef.onDestroy(() => clearInterval(timer));
  }

  stateKey(state: string): string {
    return `TIMBRATURE.PRESENCE.STATE_${state.toUpperCase()}`;
  }

  color(state: AttendancePresenceState): string {
    return STATE_COLORS[state];
  }

  /** `HH:mm` since when the employee is in the state, or a dash while out. */
  since(row: AttendancePresenceEmployee): string {
    return row.since === null ? '–' : formatClock(row.since, 'Europe/Zurich');
  }

  selectState(state: AttendancePresenceState | typeof ALL): void {
    this.state.set(this.state() === state ? ALL : state);
    this.refresh();
  }

  selectDepartment(departmentId: string): void {
    this.departmentId.set(departmentId);
    this.refresh();
  }

  refresh(): void {
    this.loading.set(true);
    const state = this.state();
    const department = this.departmentId();
    this.api
      .getPresence(state === ALL ? undefined : state, department === ALL ? undefined : department)
      .subscribe({
        next: (response) => {
          this.presence.set(response.data);
          this.error.set(null);
          this.loading.set(false);
        },
        error: (error: unknown) => {
          this.error.set(this.describe(error));
          this.loading.set(false);
        },
      });
  }

  openManual(row: AttendancePresenceEmployee): void {
    this.selected.set(row);
    this.manualOpen.set(true);
  }

  openAudit(row: AttendancePresenceEmployee): void {
    this.selected.set(row);
    this.auditOpen.set(true);
  }

  saveManual(payload: AttendanceManualEntryPayload): void {
    this.saving.set(true);
    this.api.createManualEntry(payload).subscribe({
      next: () => {
        this.saving.set(false);
        this.manualOpen.set(false);
        this.message.success(this.translate.instant('TIMBRATURE.PRESENCE.MSG_MANUAL_SAVED'));
        this.refresh();
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.message.error(this.describe(error));
      },
    });
  }

  private describe(error: unknown): string {
    return errorMessage(error, (key, params) => this.translate.instant(key, params));
  }
}
