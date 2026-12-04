import { Component, computed, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzRadioModule } from 'ng-zorro-antd/radio';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NzUploadFile, NzUploadModule } from 'ng-zorro-antd/upload';
import { RadioControlDirective, TranslatePipe } from '@shared';
import { delimiterLabelKey, displayValue, failureFeedback } from '../bulk-operations.util';
import { BulkOperationActions } from '../data-access/bulk-operation-actions.service';
import { BulkFileFormat, BulkPreviewRow, BulkRowStatus } from '../models/bulk-operations.models';
import { BulkCatalogStore } from '../store/bulk-catalog.store';
import { BulkImportStore, uploadRefusalKey } from '../store/bulk-import.store';
import { BulkStatusTagComponent } from './bulk-common.components';

const ROW_STATUS_STYLE: Record<BulkRowStatus, { color: string; icon: string }> = {
  valid: { color: 'success', icon: 'fa-solid fa-circle-check' },
  warning: { color: 'warning', icon: 'fa-solid fa-triangle-exclamation' },
  error: { color: 'error', icon: 'fa-solid fa-circle-xmark' },
  duplicate: { color: 'processing', icon: 'fa-solid fa-clone' },
};

/** Step 1: entity, template download and the drag-and-drop upload of the file. */
@Component({
  selector: 'app-bulk-import-step-upload',
  imports: [
    FormsModule,
    NzButtonModule,
    NzRadioModule,
    NzSelectModule,
    NzSwitchModule,
    NzUploadModule,
    RadioControlDirective,
    TranslatePipe,
  ],
  styleUrl: '../bulk-operations.scss',
  template: `
    <div class="form-grid">
      <div class="field">
        <label for="bulk-import-entity">{{ 'BULKUI.common.entity' | translate }}</label>
        <nz-select
          id="bulk-import-entity"
          [ngModel]="store.entityKey()"
          (ngModelChange)="store.selectEntity($event)"
          [nzPlaceHolder]="'BULKUI.common.selectEntity' | translate"
        >
          @for (entity of catalog.importable(); track entity.key) {
            <nz-option [nzValue]="entity.key" [nzLabel]="entity.label_key | translate"></nz-option>
          }
        </nz-select>
      </div>
    </div>

    @if (store.entityKey() !== null) {
      <h4 class="section-title">{{ 'BULKUI.upload.templateTitle' | translate }}</h4>
      <p class="hint">{{ 'BULKUI.upload.templateHint' | translate }}</p>
      <div class="toolbar">
        <div class="field">
          <span id="bulk-template-format-label">{{ 'BULKUI.common.format' | translate }}</span>
          <nz-radio-group
            aria-labelledby="bulk-template-format-label"
            [ngModel]="store.templateFormat()"
            (ngModelChange)="store.setTemplateFormat($event)"
          >
            @for (format of formats; track format) {
              <label
                [attr.for]="'bulk-template-format-' + format"
                appRadioControl
                nz-radio-button
                [nzValue]="format"
                >{{ 'BULKUI.format.' + format | translate }}</label
              >
            }
          </nz-radio-group>
        </div>
        @if (store.templateFormat() === 'csv') {
          <div class="field">
            <label for="bulk-template-delimiter">{{ 'BULKUI.common.delimiter' | translate }}</label>
            <nz-select
              id="bulk-template-delimiter"
              [ngModel]="store.templateDelimiter()"
              (ngModelChange)="store.setTemplateDelimiter($event)"
            >
              @for (delimiter of catalog.delimiters(); track delimiter) {
                <nz-option
                  [nzValue]="delimiter"
                  [nzLabel]="delimiterKey(delimiter) | translate"
                ></nz-option>
              }
            </nz-select>
          </div>
          <div class="field">
            <label for="bulk-template-bom">{{ 'BULKUI.common.bom' | translate }}</label>
            <nz-switch
              id="bulk-template-bom"
              [ngModel]="store.templateBom()"
              (ngModelChange)="store.setTemplateBom($event)"
            ></nz-switch>
          </div>
        }
        <button nz-button type="button" (click)="store.downloadTemplate()">
          <i class="fa-solid fa-download" aria-hidden="true"></i>
          {{ 'BULKUI.upload.downloadTemplate' | translate }}
        </button>
      </div>
    }

    <h4 class="section-title">{{ 'BULKUI.upload.fileTitle' | translate }}</h4>
    <nz-upload
      nzType="drag"
      [nzMultiple]="false"
      [nzLimit]="1"
      nzAccept=".csv,.xlsx,.txt"
      [nzDisabled]="!store.canUpload()"
      [nzShowUploadList]="false"
      [nzBeforeUpload]="beforeUpload"
    >
      <p class="ant-upload-drag-icon">
        <i class="fa-solid fa-cloud-arrow-up fa-2x" aria-hidden="true"></i>
      </p>
      <p class="ant-upload-text">
        @if (store.uploading()) {
          {{ 'BULKUI.upload.uploading' | translate }}
        } @else {
          {{ 'BULKUI.upload.dropText' | translate }}
        }
      </p>
      <p class="ant-upload-hint">{{ 'BULKUI.upload.dropHint' | translate }}</p>
    </nz-upload>
  `,
})
export class BulkImportStepUploadComponent {
  protected readonly store = inject(BulkImportStore);
  protected readonly catalog = inject(BulkCatalogStore);
  protected readonly formats: BulkFileFormat[] = ['csv', 'xlsx'];
  protected readonly delimiterKey = delimiterLabelKey;

