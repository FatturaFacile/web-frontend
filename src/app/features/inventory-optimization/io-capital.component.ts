import { DecimalPipe } from '@angular/common';
import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzSliderModule } from 'ng-zorro-antd/slider';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule } from 'ng-zorro-antd/table';
import { IO_QUADRANTS, IoQuadrant } from '@core';
import { TranslatePipe } from '@shared';
import { InventoryOptimizationStore } from './io.store';

/** Tab 4: working capital, inventory turnover, SLOB ageing and the what-if simulator of the service levels per quadrant. */
@Component({
  selector: 'app-io-capital',
  imports: [
    DecimalPipe,
    FormsModule,
    NzButtonModule,
    NzCardModule,
    NzPopconfirmModule,
    NzProgressModule,
    NzSliderModule,
    NzSpinModule,
    NzStatisticModule,
    NzTableModule,
    TranslatePipe,
  ],
  styleUrl: './io.scss',
  template: `
    <nz-spin [nzSpinning]="store.analyticsLoading()">
      @if (store.analytics(); as analytics) {
        <div class="kpi-grid">
          <nz-card>
            <nz-statistic
              data-test="kpi-capital"
              [nzTitle]="'MEIO.UI.capital.immobilized' | translate"
              [nzValue]="
                (analytics.immobilized_capital | number: '1.0-0') + ' ' + analytics.currency
              "
            ></nz-statistic>
          </nz-card>
          <nz-card>
            <nz-statistic
              data-test="kpi-itr"
              [nzTitle]="'MEIO.UI.capital.itr' | translate"
              [nzValue]="(analytics.inventory_turnover_ratio | number: '1.2-2') + ''"
            ></nz-statistic>
            <div class="hint">
              {{ 'MEIO.UI.capital.dsi' | translate }}:
              {{
                'MEIO.UI.capital.days'
                  | translate: { days: (analytics.days_sales_of_inventory | number: '1.0-0') ?? '' }
              }}
            </div>
          </nz-card>
          <nz-card>
            <nz-statistic
              data-test="kpi-slob"
              [nzTitle]="'MEIO.UI.capital.slob' | translate"
              [nzValue]="(analytics.slob.total_value | number: '1.0-0') + ' ' + analytics.currency"
            ></nz-statistic>
            <div class="hint">
              {{
                'MEIO.UI.capital.slobShare'
                  | translate: { pct: (analytics.slob.share_pct | number: '1.1-1') ?? '' }
              }}
            </div>
          </nz-card>
          <nz-card>
            <nz-statistic
              data-test="kpi-safety"
              [nzTitle]="'MEIO.UI.capital.safetyStock' | translate"
              [nzValue]="
                (analytics.safety_stock_value | number: '1.0-0') + ' ' + analytics.currency
              "
            ></nz-statistic>
          </nz-card>
        </div>
        <p class="hint">
          {{ 'MEIO.UI.capital.cogs' | translate }}: {{ analytics.cogs_annual | number: '1.0-0' }}
          {{ analytics.currency }} · {{ 'MEIO.UI.capital.averageInventory' | translate }}:
          {{ analytics.average_inventory_value | number: '1.0-0' }} {{ analytics.currency }}
        </p>

        <h3 class="section-title">{{ 'MEIO.UI.capital.slobTitle' | translate }}</h3>
        <nz-table
          nzSize="small"
          [nzData]="analytics.slob.buckets"
          [nzFrontPagination]="false"
          [nzShowPagination]="false"
        >
          <tbody>
            @for (bucket of analytics.slob.buckets; track bucket.key) {
              <tr>
                <td style="width: 38%">{{ 'MEIO.V.slob_' + bucket.key | translate }}</td>
                <td style="width: 32%">
                  <nz-progress
                    nzSize="small"
                    [nzPercent]="bucketPercent(bucket.value, analytics.slob.total_value)"
                    [nzShowInfo]="false"
                    nzStatus="exception"
                  ></nz-progress>
                </td>
                <td class="num">{{ bucket.value | number: '1.0-0' }} {{ analytics.currency }}</td>
                <td class="num">
                  {{ 'MEIO.UI.capital.slobItems' | translate: { count: bucket.item_count } }}
                </td>
              </tr>
            }
            <tr>
              <td>{{ 'MEIO.UI.capital.deadStockZ' | translate }}</td>
              <td></td>
              <td class="num">
                {{ analytics.slob.dead_stock_z_value | number: '1.0-0' }} {{ analytics.currency }}
              </td>
              <td></td>
            </tr>
          </tbody>
        </nz-table>
      } @else {
        <p class="hint">{{ 'MEIO.UI.common.empty' | translate }}</p>
      }
    </nz-spin>

    <h3 class="section-title">{{ 'MEIO.UI.capital.simulatorTitle' | translate }}</h3>
    <p class="hint">{{ 'MEIO.UI.capital.simulatorHint' | translate }}</p>

    @if (store.simulationLevels(); as levels) {
      <div class="io-sliders">
        @for (quadrant of quadrants; track quadrant) {
          <div>
            <span>
              {{ 'MEIO.V.' + quadrant | translate }}:
              <strong>{{ levels[quadrant] | number: '1.1-2' }}%</strong>
            </span>
            <nz-slider
              [attr.data-test]="'slider-' + quadrant"
              [attr.aria-label]="'MEIO.UI.capital.sliderLabel' | translate: { quadrant }"
              [nzMin]="50"
              [nzMax]="99.99"
              [nzStep]="0.1"
              [ngModel]="levels[quadrant]"
              (ngModelChange)="store.setServiceLevel(quadrant, $event)"
            ></nz-slider>
          </div>
        }
      </div>

      <nz-spin [nzSpinning]="store.simulating()" [nzTip]="'MEIO.UI.capital.simulating' | translate">
        @if (store.simulation(); as simulation) {
          <div class="kpi-grid">
            <nz-card>
              <div class="hint">{{ 'MEIO.UI.capital.delta' | translate }}</div>
              <div
                class="io-delta"
                data-test="sim-delta"
                [class.io-delta--up]="simulation.delta_working_capital > 0"
                [class.io-delta--down]="simulation.delta_working_capital < 0"
              >
                @if (simulation.delta_working_capital > 0) {
                  <i class="fa-solid fa-arrow-up" aria-hidden="true"></i>
                } @else if (simulation.delta_working_capital < 0) {
                  <i class="fa-solid fa-arrow-down" aria-hidden="true"></i>
                }
                {{ signed(simulation.delta_working_capital) }} {{ simulation.currency }}
              </div>
            </nz-card>
            <nz-card>
              <div class="hint">{{ 'MEIO.UI.capital.currentSafetyStock' | translate }}</div>
              <strong
                >{{ simulation.current.safety_stock_value | number: '1.0-0' }}
                {{ simulation.currency }}</strong
              >
            </nz-card>
            <nz-card>
              <div class="hint">{{ 'MEIO.UI.capital.projectedSafetyStock' | translate }}</div>
              <strong
                >{{ simulation.projected.safety_stock_value | number: '1.0-0' }}
                {{ simulation.currency }}</strong
              >
            </nz-card>
            <nz-card>
              <div class="hint">{{ 'MEIO.UI.capital.projectedInventory' | translate }}</div>
              <strong
                >{{ simulation.projected.average_inventory_value | number: '1.0-0' }}
                {{ simulation.currency }}</strong
              >
            </nz-card>
          </div>
          <nz-table
            nzSize="small"
            [nzData]="simulation.quadrants"
            [nzFrontPagination]="false"
            [nzShowPagination]="false"
          >
            <thead>
              <tr>
                <th>{{ 'MEIO.UI.common.quadrant' | translate }}</th>
                <th class="num">{{ 'MEIO.UI.matrix.serviceLevel' | translate }}</th>
                <th class="num">{{ 'MEIO.UI.capital.currentSafetyStock' | translate }}</th>
                <th class="num">{{ 'MEIO.UI.capital.projectedSafetyStock' | translate }}</th>
                <th class="num">{{ 'MEIO.UI.capital.deltaQuadrant' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (row of simulation.quadrants; track row.quadrant) {
                <tr>
                  <td>{{ 'MEIO.V.' + row.quadrant | translate }}</td>
                  <td class="num">
                    {{ row.current_service_level_pct | number: '1.1-2' }}% →
                    {{ row.new_service_level_pct | number: '1.1-2' }}%
                  </td>
                  <td class="num">{{ row.current_safety_stock_value | number: '1.0-0' }}</td>
                  <td class="num">{{ row.projected_safety_stock_value | number: '1.0-0' }}</td>
                  <td class="num">{{ signed(row.delta) }}</td>
                </tr>
              }
            </tbody>
          </nz-table>
        } @else if (!store.simulationChanged()) {
          <p class="hint" data-test="sim-nochange">{{ 'MEIO.UI.capital.noChange' | translate }}</p>
        }
      </nz-spin>

      <div class="toolbar">
        <button
          nz-button
          data-test="sim-reset"
          [disabled]="!store.simulationChanged()"
          (click)="store.resetSimulation()"
        >
          {{ 'MEIO.UI.capital.reset' | translate }}
        </button>
        <button
          nz-button
          nzType="primary"
          data-test="sim-apply"
          nz-popconfirm
          [nzPopconfirmTitle]="'MEIO.UI.capital.confirmApply' | translate"
          (nzOnConfirm)="store.applySimulation()"
          [disabled]="!store.simulationChanged() || store.busy()"
        >
          {{ 'MEIO.UI.capital.apply' | translate }}
        </button>
      </div>
    }
  `,
})
export class IoCapitalComponent {
  protected readonly store = inject(InventoryOptimizationStore);
  protected readonly quadrants: readonly IoQuadrant[] = IO_QUADRANTS;

  /** The amount with its sign (`+45,000`): a cost increase is never shown by colour alone. */
  protected signed(value: number): string {
    const rounded = Math.round(Number(value));
    const text = new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 }).format(
      Math.abs(rounded),
    );
    return rounded > 0 ? `+${text}` : rounded < 0 ? `-${text}` : text;
  }

  protected bucketPercent(value: number, total: number): number {
    return Number(total) > 0 ? Math.min(100, Math.round((Number(value) / Number(total)) * 100)) : 0;
  }
}
