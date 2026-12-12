import { Component, computed, effect, input, output, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { GrLocationOption } from '@domain/goods-receiving/goods-receiving.models';
import { TranslatePipe } from '@shared';
import { toIsoDate } from '@shared/utils/iso-date';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { formatQuantity } from './goods-receiving.labels';
import {
  acceptedQuantity,
  findDuplicates,
  newTrackingDraft,
  parseSerials,
  serialRows,
  TrackingDraft,
  validateTracking,
  WorkbenchIssue,
  WorkbenchLine,
} from './goods-receiving-workbench.util';

const dateCache = new Map<string, Date>();

function toDate(value: string | null): Date | null {
  if (!value) {
    return null;
  }
  let cached = dateCache.get(value);
  if (!cached) {
    cached = new Date(`${value}T00:00:00`);
    dateCache.set(value, cached);
  }
  return cached;
}

function toIso(value: Date | null): string | null {
  return value ? toIsoDate(value) : null;
}

/**
 * Technical characteristics of one receipt line: lot, serial numbers (pasted or scanned, one per line, duplicates flagged),
 * expiration and manufacturing dates and the storage bin. The rows are applied to the line only when they are valid.
 */
@Component({
  selector: 'app-gr-tracking-drawer',
  imports: [
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzDatePickerModule,
    NzDrawerModule,
    NzIconModule,
    NzInputModule,
    NzInputNumberModule,
    NzSelectModule,
    NzTableModule,
    NzTagModule,
    TranslatePipe,
  ],
  template: `
    <nz-drawer
      [nzVisible]="line() !== null"
      nzPlacement="right"
      [nzWidth]="720"
      [nzTitle]="'GR.TRACKING.TITLE' | translate"
      [nzFooter]="footer"
      (nzOnClose)="closed.emit()"
    >
      <ng-container *nzDrawerContent>
        @if (line(); as current) {
          <p data-testid="tracking-line">
            <strong>{{ current.sku }}</strong> {{ current.description }}
          </p>
          <p>
            {{ 'GR.TRACKING.EXPECTED' | translate }}: <strong>{{ quantityText(expected()) }}</strong>
            {{ current.uom }} - {{ 'GR.TRACKING.ENTERED' | translate }}:
            <strong data-testid="tracking-entered">{{ quantityText(entered()) }}</strong>
          </p>

          @if (issues().length > 0) {
            <nz-alert class="gap" nzType="warning" nzShowIcon [nzMessage]="issuesMessage" data-testid="tracking-issues" />
            <ng-template #issuesMessage>
              <ul class="issue-list">
                @for (issue of issues(); track issue.key) {
                  <li>{{ issue.key | translate: issue.params }}</li>
                }
              </ul>
            </ng-template>
          }

          @if (current.requirements.serial_required) {
            <div class="common">
              @if (current.requirements.lot_required) {
                <div>
                  <label for="gr-t-lot">{{ 'GR.TRACKING.LOT' | translate }}</label>
                  <input nz-input id="gr-t-lot" [ngModel]="commonLot()" (ngModelChange)="commonLot.set($event)" />
                </div>
              }
              <div>
                <label for="gr-t-exp">{{ 'GR.TRACKING.EXPIRATION' | translate }}</label>
                <nz-date-picker nzId="gr-t-exp" [ngModel]="commonExpiration()" (ngModelChange)="commonExpiration.set($event)" />
              </div>
              <div>
                <label for="gr-t-mfg">{{ 'GR.TRACKING.MANUFACTURING' | translate }}</label>
                <nz-date-picker nzId="gr-t-mfg" [ngModel]="commonManufacturing()" (ngModelChange)="commonManufacturing.set($event)" />
              </div>
              <div>
                <label for="gr-t-bin">{{ 'GR.TRACKING.BIN' | translate }}</label>
                <nz-select nzId="gr-t-bin" nzAllowClear nzShowSearch [ngModel]="commonBin()" (ngModelChange)="commonBin.set($event)">
                  @for (location of locations(); track location.id) {
                    <nz-option [nzValue]="location.id" [nzLabel]="location.code" />
                  }
                </nz-select>
              </div>
            </div>
            <label for="gr-t-serials">{{ 'GR.TRACKING.SERIALS' | translate }}</label>
            <textarea
              nz-input
              id="gr-t-serials"
              rows="5"
              [ngModel]="serialText()"
              (ngModelChange)="serialText.set($event)"
              [placeholder]="'GR.TRACKING.SERIALS_PLACEHOLDER' | translate"
              data-testid="serial-input"
            ></textarea>
            <div class="serial-actions">
              <button nz-button type="button" (click)="applySerials()" [disabled]="serialText().trim() === ''" data-testid="apply-serials">
                {{ 'GR.TRACKING.ADD_SERIALS' | translate }}
              </button>
              <span>{{ 'GR.TRACKING.SERIAL_COUNT' | translate: { count: rows().length, expected: expected() } }}</span>
            </div>
            @if (duplicates().length > 0) {
              <nz-alert
                class="gap"
                nzType="error"
                nzShowIcon
                [nzMessage]="'GR.TRACKING.DUPLICATES' | translate: { serials: duplicates().join(', ') }"
                data-testid="serial-duplicates"
              />
            }
            <nz-table #serialTable nzSize="small" [nzData]="rows()" [nzShowPagination]="false">
              <thead>
                <tr>
                  <th>{{ 'GR.TRACKING.SERIAL' | translate }}</th>
                  <th><span class="sr-only">{{ 'GR.COL.ACTIONS' | translate }}</span></th>
                </tr>
              </thead>
              <tbody>
                @for (row of serialTable.data; track row.key) {
                  <tr data-testid="serial-row">
                    <td>
                      {{ row.serialNumber }}
                      @if (duplicates().includes(row.serialNumber.trim())) {
                        <nz-tag nzColor="red">{{ 'GR.TRACKING.DUPLICATE' | translate }}</nz-tag>
                      }
                    </td>
                    <td>
                      <button nz-button nzSize="small" nzDanger type="button" (click)="removeRow(row.key)" [attr.aria-label]="'GR.ACTION.REMOVE' | translate">
                        <span nz-icon nzType="delete"></span>
                      </button>
                    </td>
                  </tr>
                }
              </tbody>
            </nz-table>
          } @else {
            <nz-table #lotTable nzSize="small" [nzData]="rows()" [nzShowPagination]="false" [nzScroll]="tableScroll">
              <thead>
                <tr>
                  <th>{{ 'GR.TRACKING.LOT' | translate }}</th>
                  <th>{{ 'GR.TRACKING.EXPIRATION' | translate }}</th>
                  <th>{{ 'GR.TRACKING.MANUFACTURING' | translate }}</th>
                  <th>{{ 'GR.COL.QUANTITY' | translate }}</th>
                  <th>{{ 'GR.TRACKING.BIN' | translate }}</th>
                  <th><span class="sr-only">{{ 'GR.COL.ACTIONS' | translate }}</span></th>
                </tr>
              </thead>
              <tbody>
                @for (row of lotTable.data; track row.key) {
                  <tr data-testid="lot-row">
                    <td>
                      <input
                        nz-input
                        [attr.aria-label]="'GR.TRACKING.LOT' | translate"
                        [ngModel]="row.lotNumber"
                        (ngModelChange)="patchRow(row.key, { lotNumber: $event })"
                      />
                    </td>
                    <td>
                      <nz-date-picker
                        [nzPlaceHolder]="'GR.TRACKING.EXPIRATION' | translate"
                        [ngModel]="toDate(row.expirationDate)"
                        (ngModelChange)="patchRow(row.key, { expirationDate: toIso($event) })"
                      />
                    </td>
                    <td>
                      <nz-date-picker
                        [nzPlaceHolder]="'GR.TRACKING.MANUFACTURING' | translate"
                        [ngModel]="toDate(row.manufacturingDate)"
                        (ngModelChange)="patchRow(row.key, { manufacturingDate: toIso($event) })"
                      />
                    </td>
                    <td>
                      <nz-input-number
                        [nzMin]="0"
                        [ngModel]="row.quantity"
                        (ngModelChange)="patchRow(row.key, { quantity: $event ?? 0 })"
                      />
                    </td>
                    <td>
                      <nz-select
                        nzAllowClear
                        nzShowSearch
                        [ngModel]="row.storageLocationId"
                        (ngModelChange)="patchRow(row.key, { storageLocationId: $event })"
                      >
                        @for (location of locations(); track location.id) {
                          <nz-option [nzValue]="location.id" [nzLabel]="location.code" />
                        }
                      </nz-select>
                    </td>
                    <td>
                      <button nz-button nzSize="small" nzDanger type="button" (click)="removeRow(row.key)" [attr.aria-label]="'GR.ACTION.REMOVE' | translate">
                        <span nz-icon nzType="delete"></span>
                      </button>
                    </td>
                  </tr>
                }
              </tbody>
            </nz-table>
            <button nz-button type="button" class="add-row" (click)="addRow()" data-testid="add-row">
              <span nz-icon nzType="plus"></span>{{ 'GR.TRACKING.ADD_ROW' | translate }}
            </button>
          }
        }
      </ng-container>
    </nz-drawer>
    <ng-template #footer>
      <button nz-button type="button" (click)="closed.emit()">{{ 'GR.ACTION.CANCEL' | translate }}</button>
      <button nz-button nzType="primary" type="button" [disabled]="issues().length > 0" (click)="apply()" data-testid="apply-tracking">
        {{ 'GR.TRACKING.APPLY' | translate }}
      </button>
    </ng-template>
  `,
  styles: `
    .gap {
      display: block;
      margin-bottom: 12px;
    }
    .issue-list {
      margin: 0;
      padding-inline-start: 16px;
    }
    .common {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 12px;
      margin-bottom: 12px;
    }
    .common nz-select,
    .common nz-date-picker {
      width: 100%;
    }
    label {
      display: block;
      margin-bottom: 4px;
    }
    .serial-actions {
      display: flex;
      align-items: center;
      gap: 12px;
      margin: 8px 0;
    }
    .add-row {
      margin-top: 8px;
    }
    .sr-only {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip: rect(0, 0, 0, 0);
    }
  `,
})
export class GrTrackingDrawerComponent {
  /** The line whose characteristics are edited; the drawer is open while there is one. */
  readonly line = input<WorkbenchLine | null>(null);
  readonly locations = input<GrLocationOption[]>([]);
  /** The rows to apply to the line. */
  readonly applied = output<TrackingDraft[]>();
  readonly closed = output<void>();

  protected readonly rows = signal<TrackingDraft[]>([]);
  protected readonly serialText = signal('');
  protected readonly commonLot = signal('');
  protected readonly commonExpiration = signal<Date | null>(null);
  protected readonly commonManufacturing = signal<Date | null>(null);
  protected readonly commonBin = signal<string | null>(null);

  protected readonly tableScroll = { x: '640px' };
  protected readonly quantityText = formatQuantity;
  protected readonly toDate = toDate;
  protected readonly toIso = toIso;

  protected readonly expected = computed(() => {
    const line = this.line();
    return line ? acceptedQuantity(line) : 0;
  });
  protected readonly entered = computed(() => {
    const line = this.line();
    if (line?.requirements.serial_required) {
      return this.rows().length;
    }
    return this.rows().reduce((sum, row) => sum + row.quantity, 0);
  });
  protected readonly duplicates = computed(() => findDuplicates(this.rows().map((row) => row.serialNumber.trim())));
  protected readonly issues = computed<WorkbenchIssue[]>(() => {
    const line = this.line();
    return line ? validateTracking({ ...line, trackingRows: this.rows() }) : [];
  });

  constructor() {
    // Every line starts from its own rows; a lot item without rows gets an empty one to type into.
    effect(() => {
      const current = this.line();
      untracked(() => {
        const rows = current ? current.trackingRows.map((row) => ({ ...row })) : [];
        if (current && rows.length === 0 && !current.requirements.serial_required) {
          rows.push(newTrackingDraft({ quantity: acceptedQuantity(current) }));
        }
        this.rows.set(rows);
        this.serialText.set('');
        this.commonLot.set(rows[0]?.lotNumber ?? '');
        this.commonExpiration.set(toDate(rows[0]?.expirationDate ?? null));
        this.commonManufacturing.set(toDate(rows[0]?.manufacturingDate ?? null));
        this.commonBin.set(rows[0]?.storageLocationId ?? null);
      });
    });
  }

  patchRow(key: string, patch: Partial<TrackingDraft>): void {
    this.rows.update((rows) => rows.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  }

  addRow(): void {
    this.rows.update((rows) => [...rows, newTrackingDraft()]);
  }

  removeRow(key: string): void {
    this.rows.update((rows) => rows.filter((row) => row.key !== key));
  }

  /** Adds the pasted or scanned serial numbers (one per line) to the rows, with the common lot, dates and bin. */
  applySerials(): void {
    const serials = parseSerials(this.serialText());
    if (serials.length === 0) {
      return;
    }
    const template = newTrackingDraft({
      lotNumber: this.commonLot(),
      expirationDate: toIso(this.commonExpiration()),
      manufacturingDate: toIso(this.commonManufacturing()),
      storageLocationId: this.commonBin(),
    });
    this.rows.update((rows) => [...rows, ...serialRows(serials, template)]);
    this.serialText.set('');
  }

  apply(): void {
    if (this.issues().length > 0) {
      return;
    }
    this.applied.emit(this.rows());
  }
}
