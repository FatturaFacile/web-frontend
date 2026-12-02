import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  ATTENDANCE_TIME_BANK_BUCKETS,
  ATTENDANCE_TIME_BANK_TRANSACTION_TYPES,
  AttendanceTimeBankAdjustmentPayload,
  AttendanceTimeBankBucket,
  PermissionsService,
  TranslateService,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { AttendanceDirectory } from './attendance-directory.service';
import { HoursBankStore } from './attendance-hours-bank.store';
import { enumKey, errorMessage, formatSignedMinutes } from './attendance.util';

const ALL = '';
const ADJUSTMENT_TYPES: NonNullable<AttendanceTimeBankAdjustmentPayload['type']>[] = [
  'accrual',
  'usage',
  'payroll_payout',
  'manual_adjustment',
  'monthly_close',
];

/**
 * `/attendance/hours-bank`: Hours Bank (`Banca Ore / Gleitzeit`) ledger with running balance,
 * filters, manual adjustment modal, and link to monthly closing.
 */
@Component({
  selector: 'app-attendance-hours-bank',
  imports: [
    FormsModule,
    RouterLink,
    PageHeaderComponent,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzSelectModule,
    NzSpinModule,
    NzStatisticModule,
    NzTableModule,
    NzTagModule,
  ],
  providers: [HoursBankStore],
  styles: `
    .kpis {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: 16px;
      margin-bottom: 16px;
    }
    .toolbar {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      gap: 12px;
      margin-bottom: 16px;
    }
    .field {
      display: flex;
      flex-direction: column;
      gap: 4px;
      min-width: 180px;
    }
    .num {
      text-align: right;
      font-variant-numeric: tabular-nums;
    }
    .positive {
      color: #389e0d;
    }
    .negative {
      color: #cf1322;
    }
    .modal-form {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
  `,
  template: `
    <app-page-header
      [title]="'TIMBRATURE.HOURS_BANK.TITLE' | translate"
      [subtitle]="'ATTENDANCE.KPI_BALANCE_HINT' | translate"
    ></app-page-header>

    <nz-spin [nzSpinning]="store.loading()">
      @if (store.loadError(); as failure) {
        <nz-alert
          nzType="error"
          nzShowIcon
          style="margin-bottom: 16px"
          [nzMessage]="describe(failure)"
        ></nz-alert>
      }

      @if (store.ledger(); as ledger) {
        <div class="kpis" data-test="hours-bank-kpis">
          <nz-card>
            <nz-statistic
              [nzTitle]="'ATTENDANCE.KPI_FLEXTIME_CH' | translate"
              [nzValue]="signed(ledger.gleitzeit_balance_minutes)"
            ></nz-statistic>
          </nz-card>
          <nz-card>
            <nz-statistic
              [nzTitle]="'ATTENDANCE.KPI_UEBERZEIT' | translate"
              [nzValue]="signed(ledger.ueberzeit_arg_balance_minutes)"
            ></nz-statistic>
          </nz-card>
          @if (store.telework(); as tw) {
            @if (tw.applicable) {
              <nz-card>
                <nz-statistic
                  [nzTitle]="'ATTENDANCE.KPI_TELEWORK' | translate"
                  [nzValue]="tw.percentage + '%'"
                ></nz-statistic>
              </nz-card>
            }
          }
        </div>
      }

      <nz-card>
        <div class="toolbar">
          @if (manager) {
            <div class="field">
              <label for="hb-employee">{{ 'ATTENDANCE.EMPLOYEE' | translate }}</label>
              <nz-select
                nzId="hb-employee"
                nzShowSearch
                [nzLoading]="directory.loading()"
                [ngModel]="store.employeeId()"
                (ngModelChange)="store.setEmployee($event)"
              >
                <nz-option nzValue="me" [nzLabel]="'ATTENDANCE.MY_TIMESHEET' | translate"></nz-option>
                @for (employee of directory.employees(); track employee.id) {
                  <nz-option
                    [nzValue]="employee.id"
                    [nzLabel]="employee.name + ' (' + employee.number + ')'"
                  ></nz-option>
                }
              </nz-select>
            </div>
          }

          <div class="field">
            <label for="hb-bucket">{{ 'ATTENDANCE.KPI_FLEXTIME_IT' | translate }}</label>
            <nz-select
              nzId="hb-bucket"
              [ngModel]="store.bucket()"
              (ngModelChange)="store.setFilters({ bucket: $event })"
            >
              <nz-option [nzValue]="all" [nzLabel]="'ATTENDANCE.FILTER_ALL' | translate"></nz-option>
              @for (b of buckets; track b) {
                <nz-option [nzValue]="b" [nzLabel]="bucketKey(b) | translate"></nz-option>
              }
            </nz-select>
          </div>

          <div class="field">
            <label for="hb-type">{{ 'ATTENDANCE.COL_STATUS' | translate }}</label>
            <nz-select
              nzId="hb-type"
              [ngModel]="store.type()"
              (ngModelChange)="store.setFilters({ type: $event })"
            >
              <nz-option [nzValue]="all" [nzLabel]="'ATTENDANCE.FILTER_ALL' | translate"></nz-option>
              @for (t of transactionTypes; track t) {
                <nz-option [nzValue]="t" [nzLabel]="typeKey(t) | translate"></nz-option>
              }
            </nz-select>
          </div>

          <div class="field">
            <label for="hb-from">{{ 'ATTENDANCE.AUDIT_FROM' | translate }}</label>
            <input
              nz-input
              id="hb-from"
              type="date"
              [ngModel]="store.from()"
              (ngModelChange)="store.setFilters({ from: $event })"
            />
          </div>

          <div class="field">
            <label for="hb-to">{{ 'ATTENDANCE.AUDIT_TO' | translate }}</label>
            <input
              nz-input
              id="hb-to"
              type="date"
              [ngModel]="store.to()"
              (ngModelChange)="store.setFilters({ to: $event })"
            />
          </div>

          @if (manager) {
            <button
              nz-button
              nzType="primary"
              data-test="open-adjust-modal"
              [disabled]="!canAdjust()"
              (click)="openAdjustModal()"
            >
              {{ 'TIMBRATURE.HOURS_BANK.MANUAL_ADJUSTMENT' | translate }}
            </button>
            <a nz-button routerLink="/attendance/approvals" data-test="go-monthly-close">
              {{ 'TIMBRATURE.HOURS_BANK.MONTHLY_CLOSE' | translate }}
            </a>
          }
        </div>

        <nz-table
          #ledgerTable
          nzSize="small"
          [nzData]="store.transactions()"
          [nzFrontPagination]="false"
          [nzTotal]="store.total()"
          [nzPageIndex]="store.page()"
          [nzPageSize]="store.perPage()"
          (nzPageIndexChange)="store.setPage($event)"
        >
          <thead>
            <tr>
              <th>{{ 'ATTENDANCE.COL_DATE' | translate }}</th>
              <th>{{ 'ATTENDANCE.KPI_FLEXTIME_IT' | translate }}</th>
              <th>{{ 'ATTENDANCE.COL_STATUS' | translate }}</th>
              <th class="num">{{ 'ATTENDANCE.COL_FLEXTIME' | translate }}</th>
              <th class="num">{{ 'TIMBRATURE.HOURS_BANK.BALANCE_AFTER' | translate }}</th>
              <th>{{ 'ATTENDANCE.CORRECTION_REASON' | translate }}</th>
              <th>{{ 'ATTENDANCE.CORRECTION_NOTES' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (tx of ledgerTable.data; track tx.id) {
              <tr data-test="ledger-row">
                <td>{{ tx.effective_date }}</td>
                <td>
                  <nz-tag>{{ bucketKey(tx.bucket) | translate }}</nz-tag>
                </td>
                <td>
                  <nz-tag [nzColor]="typeColor(tx.type)">{{ typeKey(tx.type) | translate }}</nz-tag>
                </td>
                <td class="num" [class.positive]="tx.minutes > 0" [class.negative]="tx.minutes < 0">
                  {{ signed(tx.minutes) }}
                </td>
                <td class="num">{{ signed(tx.balance_after_minutes) }}</td>
                <td>{{ tx.reason_code ?? '—' }}</td>
                <td>{{ tx.notes ?? '—' }}</td>
              </tr>
            }
          </tbody>
        </nz-table>
      </nz-card>
    </nz-spin>

    <nz-modal
      [nzVisible]="adjustOpen()"
      [nzTitle]="'TIMBRATURE.HOURS_BANK.MANUAL_ADJUSTMENT' | translate"
      [nzOkLoading]="store.saving()"
      [nzOkDisabled]="!adjustValid()"
      [nzOkText]="'ATTENDANCE.SAVE' | translate"
      [nzCancelText]="'ATTENDANCE.CANCEL' | translate"
      (nzOnCancel)="adjustOpen.set(false)"
      (nzOnOk)="submitAdjustment()"
    >
      <ng-container *nzModalContent>
        <div class="modal-form">
          <div class="field">
            <label for="adj-bucket">{{ 'ATTENDANCE.KPI_FLEXTIME_IT' | translate }}</label>
            <nz-select nzId="adj-bucket" [ngModel]="adjBucket()" (ngModelChange)="adjBucket.set($event)">
              @for (b of buckets; track b) {
                <nz-option [nzValue]="b" [nzLabel]="bucketKey(b) | translate"></nz-option>
              }
            </nz-select>
          </div>
          <div class="field">
            <label for="adj-type">{{ 'ATTENDANCE.COL_STATUS' | translate }}</label>
            <nz-select nzId="adj-type" [ngModel]="adjType()" (ngModelChange)="adjType.set($event)">
              @for (t of adjustmentTypes; track t) {
                <nz-option [nzValue]="t" [nzLabel]="typeKey(t) | translate"></nz-option>
              }
            </nz-select>
          </div>
          <div class="field">
            <label for="adj-minutes">{{ 'ATTENDANCE.COL_APPROVED_MINUTES' | translate }}</label>
            <nz-input-number
              nzId="adj-minutes"
              [nzMin]="-60000"
              [nzMax]="60000"
              [ngModel]="adjMinutes()"
              (ngModelChange)="adjMinutes.set($event)"
            ></nz-input-number>
          </div>
          <div class="field">
            <label for="adj-date">{{ 'ATTENDANCE.COL_DATE' | translate }}</label>
            <input
              nz-input
              id="adj-date"
              type="date"
              [ngModel]="adjDate()"
              (ngModelChange)="adjDate.set($event)"
            />
          </div>
          <div class="field">
            <label for="adj-reason">{{ 'TIMBRATURE.AUDIT_LOG.REASON' | translate }}</label>
            <input
              nz-input
              id="adj-reason"
              maxlength="60"
              [ngModel]="adjReason()"
              (ngModelChange)="adjReason.set($event)"
            />
          </div>
          <div class="field">
            <label for="adj-notes">{{ 'ATTENDANCE.CORRECTION_NOTES' | translate }}</label>
            <textarea
              nz-input
              id="adj-notes"
              rows="2"
              [ngModel]="adjNotes()"
              (ngModelChange)="adjNotes.set($event)"
            ></textarea>
          </div>
        </div>
      </ng-container>
    </nz-modal>
  `,
})
export class AttendanceHoursBankComponent implements OnInit {
  readonly store = inject(HoursBankStore);
  readonly directory = inject(AttendanceDirectory);
  private readonly permissions = inject(PermissionsService);
  private readonly translate = inject(TranslateService);
  private readonly message = inject(NzMessageService);

