import { Component, inject, OnInit, signal } from '@angular/core';
import {
  FormsModule,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  CALIBRATION_RESULTS,
  CalibrationResult,
  QMC_CALIBRATION_STATUSES,
  QmcApiService,
  QmcFilters,
  QmcInstrumentStatus,
  QmcPageMeta,
  QualityApiService,
  QualityCalibrationRequest,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { QmcNotifier } from './qmc-notifier';
import { QMC_PAGE_SIZE } from './qmc.stores';
import {
  CALIBRATION_COLORS,
  colorOf,
  numberOrNull,
  qmcErrorText,
  qmcLabel,
  textOrNull,
  todayIso,
} from './qmc.util';

/**
 * Registry of the measuring instruments with their calibration status and the days left to the due date. The calibration itself is logged through
 * the existing quality API (`QualityApiService.recordCalibration`): the instruments are the ones of the quality module.
 */
@Component({
  selector: 'app-qmc-instruments',
  imports: [
    FormsModule,
    ReactiveFormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzEmptyModule,
    NzInputModule,
    NzModalModule,
    NzSelectModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  styleUrl: './qmc.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.QMC_INSTRUMENTS' | translate"
      [subtitle]="'QMC.UI.instruments.subtitle' | translate"
    ></app-page-header>

    <div class="toolbar">
      <label class="field">
        <span>{{ 'QMC.UI.common.search' | translate }}</span>
        <input
          nz-input
          [ngModel]="filters().q ?? ''"
          (ngModelChange)="applyFilters({ q: $event })"
        />
      </label>
      <label class="field">
        <span>{{ 'QMC.UI.common.status' | translate }}</span>
        <nz-select
          nzAllowClear
          [ngModel]="filters().status ?? null"
          (ngModelChange)="applyFilters({ status: $event })"
          [nzPlaceHolder]="'QMC.UI.common.all' | translate"
        >
          @for (status of statuses; track status) {
            <nz-option
              [nzValue]="status"
              [nzLabel]="label('CALIBRATION_STATUS', status) | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
    </div>

    @if (error() !== null) {
      <nz-alert
        class="feedback"
        data-test="load-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="error() || ('QMC.UI.common.error' | translate)"
      ></nz-alert>
    }

    <nz-card>
      <nz-table
        #table
        [nzData]="instruments()"
        [nzLoading]="loading()"
        nzSize="small"
        [nzFrontPagination]="false"
        [nzTotal]="meta()?.total ?? 0"
        [nzPageIndex]="meta()?.current_page ?? 1"
        [nzPageSize]="pageSize"
        (nzPageIndexChange)="onPageChange($event)"
      >
        <thead>
          <tr>
            <th>{{ 'QMC.UI.common.code' | translate }}</th>
            <th>{{ 'QMC.UI.common.name' | translate }}</th>
            <th>{{ 'QMC.UI.instruments.location' | translate }}</th>
            <th>{{ 'QMC.UI.instruments.lastCalibrated' | translate }}</th>
            <th>{{ 'QMC.UI.instruments.nextDue' | translate }}</th>
            <th class="num">{{ 'QMC.UI.instruments.daysToDue' | translate }}</th>
            <th>{{ 'QMC.UI.common.status' | translate }}</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          @for (row of table.data; track row.id) {
            <tr>
              <td>{{ row.code }}</td>
              <td>{{ row.name }}</td>
              <td>{{ row.location ?? '-' }}</td>
              <td>{{ row.last_calibrated_on ?? '-' }}</td>
              <td>{{ row.next_due_on ?? '-' }}</td>
              <td class="num">{{ row.days_to_due ?? '-' }}</td>
              <td>
                <nz-tag [nzColor]="color(row.calibration_status)">{{
                  label('CALIBRATION_STATUS', row.calibration_status) | translate
                }}</nz-tag>
              </td>
              <td>
                @if (row.calibration_status !== 'out_of_service') {
                  <button
                    nz-button
                    nzType="link"
                    data-test="log-calibration"
                    (click)="openCalibration(row)"
                  >
                    {{ 'QUALITY.RECORD_CALIBRATION' | translate }}
                  </button>
                }
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
      @if (!loading() && instruments().length === 0 && error() === null) {
        <nz-empty
          data-test="empty"
          [nzNotFoundContent]="'QMC.UI.instruments.empty' | translate"
        ></nz-empty>
      }
    </nz-card>

    <nz-modal
      [nzVisible]="calibrationOpen()"
      [nzTitle]="('QUALITY.RECORD_CALIBRATION' | translate) + ' - ' + (target()?.code ?? '')"
      [nzOkText]="'QMC.UI.common.save' | translate"
      [nzCancelText]="'QMC.UI.common.cancel' | translate"
      [nzOkDisabled]="form.invalid"
      [nzOkLoading]="saving()"
      (nzOnCancel)="calibrationOpen.set(false)"
      (nzOnOk)="saveCalibration()"
    >
      <ng-container *nzModalContent>
        <form class="stack" [formGroup]="form" data-test="calibration-form">
          <div class="form-grid">
            <label class="field">
              <span>{{ 'QUALITY.CALIBRATED_ON' | translate }} *</span>
              <input nz-input type="date" formControlName="calibrated_on" />
            </label>
            <label class="field">
              <span>{{ 'QUALITY.RESULT' | translate }} *</span>
              <nz-select formControlName="result">
                @for (result of results; track result) {
                  <nz-option
                    [nzValue]="result"
                    [nzLabel]="'QUALITY.RESULT_' + result.toUpperCase() | translate"
                  ></nz-option>
                }
              </nz-select>
            </label>
            <label class="field">
              <span>{{ 'QUALITY.AS_FOUND_ERROR' | translate }}</span>
              <input nz-input type="number" step="any" formControlName="as_found_error" />
            </label>
            <label class="field">
              <span>{{ 'QUALITY.AS_LEFT_ERROR' | translate }}</span>
              <input nz-input type="number" step="any" formControlName="as_left_error" />
            </label>
            <label class="field">
              <span>{{ 'QUALITY.LABORATORY' | translate }}</span>
              <input nz-input formControlName="laboratory" maxlength="160" />
            </label>
            <label class="field">
              <span>{{ 'QUALITY.CERTIFICATE' | translate }}</span>
              <input nz-input formControlName="certificate_number" maxlength="80" />
            </label>
          </div>
          @if (formError() !== null) {
            <nz-alert
              data-test="form-error"
              nzType="error"
              nzShowIcon
              [nzMessage]="formError() || ('QMC.UI.common.error' | translate)"
            ></nz-alert>
          }
        </form>
      </ng-container>
    </nz-modal>
  `,
})
export class QmcInstrumentsComponent implements OnInit {
  private readonly api = inject(QmcApiService);
  private readonly quality = inject(QualityApiService);
  private readonly notifier = inject(QmcNotifier);
  private readonly fb = inject(NonNullableFormBuilder);

  readonly pageSize = QMC_PAGE_SIZE;
  readonly statuses = QMC_CALIBRATION_STATUSES;
  readonly results = CALIBRATION_RESULTS;
  readonly label = qmcLabel;

  readonly instruments = signal<QmcInstrumentStatus[]>([]);
  readonly meta = signal<QmcPageMeta | null>(null);
  readonly filters = signal<QmcFilters>({ per_page: QMC_PAGE_SIZE, page: 1 });
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly calibrationOpen = signal(false);
  readonly target = signal<QmcInstrumentStatus | null>(null);
  readonly saving = signal(false);
  readonly formError = signal<string | null>(null);

  readonly form = this.fb.group({
    calibrated_on: [todayIso(), [Validators.required]],
    result: ['pass' as CalibrationResult, [Validators.required]],
    as_found_error: this.fb.control<number | null>(null),
    as_left_error: this.fb.control<number | null>(null),
    laboratory: [''],
    certificate_number: [''],
  });

  ngOnInit(): void {
    this.load();
  }

  color(status: string): string {
    return colorOf(CALIBRATION_COLORS, status);
  }

  load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.api.listInstrumentStatus(this.filters()).subscribe({
      next: (page) => {
        this.instruments.set(page.items);
        this.meta.set(page.meta);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.error.set(qmcErrorText(error) ?? '');
      },
    });
  }

  onPageChange(page: number): void {
    if (page === (this.meta()?.current_page ?? this.filters().page ?? 1)) {
      return;
    }
    this.applyFilters({ page });
  }

  applyFilters(patch: QmcFilters): void {
    this.filters.update((current) => ({
      ...current,
      ...(patch.page === undefined ? { page: 1 } : {}),
      ...patch,
    }));
    this.load();
  }

  openCalibration(instrument: QmcInstrumentStatus): void {
    this.target.set(instrument);
    this.formError.set(null);
    this.form.reset({
      calibrated_on: todayIso(),
      result: 'pass',
      as_found_error: null,
      as_left_error: null,
      laboratory: '',
      certificate_number: '',
    });
    this.calibrationOpen.set(true);
  }

  /** The body of the calibration, as the quality API expects it (decimals as strings). */
  payload(): QualityCalibrationRequest {
    const value = this.form.getRawValue();
    const decimal = (number: number | null): string | null =>
      numberOrNull(number) === null ? null : String(number);
    return {
      calibrated_on: value.calibrated_on,
      next_due_on: null,
      result: value.result,
      as_found_error: decimal(value.as_found_error),
      as_left_error: decimal(value.as_left_error),
      laboratory: textOrNull(value.laboratory),
      certificate_number: textOrNull(value.certificate_number),
      notes: null,
    };
  }

  saveCalibration(): void {
    const target = this.target();
    if (target === null || this.form.invalid) {
      return;
    }
    this.saving.set(true);
    this.formError.set(null);
    this.quality.recordCalibration(target.id, this.payload()).subscribe({
      next: (response) => {
        this.saving.set(false);
        if (response.data.result === 'out_of_tolerance') {
          this.notifier.warning('QUALITY.OUT_OF_TOLERANCE_RAISED');
        } else {
          this.notifier.saved();
        }
        this.calibrationOpen.set(false);
        this.load();
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.formError.set(qmcErrorText(error) ?? '');
      },
    });
  }
}
