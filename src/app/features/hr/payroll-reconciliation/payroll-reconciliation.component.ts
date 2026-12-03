import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormsModule, NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { I18nService } from '@core';
import { ModalActionsDirective, PageHeaderComponent, TranslatePipe } from '@shared';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzStepsModule } from 'ng-zorro-antd/steps';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { startWith } from 'rxjs';
import { blobErrorMessage } from '../italian-payroll/closing-http.util';
import { closingStatusColor, closingStatusKey, monthLabel } from '../hcm-dashboard/hcm-dashboard.utils';
import { saveBlob } from '../shared/hr-http.util';
import {
  Anomaly,
  ANOMALY_CODES,
  AnomalyCode,
  AnomalySeverity,
  ExportFormat,
  ExportJurisdiction,
  LockPayload,
  ProblemInfo,
} from './payroll-reconciliation.models';
import { PayrollReconciliationStore } from './payroll-reconciliation.store';
import {
  anomalyKey,
  DetailEntry,
  detailEntries,
  exportFormatKey,
  EXPORT_FORMATS,
  EXPORT_JURISDICTIONS,
  HOURS_COLUMNS,
  hoursOf,
  jurisdictionKey,
  lockIssue,
  OVERRIDE_REASON_MIN_LENGTH,
  PAGE_SIZES,
  periodDate,
  periodOf,
  problemInfo,
  severityColor,
  severityKey,
} from './payroll-reconciliation.utils';

const SEVERITIES: AnomalySeverity[] = ['blocking', 'warning'];

/**
 * Monthly payroll reconciliation wizard (`/hr/payroll-reconciliation`): pick the payroll month, check the anomalies and the
 * payable hours of every employee, lock the month (blocking anomalies need an acknowledged override with a reason) and
 * download the export (LUL CSV / JSON / XML or the Swissdec ELM structure) built from the lock snapshot.
 */