  readonly manager = this.permissions.canRead('attendance');
  readonly all = ALL;
  readonly buckets = ATTENDANCE_TIME_BANK_BUCKETS;
  readonly transactionTypes = ATTENDANCE_TIME_BANK_TRANSACTION_TYPES;
  readonly adjustmentTypes = ADJUSTMENT_TYPES;

  readonly adjustOpen = signal(false);
  readonly adjBucket = signal<AttendanceTimeBankBucket>('gleitzeit');
  readonly adjType =
    signal<NonNullable<AttendanceTimeBankAdjustmentPayload['type']>>('manual_adjustment');
  readonly adjMinutes = signal<number>(60);
  readonly adjDate = signal<string>(new Date().toISOString().slice(0, 10));
  readonly adjReason = signal<string>('');
  readonly adjNotes = signal<string>('');

  readonly targetEmployeeId = computed(() => {
    const selected = this.store.employeeId();
    if (selected && selected !== 'me') {
      return selected;
    }
    return this.store.employee()?.id ?? '';
  });

  readonly canAdjust = computed(() => this.targetEmployeeId() !== '');
  readonly adjustValid = computed(
    () => this.adjMinutes() !== 0 && this.adjReason().trim().length > 0 && this.canAdjust(),
  );

  ngOnInit(): void {
    void this.store.load();
    if (this.manager) {
      void this.directory.load();
    }
  }

