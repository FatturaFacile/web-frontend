import { DatePipe } from '@angular/common';
import {
  afterNextRender,
  Component,
  Directive,
  ElementRef,
  inject,
  output,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslatePipe } from '@shared';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NzTooltipModule } from 'ng-zorro-antd/tooltip';
import { formatQuantity } from '../mrp/mrp.utils';
import { MpsBucket, MpsCellField, MpsMatrixRow, MpsSchedule } from './mps.models';
import { MpsStore } from './mps.store';
import {
  cellPolicy,
  metricValue,
  MpsRowDef,
  MpsRowKey,
  parseQuantity,
  pabState,
  POLICY_KEYS,
  ROW_DEFS,
  STATUS_COLORS,
  STATUS_KEYS,
  ZONE_COLORS,
  ZONE_KEYS,
} from './mps.utils';

/** Focuses the input as soon as it is rendered, so a click on a cell lands the cursor in the editor. */
@Directive({ selector: 'input[appMpsFocus]' })
export class MpsFocusDirective {
  constructor() {
    const element = inject<ElementRef<HTMLInputElement>>(ElementRef);

    afterNextRender(() => {
      element.nativeElement.focus();
      element.nativeElement.select();
    });
  }
}

/** The cell a management override is being entered for. */
interface OverrideTarget {
  row: MpsMatrixRow;
  cell: MpsBucket;
  field: MpsCellField;
  def: MpsRowDef;
  text: string;
  note: string;
}

/**
 * The MPS matrix: per item a block of eight metric lines (opening stock, forecast, firm orders, net demand, suggested MPS,
 * editable confirmed MPS, PAB, ATP) over the buckets, with the item columns frozen on the left and the bucket columns tinted by
 * time fence zone (frozen, slushy, liquid) and headed by the working days of the factory calendar. The forecast and the
 * confirmed MPS lines are editable in place; a frozen, locked or released bucket opens the management override dialog instead.
 * Tab and the arrow keys move between the editable cells.
 */