@Component({
  selector: 'app-payroll-reconciliation',
  styleUrl: './payroll-reconciliation.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    ReactiveFormsModule,
    ModalActionsDirective,
    PageHeaderComponent,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzCheckboxModule,
    NzDatePickerModule,
    NzInputModule,
    NzModalModule,
    NzSelectModule,
    NzSpinModule,
    NzStatisticModule,
    NzStepsModule,
    NzTableModule,
    NzTagModule,
  ],
  template: `
    <app-page-header [title]="'HCM_RECON.TITLE' | translate" [subtitle]="'HCM_RECON.NAV' | translate" />

    <div class="steps" role="group" [attr.aria-label]="'HCM_WIZ.STEPS_ARIA' | translate">
      <nz-steps [nzCurrent]="store.stepIndex()" nzSize="small" data-testid="steps">
        <nz-step [nzTitle]="'HCM_WIZ.STEP_PERIOD' | translate"></nz-step>
        <nz-step [nzTitle]="'HCM_WIZ.STEP_ANOMALIES' | translate"></nz-step>
        <nz-step [nzTitle]="'HCM_WIZ.STEP_LOCK' | translate"></nz-step>
        <nz-step [nzTitle]="'HCM_WIZ.STEP_EXPORT' | translate"></nz-step>
      </nz-steps>
    </div>

    @if (store.failed()) {
      <nz-alert nzType="error" nzShowIcon data-testid="load-error" [nzMessage]="'HCM_RECON.LOAD_ERROR' | translate"></nz-alert>
    }

    @switch (store.step()) {
      @case ('period') {
        <nz-card class="panel" data-testid="step-period">
          <div class="field">
            <label id="wiz-period-label" for="wiz-period">{{ 'HCM_RECON.PERIOD' | translate }}</label>
            <nz-date-picker
              id="wiz-period"
              nzMode="month"
              data-testid="period"
              aria-labelledby="wiz-period-label"
              [nzAllowClear]="false"
              [formControl]="periodControl"
            ></nz-date-picker>
          </div>
          <button
            nz-button
            nzType="primary"
            type="button"
            data-testid="check"
            [nzLoading]="store.loading()"
            [disabled]="periodControl.value === null"
            (click)="check()"
          >
            {{ 'HCM_WIZ.CHECK' | translate }}
          </button>
        </nz-card>
      }

      @case ('anomalies') {
        <nz-spin [nzSpinning]="store.loading()">
          <div data-testid="step-anomalies">
            @if (store.summary(); as summary) {
              <div class="kpi-row">
                <nz-card nzSize="small">
                  <nz-statistic
                    data-testid="kpi-employees"
                    [nzTitle]="'HCM_RECON.KPI_EMPLOYEES' | translate"
                    [nzValue]="summary.employees"
                  ></nz-statistic>
                </nz-card>
                <nz-card nzSize="small">
                  <nz-statistic
                    data-testid="kpi-blocking"
                    [nzTitle]="'HCM_RECON.KPI_BLOCKING' | translate"
                    [nzValue]="summary.blocking_anomalies"
                  ></nz-statistic>
                </nz-card>
                <nz-card nzSize="small">
                  <nz-statistic
                    data-testid="kpi-warning"
                    [nzTitle]="'HCM_RECON.KPI_WARNING' | translate"
                    [nzValue]="summary.warning_anomalies"
                  ></nz-statistic>
                </nz-card>
                <nz-card nzSize="small">
                  <div class="muted">{{ 'HCM_RECON.PERIOD' | translate }}</div>
                  <strong data-testid="period-label">{{ period() }}</strong>
                  @if (store.data(); as data) {
                    <nz-tag [nzColor]="statusColor(data.closing_status)" data-testid="status">
                      {{ statusKey(data.closing_status) | translate }}
                    </nz-tag>
                  }
                </nz-card>
              </div>
            }

            <h2 class="section-title">{{ 'HCM_RECON.TAB_ANOMALIES' | translate }}</h2>
            <div class="filter-row">
              <nz-select
                class="filter"
                nzAllowClear
                data-testid="filter-severity"
                [attr.aria-label]="'HCM_RECON.FILTER_SEVERITY' | translate"
                [ngModel]="store.filters().severity"
                [nzPlaceHolder]="'HCM_RECON.FILTER_SEVERITY' | translate"
                (ngModelChange)="filterSeverity($event)"
              >
                @for (severity of severities; track severity) {
                  <nz-option [nzValue]="severity" [nzLabel]="severityLabel(severity) | translate"></nz-option>
                }
              </nz-select>
              <nz-select
                class="filter"
                nzAllowClear
                nzShowSearch
                data-testid="filter-code"
                [attr.aria-label]="'HCM_RECON.FILTER_CODE' | translate"
                [ngModel]="store.filters().code"
                [nzPlaceHolder]="'HCM_RECON.FILTER_CODE' | translate"
                (ngModelChange)="filterCode($event)"
              >
                @for (code of codes; track code) {
                  <nz-option [nzValue]="code" [nzLabel]="codeLabel(code) | translate"></nz-option>
                }
              </nz-select>
              <nz-select
                class="filter"
                nzAllowClear
                nzShowSearch
                data-testid="filter-employee"
                [attr.aria-label]="'HCM_RECON.FILTER_EMPLOYEE' | translate"
                [ngModel]="store.filters().employeeId"
                [nzPlaceHolder]="'HCM_RECON.FILTER_EMPLOYEE' | translate"
                (ngModelChange)="filterEmployee($event)"
              >
                @for (employee of store.employees(); track employee.employee_id) {
                  <nz-option [nzValue]="employee.employee_id" [nzLabel]="employee.full_name"></nz-option>
                }
              </nz-select>
            </div>

            <nz-table
              #anomalyTable
              nzSize="small"
              data-testid="anomalies"
              [nzData]="store.anomalies()"
              [nzFrontPagination]="false"
              [nzTotal]="store.anomalyMeta().total"
              [nzPageIndex]="store.anomalyMeta().current_page"
              [nzPageSize]="store.anomalyMeta().per_page"
              [nzPageSizeOptions]="pageSizes"
              nzShowSizeChanger
              [nzNoResult]="'HCM_RECON.NO_ANOMALIES' | translate"
              (nzPageIndexChange)="changePage($event)"
              (nzPageSizeChange)="changePageSize($event)"
            >
              <thead>
                <tr>
                  <th>{{ 'HCM_RECON.FILTER_SEVERITY' | translate }}</th>
                  <th>{{ 'HCM_RECON.FILTER_CODE' | translate }}</th>
                  <th>{{ 'HCM_RECON.FILTER_EMPLOYEE' | translate }}</th>
                  <th>{{ 'HCM_RECON.COL_DATE' | translate }}</th>
                  <th>{{ 'HCM_RECON.COL_DETAILS' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                @for (row of anomalyTable.data; track $index) {
                  <tr data-testid="anomaly-row">
                    <td>
                      <nz-tag [nzColor]="severityTone(row.severity)">{{ severityLabel(row.severity) | translate }}</nz-tag>
                    </td>
                    <td>{{ codeLabel(row.code) | translate }}</td>
                    <td>{{ row.employee_name }}</td>
                    <td>{{ row.date ?? '–' }}</td>
                    <td>
                      <ul class="details">
                        @for (entry of details(row); track entry.labelKey) {
                          <li>{{ entry.labelKey | translate }}: {{ entry.value }}</li>
                        }
                      </ul>
                    </td>
                  </tr>
                }
              </tbody>
            </nz-table>

            @if (store.data(); as data) {
              <h2 class="section-title">{{ 'HCM_RECON.TAB_HOURS' | translate }}</h2>
              <nz-table
                #hoursTable
                nzSize="small"
                data-testid="hours"
                [nzData]="data.employees"
                [nzShowPagination]="false"
                [nzFrontPagination]="false"
                [nzScroll]="{ x: '1400px' }"
                [nzNoResult]="'hrmCommon.empty' | translate"
              >
                <thead>
                  <tr>
                    <th nzLeft>{{ 'HCM_RECON.FILTER_EMPLOYEE' | translate }}</th>
                    @for (column of hoursColumns; track column.key) {
                      <th class="num">{{ column.titleKey | translate }}</th>
                    }
                  </tr>
                </thead>
                <tbody>
                  @for (row of hoursTable.data; track row.employee_id) {
                    <tr [attr.data-testid]="'hours-' + row.employee_id">
                      <td nzLeft>{{ row.full_name }}</td>
                      @for (column of hoursColumns; track column.key) {
                        <td class="num">{{ hours(row.breakdown, column.key) }}</td>
                      }
                    </tr>
                  }
                  @if (store.totals(); as totals) {
                    <tr class="total-row" data-testid="hours-total">
                      <td nzLeft>{{ 'HCM_RECON.HOURS_TOTAL' | translate }}</td>
                      @for (column of hoursColumns; track column.key) {
                        <td class="num">{{ hours(totals, column.key) }}</td>
                      }
                    </tr>
                  }
                </tbody>
              </nz-table>
            }

            <div class="nav-row">
              <button nz-button type="button" data-testid="back" (click)="store.back()">{{ 'HCM_WIZ.BACK' | translate }}</button>
              <button nz-button nzType="primary" type="button" data-testid="next" (click)="store.next()">
                {{ 'HCM_WIZ.NEXT' | translate }}
              </button>
            </div>
          </div>
        </nz-spin>
      }

      @case ('lock') {
        <nz-card class="panel" data-testid="step-lock">
          @if (store.locked()) {
            <nz-alert
              nzType="success"
              nzShowIcon
              data-testid="locked"
              [nzMessage]="'HCM_RECON.LOCK_DONE' | translate"
              [nzDescription]="lockedNote()"
            ></nz-alert>
          } @else {
            @if (store.hasBlocking()) {
              <nz-alert nzType="warning" nzShowIcon data-testid="blocked" [nzMessage]="'HCM_RECON.LOCK_BLOCKED' | translate"></nz-alert>
            }
            <p>{{ 'HCM_RECON.LOCK_CONFIRM' | translate: { month: period() } }}</p>
            <button nz-button nzType="primary" nzDanger type="button" data-testid="open-lock" (click)="openLock()">
              {{ 'HCM_RECON.LOCK' | translate }}
            </button>
          }
          <div class="nav-row">
            <button nz-button type="button" data-testid="back" (click)="store.back()">{{ 'HCM_WIZ.BACK' | translate }}</button>
            <button
              nz-button
              nzType="primary"
              type="button"
              data-testid="next"
              [disabled]="!store.locked()"
              (click)="store.next()"
            >
              {{ 'HCM_WIZ.NEXT' | translate }}
            </button>
          </div>
        </nz-card>

        <nz-modal
          appModalActions
          data-testid="lock-modal"
          [nzVisible]="lockOpen()"
          [nzTitle]="'HCM_RECON.LOCK' | translate"
          [nzOkDisabled]="issue() !== null"
          [nzOkLoading]="store.locking()"
          (nzOnOk)="confirmLock()"
          (nzOnCancel)="closeLock()"
        >
          <ng-container *nzModalContent>
            <form [formGroup]="lockForm">
              <p>{{ 'HCM_RECON.LOCK_CONFIRM' | translate: { month: period() } }}</p>
              @if (store.hasBlocking()) {
                <nz-alert
                  nzType="warning"
                  nzShowIcon
                  [nzMessage]="'HCM_RECON.LOCK_BLOCKED' | translate"
                ></nz-alert>
                <p>
                  <label for="wiz-ack" nzId="wiz-ack" nz-checkbox formControlName="acknowledge" data-testid="acknowledge">
                    {{ 'HCM_RECON.OVERRIDE_ACK' | translate }}
                  </label>
                </p>
                <div class="field">
                  <label for="wiz-reason">{{ 'HCM_RECON.OVERRIDE_REASON' | translate: { min: minReason } }}</label>
                  <textarea
                    nz-input
                    id="wiz-reason"
                    rows="3"
                    maxlength="1000"
                    data-testid="reason"
                    formControlName="reason"
                    [attr.aria-invalid]="reasonShort()"
                  ></textarea>
                  @if (reasonShort() && lockForm.controls.reason.dirty) {
                    <span class="error-text" role="alert" data-testid="reason-error">
                      {{ 'hrmCommon.tooShort' | translate: { min: minReason } }}
                    </span>
                  }
                </div>
              }
              <p>
                <label for="wiz-transfer" nzId="wiz-transfer" nz-checkbox formControlName="transfer" data-testid="transfer">
                  {{ 'HCM_RECON.TRANSFER_TO_PAYROLL' | translate }}
                </label>
              </p>
              @if (lockProblem(); as problem) {
                <nz-alert nzType="error" nzShowIcon data-testid="lock-error" [nzMessage]="lockMessage(problem)"></nz-alert>
              }
            </form>
          </ng-container>
        </nz-modal>
      }

      @case ('export') {
        <nz-card class="panel" data-testid="step-export">
          @if (!store.exportable()) {
            <nz-alert nzType="info" nzShowIcon data-testid="lock-first" [nzMessage]="'HCM_RECON.EXPORT_LOCK_FIRST' | translate"></nz-alert>
          }
          <div class="field">
            <span id="wiz-format-label">{{ 'HCM_RECON.EXPORT_FORMAT' | translate }}</span>
            <nz-select
              class="filter"
              data-testid="format"
              aria-labelledby="wiz-format-label"
              [ngModel]="store.format()"
              (ngModelChange)="changeFormat($event)"
            >
              @for (format of formats; track format) {
                <nz-option [nzValue]="format" [nzLabel]="formatLabel(format) | translate"></nz-option>
              }
            </nz-select>
          </div>
          <div class="field">
            <span id="wiz-jurisdiction-label">{{ 'HCM_RECON.EXPORT_JURISDICTION' | translate }}</span>
            <nz-select
              class="filter"
              data-testid="jurisdiction"
              aria-labelledby="wiz-jurisdiction-label"
              [ngModel]="store.jurisdiction()"
              (ngModelChange)="store.setJurisdiction($event)"
            >
              @for (jurisdiction of jurisdictions; track jurisdiction) {
                <nz-option
                  [nzValue]="jurisdiction"
                  [nzLabel]="jurisdictionText(jurisdiction)"
                ></nz-option>
              }
            </nz-select>
          </div>
          @if (store.format() === 'swissdec_elm') {
            <nz-alert
              nzType="warning"
              nzShowIcon
              data-testid="not-certified"
              [nzMessage]="'HCM_RECON.EXPORT_NOT_CERTIFIED' | translate"
            ></nz-alert>
          }
          <div class="nav-row">
            <button nz-button type="button" data-testid="back" (click)="store.back()">{{ 'HCM_WIZ.BACK' | translate }}</button>
            <button
              nz-button
              nzType="primary"
              type="button"
              data-testid="download"
              [nzLoading]="store.exporting()"
              [disabled]="!store.exportable()"
              (click)="download()"
            >
              {{ 'HCM_RECON.EXPORT_DOWNLOAD' | translate }}
            </button>
          </div>
        </nz-card>
      }
    }
  `,
})
export class PayrollReconciliationComponent implements OnInit {
  protected readonly store = inject(PayrollReconciliationStore);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(I18nService);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly severities = SEVERITIES;
  protected readonly codes = ANOMALY_CODES;
  protected readonly formats = EXPORT_FORMATS;
  protected readonly jurisdictions = EXPORT_JURISDICTIONS;
  protected readonly hoursColumns = HOURS_COLUMNS;
  protected readonly pageSizes: number[] = [...PAGE_SIZES];
  protected readonly minReason = OVERRIDE_REASON_MIN_LENGTH;

