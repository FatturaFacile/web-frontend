import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzTableModule } from 'ng-zorro-antd/table';
import { ConsMatrixColumn, ConsMatrixRow } from '@core';
import { TranslatePipe } from '@shared';
import { ConsAmountPipe } from './cons-amount.pipe';
import { ConsCellDrawerComponent } from './cons-cell-drawer.component';
import { GroupConsolidationStore } from './group-consolidation.store';
import {
  ConsMatrixGroup,
  groupMatrixRows,
  isNegative,
  matrixColumnKey,
  matrixRowsOutOfBalance,
} from './group-consolidation.util';

/** Consolidation matrix (Foglio di Lavoro Consolidato): accounts by entity, aggregate, GAAP adjustments, the three elimination phases and the consolidated balance. */
@Component({
  selector: 'app-cons-matrix',
  imports: [
    ConsAmountPipe,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzTableModule,
    ConsCellDrawerComponent,
  ],
  template: `
    <div class="cons-head">
      <h3>{{ 'CONS.UI.MATRIX_TITLE' | translate }}</h3>
      <button
        nz-button
        (click)="store.loadMatrix()"
        [nzLoading]="store.loading()"
        data-testid="cons-matrix-refresh"
      >
        {{ 'CONS.UI.REFRESH' | translate }}
      </button>
    </div>
    @if (store.matrix(); as matrix) {
      @if (outOfBalance().length > 0) {
        <nz-alert
          nzType="error"
          nzShowIcon
          [nzMessage]="
            'CONS.UI.MATRIX_OUT_OF_BALANCE' | translate: { count: outOfBalance().length }
          "
          data-testid="cons-matrix-out-of-balance"
        />
      }
      <p class="hint">{{ 'CONS.UI.MATRIX_SIGN_HINT' | translate }}</p>
      <nz-table
        [nzData]="matrix.rows"
        [nzShowPagination]="false"
        [nzScroll]="{ x: scrollWidth(matrix.columns.length) + 'px' }"
        nzSize="small"
        nzBordered
        data-testid="cons-matrix-table"
      >
        <thead>
          <tr>
            <th nzLeft nzWidth="280px">{{ 'CONS.UI.COL_ACCOUNT' | translate }}</th>
            @for (column of matrix.columns; track column.key) {
              <th class="num" nzWidth="150px" data-testid="cons-matrix-col">
                @if (columnLabelKey(column); as key) {
                  {{ key | translate }}
                } @else {
                  {{ column.label ?? '' }}
                  @if (column.currency) {
                    <small>({{ column.currency }})</small>
                  }
                }
                @if (column.share_pct) {
                  <small class="share">{{ column.share_pct }} %</small>
                }
              </th>
            }
          </tr>
        </thead>
        <tbody>
          @for (group of groups(); track group.section) {
            <tr class="group" data-testid="cons-matrix-group">
              <td nzLeft>
                <button
                  type="button"
                  class="toggle"
                  [attr.aria-expanded]="!isCollapsed(group.section)"
                  [attr.aria-label]="'CONS.UI.TOGGLE' | translate"
                  (click)="toggle(group.section)"
                >
                  {{ isCollapsed(group.section) ? '▸' : '▾' }}
                </button>
                <strong>{{
                  'CONS.ENUM.SECTION.' + group.section.toUpperCase() | translate
                }}</strong>
              </td>
              @for (column of matrix.columns; track column.key) {
                <td class="num total" [class.neg]="neg(group.totals[column.key])">
                  {{ group.totals[column.key] | consAmount }}
                </td>
              }
            </tr>
            @if (!isCollapsed(group.section)) {
              @for (row of group.rows; track row.account_code) {
                <tr data-testid="cons-matrix-row">
                  <td nzLeft>
                    {{ row.account_code }}
                    @if (row.label_key) {
                      {{ row.label_key | translate }}
                    } @else {
                      {{ row.account_name }}
                    }
                  </td>
                  @for (column of matrix.columns; track column.key) {
                    <td class="num" [class.neg]="neg(row.cells[column.key])">
                      <button
                        type="button"
                        class="cell"
                        (click)="openCell(row, column)"
                        [attr.aria-label]="'CONS.UI.OPEN_AUDIT_TRAIL' | translate"
                        data-testid="cons-matrix-cell"
                      >
                        {{ row.cells[column.key] | consAmount }}
                      </button>
                    </td>
                  }
                </tr>
              }
            }
          }
          <tr class="grand" data-testid="cons-matrix-totals">
            <td nzLeft>
              <strong>{{ 'CONS.UI.MATRIX_TOTAL' | translate }}</strong>
            </td>
            @for (column of matrix.columns; track column.key) {
              <td class="num" [class.neg]="neg(matrix.totals[column.key])">
                {{ matrix.totals[column.key] | consAmount }}
              </td>
            }
          </tr>
        </tbody>
      </nz-table>
    } @else {
      <p>{{ 'CONS.UI.MATRIX_EMPTY' | translate }}</p>
    }
    <app-cons-cell-drawer [(open)]="drawerOpen" />
  `,
  styles: [
    '.cons-head{display:flex;justify-content:space-between;align-items:center}.hint{opacity:.7}.num{text-align:right;white-space:nowrap}.neg{color:var(--ant-color-error,#ff4d4f)}.group td{background:var(--ant-color-fill-quaternary,#fafafa)}.grand td{font-weight:600}.toggle{border:0;background:none;cursor:pointer}.cell{border:0;background:none;cursor:pointer;font:inherit;color:inherit;text-decoration:underline dotted}.share{display:block;opacity:.7}',
  ],
})
export class ConsMatrixComponent implements OnInit {
  protected readonly store = inject(GroupConsolidationStore);

  private readonly collapsed = signal<ReadonlySet<string>>(new Set<string>());
  protected readonly drawerOpen = signal(false);
  protected readonly groups = computed<ConsMatrixGroup[]>(() => {
    const matrix = this.store.matrix();

    return matrix === null ? [] : groupMatrixRows(matrix);
  });
  protected readonly outOfBalance = computed(() => {
    const matrix = this.store.matrix();

    return matrix === null ? [] : matrixRowsOutOfBalance(matrix);
  });

  ngOnInit(): void {
    void this.store.loadMatrix();
  }

  protected scrollWidth(columns: number): number {
    return 280 + columns * 150;
  }

  protected columnLabelKey(column: ConsMatrixColumn): string | null {
    return matrixColumnKey(column);
  }

  protected neg(value: string | undefined): boolean {
    return isNegative(value);
  }

  protected isCollapsed(section: string): boolean {
    return this.collapsed().has(section);
  }

  protected toggle(section: string): void {
    this.collapsed.update((current) => {
      const next = new Set(current);

      if (!next.delete(section)) {
        next.add(section);
      }

      return next;
    });
  }

  protected async openCell(row: ConsMatrixRow, column: ConsMatrixColumn): Promise<void> {
    this.drawerOpen.set(true);
    await this.store.openCell(row.account_code, column.key);
  }
}
