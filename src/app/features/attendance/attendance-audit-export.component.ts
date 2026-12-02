import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSelectModule } from 'ng-zorro-antd/select';
import {
  ATTENDANCE_EXPORT_FORMATS,
  ATTENDANCE_JURISDICTIONS,
  AttendanceApiService,
  AttendanceAuditQuery,
  AttendanceDownload,
  AttendanceExportFormat,
  AttendanceJurisdiction,
  TranslateService,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { AttendanceDirectory } from './attendance-directory.service';
import {
  auditRangeError,
  currentMonth,
  enumKey,
  errorMessage,
  monthEnd,
  monthStart,
  shiftMonth,
} from './attendance.util';

const NONE = '';

/** Saves a downloaded file through a temporary object URL, which is released straight away. */
export function saveDownload(download: AttendanceDownload): void {
  const url = URL.createObjectURL(download.blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = download.filename;
  link.click();
  URL.revokeObjectURL(url);
}

/**
 * `/attendance/audit-export`: the inspection audit of the working time as a file. Switzerland answers to the SECO / ArG
 * inspection, Italy to the Libro Unico del Lavoro audit under D.Lgs. 66/2003.
 */
@Component({
  selector: 'app-attendance-audit-export',
  imports: [
    FormsModule,
    PageHeaderComponent,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzInputModule,
    NzSelectModule,
  ],
  styles: `
    .form {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
      gap: 16px;
      margin-bottom: 16px;
    }
    .field {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-top: 16px;
    }
  `,
  template: `
    <app-page-header
      [title]="'ATTENDANCE.AUDIT_TITLE' | translate"
      [subtitle]="'ATTENDANCE.AUDIT_SUBTITLE' | translate"
    ></app-page-header>

    <nz-card>
      <nz-alert
        nzType="info"
        nzShowIcon
        style="margin-bottom: 16px"
        data-test="legal-basis"
        [nzMessage]="legalKey() | translate"
      ></nz-alert>

      <div class="form">
        <div class="field">
          <label for="audit-jurisdiction">{{ 'ATTENDANCE.AUDIT_JURISDICTION' | translate }}</label>
          <nz-select
            nzId="audit-jurisdiction"
            [ngModel]="jurisdiction()"
            (ngModelChange)="jurisdiction.set($event)"
          >
            @for (option of jurisdictions; track option) {
              <nz-option [nzValue]="option" [nzLabel]="auditKey(option) | translate"></nz-option>
            }
          </nz-select>
        </div>
        <div class="field">
          <label for="audit-from">{{ 'ATTENDANCE.AUDIT_FROM' | translate }}</label>
          <input
            nz-input
            id="audit-from"
            type="date"
            data-test="from"
            [ngModel]="from()"
            (ngModelChange)="from.set($event)"
          />
        </div>
        <div class="field">
          <label for="audit-to">{{ 'ATTENDANCE.AUDIT_TO' | translate }}</label>
          <input
            nz-input
            id="audit-to"
            type="date"
            data-test="to"
            [ngModel]="to()"
            (ngModelChange)="to.set($event)"
          />
        </div>
        <div class="field">
          <label for="audit-employee">{{ 'ATTENDANCE.EMPLOYEE' | translate }}</label>
          <nz-select
            nzId="audit-employee"
            nzShowSearch
            [nzLoading]="directory.loading()"
            [ngModel]="employeeId()"
            (ngModelChange)="employeeId.set($event ?? none)"
          >
            <nz-option
              [nzValue]="none"
              [nzLabel]="'ATTENDANCE.FILTER_ALL_EMPLOYEES' | translate"
            ></nz-option>
            @for (employee of directory.employees(); track employee.id) {
              <nz-option
                [nzValue]="employee.id"
                [nzLabel]="employee.name + ' (' + employee.number + ')'"
              ></nz-option>
            }
          </nz-select>
        </div>
        <div class="field">
          <label for="audit-department">{{ 'ATTENDANCE.AUDIT_DEPARTMENT' | translate }}</label>
          <nz-select
            nzId="audit-department"
            nzShowSearch
            [ngModel]="departmentId()"
            (ngModelChange)="departmentId.set($event ?? none)"
          >
            <nz-option
              [nzValue]="none"
              [nzLabel]="'ATTENDANCE.FILTER_ALL_DEPARTMENTS' | translate"
            ></nz-option>
            @for (department of directory.departments(); track department.id) {
              <nz-option [nzValue]="department.id" [nzLabel]="department.name"></nz-option>
            }
          </nz-select>
        </div>
        <div class="field">
          <label for="audit-format">{{ 'ATTENDANCE.AUDIT_FORMAT' | translate }}</label>
          <nz-select nzId="audit-format" [ngModel]="format()" (ngModelChange)="format.set($event)">
            @for (option of formats; track option) {
              <nz-option [nzValue]="option" [nzLabel]="formatKey(option) | translate"></nz-option>
            }
          </nz-select>
        </div>
      </div>

      @if (rangeError(); as key) {
        <nz-alert
          nzType="warning"
          nzShowIcon
          data-test="range-error"
          [nzMessage]="key | translate: rangeParams"
        ></nz-alert>
      }

      <div class="actions">
        <button
          nz-button
          nzType="primary"
          data-test="download"
          [nzLoading]="downloading()"
          [disabled]="rangeError() !== null || downloading()"
          (click)="download()"
        >
          {{ 'ATTENDANCE.AUDIT_DOWNLOAD' | translate }}
        </button>
        <button
          nz-button
          data-test="download-lul-csv"
          [nzLoading]="downloading()"
          [disabled]="downloading()"
          (click)="downloadLul('csv')"
        >
          {{ 'TIMBRATURE.EXPORT.LUL_TITLE' | translate }} (CSV)
        </button>
        <button
          nz-button
          data-test="download-lul-xlsx"
          [nzLoading]="downloading()"
          [disabled]="downloading()"
          (click)="downloadLul('xlsx')"
        >
          {{ 'TIMBRATURE.EXPORT.LUL_TITLE' | translate }} (XLSX)
        </button>
        <button
          nz-button
          data-test="download-lul-pdf"
          [nzLoading]="downloading()"
          [disabled]="downloading()"
          (click)="downloadLul('pdf')"
        >
          {{ 'TIMBRATURE.EXPORT.LUL_TITLE' | translate }} (PDF)
        </button>
        <button
          nz-button
          data-test="download-seco-csv"
          [nzLoading]="downloading()"
          [disabled]="rangeError() !== null || downloading()"
          (click)="downloadSeco('csv')"
        >
          {{ 'TIMBRATURE.EXPORT.SECO_TITLE' | translate }} (CSV)
        </button>
        <button
          nz-button
          data-test="download-seco-xlsx"
          [nzLoading]="downloading()"
          [disabled]="rangeError() !== null || downloading()"
          (click)="downloadSeco('xlsx')"
        >
          {{ 'TIMBRATURE.EXPORT.SECO_TITLE' | translate }} (XLSX)
        </button>
        <button
          nz-button
          data-test="download-seco-pdf"
          [nzLoading]="downloading()"
          [disabled]="rangeError() !== null || downloading()"
          (click)="downloadSeco('pdf')"
        >
          {{ 'TIMBRATURE.EXPORT.SECO_TITLE' | translate }} (PDF)
        </button>
      </div>
    </nz-card>
  `,
})
export class AttendanceAuditExportComponent implements OnInit {
  private readonly api = inject(AttendanceApiService);
  readonly directory = inject(AttendanceDirectory);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);

  readonly none = NONE;
  readonly jurisdictions = ATTENDANCE_JURISDICTIONS;
  readonly formats = ATTENDANCE_EXPORT_FORMATS;
  readonly rangeParams = { maximum_days: 366 };

  // The month that just ended is the usual subject of an inspection.
  private readonly lastMonth = (() => {
    const now = currentMonth('Europe/Zurich');
    return shiftMonth(now.year, now.month, -1);
  })();

  readonly jurisdiction = signal<AttendanceJurisdiction>('CH');
  readonly from = signal(monthStart(this.lastMonth.year, this.lastMonth.month));
  readonly to = signal(monthEnd(this.lastMonth.year, this.lastMonth.month));
  readonly employeeId = signal(NONE);
  readonly departmentId = signal(NONE);
  readonly format = signal<AttendanceExportFormat>('csv');
  readonly downloading = signal(false);

  readonly rangeError = computed(() => auditRangeError(this.from(), this.to()));
  readonly legalKey = computed(() => `ATTENDANCE.AUDIT_LEGAL_${this.jurisdiction()}`);

  ngOnInit(): void {
    void this.directory.load();
  }

  auditKey(jurisdiction: string): string {
    return `ATTENDANCE.AUDIT_KIND_${jurisdiction}`;
  }

  formatKey(format: string): string {
    return enumKey('EXPORT_FORMAT', format);
  }

  /** The query the form describes: a filter left on "all" is not sent. */
  query(): AttendanceAuditQuery {
    return {
      jurisdiction: this.jurisdiction(),
      from: this.from(),
      to: this.to(),
      format: this.format(),
      ...(this.employeeId() !== NONE ? { employee_id: this.employeeId() } : {}),
      ...(this.departmentId() !== NONE ? { department_id: this.departmentId() } : {}),
    };
  }

  async download(): Promise<void> {
    if (this.rangeError() !== null) {
      return;
    }
    await this.runDownload(() => this.api.downloadAudit(this.query()));
  }

  async downloadLul(format: AttendanceExportFormat): Promise<void> {
    await this.runDownload(() =>
      this.api.downloadLulExport({
        month: this.from().slice(0, 7),
        format,
        ...(this.employeeId() !== NONE ? { employee_id: this.employeeId() } : {}),
        ...(this.departmentId() !== NONE ? { department_id: this.departmentId() } : {}),
      }),
    );
  }

  async downloadSeco(format: AttendanceExportFormat): Promise<void> {
    if (this.rangeError() !== null) {
      return;
    }
    await this.runDownload(() =>
      this.api.downloadSecoExport({
        from: this.from(),
        to: this.to(),
        format,
        ...(this.employeeId() !== NONE ? { employee_id: this.employeeId() } : {}),
        ...(this.departmentId() !== NONE ? { department_id: this.departmentId() } : {}),
      }),
    );
  }

  private async runDownload(
    call: () => ReturnType<AttendanceApiService['downloadAudit']>,
  ): Promise<void> {
    this.downloading.set(true);
    try {
      saveDownload(await firstValueFrom(call()));
      this.message.success(this.translate.instant('ATTENDANCE.MSG_AUDIT_READY'));
    } catch (error) {
      this.message.error(await this.describe(error));
    } finally {
      this.downloading.set(false);
    }
  }

  /** A refused download answers with a blob: the problem details are read out of it before the text is chosen. */
  private async describe(error: unknown): Promise<string> {
    const translate = (key: string, params?: Record<string, string | number>): string =>
      this.translate.instant(key, params);
    const body = (error as { error?: unknown }).error;
    if (body instanceof Blob) {
      try {
        const parsed: unknown = JSON.parse(await body.text());
        const status = error instanceof HttpErrorResponse ? error.status : 422;
        return errorMessage(new HttpErrorResponse({ error: parsed, status }), translate);
      } catch {
        return translate('ATTENDANCE.ERR.generic');
      }
    }
    return errorMessage(error, translate);
  }
}
