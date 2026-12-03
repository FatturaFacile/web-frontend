import { Component, computed, inject } from '@angular/core';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { TranslatePipe } from '@shared';
import { BULK_TECHNICAL_FIELDS, displayValue } from '../bulk-operations.util';
import { BulkQualityStore } from '../store/bulk-quality.store';

interface CompareRow {
  field: string;
  labelKey: string | null;
  differs: boolean;
  /** `id` and timestamps are shown for context only: the value of a record is never picked for them. */
  choosable: boolean;
}

/** Side-by-side comparison of the records of a duplicate group: pick the survivor, optionally pick values per field, merge. */
@Component({
  selector: 'app-bulk-duplicate-compare',
  imports: [NzButtonModule, NzPopconfirmModule, NzTagModule, TranslatePipe],
  styleUrl: '../bulk-operations.scss',
  template: `
    @if (store.selectedGroup(); as group) {
      <p class="hint">{{ 'BULKUI.quality.compareHint' | translate }}</p>
      <div style="overflow-x: auto">
        <table class="bulk-compare" [attr.aria-label]="'BULKUI.quality.compareTitle' | translate">
          <thead>
            <tr>
              <th scope="col">{{ 'BULKUI.quality.field' | translate }}</th>
              @for (record of group.records; track record.id) {
                <th scope="col">
                  <label>
                    <input
                      type="radio"
                      name="bulk-survivor"
                      [checked]="store.survivorId() === record.id"
                      (change)="store.setSurvivor(record.id)"
                    />
                    {{ 'BULKUI.quality.survivor' | translate }}
                  </label>
                  <br />
                  <span class="mono hint">{{ record.id }}</span>
                  @if (store.survivorId() === record.id) {
                    <nz-tag nzColor="success">{{
                      'BULKUI.quality.survivorTag' | translate
                    }}</nz-tag>
                  }
                </th>
              }
            </tr>
          </thead>
          <tbody>
            @for (row of rows(); track row.field) {
              <tr>
                <th scope="row">
                  {{ row.labelKey === null ? row.field : (row.labelKey | translate) }}
                </th>
                @for (record of group.records; track record.id) {
                  <td
                    [class.cell-differs]="row.differs"
                    [class.cell-chosen]="
                      row.differs && row.choosable && source(row.field) === record.id
                    "
                  >
                    @if (row.differs && row.choosable) {
                      <label>
                        <input
                          type="radio"
                          [name]="'bulk-field-' + row.field"
                          [checked]="source(row.field) === record.id"
                          [attr.aria-label]="'BULKUI.quality.useValue' | translate"
                          (change)="store.chooseField(row.field, record.id)"
                        />
                        {{ show(record[row.field]) }}
                      </label>
                    } @else {
                      {{ show(record[row.field]) }}
                    }
                  </td>
                }
              </tr>
            }
          </tbody>
        </table>
      </div>
      <div class="row-actions section-title">
        <button
          nz-button
          nzType="primary"
          type="button"
          nz-popconfirm
          [nzPopconfirmTitle]="
            'BULKUI.quality.mergeConfirm' | translate: { count: group.records.length - 1 }
          "
          [nzOkText]="'BULKUI.common.confirm' | translate"
          [nzCancelText]="'BULKUI.common.cancel' | translate"
          [disabled]="!store.canMerge()"
          [nzLoading]="store.isMerging()"
          (nzOnConfirm)="store.merge()"
        >
          <i class="fa-solid fa-code-merge" aria-hidden="true"></i>
          {{ 'BULKUI.quality.merge' | translate }}
        </button>
        <button nz-button type="button" (click)="store.openGroup(null)">
          {{ 'BULKUI.common.close' | translate }}
        </button>
      </div>
    }
  `,
  styles: [
    `
      .bulk-compare {
        width: 100%;
        border-collapse: collapse;
      }
      .bulk-compare th,
      .bulk-compare td {
        padding: 6px 10px;
        border: 1px solid var(--ff-color-border, var(--ant-color-border));
        vertical-align: top;
        text-align: left;
      }
    `,
  ],
})
export class BulkDuplicateCompareComponent {
  protected readonly store = inject(BulkQualityStore);

  private readonly labels = computed(
    () =>
      new Map((this.store.entity()?.fields ?? []).map((field) => [field.name, field.label_key])),
  );

  protected readonly rows = computed<CompareRow[]>(() => {
    const group = this.store.selectedGroup();
    if (group === null) {
      return [];
    }
    const names: string[] = [];
    for (const record of group.records) {
      for (const name of Object.keys(record)) {
        if (name !== 'id' && !names.includes(name)) {
          names.push(name);
        }
      }
    }
    const differing = new Set(this.store.differing());
    return names.map((field) => ({
      field,
      labelKey: this.labels().get(field) ?? null,
      differs: differing.has(field),
      choosable: !BULK_TECHNICAL_FIELDS.includes(field),
    }));
  });

  /** The record whose value of `field` the merged record keeps. */
  protected source(field: string): string | null {
    return this.store.fieldChoices()[field] ?? this.store.survivorId();
  }

  protected show(value: unknown): string {
    return displayValue(value);
  }
}
