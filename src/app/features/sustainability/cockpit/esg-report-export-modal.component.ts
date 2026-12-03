import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, effect, inject, input, output, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSegmentedModule } from 'ng-zorro-antd/segmented';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NzTooltipModule } from 'ng-zorro-antd/tooltip';
import {
  ESG_REPORT_FORMATS,
  ESG_STANDARDS,
  EsgApiService,
  EsgDisclosureReport,
  EsgReportFormat,
  EsgStandard,
  TranslateService,
} from '@core';
import { TranslatePipe } from '@shared';
import { apiErrorText } from '../sustainability.util';
import { ESG_FORMAT_KEYS, ESG_STANDARD_KEYS, saveBlob } from './esg-cockpit.util';

/**
 * One-click sustainability report generator: the standard and the format are chosen, the filing package is generated and
 * downloaded at once, and the archive of the reports of the period lists them with the SHA-256 checksum for audit verification.
 */
@Component({
  selector: 'app-esg-report-export-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    FormsModule,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzEmptyModule,
    NzModalModule,
    NzSegmentedModule,
    NzSelectModule,
    NzTableModule,
    NzTagModule,
    NzTooltipModule,
  ],
  template: `
    <nz-modal
      [nzVisible]="visible()"
      [nzTitle]="'ESG_COCKPIT.EXPORT_TITLE' | translate"
      [nzWidth]="860"
      (nzOnCancel)="closed.emit()"
    >
      <ng-container *nzModalContent>
        <p class="hint">{{ 'ESG_COCKPIT.EXPORT_HINT' | translate }}</p>
        <div class="choices">
          <div class="choice">
            <span class="label">{{ 'ESG_COCKPIT.EXPORT_STANDARD' | translate }}</span>
            <nz-select data-testid="export-standard" [ngModel]="standard()" (ngModelChange)="standard.set($event)">
              @for (item of standards; track item) {
                <nz-option [nzValue]="item" [nzLabel]="standardKeys[item] | translate"></nz-option>
              }
            </nz-select>
          </div>
          <div class="choice">
            <span class="label">{{ 'ESG_COCKPIT.EXPORT_FORMAT' | translate }}</span>
            <nz-segmented data-testid="export-format" [nzOptions]="formatOptions()" [ngModel]="format()" (nzValueChange)="setFormat($event)"></nz-segmented>
          </div>
        </div>

        <h4>{{ 'ESG_COCKPIT.EXPORT_ARCHIVE' | translate }}</h4>
        @if (reports().length > 0) {
          <nz-table #table [nzData]="reports()" [nzShowPagination]="false" nzSize="small">
            <thead>
              <tr>
                <th>{{ 'ESG_COCKPIT.EXPORT_COL_GENERATED' | translate }}</th>
                <th>{{ 'ESG_COCKPIT.EXPORT_COL_STANDARD' | translate }}</th>
                <th>{{ 'ESG_COCKPIT.EXPORT_COL_FORMAT' | translate }}</th>
                <th>{{ 'ESG_COCKPIT.EXPORT_COL_CHECKSUM' | translate }}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              @for (report of table.data; track report.id) {
                <tr>
                  <td>{{ report.generated_at | date: 'yyyy-MM-dd HH:mm' }}</td>
                  <td>{{ standardKeys[report.standard] | translate }}</td>
                  <td><nz-tag>{{ formatKeys[report.format] | translate }}</nz-tag></td>
                  <td>
                    <code nz-tooltip [nzTooltipTitle]="report.checksum_sha256">{{ report.checksum_sha256.slice(0, 16) }}…</code>
                  </td>
                  <td>
                    <button nz-button nzSize="small" (click)="download(report)">{{ 'ESG_COCKPIT.EXPORT_DOWNLOAD' | translate }}</button>
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
        } @else {
          <nz-empty [nzNotFoundContent]="'ESG_COCKPIT.EXPORT_ARCHIVE_EMPTY' | translate"></nz-empty>
        }
      </ng-container>
      <ng-container *nzModalFooter>
        <button nz-button (click)="closed.emit()">{{ 'ESG_COCKPIT.CLOSE' | translate }}</button>
        <button nz-button nzType="primary" data-testid="export-generate" [nzLoading]="generating()" [disabled]="periodId() === null" (click)="generate()">
          {{ 'ESG_COCKPIT.EXPORT_GENERATE' | translate }}
        </button>
      </ng-container>
    </nz-modal>
  `,
  styles: `
    .hint {
      color: var(--text-secondary);
    }

    .choices {
      display: flex;
      flex-wrap: wrap;
      gap: 24px;
      margin-bottom: 16px;
    }

    .choice {
      display: flex;
      flex-direction: column;
      gap: 6px;
      min-width: 240px;
    }

    .label {
      font-weight: 500;
    }
  `,
})
export class EsgReportExportModalComponent {
  private readonly api = inject(EsgApiService);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);

  readonly visible = input.required<boolean>();
  readonly periodId = input.required<string | null>();
  readonly defaultStandard = input<EsgStandard>('EFRAG_VSME');
  readonly closed = output<void>();
  readonly generated = output<EsgDisclosureReport>();

  readonly standards = ESG_STANDARDS;
  readonly standardKeys = ESG_STANDARD_KEYS;
  readonly formatKeys = ESG_FORMAT_KEYS;

  readonly standard = signal<EsgStandard>('EFRAG_VSME');
  readonly format = signal<EsgReportFormat>('PDF');
  readonly reports = signal<EsgDisclosureReport[]>([]);
  readonly generating = signal(false);

  readonly formatOptions = signal(
    ESG_REPORT_FORMATS.map((format) => ({ value: format, label: this.translate.instant(ESG_FORMAT_KEYS[format]) })),
  );

  constructor() {
    // Every time the dialog opens it starts from the standard of the cockpit and reloads the archive.
    effect(() => {
      if (!this.visible()) {
        return;
      }
      const standard = this.defaultStandard();
      untracked(() => {
        this.standard.set(standard);
        this.formatOptions.set(
          ESG_REPORT_FORMATS.map((format) => ({ value: format, label: this.translate.instant(ESG_FORMAT_KEYS[format]) })),
        );
        this.loadReports();
      });
    });
  }

  setFormat(value: string | number): void {
    const format = ESG_REPORT_FORMATS.find((candidate) => candidate === value);
    if (format !== undefined) {
      this.format.set(format);
    }
  }

  loadReports(): void {
    const id = this.periodId();
    if (id === null) {
      this.reports.set([]);
      return;
    }

    this.api.getReports(id).subscribe({
      next: (response) => this.reports.set(response.data),
      error: () => this.message.error(this.translate.instant('ESG_COCKPIT.ACTION_ERROR')),
    });
  }

  generate(): void {
    const id = this.periodId();
    if (id === null) {
      return;
    }

    this.generating.set(true);
    this.api.generateReport(id, { standard: this.standard(), format: this.format() }).subscribe({
      next: (response) => {
        this.generating.set(false);
        this.message.success(this.translate.instant('ESG_COCKPIT.EXPORT_DONE'));
        this.generated.emit(response.data);
        this.download(response.data);
        this.loadReports();
      },
      error: (error: unknown) => {
        this.generating.set(false);
        this.message.error(apiErrorText(error) ?? this.translate.instant('ESG_COCKPIT.ACTION_ERROR'));
      },
    });
  }

  download(report: EsgDisclosureReport): void {
    this.api.downloadReport(report).subscribe({
      next: (blob) => saveBlob(blob, report.file_name),
      error: () => this.message.error(this.translate.instant('ESG_COCKPIT.ACTION_ERROR')),
    });
  }
}
