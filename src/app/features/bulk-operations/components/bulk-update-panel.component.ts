import { Component, effect, inject, input, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzRadioModule } from 'ng-zorro-antd/radio';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule } from 'ng-zorro-antd/table';
import { RadioControlDirective, TranslatePipe } from '@shared';
import {
  changeModesForField,
  displayValue,
  isNumericField,
  modeNeedsValue,
} from '../bulk-operations.util';
import { BulkField } from '../models/bulk-operations.models';
import { BulkCatalogStore } from '../store/bulk-catalog.store';
import { BulkChangeRow, BulkUpdateStore } from '../store/bulk-update.store';
import { BulkFeedbackComponent, BulkStatusTagComponent } from './bulk-common.components';
import { BulkFilterBuilderComponent } from './bulk-filter-builder.component';

/**
 * The bulk update center: choose an entity, select the records (filters or a list of ids), list the changes, preview the
 * affected records with a before/after sample, apply the changes and follow the operation (with a rollback afterwards).
 * With `entityKey` and `selectedIds` it opens prefilled with a selection of an entity list.
 */
@Component({
  selector: 'app-bulk-update-panel',
  imports: [
    FormsModule,
    NzButtonModule,
    NzInputModule,
    NzPopconfirmModule,
    NzProgressModule,
    NzRadioModule,
    NzSelectModule,
    NzStatisticModule,
    NzTableModule,
    RadioControlDirective,
    TranslatePipe,
    BulkFeedbackComponent,
    BulkFilterBuilderComponent,
    BulkStatusTagComponent,
  ],
  providers: [BulkUpdateStore],
  styleUrl: '../bulk-operations.scss',
  template: `
    <app-bulk-feedback
      [feedback]="store.feedback()"
      (closed)="store.clearFeedback()"
    ></app-bulk-feedback>

    <div class="form-grid">
      <div class="field">
        <label for="bulk-update-entity">{{ 'BULKUI.common.entity' | translate }}</label>
        <nz-select
          id="bulk-update-entity"
          [ngModel]="store.entityKey()"
          (ngModelChange)="store.selectEntity($event)"
          [nzDisabled]="lockedEntity()"
          [nzPlaceHolder]="'BULKUI.common.selectEntity' | translate"
        >
          @for (entity of catalog.bulkUpdatable(); track entity.key) {
            <nz-option [nzValue]="entity.key" [nzLabel]="entity.label_key | translate"></nz-option>
          }
        </nz-select>
      </div>
    </div>

    @if (store.entity(); as entity) {
      <h4 class="section-title">{{ 'BULKUI.update.selection' | translate }}</h4>
      <nz-radio-group
        [ngModel]="store.selectionMode()"
        (ngModelChange)="store.setSelectionMode($event)"
        [attr.aria-label]="'BULKUI.update.selection' | translate"
      >
        <label
          for="bulk-update-selection-filters"
          appRadioControl
          nz-radio-button
          nzValue="filters"
          >{{ 'BULKUI.update.byFilters' | translate }}</label
        >
        <label for="bulk-update-selection-ids" appRadioControl nz-radio-button nzValue="ids">{{
          'BULKUI.update.byIds' | translate
        }}</label>
      </nz-radio-group>

      <div class="section-title">
        @if (store.selectionMode() === 'ids') {
          <label for="bulk-update-ids">{{ 'BULKUI.update.idsLabel' | translate }}</label>
          <textarea
            nz-input
            id="bulk-update-ids"
            rows="4"
            [ngModel]="store.idsText()"
            (ngModelChange)="store.setIdsText($event)"
            [placeholder]="'BULKUI.update.idsPlaceholder' | translate"
          ></textarea>
          <p class="hint">
            {{ 'BULKUI.update.idsCount' | translate: { count: store.ids().length } }}
          </p>
        } @else {
          <app-bulk-filter-builder
            idPrefix="bulk-update-filter"
            [fields]="filterable(entity.fields)"
            [rows]="store.filterRows()"
            (rowsChange)="store.setFilterRows($event)"
            [search]="store.search()"
            (searchChange)="store.setSearch($event)"
          ></app-bulk-filter-builder>
          @if (!store.hasSelection()) {
            <p class="hint">{{ 'BULKUI.update.needFilter' | translate }}</p>
          }
        }
      </div>

      <h4 class="section-title">{{ 'BULKUI.update.changes' | translate }}</h4>
      <div class="stack">
        @for (row of store.changeRows(); track row.id) {
          <div class="filter-row" style="grid-template-columns: 1fr 1fr 1fr auto">
            <nz-select
              [attr.aria-label]="'BULKUI.update.field' | translate"
              [ngModel]="row.field"
              (ngModelChange)="store.updateChange(row.id, { field: $event })"
              [nzPlaceHolder]="'BULKUI.update.field' | translate"
            >
              @for (field of store.updatableFields(); track field.name) {
                <nz-option
                  [nzValue]="field.name"
                  [nzLabel]="field.label_key | translate"
                ></nz-option>
              }
            </nz-select>
            <nz-select
              [attr.aria-label]="'BULKUI.update.mode' | translate"
              [ngModel]="row.mode"
              (ngModelChange)="store.updateChange(row.id, { mode: $event, value: '' })"
              [nzPlaceHolder]="'BULKUI.update.mode' | translate"
            >
              @for (mode of modesFor(row); track mode) {
                <nz-option
                  [nzValue]="mode"
                  [nzLabel]="'BULKUI.changeMode.' + mode | translate"
                ></nz-option>
              }
            </nz-select>
            @if (row.mode !== null && needsValue(row.mode)) {
              @switch (valueKind(row)) {
                @case ('boolean') {
                  <nz-select
                    [attr.aria-label]="'BULKUI.update.value' | translate"
                    [ngModel]="row.value"
                    (ngModelChange)="store.updateChange(row.id, { value: $event })"
                  >
                    <nz-option
                      nzValue="true"
                      [nzLabel]="'BULKUI.common.yes' | translate"
                    ></nz-option>
                    <nz-option
                      nzValue="false"
                      [nzLabel]="'BULKUI.common.no' | translate"
                    ></nz-option>
                  </nz-select>
                }
                @case ('enum') {
                  <nz-select
                    [attr.aria-label]="'BULKUI.update.value' | translate"
                    [ngModel]="row.value"
                    (ngModelChange)="store.updateChange(row.id, { value: $event })"
                  >
                    @for (value of acceptedValues(row); track value) {
                      <nz-option [nzValue]="value" [nzLabel]="value"></nz-option>
                    }
                  </nz-select>
                }
                @default {
                  <input
                    nz-input
                    [attr.aria-label]="'BULKUI.update.value' | translate"
                    [attr.inputmode]="valueKind(row) === 'number' ? 'decimal' : null"
                    [ngModel]="row.value"
                    (ngModelChange)="store.updateChange(row.id, { value: $event })"
                    [placeholder]="'BULKUI.update.value' | translate"
                  />
                }
              }
            } @else {
              <span class="hint">{{ 'BULKUI.update.noValue' | translate }}</span>
            }
            <button
              nz-button
              nzType="text"
              nzDanger
              type="button"
              [attr.aria-label]="'BULKUI.update.removeChange' | translate"
              (click)="store.removeChange(row.id)"
            >
              <i class="fa-solid fa-trash" aria-hidden="true"></i>
            </button>
          </div>
        }
        <div class="row-actions">
          <button nz-button type="button" (click)="store.addChange()">
            <i class="fa-solid fa-plus" aria-hidden="true"></i>
            {{ 'BULKUI.update.addChange' | translate }}
          </button>
          <button
            nz-button
            nzType="primary"
            type="button"
            [disabled]="!store.changesComplete() || !store.hasSelection() || store.previewing()"
            [nzLoading]="store.previewing()"
            (click)="store.previewAffected()"
          >
            <i class="fa-solid fa-eye" aria-hidden="true"></i>
            {{ 'BULKUI.update.preview' | translate }}
          </button>
        </div>
      </div>

      @if (store.preview(); as preview) {
        <h4 class="section-title">{{ 'BULKUI.update.previewTitle' | translate }}</h4>
        <nz-statistic
          [nzTitle]="'BULKUI.update.affected' | translate"
          [nzValue]="preview.affected_count"
        ></nz-statistic>
        @if (preview.sample.length > 0) {
          <nz-table
            #sampleTable
            [nzData]="preview.sample"
            nzSize="small"
            [nzShowPagination]="false"
          >
            <thead>
              <tr>
                <th>{{ 'BULKUI.update.record' | translate }}</th>
                @for (field of changedFields(); track field) {
                  <th>{{ fieldLabelKey(field) | translate }}</th>
                }
              </tr>
            </thead>
            <tbody>
              @for (sample of sampleTable.data; track sample.id) {
                <tr>
                  <td>{{ sample.label }}</td>
                  @for (field of changedFields(); track field) {
                    <td>
                      <span class="hint">{{ show(sample.before[field]) }}</span>
                      <i class="fa-solid fa-arrow-right" aria-hidden="true"></i>
                      <strong>{{ show(sample.after[field]) }}</strong>
                    </td>
                  }
                </tr>
              }
            </tbody>
          </nz-table>
        }
        <div class="row-actions section-title">
          <button
            nz-button
            nzType="primary"
            type="button"
            nz-popconfirm
            [nzPopconfirmTitle]="
              'BULKUI.update.confirm' | translate: { count: preview.affected_count }
            "
            [nzOkText]="'BULKUI.common.confirm' | translate"
            [nzCancelText]="'BULKUI.common.cancel' | translate"
            (nzOnConfirm)="store.execute()"
            [disabled]="preview.affected_count === 0 || store.executing() || store.isRunning()"
            [nzLoading]="store.executing()"
          >
            <i class="fa-solid fa-bolt" aria-hidden="true"></i>
            {{ 'BULKUI.update.execute' | translate }}
          </button>
        </div>
      }

      @if (store.operation(); as operation) {
        <div class="stack section-title" role="status">
          <app-bulk-status-tag [status]="operation.status"></app-bulk-status-tag>
          <nz-progress
            [nzPercent]="operation.progress_percent"
            [nzStatus]="
              operation.status === 'failed'
                ? 'exception'
                : operation.status === 'completed'
                  ? 'success'
                  : 'active'
            "
          ></nz-progress>
          <span>
            {{
              'BULKUI.update.result'
                | translate
                  : {
                      success: operation.success_rows,
                      errors: operation.error_rows,
                      total: operation.total_rows,
                    }
            }}
          </span>
          @if (operation.failure_reason) {
            <span class="hint">{{ operation.failure_reason }}</span>
          }
          @if (operation.can_rollback) {
            <div class="row-actions">
              <button
                nz-button
                nzDanger
                type="button"
                nz-popconfirm
                [nzPopconfirmTitle]="'BULKUI.history.rollbackConfirm' | translate"
                [nzOkText]="'BULKUI.common.confirm' | translate"
                [nzCancelText]="'BULKUI.common.cancel' | translate"
                (nzOnConfirm)="store.rollback()"
              >
                <i class="fa-solid fa-rotate-left" aria-hidden="true"></i>
                {{ 'BULKUI.history.rollback' | translate }}
              </button>
            </div>
          }
        </div>
      }
    }
  `,
})
export class BulkUpdatePanelComponent {
  protected readonly store = inject(BulkUpdateStore);
  protected readonly catalog = inject(BulkCatalogStore);