  protected readonly severityLabel = severityKey;
  protected readonly severityTone = severityColor;
  protected readonly codeLabel = anomalyKey;
  protected readonly formatLabel = exportFormatKey;
  protected readonly statusKey = closingStatusKey;
  protected readonly statusColor = closingStatusColor;
  protected readonly hours = hoursOf;

  protected readonly periodControl = new FormControl<Date | null>(periodDate(this.store.year(), this.store.month()));

  protected readonly lockForm = this.fb.group({
    acknowledge: false,
    reason: '',
    transfer: false,
  });
  private readonly lockValue = toSignal(this.lockForm.valueChanges.pipe(startWith(this.lockForm.getRawValue())), {
    initialValue: this.lockForm.getRawValue(),
  });

  protected readonly lockOpen = signal(false);
  protected readonly lockProblem = signal<ProblemInfo | null>(null);
  protected readonly issue = computed(() => {
    const value = this.lockValue();

    return lockIssue(this.store.hasBlocking(), value.acknowledge === true, value.reason ?? '');
  });

  /** The override reason is shorter than the API accepts (only asked when blocking anomalies remain). */
  protected readonly reasonShort = computed(
    () => this.store.hasBlocking() && (this.lockValue().reason ?? '').trim().length < this.minReason,
  );

  protected readonly period = computed(() => monthLabel(this.store.year(), this.store.month()));

