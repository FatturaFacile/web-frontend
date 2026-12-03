import { Component, computed, input, model } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { TranslatePipe } from '@shared';
import { BulkFilterRow } from '../bulk-operations.util';
import { BulkField } from '../models/bulk-operations.models';

/** Simple filter builder: field/value pairs over the `filterable` fields of an entity, plus an optional search text. */
@Component({
  selector: 'app-bulk-filter-builder',
  imports: [FormsModule, NzButtonModule, NzInputModule, NzSelectModule, TranslatePipe],
  styleUrl: '../bulk-operations.scss',
  template: `
    <div class="stack">
      @for (row of rows(); track row.id) {
        <div class="filter-row">
          <nz-select
            [attr.aria-label]="'BULKUI.filters.field' | translate"
            [ngModel]="row.field"
            (ngModelChange)="update(row.id, { field: $event, value: '' })"
            [nzPlaceHolder]="'BULKUI.filters.field' | translate"
          >
            @for (field of fields(); track field.name) {
              <nz-option [nzValue]="field.name" [nzLabel]="field.label_key | translate"></nz-option>
            }
          </nz-select>
          @switch (kindOf(row)) {
            @case ('boolean') {
              <nz-select
                [attr.aria-label]="'BULKUI.filters.value' | translate"
                [ngModel]="row.value"
                (ngModelChange)="update(row.id, { value: $event })"
                [nzPlaceHolder]="'BULKUI.filters.value' | translate"
              >
                <nz-option nzValue="true" [nzLabel]="'BULKUI.common.yes' | translate"></nz-option>
                <nz-option nzValue="false" [nzLabel]="'BULKUI.common.no' | translate"></nz-option>
              </nz-select>
            }
            @case ('enum') {
              <nz-select
                [attr.aria-label]="'BULKUI.filters.value' | translate"
                [ngModel]="row.value"
                (ngModelChange)="update(row.id, { value: $event })"
                [nzPlaceHolder]="'BULKUI.filters.value' | translate"
              >
                @for (value of acceptedValues(row); track value) {
                  <nz-option [nzValue]="value" [nzLabel]="value"></nz-option>
                }
              </nz-select>
            }
            @default {
              <input
                nz-input
                [attr.aria-label]="'BULKUI.filters.value' | translate"
                [ngModel]="row.value"
                (ngModelChange)="update(row.id, { value: $event })"
                [placeholder]="'BULKUI.filters.value' | translate"
              />
            }
          }
          <button
            nz-button
            nzType="text"
            nzDanger
            type="button"
            [attr.aria-label]="'BULKUI.filters.remove' | translate"
            (click)="remove(row.id)"
          >
            <i class="fa-solid fa-trash" aria-hidden="true"></i>
          </button>
        </div>
      }
      <div class="row-actions">
        <button nz-button type="button" (click)="add()" [disabled]="fields().length === 0">
          <i class="fa-solid fa-plus" aria-hidden="true"></i>
          {{ 'BULKUI.filters.add' | translate }}
        </button>
      </div>
      <div class="field">
        <label [for]="searchId()">{{ 'BULKUI.filters.search' | translate }}</label>
        <input
          nz-input
          [id]="searchId()"
          [ngModel]="search()"
          (ngModelChange)="search.set($event)"
          [placeholder]="'BULKUI.filters.searchPlaceholder' | translate"
        />
      </div>
    </div>
  `,
})
export class BulkFilterBuilderComponent {
  /** The filterable fields of the entity. */
  readonly fields = input<BulkField[]>([]);
  readonly rows = model<BulkFilterRow[]>([]);
  readonly search = model<string>('');
  /** Distinguishes the ids of several builders on the same page. */
  readonly idPrefix = input<string>('bulk-filter');

  readonly searchId = computed(() => `${this.idPrefix()}-search`);

  private nextId = 1;

  add(): void {
    const highest = this.rows().reduce((max, row) => Math.max(max, row.id), 0);
    this.nextId = Math.max(this.nextId, highest + 1);
    this.rows.set([...this.rows(), { id: this.nextId++, field: null, value: '' }]);
  }

  remove(id: number): void {
    this.rows.set(this.rows().filter((row) => row.id !== id));
  }

  update(id: number, patch: Partial<Omit<BulkFilterRow, 'id'>>): void {
    this.rows.set(this.rows().map((row) => (row.id === id ? { ...row, ...patch } : row)));
  }

  kindOf(row: BulkFilterRow): 'boolean' | 'enum' | 'text' {
    const field = this.fields().find((candidate) => candidate.name === row.field);
    if (field?.type === 'boolean') {
      return 'boolean';
    }
    return field?.type === 'enum' && (field.accepted_values?.length ?? 0) > 0 ? 'enum' : 'text';
  }

  acceptedValues(row: BulkFilterRow): string[] {
    return this.fields().find((candidate) => candidate.name === row.field)?.accepted_values ?? [];
  }
}