  /** Entity of the records of `selectedIds`. */
  readonly entityKey = input<string | null>(null);
  readonly selectedIds = input<string[]>([]);

  protected readonly needsValue = modeNeedsValue;

  constructor() {
    void this.catalog.load();
    effect(() => {
      const key = this.entityKey();
      const ids = this.selectedIds();
      if (this.catalog.catalog() === null) {
        return;
      }
      untracked(() => {
        if (key !== null && ids.length > 0) {
          this.store.selectIds(key, ids);
        } else if (key !== null && this.store.entityKey() !== key) {
          this.store.selectEntity(key);
        }
      });
    });
  }

  /** The entity is fixed when the panel opens prefilled with a selection. */
  lockedEntity(): boolean {
    return this.entityKey() !== null && this.selectedIds().length > 0;
  }

  filterable(fields: BulkField[]): BulkField[] {
    return fields.filter((field) => field.filterable);
  }

  modesFor(row: BulkChangeRow): string[] {
    const field = this.store.updatableFields().find((candidate) => candidate.name === row.field);
    return changeModesForField(field, this.catalog.changeModes());
  }

  valueKind(row: BulkChangeRow): 'boolean' | 'enum' | 'number' | 'text' {
    const field = this.store.updatableFields().find((candidate) => candidate.name === row.field);
    if (row.mode !== null && row.mode !== 'set') {
      return 'number';
    }
    if (field?.type === 'boolean') {
      return 'boolean';
    }
    if (field?.type === 'enum' && (field.accepted_values?.length ?? 0) > 0) {
      return 'enum';
    }
    return isNumericField(field) ? 'number' : 'text';
  }

  acceptedValues(row: BulkChangeRow): string[] {
    return (
      this.store.updatableFields().find((candidate) => candidate.name === row.field)
        ?.accepted_values ?? []
    );
  }

  /** The fields shown in the before/after table: the ones the changes touch. */
  changedFields(): string[] {
    return Array.from(new Set(this.store.changes().map((change) => change.field)));
  }

  fieldLabelKey(name: string): string {
    return this.store.updatableFields().find((field) => field.name === name)?.label_key ?? name;
  }

  show(value: unknown): string {
    return displayValue(value);
  }
}