  signed(minutes: number): string {
    return formatSignedMinutes(minutes);
  }

  describe(error: unknown): string {
    return errorMessage(error, (key, params) => this.translate.instant(key, params));
  }

  bucketKey(bucket: AttendanceTimeBankBucket): string {
    return enumKey('TIME_BANK_BUCKET', bucket);
  }

  typeKey(type: string): string {
    switch (type) {
      case 'accrual':
        return 'TIMBRATURE.HOURS_BANK.ACCRUAL';
      case 'usage':
        return 'TIMBRATURE.HOURS_BANK.USAGE';
      case 'payroll_payout':
        return 'TIMBRATURE.HOURS_BANK.PAYOUT';
      case 'manual_adjustment':
        return 'TIMBRATURE.HOURS_BANK.MANUAL_ADJUSTMENT';
      case 'monthly_close':
        return 'TIMBRATURE.HOURS_BANK.MONTHLY_CLOSE';
      default:
        return enumKey('TIME_BANK_TYPE', type);
    }
  }

  typeColor(type: string): string {
    switch (type) {
      case 'accrual':
      case 'daily_delta':
        return 'green';
      case 'usage':
      case 'payroll_payout':
        return 'orange';
      case 'manual_adjustment':
        return 'blue';
      case 'monthly_close':
        return 'purple';
      default:
        return 'default';
    }
  }

  openAdjustModal(): void {
    this.adjBucket.set('gleitzeit');
    this.adjType.set('manual_adjustment');
    this.adjMinutes.set(60);
    this.adjDate.set(new Date().toISOString().slice(0, 10));
    this.adjReason.set('');
    this.adjNotes.set('');
    this.adjustOpen.set(true);
  }

  async submitAdjustment(): Promise<void> {
    if (!this.adjustValid()) {
      return;
    }
    const result = await this.store.adjust(this.targetEmployeeId(), {
      bucket: this.adjBucket(),
      type: this.adjType(),
      minutes_delta: this.adjMinutes(),
      entry_date: this.adjDate(),
      reason: this.adjReason().trim(),
      notes: this.adjNotes().trim() || null,
    });
    if (result.ok) {
      this.adjustOpen.set(false);
      this.message.success(this.translate.instant('ATTENDANCE.SAVE'));
    } else {
      this.message.error(this.describe(result.error));
    }
  }
}
