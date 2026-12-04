import { DecimalPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  IO_QUADRANTS,
  IO_SUGGESTED_ACTIONS,
  IoQuadrant,
  IoReorderStatus,
  IoSuggestedAction,
} from '@core';
import { TranslatePipe } from '@shared';
import { InventoryOptimizationStore } from './io.store';
import { seasonBars } from './io.util';

/** Tab 2: safety stock, reorder point and EOQ per item and warehouse, with the seasonality and lead time detail. */
@Component({
  selector: 'app-io-parameters',
  imports: [
    DecimalPipe,
    FormsModule,
    NzButtonModule,
    NzDrawerModule,
    NzInputModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
    TranslatePipe,
  ],
  styleUrl: './io.scss',
  template: `
    <h3 class="section-title">{{ 'MEIO.UI.params.title' | translate }}</h3>
    <p class="hint">{{ 'MEIO.UI.params.hint' | translate }}</p>

    <div class="toolbar">
      <div class="field">
        <label for="io-par-quadrant">{{ 'MEIO.UI.common.quadrant' | translate }}</label>
        <nz-select
          nzId="io-par-quadrant"
          nzAllowClear
          style="min-width: 190px"
          [ngModel]="store.parameterFilters().quadrant ?? null"
          (ngModelChange)="store.loadParameters({ quadrant: $event })"
          [nzPlaceHolder]="'MEIO.UI.common.allQuadrants' | translate"
        >
          @for (quadrant of quadrants; track quadrant) {
            <nz-option
              [nzValue]="quadrant"
              [nzLabel]="'MEIO.V.' + quadrant | translate"
            ></nz-option>
          }
        </nz-select>
      </div>
      <div class="field">
        <label for="io-par-status">{{ 'MEIO.UI.params.filterStatus' | translate }}</label>
        <nz-select
          nzId="io-par-status"
          nzAllowClear
          style="min-width: 170px"
          [ngModel]="store.parameterFilters().reorder_status ?? null"
          (ngModelChange)="store.loadParameters({ reorder_status: $event })"
          [nzPlaceHolder]="'MEIO.UI.params.allStatuses' | translate"
        >
          @for (status of statuses; track status) {
            <nz-option
              [nzValue]="status"
              [nzLabel]="'MEIO.V.reorder_' + status | translate"
            ></nz-option>
          }
        </nz-select>
      </div>
      <div class="field">
        <label for="io-par-action">{{ 'MEIO.UI.params.filterAction' | translate }}</label>
        <nz-select
          nzId="io-par-action"
          nzAllowClear
          style="min-width: 200px"
          [ngModel]="store.parameterFilters().suggested_action ?? null"
          (ngModelChange)="store.loadParameters({ suggested_action: $event })"
          [nzPlaceHolder]="'MEIO.UI.params.allActions' | translate"
        >
          @for (action of actions; track action) {
            <nz-option
              [nzValue]="action"
              [nzLabel]="'MEIO.V.action_' + action | translate"
            ></nz-option>
          }
        </nz-select>
      </div>
      <div class="field">
        <label for="io-par-search">{{ 'MEIO.UI.common.search' | translate }}</label>
        <input
          nz-input
          id="io-par-search"
          data-test="params-search"
          [(ngModel)]="search"
          (keyup.enter)="store.loadParameters({ search: search() })"
        />
      </div>
      <div class="spacer"></div>
      <button
        nz-button
        nzType="primary"
        data-test="params-recalculate"
        [nzLoading]="store.recalculating()"
        (click)="store.recalculate()"
      >
        <i class="fa-solid fa-calculator" aria-hidden="true"></i>
        {{
          (store.recalculating() ? 'MEIO.UI.common.recalculating' : 'MEIO.UI.common.recalculate')
            | translate
        }}
      </button>
    </div>

    <nz-table
      #parametersTable
      nzSize="small"
      [nzData]="store.parameters()"
      [nzLoading]="store.parametersLoading()"
      [nzFrontPagination]="false"
      [nzTotal]="store.parametersMeta().total"
      [nzPageSize]="store.parametersMeta().per_page"
      [nzPageIndex]="store.parametersMeta().current_page"
      (nzPageIndexChange)="store.loadParameters({ page: $event })"
      [nzScroll]="{ x: '1500px' }"
    >
      <thead>
        <tr>
          <th nzLeft>{{ 'MEIO.UI.common.sku' | translate }}</th>
          <th>{{ 'MEIO.UI.common.name' | translate }}</th>
          <th>{{ 'MEIO.UI.params.warehouse' | translate }}</th>
          <th>{{ 'MEIO.UI.common.quadrant' | translate }}</th>
          <th class="num">{{ 'MEIO.UI.params.avgDemand' | translate }}</th>
          <th class="num">{{ 'MEIO.UI.params.seasonalDemand' | translate }}</th>
          <th class="num">{{ 'MEIO.UI.params.stdDev' | translate }}</th>
          <th class="num">{{ 'MEIO.UI.params.leadTime' | translate }}</th>
          <th class="num">{{ 'MEIO.UI.params.leadTimeStdDev' | translate }}</th>
          <th class="num">{{ 'MEIO.UI.params.serviceLevel' | translate }}</th>
          <th class="num">{{ 'MEIO.UI.params.safetyStock' | translate }}</th>
          <th class="num">{{ 'MEIO.UI.params.reorderPoint' | translate }}</th>
          <th class="num">{{ 'MEIO.UI.params.eoq' | translate }}</th>
          <th class="num">{{ 'MEIO.UI.params.stock' | translate }}</th>
          <th>{{ 'MEIO.UI.params.status' | translate }}</th>
          <th>{{ 'MEIO.UI.params.action' | translate }}</th>
          <th nzRight></th>
        </tr>
      </thead>
      <tbody>
        @for (row of parametersTable.data; track row.id) {
          <tr>
            <td nzLeft>{{ row.sku }}</td>
            <td>{{ row.name }}</td>
            <td>{{ row.warehouse_name }}</td>
            <td>{{ row.quadrant ?? '' }}</td>
            <td class="num">{{ row.avg_daily_demand | number: '1.0-3' }}</td>
            <td class="num">{{ row.seasonal_daily_demand | number: '1.0-3' }}</td>
            <td class="num">{{ row.demand_std_dev | number: '1.0-3' }}</td>
            <td class="num">{{ row.avg_lead_time_days | number: '1.0-1' }}</td>
            <td class="num">{{ row.lead_time_std_dev_days | number: '1.0-2' }}</td>
            <td class="num">{{ row.target_service_level_pct | number: '1.1-2' }}%</td>
            <td class="num">{{ row.safety_stock_qty | number: '1.0-1' }}</td>
            <td class="num">{{ row.reorder_point_qty | number: '1.0-1' }}</td>
            <td class="num">{{ row.economic_order_quantity | number: '1.0-0' }}</td>
            <td class="num" [class.below-rop]="row.below_rop">
              {{ row.current_stock_qty | number: '1.0-1' }}
            </td>
            <td>
              @if (row.below_rop) {
                <nz-tag nzColor="red">
                  <i class="fa-solid fa-arrow-down" aria-hidden="true"></i>
                  {{ 'MEIO.V.reorder_below_rop' | translate }}
                </nz-tag>
              } @else {
                <nz-tag nzColor="green">
                  <i class="fa-solid fa-check" aria-hidden="true"></i>
                  {{ 'MEIO.V.reorder_ok' | translate }}
                </nz-tag>
              }
            </td>
            <td>
              <nz-tag [nzColor]="actionColor(row.suggested_action)">
                {{ 'MEIO.V.action_' + row.suggested_action | translate }}
              </nz-tag>
            </td>
            <td nzRight>
              <button
                nz-button
                nzSize="small"
                [attr.data-test]="'detail-' + row.id"
                [attr.aria-label]="'MEIO.UI.params.viewDetail' | translate"
                (click)="store.openDetail(row.id)"
              >
                <i class="fa-solid fa-chart-column" aria-hidden="true"></i>
              </button>
            </td>
          </tr>
        } @empty {
          <tr>
            <td colspan="17" class="hint">{{ 'MEIO.UI.common.empty' | translate }}</td>
          </tr>
        }
      </tbody>
    </nz-table>

    <nz-drawer
      [nzVisible]="store.detail() !== null || store.detailLoading()"
      [nzTitle]="detailTitle()"
      nzPlacement="right"
      [nzWidth]="'min(720px, 100vw)'"
      (nzOnClose)="store.closeDetail()"
    >
      <ng-container *nzDrawerContent>
        <nz-spin [nzSpinning]="store.detailLoading()">
          @if (store.detail(); as detail) {
            <h4>{{ 'MEIO.UI.params.seasonality' | translate }}</h4>
            <svg
              class="io-season"
              viewBox="0 0 360 140"
              role="img"
              data-test="season-chart"
              [attr.aria-label]="'MEIO.UI.params.seasonalityChart' | translate"
            >
              @for (bar of bars(); track bar.month) {
                <rect
                  class="io-season__bar"
                  [attr.x]="bar.x"
                  [attr.y]="bar.y"
                  [attr.width]="bar.width"
                  [attr.height]="bar.height"
                >
                  <title>
                    {{ 'MEIO.V.month_' + bar.month | translate }}: {{ bar.index | number: '1.2-2' }}
                  </title>
                </rect>
                <text
                  [attr.x]="bar.x + bar.width / 2"
                  y="134"
                  font-size="9"
                  text-anchor="middle"
                  fill="currentColor"
                >
                  {{ bar.month }}
                </text>
              }
              @if (bars().length > 0) {
                <line
                  class="io-season__line"
                  x1="0"
                  x2="360"
                  [attr.y1]="bars()[0].baseline"
                  [attr.y2]="bars()[0].baseline"
                ></line>
              }
            </svg>
            <nz-table
              nzSize="small"
              [nzData]="detail.seasonality"
              [nzShowPagination]="false"
              [nzFrontPagination]="false"
            >
              <thead>
                <tr>
                  <th>{{ 'MEIO.UI.params.month' | translate }}</th>
                  <th class="num">{{ 'MEIO.UI.params.seasonalIndex' | translate }}</th>
                  <th class="num">{{ 'MEIO.UI.params.historicalAvg' | translate }}</th>
                  <th class="num">{{ 'MEIO.UI.params.deSeasonalized' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                @for (point of detail.seasonality; track point.month) {
                  <tr>
                    <td>{{ 'MEIO.V.month_' + point.month | translate }}</td>
                    <td class="num">{{ point.seasonality_index | number: '1.2-4' }}</td>
                    <td class="num">{{ point.historical_avg_demand | number: '1.0-3' }}</td>
                    <td class="num">{{ point.de_seasonalized_demand | number: '1.0-3' }}</td>
                  </tr>
                }
              </tbody>
            </nz-table>

            <h4 class="section-title">{{ 'MEIO.UI.params.ltBreakdown' | translate }}</h4>
            <div class="kpi-grid">
              <div>
                <div class="hint">{{ 'MEIO.UI.params.ltMean' | translate }}</div>
                <strong data-test="lt-mean">{{
                  detail.lead_time.mean_days | number: '1.0-2'
                }}</strong>
              </div>
              <div>
                <div class="hint">{{ 'MEIO.UI.params.ltStdDev' | translate }}</div>
                <strong data-test="lt-std">{{
                  detail.lead_time.std_dev_days | number: '1.0-2'
                }}</strong>
              </div>
              <div>
                <div class="hint">{{ 'MEIO.UI.params.ltSampleSize' | translate }}</div>
                <strong>{{ detail.lead_time.sample_size }}</strong>
              </div>
              <div>
                <div class="hint">{{ 'MEIO.UI.params.ltSource' | translate }}</div>
                <strong>{{ 'MEIO.V.lt_' + detail.lead_time.source | translate }}</strong>
              </div>
            </div>
            @if (detail.lead_time.samples.length === 0) {
              <p class="hint">{{ 'MEIO.UI.params.ltNoSamples' | translate }}</p>
            } @else {
              <nz-table
                nzSize="small"
                [nzData]="detail.lead_time.samples"
                [nzFrontPagination]="false"
                [nzShowPagination]="false"
              >
                <thead>
                  <tr>
                    <th>{{ 'MEIO.UI.params.ltSupplier' | translate }}</th>
                    <th>{{ 'MEIO.UI.params.ltPo' | translate }}</th>
                    <th>{{ 'MEIO.UI.params.ltOrdered' | translate }}</th>
                    <th>{{ 'MEIO.UI.params.ltReceived' | translate }}</th>
                    <th class="num">{{ 'MEIO.UI.params.ltDays' | translate }}</th>
                  </tr>
                </thead>
                <tbody>
                  @for (sample of detail.lead_time.samples; track $index) {
                    <tr>
                      <td>{{ sample.supplier_name ?? '' }}</td>
                      <td>{{ sample.po_number ?? '' }}</td>
                      <td>{{ sample.ordered_on }}</td>
                      <td>{{ sample.received_on }}</td>
                      <td class="num">{{ sample.days | number: '1.0-1' }}</td>
                    </tr>
                  }
                </tbody>
              </nz-table>
            }
          }
        </nz-spin>
      </ng-container>
    </nz-drawer>
  `,
})
export class IoParametersComponent {
  protected readonly store = inject(InventoryOptimizationStore);
  protected readonly quadrants: readonly IoQuadrant[] = IO_QUADRANTS;
  protected readonly statuses: readonly IoReorderStatus[] = ['below_rop', 'ok'];
  protected readonly actions: readonly IoSuggestedAction[] = IO_SUGGESTED_ACTIONS;
  protected readonly search = signal('');

  protected readonly bars = computed(() => seasonBars(this.store.detail()?.seasonality ?? []));

  protected detailTitle(): string {
    const detail = this.store.detail();
    return detail === null ? '' : `${detail.sku} · ${detail.warehouse_name}`;
  }

  protected actionColor(action: IoSuggestedAction): string {
    return action === 'EXTERNAL_PO' ? 'orange' : action === 'INTERNAL_TRANSFER' ? 'blue' : 'green';
  }
}