@Component({
  selector: 'app-mps-matrix',
  imports: [
    DatePipe,
    FormsModule,
    TranslatePipe,
    NzButtonModule,
    NzInputModule,
    NzModalModule,
    NzSpinModule,
    NzTagModule,
    NzTooltipModule,
    MpsFocusDirective,
  ],
  styles: `
    :host {
      display: block;
    }
    .scroll {
      overflow: auto;
      max-height: 70vh;
      border: 1px solid var(--ant-border-color-split, #f0f0f0);
      border-radius: 6px;
    }
    table.grid {
      border-collapse: separate;
      border-spacing: 0;
      font-size: 13px;
      width: max-content;
      min-width: 100%;
    }
    th,
    td {
      padding: 4px 8px;
      border-bottom: 1px solid var(--ant-border-color-split, #f0f0f0);
      border-right: 1px solid var(--ant-border-color-split, #f0f0f0);
      background: var(--ant-component-background, #fff);
      white-space: nowrap;
    }
    thead th {
      position: sticky;
      top: 0;
      z-index: 3;
      text-align: center;
    }
    thead tr.dates th {
      top: 30px;
      font-weight: 400;
    }
    .sticky {
      position: sticky;
      z-index: 2;
      text-align: left;
    }
    thead .sticky {
      z-index: 4;
    }
    .c1 {
      left: 0;
      min-width: 190px;
      max-width: 190px;
      white-space: normal;
    }
    .c2 {
      left: 190px;
      min-width: 100px;
    }
    .c3 {
      left: 290px;
      min-width: 130px;
    }
    .c4 {
      left: 420px;
      min-width: 80px;
      text-align: right;
    }
    .c5 {
      left: 500px;
      min-width: 190px;
      font-weight: 500;
      box-shadow: 2px 0 0 var(--ant-border-color-split, #f0f0f0);
    }
    td.num {
      text-align: right;
      font-variant-numeric: tabular-nums;
      min-width: 84px;
    }
    td.zone-Frozen,
    th.zone-Frozen {
      background-image: linear-gradient(rgba(22, 119, 255, 0.1), rgba(22, 119, 255, 0.1));
    }
    td.zone-Slushy,
    th.zone-Slushy {
      background-image: linear-gradient(rgba(250, 140, 22, 0.1), rgba(250, 140, 22, 0.1));
    }
    td.zone-Liquid,
    th.zone-Liquid {
      background-image: linear-gradient(rgba(82, 196, 26, 0.08), rgba(82, 196, 26, 0.08));
    }
    tr.group-start td,
    tr.group-start th {
      border-top: 2px solid var(--ant-border-color-base, #d9d9d9);
    }
    td.pab-negative {
      color: #cf1322;
      font-weight: 600;
      background-image: linear-gradient(rgba(207, 19, 34, 0.14), rgba(207, 19, 34, 0.14));
    }
    td.pab-low {
      color: #ad6800;
      font-weight: 600;
    }
    tr.emphasis td {
      font-weight: 600;
    }
    button.cell {
      all: unset;
      box-sizing: border-box;
      width: 100%;
      min-height: 22px;
      padding: 0 4px;
      text-align: right;
      cursor: pointer;
      border-radius: 4px;
      font-variant-numeric: tabular-nums;
    }
    button.cell:hover,
    button.cell:focus-visible {
      outline: 2px solid var(--ant-primary-color, #1677ff);
      outline-offset: -2px;
    }
    button.cell.manual {
      font-style: italic;
      text-decoration: underline dotted;
    }
    input.editor {
      width: 76px;
      text-align: right;
      border: 1px solid var(--ant-primary-color, #1677ff);
      border-radius: 4px;
      padding: 0 4px;
      background: var(--ant-component-background, #fff);
      color: inherit;
    }
    input.editor.invalid {
      border-color: #cf1322;
    }
    button.lock-toggle {
      all: unset;
      cursor: pointer;
      margin-left: 4px;
      opacity: 0.55;
    }
    button.lock-toggle:hover,
    button.lock-toggle:focus-visible,
    button.lock-toggle[aria-pressed='true'] {
      opacity: 1;
    }
    .lock-mark {
      margin-right: 4px;
      opacity: 0.75;
    }
    .item-name {
      display: block;
      font-weight: 600;
    }
    .muted {
      color: var(--ant-text-color-secondary, rgba(0, 0, 0, 0.45));
    }
    .item-actions {
      display: flex;
      gap: 4px;
      margin-top: 4px;
    }
    .empty {
      padding: 32px;
      text-align: center;
    }
  `,
  template: `
    <nz-spin [nzSpinning]="store.matrixLoading() || store.savingCell()">
      @if (store.rows().length === 0) {
        <div class="empty muted" data-testid="mps-empty">{{ 'MPS.EMPTY_ROWS' | translate }}</div>
      } @else {
        <div class="scroll" data-testid="mps-grid">
          <table class="grid" [attr.aria-label]="'MPS.GRID_LABEL' | translate">
            <thead>
              <tr class="zones">
                <th class="sticky c1" rowspan="2">{{ 'MPS.COL_ITEM' | translate }}</th>
                <th class="sticky c2" rowspan="2">{{ 'MPS.COL_WAREHOUSE' | translate }}</th>
                <th class="sticky c3" rowspan="2">{{ 'MPS.COL_POLICY' | translate }}</th>
                <th class="sticky c4" rowspan="2">{{ 'MPS.COL_SAFETY' | translate }}</th>
                <th class="sticky c5" rowspan="2">{{ 'MPS.COL_METRIC' | translate }}</th>
                @for (column of store.columns(); track column.index) {
                  <th
                    scope="col"
                    [class]="'zone-' + column.time_fence_zone"
                    [attr.data-testid]="'zone-' + column.index"
                  >
                    <nz-tag [nzColor]="zoneColors[column.time_fence_zone]">
                      @if (column.time_fence_zone === 'Frozen') {
                        <i class="fa-solid fa-lock lock-mark" aria-hidden="true"></i>
                      }
                      {{ zoneKeys[column.time_fence_zone] | translate }}
                    </nz-tag>
                  </th>
                }
              </tr>
              <tr class="dates">
                @for (column of store.columns(); track column.index) {
                  <th scope="col" [class]="'zone-' + column.time_fence_zone">
                    {{ column.period_start | date: 'dd/MM' }}
                    <span class="muted" data-testid="working-days">
                      · {{ 'MPS.WORKING_DAYS' | translate: { days: column.working_days } }}
                    </span>
                  </th>
                }
              </tr>
            </thead>
            <tbody>
              @for (row of store.rows(); track row.schedule.id; let r = $index) {
                @for (def of rowDefs; track def.key; let k = $index) {
                  <tr
                    [class.group-start]="k === 0"
                    [class.emphasis]="def.key === 'confirmed' || def.key === 'pab'"
                    [attr.data-testid]="'row-' + def.key"
                  >
                    @if (k === 0) {
                      <th class="sticky c1" rowspan="8" scope="rowgroup" data-testid="item-cell">
                        <span class="item-name">{{ row.schedule.item_code }}</span>
                        <span class="muted">{{ row.schedule.item_name }}</span>
                        <nz-tag [nzColor]="statusColors[row.schedule.status]">{{
                          statusKeys[row.schedule.status] | translate
                        }}</nz-tag>
                        <div class="item-actions">
                          <button
                            nz-button
                            nzSize="small"
                            type="button"
                            data-testid="edit-item"
                            (click)="editItem.emit(row.schedule)"
                          >
                            {{ 'MPS.ACTION_EDIT_ITEM' | translate }}
                          </button>
                        </div>
                      </th>
                      <td class="sticky c2" rowspan="8">
                        {{ row.schedule.warehouse_name ?? ('MPS.ALL_WAREHOUSES' | translate) }}
                      </td>
                      <td class="sticky c3" rowspan="8">
                        {{ policyKeys[row.schedule.lot_sizing_policy] | translate }}
                      </td>
                      <td class="sticky c4 num" rowspan="8">
                        {{ qty(row.schedule.safety_stock_qty) }}
                      </td>
                    }
                    <th class="sticky c5" scope="row">{{ def.labelKey | translate }}</th>
                    @for (cell of row.cells; track cell.id; let c = $index) {
                      <td
                        class="num"
                        [class]="cellClass(row.schedule, cell, def.key)"
                        [attr.data-testid]="def.key + '-' + c"
                      >
                        @if (def.editable) {
                          @if (isEditing(cell, def.key)) {
                            <input
                              appMpsFocus
                              class="editor"
                              type="text"
                              inputmode="decimal"
                              data-testid="cell-editor"
                              [class.invalid]="invalid()"
                              [attr.aria-label]="def.labelKey | translate"
                              [ngModel]="draftText()"
                              (ngModelChange)="onType($event)"
                              (keydown.enter)="commit(cell, def.key)"
                              (keydown.escape)="cancel()"
                              (blur)="commit(cell, def.key)"
                            />
                          } @else {
                            <button
                              type="button"
                              class="cell"
                              [class.manual]="isManual(cell, def.key)"
                              [attr.data-cell]="r + ':' + k + ':' + c"
                              [attr.aria-label]="
                                (def.labelKey | translate) +
                                ' ' +
                                (cell.period_start | date: 'dd/MM')
                              "
                              (click)="begin(row, cell, def)"
                              (keydown)="onKey($event, r, k, c)"
                            >
                              @if (policy(cell) === 'override' && def.key === 'confirmed') {
                                <i
                                  class="fa-solid fa-lock lock-mark"
                                  data-testid="lock-icon"
                                  nz-tooltip
                                  [nzTooltipTitle]="lockTip(cell) | translate"
                                  aria-hidden="true"
                                ></i>
                              } @else if (policy(cell) === 'warn' && def.key === 'confirmed') {
                                <i
                                  class="fa-solid fa-triangle-exclamation lock-mark"
                                  data-testid="warn-icon"
                                  nz-tooltip
                                  [nzTooltipTitle]="'MPS.CELL_SLUSHY_WARNING' | translate"
                                  aria-hidden="true"
                                ></i>
                              }
                              {{ show(row, c, def.key) }}
                            </button>
                            @if (
                              def.key === 'confirmed' &&
                              cell.time_fence_zone !== 'Frozen' &&
                              cell.released_at === null
                            ) {
                              <button
                                type="button"
                                class="lock-toggle"
                                data-testid="lock-toggle"
                                [attr.aria-pressed]="cell.is_manually_locked"
                                [attr.aria-label]="
                                  (cell.is_manually_locked ? 'MPS.CELL_UNLOCK' : 'MPS.CELL_LOCK')
                                    | translate
                                "
                                (click)="toggleLock(cell)"
                              >
                                <i
                                  [class]="
                                    cell.is_manually_locked
                                      ? 'fa-solid fa-lock'
                                      : 'fa-solid fa-lock-open'
                                  "
                                  aria-hidden="true"
                                ></i>
                              </button>
                            }
                          }
                        } @else {
                          {{ show(row, c, def.key) }}
                        }
                      </td>
                    }
                  </tr>
                }
              }
            </tbody>
          </table>
        </div>
      }
    </nz-spin>

    <nz-modal
      [nzVisible]="overrideTarget() !== null"
      [nzTitle]="'MPS.O_TITLE' | translate"
      [nzOkText]="'MPS.O_CONFIRM' | translate"
      [nzCancelText]="'MPS.CANCEL' | translate"
      [nzOkLoading]="store.savingCell()"
      [nzOkDisabled]="!overrideReady()"
      (nzOnOk)="confirmOverride()"
      (nzOnCancel)="overrideTarget.set(null)"
    >
      <ng-container *nzModalContent>
        @if (overrideTarget(); as target) {
          <p data-testid="override-text">
            {{
              'MPS.O_TEXT'
                | translate
                  : { item: target.row.schedule.item_code ?? '', period: target.cell.period_start }
            }}
          </p>
          <label for="mps-override-value">{{ target.def.labelKey | translate }}</label>
          <input
            id="mps-override-value"
            nz-input
            data-testid="override-value"
            inputmode="decimal"
            [ngModel]="target.text"
            (ngModelChange)="updateOverride({ text: $event })"
          />
          <label for="mps-override-note">{{ 'MPS.O_NOTE' | translate }}</label>
          <textarea
            id="mps-override-note"
            nz-input
            rows="3"
            data-testid="override-note"
            [ngModel]="target.note"
            (ngModelChange)="updateOverride({ note: $event })"
          ></textarea>
          @if (target.note.trim() === '') {
            <span class="muted" data-testid="override-note-required">{{
              'MPS.O_NOTE_REQUIRED' | translate
            }}</span>
          }
        }
      </ng-container>
    </nz-modal>
  `,
})
export class MpsMatrixComponent {
  protected readonly store = inject(MpsStore);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** The planner asked to change the lot sizing and stock parameters of an item. */
  readonly editItem = output<MpsSchedule>();