  ngOnInit(): void {
    const params = this.route.snapshot.queryParamMap;
    const year = Number(params.get('year'));
    const month = Number(params.get('month'));

    if (Number.isInteger(year) && Number.isInteger(month) && year >= 2000 && year <= 2100 && month >= 1 && month <= 12) {
      this.periodControl.setValue(periodDate(year, month));
      this.check();
    }
  }

  /** Reads the chosen month, loads its reconciliation and moves on to the anomaly check. */
  protected check(): void {
    const date = this.periodControl.value;

    if (date === null) {
      return;
    }

    const { year, month } = periodOf(date);
    this.store.setPeriod(year, month);
    this.reload(() => this.store.goTo('anomalies'));
  }

  protected reload(onLoaded?: () => void): void {
    this.store
      .load()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => onLoaded?.(),
        error: () => this.message.error(this.i18n.translate('HCM_RECON.LOAD_ERROR')),
      });
  }

  protected filterSeverity(severity: AnomalySeverity | null): void {
    this.store.setFilters({ severity });
    this.reload();
  }

  protected filterCode(code: AnomalyCode | null): void {
    this.store.setFilters({ code });
    this.reload();
  }

  protected filterEmployee(employeeId: string | null): void {
    this.store.setFilters({ employeeId });
    this.reload();
  }

  protected changePage(page: number): void {
    if (page === this.store.filters().page) {
      return;
    }

    this.store.setPage(page);
    this.reload();
  }

  protected changePageSize(perPage: number): void {
    if (perPage === this.store.filters().perPage) {
      return;
    }

    this.store.setPerPage(perPage);
    this.reload();
  }

  protected details(anomaly: Anomaly): DetailEntry[] {
    return detailEntries(anomaly);
  }

  /** The country codes stand for themselves; "all" has a translation. */
  protected jurisdictionText(jurisdiction: ExportJurisdiction): string {
    const key = jurisdictionKey(jurisdiction);

    return key ? this.i18n.translate(key) : jurisdiction;
  }

  protected lockedNote(): string {
    const result = this.store.lockResult();

    return result?.overridden ? this.i18n.translate('HCM_RECON.OVERRIDDEN') : '';
  }

  protected openLock(): void {
    this.lockForm.reset({ acknowledge: false, reason: '', transfer: false });
    this.lockProblem.set(null);
    this.lockOpen.set(true);
  }

  protected closeLock(): void {
    this.lockOpen.set(false);
  }

  /** Message of a refused lock: the problem details of the API first, then a translated text per status. */
  protected lockMessage(problem: ProblemInfo): string {
    if (problem.detail) {
      return problem.detail;
    }

    const key = problem.status === 409 ? 'HCM_WIZ.LOCK_CONFLICT' : problem.status === 422 ? 'HCM_WIZ.LOCK_REJECTED' : 'HCM_WIZ.LOCK_FAILED';

    return this.i18n.translate(key);
  }

  protected confirmLock(): void {
    if (this.issue() !== null || this.store.locking()) {
      return;
    }

    const value = this.lockForm.getRawValue();
    const payload: LockPayload = { transfer_to_payroll: value.transfer };

    if (this.store.hasBlocking()) {
      payload.acknowledge_blocking_anomalies = true;
      payload.override_reason = value.reason.trim();
    }

    this.lockProblem.set(null);
    this.store
      .lock(payload)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.lockOpen.set(false);
          this.message.success(this.i18n.translate('HCM_RECON.LOCK_DONE'));
          this.store.goTo('export');
        },
        error: (err: unknown) => {
          const problem = problemInfo(err);
          this.lockProblem.set(problem);

          // Somebody else locked the month first: read it again so the wizard shows it as locked.
          if (problem.status === 409) {
            this.reload();
          }
        },
      });
  }

  protected changeFormat(format: ExportFormat): void {
    this.store.setFormat(format);
  }

  protected download(): void {
    if (!this.store.exportable() || this.store.exporting()) {
      return;
    }

    this.store
      .export()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (file) => {
          saveBlob(file.blob, file.filename);
          this.message.success(this.i18n.translate('HCM_WIZ.EXPORT_DONE'));
        },
        error: (err: unknown) => void this.reportExportError(err),
      });
  }

  /** The error body of a file download arrives as a Blob: read the problem details out of it. */
  private async reportExportError(err: unknown): Promise<void> {
    const detail = await blobErrorMessage(err);
    const status = problemInfo(err).status;

    if (detail) {
      this.message.error(detail);
    } else if (status === 409) {
      this.message.error(this.i18n.translate('HCM_RECON.EXPORT_LOCK_FIRST'));
    } else if (status === 422) {
      this.message.error(this.i18n.translate('HCM_WIZ.EXPORT_INVALID'));
    } else {
      this.message.error(this.i18n.translate('HCM_WIZ.EXPORT_FAILED'));
    }
  }
}