  /** Checks the file, hands it to the store (the upload is custom, never automatic) and cancels the default upload. */
  protected readonly beforeUpload = (file: NzUploadFile): boolean => {
    const raw = file as unknown as File;
    const refusal = uploadRefusalKey(raw);
    if (refusal !== null) {
      this.store.setFeedback({ type: 'error', key: refusal });
      return false;
    }
    void this.store.uploadFile(raw);
    return false;
  };
}

/** Step 2: map the columns of the file to the fields, choose the dedupe rule and the data quality normalizations. */
@Component({
  selector: 'app-bulk-import-step-mapping',
  imports: [
    FormsModule,
    NzButtonModule,
    NzRadioModule,
    NzSelectModule,
    NzSwitchModule,
    NzTableModule,
    NzTagModule,
    RadioControlDirective,
    TranslatePipe,
  ],
  styleUrl: '../bulk-operations.scss',
  template: `
    @if (store.upload(); as upload) {
      <p class="hint">
        {{
          'BULKUI.mapping.fileInfo'
            | translate: { name: upload.file.name, rows: upload.file.total_rows }
        }}
      </p>
      <h4 class="section-title">{{ 'BULKUI.mapping.title' | translate }}</h4>
      <nz-table
        #mappingTable
        [nzData]="upload.file.headers"
        nzSize="small"
        [nzShowPagination]="false"
      >
        <thead>
          <tr>
            <th>{{ 'BULKUI.mapping.column' | translate }}</th>
            <th>{{ 'BULKUI.mapping.field' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (column of mappingTable.data; track column) {
            <tr>
              <td class="mono">{{ column }}</td>
              <td>
                <nz-select
                  style="min-width: 260px"
                  nzAllowClear
                  [attr.aria-label]="'BULKUI.mapping.field' | translate"
                  [ngModel]="store.mapping()[column] ?? null"
                  (ngModelChange)="store.setMapping(column, $event ?? null)"
                  [nzPlaceHolder]="'BULKUI.mapping.ignore' | translate"
                >
                  @for (field of store.entity()?.fields ?? []; track field.name) {
                    <nz-option
                      [nzValue]="field.name"
                      [nzLabel]="(field.label_key | translate) + (field.required ? ' *' : '')"
                    ></nz-option>
                  }
                </nz-select>
                @if (isDuplicated(column)) {
                  <nz-tag nzColor="error">{{ 'BULKUI.mapping.duplicated' | translate }}</nz-tag>
                }
              </td>
            </tr>
          }
        </tbody>
      </nz-table>

      @if (store.missingRequired().length > 0) {
        <p role="alert">
          <nz-tag nzColor="error">{{ 'BULKUI.mapping.missingRequired' | translate }}</nz-tag>
          @for (field of store.missingRequired(); track field.name) {
            <nz-tag>{{ field.label_key | translate }}</nz-tag>
          }
        </p>
      }

      <h4 class="section-title">{{ 'BULKUI.mapping.fileSettings' | translate }}</h4>
      <div class="form-grid">
        <div class="field">
          <label for="bulk-map-delimiter">{{ 'BULKUI.common.delimiter' | translate }}</label>
          <nz-select
            id="bulk-map-delimiter"
            [ngModel]="store.delimiter()"
            (ngModelChange)="store.setDelimiter($event)"
          >
            @for (delimiter of catalog.delimiters(); track delimiter) {
              <nz-option
                [nzValue]="delimiter"
                [nzLabel]="delimiterKey(delimiter) | translate"
              ></nz-option>
            }
          </nz-select>
        </div>
        <div class="field">
          <label for="bulk-map-encoding">{{ 'BULKUI.common.encoding' | translate }}</label>
          <nz-select
            id="bulk-map-encoding"
            [ngModel]="store.encoding()"
            (ngModelChange)="store.setEncoding($event)"
          >
            @for (encoding of catalog.encodings(); track encoding) {
              <nz-option [nzValue]="encoding" [nzLabel]="encoding"></nz-option>
            }
          </nz-select>
        </div>
      </div>

      <h4 class="section-title">{{ 'BULKUI.dedupe.title' | translate }}</h4>
      <div class="form-grid">
        <div class="field">
          <label for="bulk-map-dedupe">{{ 'BULKUI.dedupe.key' | translate }}</label>
          <nz-select
            id="bulk-map-dedupe"
            nzAllowClear
            [ngModel]="store.dedupeKey()"
            (ngModelChange)="store.setDedupeKey($event ?? null)"
            [nzPlaceHolder]="'BULKUI.dedupe.none' | translate"
          >
            @for (key of store.entity()?.dedupe_keys ?? []; track key.code) {
              <nz-option [nzValue]="key.code" [nzLabel]="key.label_key | translate"></nz-option>
            }
          </nz-select>
        </div>
      </div>
      @if (store.dedupeKey() !== null) {
        <div class="stack">
          <span id="bulk-map-strategy-label">{{ 'BULKUI.dedupe.strategy' | translate }}</span>
          <nz-radio-group
            aria-labelledby="bulk-map-strategy-label"
            [ngModel]="store.strategy()"
            (ngModelChange)="store.setStrategy($event)"
          >
            @for (strategy of catalog.strategies(); track strategy) {
              <label
                [attr.for]="'bulk-map-strategy-' + strategy"
                appRadioControl
                nz-radio
                [nzValue]="strategy"
                >{{ 'BULK.STRATEGY.' + strategy | translate }}</label
              >
            }
          </nz-radio-group>
          @if (store.strategy() === 'update_existing') {
            <span id="bulk-map-update-mode-label">{{
              'BULKUI.dedupe.updateMode' | translate
            }}</span>
            <nz-radio-group
              aria-labelledby="bulk-map-update-mode-label"
              [ngModel]="store.updateMode()"
              (ngModelChange)="store.setUpdateMode($event)"
            >
              @for (mode of catalog.updateModes(); track mode) {
                <label
                  [attr.for]="'bulk-map-update-mode-' + mode"
                  appRadioControl
                  nz-radio
                  [nzValue]="mode"
                  >{{ 'BULK.UPDATEMODE.' + mode | translate }}</label
                >
              }
            </nz-radio-group>
          }
        </div>
      }

      <h4 class="section-title">{{ 'BULKUI.norm.title' | translate }}</h4>
      <p class="hint">{{ 'BULKUI.norm.hint' | translate }}</p>
      <div class="stack">
        @for (normalizer of store.applicableNormalizers(); track normalizer.code) {
          <div class="row-actions">
            <nz-switch
              [attr.aria-label]="'BULK.NORM.' + normalizer.code | translate"
              [ngModel]="store.normalizations().includes(normalizer.code)"
              (ngModelChange)="store.toggleNormalizer(normalizer.code, $event)"
            ></nz-switch>
            <span>{{ 'BULK.NORM.' + normalizer.code | translate }}</span>
          </div>
        }
      </div>

      <div class="row-actions section-title">
        <button nz-button type="button" (click)="store.goToStep(0)">
          <i class="fa-solid fa-arrow-left" aria-hidden="true"></i>
          {{ 'BULKUI.common.back' | translate }}
        </button>
        <button
          nz-button
          nzType="primary"
          type="button"
          [disabled]="!store.canPreview()"
          [nzLoading]="store.previewing()"
          (click)="store.runPreview()"
        >
          {{ 'BULKUI.mapping.next' | translate }}
          <i class="fa-solid fa-arrow-right" aria-hidden="true"></i>
        </button>
      </div>
    }
  `,
})
export class BulkImportStepMappingComponent {
  protected readonly store = inject(BulkImportStore);
  protected readonly catalog = inject(BulkCatalogStore);
  protected readonly delimiterKey = delimiterLabelKey;