  protected readonly rowDefs = ROW_DEFS;
  protected readonly zoneKeys = ZONE_KEYS;
  protected readonly zoneColors = ZONE_COLORS;
  protected readonly policyKeys = POLICY_KEYS;
  protected readonly statusKeys = STATUS_KEYS;
  protected readonly statusColors = STATUS_COLORS;
  protected readonly policy = cellPolicy;

  protected readonly draftText = signal('');
  protected readonly invalid = signal(false);
  protected readonly overrideTarget = signal<OverrideTarget | null>(null);

  protected qty(value: number | null): string {
    return formatQuantity(value);
  }

  protected show(row: MpsMatrixRow, index: number, key: MpsRowKey): string {
    return formatQuantity(metricValue(row, index, key));
  }

  protected lockTip(cell: MpsBucket): string {
    if (cell.released_at !== null) {
      return 'MPS.CELL_RELEASED';
    }

    return cell.is_manually_locked ? 'MPS.CELL_LOCKED' : 'MPS.CELL_FROZEN';
  }

  protected isManual(cell: MpsBucket, key: MpsRowKey): boolean {
    return key === 'forecast' ? cell.forecast_is_manual : cell.confirmed_is_manual;
  }

  protected cellClass(schedule: MpsSchedule, cell: MpsBucket, key: MpsRowKey): string {
    const zone = `num zone-${cell.time_fence_zone}`;

    return key === 'pab'
      ? `${zone} pab-${pabState(schedule, cell.projected_available_balance_pab)}`
      : zone;
  }

