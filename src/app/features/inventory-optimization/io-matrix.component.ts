import { DecimalPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NzTooltipModule } from 'ng-zorro-antd/tooltip';
import { IO_ABC_CLASSES, IO_XYZ_CLASSES, IoMatrixQuadrant, IoQuadrant } from '@core';
import { TranslatePipe } from '@shared';
import { InventoryOptimizationStore } from './io.store';
import { quadrantOf } from './io.util';

/** Tab 1: the interactive 3x3 ABC x XYZ matrix; a quadrant opens the drawer with its items. */
@Component({
  selector: 'app-io-matrix',
  imports: [
    DecimalPipe,
    FormsModule,
    NzDrawerModule,
    NzInputModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
    NzTooltipModule,
    TranslatePipe,
  ],
  styleUrl: './io.scss',
  template: `
    <h3 class="section-title">{{ 'MEIO.UI.matrix.title' | translate }}</h3>
    <p class="hint">{{ 'MEIO.UI.matrix.hint' | translate }}</p>

    <nz-spin [nzSpinning]="store.matrixLoading()">
      @if (store.matrix(); as matrix) {
        @if (matrix.calculated_at === null && matrix.totals.items === 0) {
          <p class="hint" data-test="matrix-empty">{{ 'MEIO.UI.common.empty' | translate }}</p>
        }
        <div class="io-matrix" role="group" [attr.aria-label]="'MEIO.UI.matrix.title' | translate">
          <div class="io-matrix__head">
            {{ 'MEIO.UI.matrix.axisAbc' | translate }} / {{ 'MEIO.UI.matrix.axisXyz' | translate }}
          </div>
          @for (xyz of xyzClasses; track xyz) {
            <div class="io-matrix__head">{{ 'MEIO.V.xyz_' + xyz | translate }}</div>
          }
          @for (abc of abcClasses; track abc) {
            <div class="io-matrix__head">{{ 'MEIO.V.abc_' + abc | translate }}</div>
            @for (xyz of xyzClasses; track xyz) {
              @let code = codeOf(abc, xyz);
              @let cell = cellOf(code);
              <button
                type="button"
                class="io-cell io-cell--{{ abc.toLowerCase() }}"
                [class.io-cell--active]="store.quadrant() === code"
                [attr.data-test]="'cell-' + code"
                [attr.aria-label]="'MEIO.UI.matrix.openQuadrant' | translate: { quadrant: code }"
                nz-tooltip
                [nzTooltipTitle]="'MEIO.V.' + code + '_desc' | translate"
                (click)="open(code)"
              >
                <span class="io-cell__name">{{ 'MEIO.V.' + code | translate }}</span>
                <span class="io-cell__count">
                  {{ 'MEIO.UI.matrix.items' | translate: { count: cell?.item_count ?? 0 } }}
                </span>
                <span class="io-cell__row">
                  <span>{{ 'MEIO.UI.matrix.stockValue' | translate }}</span>
                  <span class="num">{{ cell?.stock_value ?? 0 | number: '1.0-0' }}</span>
                </span>
                <span class="io-cell__row">
                  <span>{{ 'MEIO.UI.matrix.share' | translate }}</span>
                  <span class="num">{{ cell?.share_pct ?? 0 | number: '1.1-1' }}%</span>
                </span>
                <span class="io-cell__row">
                  <span>{{ 'MEIO.UI.matrix.serviceLevel' | translate }}</span>
                  <span class="num">{{ cell?.service_level_pct ?? 0 | number: '1.1-2' }}%</span>
                </span>
                @if ((cell?.intermittent_count ?? 0) > 0) {
                  <nz-tag nzColor="gold" [attr.data-test]="'croston-' + code">
                    <i class="fa-solid fa-wave-square" aria-hidden="true"></i>
                    {{
                      'MEIO.UI.matrix.intermittent'
                        | translate: { count: cell?.intermittent_count ?? 0 }
                    }}
                  </nz-tag>
                }
              </button>
            }
          }
        </div>
        <p class="hint" data-test="matrix-totals">
          {{
            'MEIO.UI.matrix.totals'
              | translate
                : {
                    items: matrix.totals.items,
                    value: (matrix.totals.stock_value | number: '1.0-0') ?? '',
                  }
          }}
        </p>
      }
    </nz-spin>

    <nz-drawer
      [nzVisible]="store.quadrant() !== null"
      [nzTitle]="'MEIO.UI.matrix.drawerTitle' | translate: { quadrant: store.quadrant() ?? '' }"
      nzPlacement="right"
      [nzWidth]="'min(960px, 100vw)'"
      (nzOnClose)="store.openQuadrant(null)"
    >
      <ng-container *nzDrawerContent>
        @if (store.quadrant(); as quadrant) {
          <p class="hint">{{ 'MEIO.V.' + quadrant + '_desc' | translate }}</p>
          <div class="toolbar">
            <input
              nz-input
              style="max-width: 280px"
              data-test="matrix-search"
              [attr.aria-label]="'MEIO.UI.common.search' | translate"
              [placeholder]="'MEIO.UI.common.search' | translate"
              [(ngModel)]="search"
              (keyup.enter)="store.openQuadrant(quadrant, { search: search() })"
            />
          </div>
          <nz-table
            #itemsTable
            nzSize="small"
            [nzData]="store.matrixItems()"
            [nzLoading]="store.matrixItemsLoading()"
            [nzFrontPagination]="false"
            [nzTotal]="store.matrixItemsMeta().total"
            [nzPageSize]="store.matrixItemsMeta().per_page"
            [nzPageIndex]="store.matrixItemsMeta().current_page"
            (nzPageIndexChange)="store.openQuadrant(quadrant, { page: $event, search: search() })"
            [nzScroll]="{ x: '900px' }"
          >
            <thead>
              <tr>
                <th>{{ 'MEIO.UI.common.sku' | translate }}</th>
                <th>{{ 'MEIO.UI.common.name' | translate }}</th>
                <th class="num">{{ 'MEIO.UI.matrix.metric' | translate }}</th>
                <th class="num">{{ 'MEIO.UI.matrix.cumulative' | translate }}</th>
                <th class="num">{{ 'MEIO.UI.matrix.meanDemand' | translate }}</th>
                <th class="num">{{ 'MEIO.UI.matrix.stdDev' | translate }}</th>
                <th class="num">{{ 'MEIO.UI.matrix.cv' | translate }}</th>
                <th class="num">{{ 'MEIO.UI.matrix.serviceLevel' | translate }}</th>
                <th class="num">{{ 'MEIO.UI.matrix.zScore' | translate }}</th>
                <th class="num">{{ 'MEIO.UI.matrix.stockValue' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (item of itemsTable.data; track item.id) {
                <tr>
                  <td>{{ item.sku }}</td>
                  <td>
                    {{ item.name }}
                    @if (item.is_intermittent_croston) {
                      <nz-tag
                        nzColor="gold"
                        nz-tooltip
                        [nzTooltipTitle]="'MEIO.UI.matrix.crostonTip' | translate"
                      >
                        {{ 'MEIO.UI.matrix.croston' | translate }}
                        @if (item.croston_demand_rate !== null) {
                          · {{ item.croston_demand_rate | number: '1.0-3' }}
                        }
                      </nz-tag>
                    }
                  </td>
                  <td class="num">{{ item.metric_value | number: '1.0-2' }}</td>
                  <td class="num">{{ item.cumulative_share_pct | number: '1.1-1' }}%</td>
                  <td class="num">{{ item.mean_demand | number: '1.0-3' }}</td>
                  <td class="num">{{ item.std_dev_demand | number: '1.0-3' }}</td>
                  <td class="num">{{ item.coefficient_of_variation | number: '1.2-2' }}</td>
                  <td class="num">{{ item.target_service_level_pct | number: '1.1-2' }}%</td>
                  <td class="num">{{ item.z_score | number: '1.2-3' }}</td>
                  <td class="num">{{ item.stock_value | number: '1.0-0' }}</td>
                </tr>
              }
            </tbody>
          </nz-table>
        }
      </ng-container>
    </nz-drawer>
  `,
})
export class IoMatrixComponent {
  protected readonly store = inject(InventoryOptimizationStore);
  protected readonly abcClasses = IO_ABC_CLASSES;
  protected readonly xyzClasses = IO_XYZ_CLASSES;
  protected readonly search = signal('');

  private readonly cells = computed(
    () =>
      new Map<IoQuadrant, IoMatrixQuadrant>(
        (this.store.matrix()?.quadrants ?? []).map((cell) => [cell.quadrant, cell]),
      ),
  );

  protected codeOf(abc: string, xyz: string): IoQuadrant {
    return quadrantOf(abc, xyz);
  }

  protected cellOf(code: IoQuadrant): IoMatrixQuadrant | undefined {
    return this.cells().get(code);
  }

  protected open(code: IoQuadrant): void {
    this.search.set('');
    void this.store.openQuadrant(code);
  }
}