  protected isDuplicated(column: string): boolean {
    const field = this.store.mapping()[column];
    return !!field && this.store.duplicateMapped().includes(field);
  }
}

/** Step 3: sample rows with their validation status, the full dry-run and the decision to start. */
@Component({
  selector: 'app-bulk-import-step-preview',
  imports: [NzButtonModule, NzTableModule, NzTagModule, TranslatePipe, BulkStatusTagComponent],
  styleUrl: '../bulk-operations.scss',
  template: `
    @if (store.preview(); as preview) {
      <div class="row-actions" role="status">
        <nz-tag>{{ 'BULKUI.preview.checked' | translate }}: {{ preview.summary.checked }}</nz-tag>
        <nz-tag nzColor="success"
          >{{ 'BULKUI.rowStatus.valid' | translate }}: {{ preview.summary.valid }}</nz-tag
        >
        <nz-tag nzColor="warning"
          >{{ 'BULKUI.rowStatus.warning' | translate }}: {{ preview.summary.warnings }}</nz-tag
        >
        <nz-tag nzColor="error"
          >{{ 'BULKUI.rowStatus.error' | translate }}: {{ preview.summary.errors }}</nz-tag
        >
        <nz-tag nzColor="processing"
          >{{ 'BULKUI.rowStatus.duplicate' | translate }}: {{ preview.summary.duplicates }}</nz-tag
        >
      </div>

      <nz-table
        #previewTable
        [nzData]="preview.rows"
        nzSize="small"
        [nzScroll]="{ x: 'max-content' }"
        [nzPageSize]="20"
      >
        <thead>
          <tr>
            <th>{{ 'BULKUI.preview.row' | translate }}</th>
            <th>{{ 'BULKUI.preview.status' | translate }}</th>
            @for (column of mappedColumns(); track column.column) {
              <th>{{ fieldLabelKey(column.field) | translate }}</th>
            }
            <th>{{ 'BULKUI.preview.issues' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (row of previewTable.data; track row.row_number) {
            <tr
              [class.row-error]="row.status === 'error'"
              [class.row-warning]="row.status === 'warning'"
              [class.row-duplicate]="row.status === 'duplicate'"
            >
              <td>{{ row.row_number }}</td>
              <td>
                <nz-tag [nzColor]="rowStyle(row.status).color" class="counter-tag">
                  <i [class]="rowStyle(row.status).icon" aria-hidden="true"></i>
                  {{ 'BULKUI.rowStatus.' + row.status | translate }}
                </nz-tag>
              </td>
              @for (column of mappedColumns(); track column.column) {
                <td>
                  {{ cell(row, column.column) }}
                  @if (normalizedCell(row, column.column, column.field); as normalized) {
                    <br /><span class="hint"
                      ><i class="fa-solid fa-arrow-right" aria-hidden="true"></i>
                      {{ normalized }}</span
                    >
                  }
                </td>
              }
              <td>
                @if (row.issues.length > 0) {
                  <ul class="issue-list">
                    @for (issue of row.issues; track $index) {
                      <li>
                        <nz-tag [nzColor]="issue.severity === 'error' ? 'error' : 'warning'">
                          {{ 'BULKUI.severity.' + issue.severity | translate }}
                        </nz-tag>
                        @if (issue.field) {
                          <strong>{{ issue.field }}:</strong>
                        }
                        {{ issue.message }}
                      </li>
                    }
                  </ul>
                }
                @if (row.duplicate_of) {
                  <span class="hint">{{
                    'BULKUI.preview.duplicateOf' | translate: { id: row.duplicate_of }
                  }}</span>
                }
              </td>
            </tr>
          }
        </tbody>
      </nz-table>

      <h4 class="section-title">{{ 'BULKUI.preview.dryRunTitle' | translate }}</h4>
      @if (store.dryRunning()) {
        <div class="stack" role="status">
          @if (store.operation(); as operation) {
            <app-bulk-status-tag [status]="operation.status"></app-bulk-status-tag>
          }
          <span class="hint">{{ 'BULKUI.preview.dryRunning' | translate }}</span>
        </div>
      } @else if (store.dryRun(); as totals) {
        <div class="row-actions" role="status">
          <nz-tag>{{ 'BULKUI.counter.total' | translate }}: {{ totals.total_rows }}</nz-tag>
          <nz-tag nzColor="success"
            >{{ 'BULKUI.rowStatus.valid' | translate }}: {{ totals.valid }}</nz-tag
          >
          <nz-tag nzColor="warning"
            >{{ 'BULKUI.rowStatus.warning' | translate }}: {{ totals.warnings }}</nz-tag
          >
          <nz-tag nzColor="error"
            >{{ 'BULKUI.rowStatus.error' | translate }}: {{ totals.errors }}</nz-tag
          >
          <nz-tag nzColor="processing"
            >{{ 'BULKUI.rowStatus.duplicate' | translate }}: {{ totals.duplicates }}</nz-tag
          >
        </div>
      } @else {
        <p class="hint">{{ 'BULKUI.preview.dryRunHint' | translate }}</p>
      }

      <div class="row-actions section-title">
        <button nz-button type="button" (click)="store.goToStep(1)">
          <i class="fa-solid fa-arrow-left" aria-hidden="true"></i>
          {{ 'BULKUI.preview.backToMapping' | translate }}
        </button>
        <button
          nz-button
          type="button"
          [disabled]="!store.canPreview()"
          [nzLoading]="store.dryRunning()"
          (click)="store.runFullDryRun()"
        >
          <i class="fa-solid fa-flask" aria-hidden="true"></i>
          {{ 'BULKUI.preview.fullDryRun' | translate }}
        </button>
        <button
          nz-button
          nzType="primary"
          type="button"
          [disabled]="!store.canStart()"
          [nzLoading]="store.starting()"
          (click)="store.startImport()"
        >
          <i class="fa-solid fa-play" aria-hidden="true"></i>
          {{ 'BULKUI.preview.start' | translate }}
        </button>
      </div>
    }
  `,
})
export class BulkImportStepPreviewComponent {
  protected readonly store = inject(BulkImportStore);