  protected isEditing(cell: MpsBucket, key: MpsRowKey): boolean {
    const draft = this.store.draft();

    return draft !== null && draft.bucketId === cell.id && draft.field === fieldOf(key);
  }

  /** Starts an edit: inline in the liquid and slushy zones, the override dialog for a frozen, locked or released bucket. */
  protected begin(row: MpsMatrixRow, cell: MpsBucket, def: MpsRowDef): void {
    const field = fieldOf(def.key);
    const current =
      def.key === 'forecast' ? cell.forecast_demand_qty : cell.confirmed_mps_receipt_qty;
    const text = current === null ? '' : String(current);

    if (cellPolicy(cell) === 'override') {
      this.overrideTarget.set({ row, cell, field, def, text, note: cell.override_reason ?? '' });

      return;
    }

    this.draftText.set(text);
    this.invalid.set(false);
    this.store.startDraft({ bucketId: cell.id, field, value: current });
  }

  protected onType(text: string): void {
    this.draftText.set(text);
    this.invalid.set(parseQuantity(text) === undefined);
  }

  protected cancel(): void {
    this.store.cancelDraft();
  }

  /** Saves the typed value; an unchanged value just closes the editor, an invalid one keeps it open. */
  protected commit(cell: MpsBucket, key: MpsRowKey): void {
    const draft = this.store.draft();

    if (draft === null || draft.bucketId !== cell.id || draft.field !== fieldOf(key)) {
      return;
    }

    const value = parseQuantity(this.draftText());

    if (value === undefined) {
      this.invalid.set(true);

      return;
    }

    const current = key === 'forecast' ? cell.forecast_demand_qty : cell.confirmed_mps_receipt_qty;

    if (value === current || (value === null && current === null)) {
      this.store.cancelDraft();

      return;
    }

    this.store.updateCell(cell, { field: draft.field, value }).subscribe((result) => {
      if (result === null) {
        this.store.cancelDraft();
      }
    });
  }

