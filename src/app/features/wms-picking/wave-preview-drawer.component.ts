import { DecimalPipe } from '@angular/common';
import { Component, computed, input, output } from '@angular/core';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule } from 'ng-zorro-antd/table';
import { WpPreview } from '@core';
import { TranslatePipe } from '@shared';
import { formatMeters, trimQuantity } from './wms-picking.util';

/** The simulation of a wave before it is created: orders, units, weight, cart compartments and the walk saved. */
@Component({
  selector: 'app-wave-preview-drawer',
  imports: [
    DecimalPipe,
    NzAlertModule,
    NzButtonModule,
    NzDrawerModule,
    NzProgressModule,
    NzStatisticModule,
    NzTableModule,
    TranslatePipe,
  ],
  template: `
    <nz-drawer
      [nzVisible]="preview() !== null"
      nzPlacement="right"
      [nzWidth]="720"
      [nzTitle]="'WMSPICK.UI.preview.title' | translate"
      (nzOnClose)="closed.emit()"
    >
      <ng-container *nzDrawerContent>
        @if (preview(); as data) {
          <div class="kpis" data-test="preview-kpis">
            <nz-statistic
              [nzTitle]="'WMSPICK.UI.kpi.orders' | translate"
              [nzValue]="data.totals.orders"
            ></nz-statistic>
            <nz-statistic
              [nzTitle]="'WMSPICK.UI.kpi.lines' | translate"
              [nzValue]="data.totals.lines"
            ></nz-statistic>
            <nz-statistic
              [nzTitle]="'WMSPICK.UI.kpi.units' | translate"
              [nzValue]="units()"
            ></nz-statistic>
            <nz-statistic
              [nzTitle]="'WMSPICK.UI.kpi.weight' | translate"
              [nzValue]="data.totals.weight_kg + ' kg'"
            ></nz-statistic>
            @if (data.strategy === 'cluster') {
              <nz-statistic
                [nzTitle]="'WMSPICK.UI.kpi.slots' | translate"
                [nzValue]="
                  data.totals.required_cart_slots +
                  (data.totals.cart_slots_available !== null
                    ? ' / ' + data.totals.cart_slots_available
                    : '')
                "
              ></nz-statistic>
            }
            <nz-statistic
              [nzTitle]="'WMSPICK.UI.kpi.tasks' | translate"
              [nzValue]="data.totals.tasks"
            ></nz-statistic>
          </div>

          <h4>{{ 'WMSPICK.UI.preview.walk' | translate }}</h4>
          <div class="walk" data-test="preview-walk">
            <p>
              <strong>{{ walk(data.totals.estimated_walk_distance_meters) }}</strong>
              <span class="hint"> {{ 'WMSPICK.UI.preview.optimised' | translate }}</span>
            </p>
            <p>
              {{ walk(data.totals.baseline_walk_distance_meters) }}
              <span class="hint"> {{ 'WMSPICK.UI.preview.baseline' | translate }}</span>
            </p>
            <nz-progress
              [nzPercent]="data.totals.distance_saved_percent"
              [nzFormat]="percentFormat"
              nzStatus="success"
              [attr.aria-label]="'WMSPICK.UI.preview.saved' | translate"
            ></nz-progress>
            <p class="hint">
              {{ 'WMSPICK.UI.preview.saved' | translate }}:
              {{ data.totals.distance_saved_percent | number: '1.0-1' }} %
            </p>
          </div>

          @if (data.totals.orders === 0) {
            <nz-alert
              nzType="info"
              nzShowIcon
              [nzMessage]="'WMSPICK.UI.preview.empty' | translate"
            ></nz-alert>
          } @else {
            <nz-table
              #orders
              [nzData]="data.orders"
              nzSize="small"
              [nzShowPagination]="false"
              [nzScroll]="{ y: '320px' }"
            >
              <thead>
                <tr>
                  <th>{{ 'WMSPICK.UI.column.order' | translate }}</th>
                  <th>{{ 'WMSPICK.UI.column.customer' | translate }}</th>
                  <th>{{ 'WMSPICK.UI.column.lines' | translate }}</th>
                  <th>{{ 'WMSPICK.UI.column.units' | translate }}</th>
                  <th>{{ 'WMSPICK.UI.column.shortage' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                @for (order of orders.data; track order.sales_order_id) {
                  <tr>
                    <td class="mono">{{ order.order_number }}</td>
                    <td>{{ order.customer }}</td>
                    <td>{{ order.lines }}</td>
                    <td>{{ trim(order.units) }}</td>
                    <td>
                      {{
                        order.shortages.length > 0
                          ? ('WMSPICK.UI.preview.partial' | translate)
                          : '-'
                      }}
                    </td>
                  </tr>
                }
              </tbody>
            </nz-table>
          }

          @if (data.skipped.length > 0) {
            <h4 class="section-title">{{ 'WMSPICK.UI.preview.skipped' | translate }}</h4>
            <ul class="plain-list">
              @for (skipped of data.skipped; track skipped.sales_order_id) {
                <li>
                  <span class="mono">{{ skipped.order_number }}</span>
                  · {{ 'WMSPICK.UI.preview.skip.' + skipped.reason | translate }}
                </li>
              }
            </ul>
          }

          <div class="drawer-footer">
            <button nz-button (click)="closed.emit()">
              {{ 'WMSPICK.UI.action.close' | translate }}
            </button>
            <button
              nz-button
              nzType="primary"
              data-test="confirm-wave"
              [disabled]="data.totals.orders === 0 || generating()"
              [nzLoading]="generating()"
              (click)="confirmed.emit()"
            >
              {{ 'WMSPICK.UI.preview.confirm' | translate }}
            </button>
          </div>
        }
      </ng-container>
    </nz-drawer>
  `,
  styles: [
    '.kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:12px;margin-bottom:16px}',
    '.drawer-footer{display:flex;justify-content:flex-end;gap:8px;margin-top:16px}',
    '.hint{color:var(--ff-color-text-secondary, var(--ant-color-text-secondary))}',
    '.mono{font-family:ui-monospace,Menlo,Consolas,monospace}',
    '.section-title{margin:16px 0 8px}',
  ],
})
export class WavePreviewDrawerComponent {
  readonly preview = input<WpPreview | null>(null);
  readonly generating = input<boolean>(false);
  readonly closed = output<void>();
  readonly confirmed = output<void>();

  protected readonly units = computed(() => trimQuantity(this.preview()?.totals.units));
  protected readonly percentFormat = (percent: number): string => `${percent}%`;

  protected walk(value: number): string {
    return formatMeters(value);
  }

  protected trim(value: string): string {
    return trimQuantity(value);
  }
}
