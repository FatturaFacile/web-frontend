import { Component, effect, inject, input, model, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzRadioModule } from 'ng-zorro-antd/radio';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { RadioControlDirective, TranslatePipe } from '@shared';
import { delimiterLabelKey } from '../bulk-operations.util';
import { BulkFileFormat } from '../models/bulk-operations.models';
import { BulkCatalogStore } from '../store/bulk-catalog.store';
import { BulkExportStore } from '../store/bulk-export.store';
import { BulkFeedbackComponent, BulkStatusTagComponent } from './bulk-common.components';
import { BulkFilterBuilderComponent } from './bulk-filter-builder.component';

/** Export drawer: entity, format, columns and filters; creates the export operation, follows it and offers the file. */
@Component({
  selector: 'app-bulk-export-drawer',
  imports: [
    FormsModule,
    NzButtonModule,
    NzCheckboxModule,
    NzDrawerModule,
    NzInputModule,
    NzProgressModule,
    NzRadioModule,
    NzSelectModule,
    NzSwitchModule,
    RadioControlDirective,
    TranslatePipe,
    BulkFeedbackComponent,
    BulkFilterBuilderComponent,
    BulkStatusTagComponent,
  ],
  providers: [BulkExportStore],
  styleUrl: '../bulk-operations.scss',
  template: `
    <nz-drawer
      [nzVisible]="visible()"
      [nzWidth]="680"
      [nzTitle]="'BULKUI.export.title' | translate"
      (nzOnClose)="close()"
    >
      <ng-container *nzDrawerContent>
        <app-bulk-feedback [feedback]="store.feedback()"></app-bulk-feedback>

        <div class="form-grid">
          <div class="field">
            <label for="bulk-export-entity">{{ 'BULKUI.common.entity' | translate }}</label>
            <nz-select
              id="bulk-export-entity"
              [ngModel]="store.entityKey()"
              (ngModelChange)="store.selectEntity($event)"
              [nzPlaceHolder]="'BULKUI.common.selectEntity' | translate"
            >
              @for (entity of catalog.exportable(); track entity.key) {
                <nz-option
                  [nzValue]="entity.key"
                  [nzLabel]="entity.label_key | translate"
                ></nz-option>
              }
            </nz-select>
          </div>
          <div class="field">
            <span id="bulk-export-format-label">{{ 'BULKUI.common.format' | translate }}</span>
            <nz-radio-group
              aria-labelledby="bulk-export-format-label"
              [ngModel]="store.format()"
              (ngModelChange)="store.setFormat($event)"
            >
              @for (format of formats; track format) {
                <label
                  [attr.for]="'bulk-export-format-' + format"
                  appRadioControl
                  nz-radio-button
                  [nzValue]="format"
                  >{{ 'BULKUI.format.' + format | translate }}</label
                >
              }
            </nz-radio-group>
          </div>
          @if (store.format() === 'csv') {
            <div class="field">
              <label for="bulk-export-delimiter">{{ 'BULKUI.common.delimiter' | translate }}</label>
              <nz-select
                id="bulk-export-delimiter"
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
              <label for="bulk-export-bom">{{ 'BULKUI.common.bom' | translate }}</label>
              <nz-switch
                id="bulk-export-bom"
                [ngModel]="store.bom()"
                (ngModelChange)="store.setBom($event)"
              ></nz-switch>
            </div>
          }
        </div>

        @if (store.entity(); as entity) {
          <h4 class="section-title">{{ 'BULKUI.export.columns' | translate }}</h4>
          <div class="row-actions">
            <button nz-button nzSize="small" type="button" (click)="selectAllColumns()">
              {{ 'BULKUI.common.selectAll' | translate }}
            </button>
            <button nz-button nzSize="small" type="button" (click)="store.setColumns([])">
              {{ 'BULKUI.common.selectNone' | translate }}
            </button>
          </div>
          <div class="form-grid">
            @for (field of entity.fields; track field.name) {
              <label
                [attr.for]="'bulk-export-col-' + field.name"
                [nzId]="'bulk-export-col-' + field.name"
                nz-checkbox
                [ngModel]="store.columns().includes(field.name)"
                (ngModelChange)="store.toggleColumn(field.name, $event)"
              >
                {{ field.label_key | translate }}
              </label>
            }
          </div>

          <h4 class="section-title">{{ 'BULKUI.export.filters' | translate }}</h4>
          <app-bulk-filter-builder
            idPrefix="bulk-export-filter"
            [fields]="store.filterableFields()"
            [rows]="store.filterRows()"
            (rowsChange)="store.setFilterRows($event)"
            [search]="store.search()"
            (searchChange)="store.setSearch($event)"
          ></app-bulk-filter-builder>
        }

        <div class="row-actions section-title">
          <button
            nz-button
            nzType="primary"
            type="button"
            [disabled]="!store.canSubmit()"
            [nzLoading]="store.submitting() || store.isRunning()"
            (click)="store.submit()"
          >
            <i class="fa-solid fa-file-export" aria-hidden="true"></i>
            {{ 'BULKUI.export.start' | translate }}
          </button>
        </div>

        @if (store.operation(); as operation) {
          <div class="stack section-title" role="status">
            <app-bulk-status-tag [status]="operation.status"></app-bulk-status-tag>
            <nz-progress
              [nzPercent]="operation.progress_percent"
              [nzStatus]="progressStatus(operation.status)"
            ></nz-progress>
            @if (operation.failure_reason) {
              <span class="hint">{{ operation.failure_reason }}</span>
            }
            @if (store.canDownload()) {
              <div class="row-actions">
                <button nz-button nzType="primary" type="button" (click)="store.download()">
                  <i class="fa-solid fa-download" aria-hidden="true"></i>
                  {{ 'BULKUI.export.download' | translate }}
                </button>
              </div>
            }
          </div>
        }
      </ng-container>
    </nz-drawer>
  `,
})
export class BulkExportDrawerComponent {
  protected readonly store = inject(BulkExportStore);
  protected readonly catalog = inject(BulkCatalogStore);

  readonly visible = model<boolean>(false);
  /** Entity to preselect when the drawer opens (optional). */
  readonly entityKey = input<string | null>(null);

  protected readonly formats: BulkFileFormat[] = ['csv', 'xlsx'];
  protected readonly delimiterKey = delimiterLabelKey;

  constructor() {
    effect(() => {
      if (!this.visible()) {
        return;
      }
      const preselected = this.entityKey();
      untracked(() => {
        void this.catalog.load();
        if (preselected !== null && this.store.entityKey() !== preselected) {
          this.store.selectEntity(preselected);
        }
      });
    });
  }

  close(): void {
    this.visible.set(false);
  }

  selectAllColumns(): void {
    this.store.setColumns(this.store.entity()?.fields.map((field) => field.name) ?? []);
  }

  progressStatus(status: string): 'success' | 'exception' | 'active' | 'normal' {
    if (status === 'completed') {
      return 'success';
    }
    return status === 'failed' ? 'exception' : 'active';
  }
}