  protected readonly mappedColumns = computed(() =>
    (this.store.preview()?.columns ?? []).filter(
      (column): column is { column: string; field: string } => column.field !== null,
    ),
  );

  private readonly fieldLabels = computed(
    () =>
      new Map((this.store.entity()?.fields ?? []).map((field) => [field.name, field.label_key])),
  );

  protected fieldLabelKey(field: string): string {
    return this.fieldLabels().get(field) ?? field;
  }

  protected rowStyle(status: BulkRowStatus): { color: string; icon: string } {
    return ROW_STATUS_STYLE[status];
  }

  protected cell(row: BulkPreviewRow, column: string): string {
    return row.raw[column] ?? '';
  }

  /** The normalized value, shown only when the data quality rules changed what the file contained. */
  protected normalizedCell(row: BulkPreviewRow, column: string, field: string): string {
    const normalized = displayValue(row.normalized[field]);
    return normalized !== '' && normalized !== (row.raw[column] ?? '') ? normalized : '';
  }
}

/** Step 4: the asynchronous import with live counters, then error reports, rollback or a new import. */
@Component({
  selector: 'app-bulk-import-step-run',
  imports: [
    NzButtonModule,
    NzPopconfirmModule,
    NzProgressModule,
    NzTagModule,
    RouterLink,
    TranslatePipe,
    BulkStatusTagComponent,
  ],
  styleUrl: '../bulk-operations.scss',
  template: `
    @if (store.operation(); as operation) {
      <div class="stack" role="status" aria-live="polite">
        <div class="row-actions">
          <app-bulk-status-tag [status]="operation.status"></app-bulk-status-tag>
          <span class="hint">{{ operation.file_name }}</span>
        </div>
        <nz-progress
          [nzPercent]="operation.progress_percent"
          [nzStatus]="progressStatus(operation.status)"
        ></nz-progress>
        <div class="kpi-grid">
          <div>
            <strong>{{ operation.processed_rows }} / {{ operation.total_rows }}</strong
            ><br />{{ 'BULKUI.counter.processed' | translate }}
          </div>
          <div>
            <strong>{{ operation.success_rows }}</strong><br />{{
              'BULKUI.counter.success' | translate
            }}
          </div>
          <div>
            <strong>{{ operation.duplicate_rows }}</strong><br />{{
              'BULKUI.counter.duplicates' | translate
            }}
          </div>
          <div>
            <strong>{{ operation.error_rows }}</strong><br />{{
              'BULKUI.counter.errors' | translate
            }}
          </div>
        </div>
        @if (operation.failure_reason) {
          <p class="hint">{{ operation.failure_reason }}</p>
        }
        @if (operation.is_finished && summaryEntries().length > 0) {
          <div class="row-actions">
            @for (entry of summaryEntries(); track entry.key) {
              <nz-tag>{{ 'BULKUI.summary.' + entry.key | translate }}: {{ entry.value }}</nz-tag>
            }
          </div>
        }
        <div class="row-actions">
          @if (operation.has_error_report) {
            @for (format of formats; track format) {
              <button nz-button type="button" (click)="downloadErrors(format)">
                <i class="fa-solid fa-file-circle-exclamation" aria-hidden="true"></i>
                {{ 'BULKUI.history.errorReport' | translate }} ({{
                  'BULKUI.format.' + format | translate
                }})
              </button>
            }
          }
          @if (operation.can_rollback) {
            <button
              nz-button
              nzDanger
              type="button"
              nz-popconfirm
              [nzPopconfirmTitle]="'BULKUI.history.rollbackConfirm' | translate"
              [nzOkText]="'BULKUI.common.confirm' | translate"
              [nzCancelText]="'BULKUI.common.cancel' | translate"
              [nzLoading]="store.rollingBack()"
              (nzOnConfirm)="store.rollback()"
            >
              <i class="fa-solid fa-rotate-left" aria-hidden="true"></i>
              {{ 'BULKUI.history.rollback' | translate }}
            </button>
          }
          @if (operation.is_finished) {
            <button nz-button nzType="primary" type="button" (click)="store.reset()">
              <i class="fa-solid fa-file-import" aria-hidden="true"></i>
              {{ 'BULKUI.run.another' | translate }}
            </button>
            <a nz-button routerLink="/bulk-operations">{{ 'BULKUI.run.history' | translate }}</a>
          }
        </div>
      </div>
    }
  `,
})
export class BulkImportStepRunComponent {
  protected readonly store = inject(BulkImportStore);
  private readonly actions = inject(BulkOperationActions);
  protected readonly formats: BulkFileFormat[] = ['csv', 'xlsx'];

  protected readonly summaryEntries = computed(() => {
    const summary = this.store.operation()?.summary ?? null;
    if (summary === null) {
      return [];
    }
    return Object.entries(summary)
      .filter(([, value]) => typeof value === 'number' || typeof value === 'string')
      .map(([key, value]) => ({ key, value: displayValue(value) }));
  });

  protected progressStatus(status: string): 'success' | 'exception' | 'active' | 'normal' {
    if (status === 'completed') {
      return 'success';
    }
    return status === 'failed' ? 'exception' : 'active';
  }

  protected async downloadErrors(format: BulkFileFormat): Promise<void> {
    const operation = this.store.operation();
    if (operation === null) {
      return;
    }
    try {
      await this.actions.downloadErrorReport(operation, format);
    } catch (error) {
      this.store.setFeedback(failureFeedback(error, 'BULKUI.error.download'));
    }
  }
}