  /** Freezes a bucket by hand, or gives it back to the automatic plan; the plan is recalculated by the server. */
  protected toggleLock(cell: MpsBucket): void {
    this.store
      .updateCell(cell, {
        field: 'is_manually_locked',
        value: null,
        locked: !cell.is_manually_locked,
      })
      .subscribe();
  }

  protected updateOverride(patch: Partial<Pick<OverrideTarget, 'text' | 'note'>>): void {
    this.overrideTarget.update((target) => (target === null ? null : { ...target, ...patch }));
  }

  protected overrideReady(): boolean {
    const target = this.overrideTarget();

    return target !== null && target.note.trim() !== '' && parseQuantity(target.text) !== undefined;
  }

  protected confirmOverride(): void {
    const target = this.overrideTarget();
    const value = target === null ? undefined : parseQuantity(target.text);

    if (target === null || value === undefined || target.note.trim() === '') {
      return;
    }

    this.store
      .updateCell(target.cell, { field: target.field, value, note: target.note.trim() })
      .subscribe((result) => {
        if (result !== null) {
          this.overrideTarget.set(null);
        }
      });
  }

  /** Arrow keys move between the editable cells: left and right along a line, up and down between the lines and items. */
  protected onKey(event: KeyboardEvent, r: number, k: number, c: number): void {
    const lines = [1, 5];
    const lineIndex = lines.indexOf(k);
    const target = (() => {
      switch (event.key) {
        case 'ArrowRight':
          return `${r}:${k}:${c + 1}`;
        case 'ArrowLeft':
          return `${r}:${k}:${c - 1}`;
        case 'ArrowDown':
          return lineIndex === 0 ? `${r}:5:${c}` : `${r + 1}:1:${c}`;
        case 'ArrowUp':
          return lineIndex === 1 ? `${r}:1:${c}` : `${r - 1}:5:${c}`;
        default:
          return null;
      }
    })();

    if (target === null) {
      return;
    }

    const next = this.host.nativeElement.querySelector<HTMLElement>(`[data-cell="${target}"]`);

    if (next !== null) {
      event.preventDefault();
      next.focus();
    }
  }
}

function fieldOf(key: MpsRowKey): MpsCellField {
  return key === 'forecast' ? 'forecast_demand_qty' : 'confirmed_mps_receipt_qty';
}
