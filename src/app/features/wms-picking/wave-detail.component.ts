import { DecimalPipe } from '@angular/common';
import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { WpTask, WpTaskLine } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { RouteMapComponent } from './route-map.component';
import { WavePickingLookupStore, WaveDetailStore } from './wms-picking.stores';
import {
  formatMeters,
  lineStatusColor,
  locationAddress,
  orderStatusColor,
  progressPercent,
  saveBlob,
  trimQuantity,
  waveStatusColor,
  waveStatusIcon,
} from './wms-picking.util';
import { WpTagComponent } from './wp-tag.component';

/**
 * A wave in detail: KPIs, the serpentine route map with the ordered pick sequence, the cart compartment matrix of a
 * cluster wave, and the zone hand-offs of a zone wave.
 */
@Component({
  selector: 'app-wave-detail',
  imports: [
    DecimalPipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzPopconfirmModule,
    NzProgressModule,
    NzSelectModule,
    NzSpinModule,
    NzStatisticModule,
    NzTableModule,
    NzTabsModule,
    PageHeaderComponent,
    RouteMapComponent,
    RouterLink,
    TranslatePipe,
    WpTagComponent,
  ],
  providers: [WaveDetailStore],
  styleUrl: './wms-picking.scss',
  template: `
    <app-page-header
      [title]="wave() ? wave()!.wave_number : ('PAGE_TITLE.WMS_PICKING_WAVE' | translate)"
      [subtitle]="'WMSPICK.UI.detail.subtitle' | translate"
    ></app-page-header>

    @if (store.feedback(); as f) {
      <nz-alert
        class="feedback"
        data-test="detail-feedback"
        [nzType]="f.type"
        nzShowIcon
        [nzMessage]="f.text ?? (f.key | translate: f.params)"
      ></nz-alert>
    }

    <nz-spin [nzSpinning]="store.loading()">
      @if (wave(); as current) {
        <div class="toolbar" data-test="detail-actions">
          <app-wp-tag [value]="current.status" [color]="statusColor()" [icon]="statusIcon()" />
          <app-wp-tag [value]="current.strategy" />
          <span class="spacer"></span>
          @if (current.status === 'draft') {
            <button
              nz-button
              nzType="primary"
              data-test="detail-release"
              (click)="store.release(current.id)"
            >
              {{ 'WMSPICK.UI.action.release' | translate }}
            </button>
          }
          @if (current.status === 'draft' || current.status === 'released') {
            <button
              nz-button
              data-test="detail-recalculate"
              (click)="store.recalculate(current.id)"
            >
              <i class="fa-solid fa-route" aria-hidden="true"></i>
              {{ 'WMSPICK.UI.action.recalculate' | translate }}
            </button>
          }
          @if (current.status !== 'cancelled') {
            <button nz-button data-test="detail-print" (click)="print()">
              <i class="fa-solid fa-print" aria-hidden="true"></i>
              {{ 'WMSPICK.UI.action.printPickList' | translate }}
            </button>
          }
          @if (
            current.status === 'picked' ||
            current.status === 'partially_picked' ||
            current.status === 'packing'
          ) {
            <a
              nz-button
              nzType="primary"
              [routerLink]="['/wms/packing/workbench']"
              [queryParams]="{ scan: current.wave_number }"
              >{{ 'WMSPICK.UI.action.pack' | translate }}</a
            >
          }
          @if (canCancel()) {
            <button
              nz-button
              nzDanger
              nz-popconfirm
              [nzPopconfirmTitle]="'WMSPICK.UI.confirm.cancelWave' | translate"
              (nzOnConfirm)="store.cancel(current.id)"
            >
              {{ 'WMSPICK.UI.action.cancel' | translate }}
            </button>
          }
        </div>

        <div class="kpis" data-test="detail-kpis">
          <nz-statistic
            [nzTitle]="'WMSPICK.UI.kpi.orders' | translate"
            [nzValue]="current.total_orders"
          ></nz-statistic>
          <nz-statistic
            [nzTitle]="'WMSPICK.UI.kpi.units' | translate"
            [nzValue]="units()"
          ></nz-statistic>
          <nz-statistic
            [nzTitle]="'WMSPICK.UI.kpi.walk' | translate"
            [nzValue]="meters(current.estimated_walk_distance_meters)"
          ></nz-statistic>
          <nz-statistic
            [nzTitle]="'WMSPICK.UI.kpi.saved' | translate"
            [nzValue]="(current.distance_saved_percent | number: '1.0-1') + ' %'"
          ></nz-statistic>
          <nz-statistic
            [nzTitle]="'WMSPICK.UI.kpi.assigned' | translate"
            [nzValue]="assignment()"
          ></nz-statistic>
        </div>
        <nz-progress
          [nzPercent]="percent()"
          [attr.aria-label]="'WMSPICK.UI.column.progress' | translate"
        ></nz-progress>

        @if (current.status === 'draft' || current.status === 'released') {
          <div class="toolbar">
            <label class="field" for="wd-operator">
              <span>{{ 'WMSPICK.UI.field.operator' | translate }}</span>
              <nz-select
                nzId="wd-operator"
                nzAllowClear
                nzShowSearch
                [ngModel]="current.assigned_user_id"
                (ngModelChange)="assignUser(current.id, $event)"
              >
                @for (operator of lookups.operators(); track operator.id) {
                  <nz-option [nzValue]="operator.id" [nzLabel]="operator.label"></nz-option>
                }
              </nz-select>
            </label>
            @if (current.strategy === 'cluster') {
              <label class="field" for="wd-cart">
                <span>{{ 'WMSPICK.UI.field.cart' | translate }}</span>
                <nz-select
                  nzId="wd-cart"
                  [ngModel]="current.cart_id"
                  (ngModelChange)="assignCart(current.id, $event)"
                >
                  @for (cart of cartOptions(); track cart.id) {
                    <nz-option
                      [nzValue]="cart.id"
                      [nzLabel]="cart.code + ' (' + cart.slot_count + ')'"
                    ></nz-option>
                  }
                </nz-select>
              </label>
            }
          </div>
        }

        <nz-tabs>
          <nz-tab [nzTitle]="'WMSPICK.UI.detail.tabRoute' | translate">
            @if (current.tasks.length > 1) {
              <div class="toolbar">
                <label class="field" for="wd-task">
                  <span>{{ 'WMSPICK.UI.detail.task' | translate }}</span>
                  <nz-select
                    nzId="wd-task"
                    [ngModel]="selectedTaskId()"
                    (ngModelChange)="selectedTaskId.set($event)"
                  >
                    @for (task of current.tasks; track task.id) {
                      <nz-option [nzValue]="task.id" [nzLabel]="taskLabel(task)"></nz-option>
                    }
                  </nz-select>
                </label>
              </div>
            }
            <app-route-map
              [lines]="taskLines()"
              [locations]="current.locations"
              [selectedLineId]="selectedLineId()"
              (stepSelected)="selectedLineId.set($event)"
            />
            <nz-table
              #sequence
              nzSize="small"
              class="sequence"
              data-test="sequence-table"
              [nzData]="taskLines()"
              [nzShowPagination]="false"
            >
              <thead>
                <tr>
                  <th>#</th>
                  <th>{{ 'WMSPICK.UI.column.location' | translate }}</th>
                  <th>{{ 'WMSPICK.UI.column.item' | translate }}</th>
                  <th>{{ 'WMSPICK.UI.column.quantity' | translate }}</th>
                  <th>{{ 'WMSPICK.UI.column.destination' | translate }}</th>
                  <th>{{ 'WMSPICK.UI.column.distance' | translate }}</th>
                  <th>{{ 'WMSPICK.UI.column.status' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                @for (line of sequence.data; track line.id) {
                  <tr
                    [class.selected]="line.id === selectedLineId()"
                    (click)="selectedLineId.set(line.id)"
                  >
                    <td>{{ line.route_sequence }}</td>
                    <td>
                      <span class="mono">{{ line.bin?.code }}</span>
                      <div class="hint">{{ address(line) }}</div>
                    </td>
                    <td>
                      {{ line.item?.sku }}
                      <div class="hint">{{ line.item?.name }}</div>
                    </td>
                    <td>{{ trim(line.quantity_picked) }} / {{ trim(line.quantity_requested) }}</td>
                    <td>{{ destination(line) }}</td>
                    <td>{{ meters(line.step_distance_meters) }}</td>
                    <td><app-wp-tag [value]="line.status" [color]="lineColor(line)" /></td>
                  </tr>
                }
              </tbody>
            </nz-table>
          </nz-tab>

          <nz-tab [nzTitle]="'WMSPICK.UI.detail.tabOrders' | translate">
            @if (current.strategy === 'cluster') {
              <div class="slot-matrix" data-test="slot-matrix">
                @for (order of current.orders; track order.id) {
                  <div class="slot-card">
                    <div class="barcode mono">{{ order.cart_slot_code }}</div>
                    <div>{{ order.order_number }}</div>
                    <div class="hint">{{ order.customer }}</div>
                    <app-wp-tag [value]="order.status" [color]="orderColor(order.status)" />
                  </div>
                }
              </div>
            } @else {
              <nz-table #orders nzSize="small" [nzData]="current.orders" [nzShowPagination]="false">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>{{ 'WMSPICK.UI.column.order' | translate }}</th>
                    <th>{{ 'WMSPICK.UI.column.customer' | translate }}</th>
                    <th>{{ 'WMSPICK.UI.column.tote' | translate }}</th>
                    <th>{{ 'WMSPICK.UI.column.status' | translate }}</th>
                  </tr>
                </thead>
                <tbody>
                  @for (order of orders.data; track order.id) {
                    <tr>
                      <td>{{ order.sequence_no }}</td>
                      <td class="mono">{{ order.order_number }}</td>
                      <td>{{ order.customer }}</td>
                      <td class="mono">{{ order.tote_barcode }}</td>
                      <td>
                        <app-wp-tag [value]="order.status" [color]="orderColor(order.status)" />
                      </td>
                    </tr>
                  }
                </tbody>
              </nz-table>
            }
          </nz-tab>

          <nz-tab
            [nzTitle]="
              (current.strategy === 'zone'
                ? 'WMSPICK.UI.detail.tabZones'
                : 'WMSPICK.UI.detail.tabTasks'
              ) | translate
            "
          >
            <nz-table
              #tasks
              nzSize="small"
              data-test="tasks-table"
              [nzData]="current.tasks"
              [nzShowPagination]="false"
            >
              <thead>
                <tr>
                  <th>{{ 'WMSPICK.UI.column.handoff' | translate }}</th>
                  <th>{{ 'WMSPICK.UI.column.zone' | translate }}</th>
                  <th>{{ 'WMSPICK.UI.column.lines' | translate }}</th>
                  <th>{{ 'WMSPICK.UI.column.distance' | translate }}</th>
                  <th>{{ 'WMSPICK.UI.column.operator' | translate }}</th>
                  <th>{{ 'WMSPICK.UI.column.status' | translate }}</th>
                  <th>{{ 'WMSPICK.UI.column.actions' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                @for (task of tasks.data; track task.id) {
                  <tr>
                    <td>{{ task.handoff_sequence }}</td>
                    <td>{{ zoneLabel(task) }}</td>
                    <td>{{ task.total_lines }}</td>
                    <td>{{ meters(task.estimated_walk_distance_meters) }}</td>
                    <td>{{ operatorName(task.assigned_user_id) }}</td>
                    <td><app-wp-tag [value]="task.status" /></td>
                    <td>
                      @if (canExecute(task)) {
                        <a
                          nz-button
                          nzSize="small"
                          nzType="primary"
                          [routerLink]="['/wms/picking/execute', task.id]"
                          >{{ 'WMSPICK.UI.action.execute' | translate }}</a
                        >
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </nz-table>
          </nz-tab>
        </nz-tabs>
      }
    </nz-spin>
  `,
})
export class WaveDetailComponent {
  /** Route parameter `:id`. */
  readonly id = input.required<string>();

  protected readonly store = inject(WaveDetailStore);
  protected readonly lookups = inject(WavePickingLookupStore);

  protected readonly selectedTaskId = signal<string | null>(null);
  protected readonly selectedLineId = signal<string | null>(null);
  protected readonly wave = this.store.wave;

  protected readonly units = computed(
    () =>
      `${trimQuantity(this.store.progress().picked)} / ${trimQuantity(this.store.progress().total)}`,
  );
  protected readonly percent = computed(() =>
    progressPercent(this.store.progress().picked, this.store.progress().total),
  );
  protected readonly selectedTask = computed((): WpTask | null => {
    const tasks = this.wave()?.tasks ?? [];
    return tasks.find((task) => task.id === this.selectedTaskId()) ?? tasks[0] ?? null;
  });
  protected readonly taskLines = computed((): WpTaskLine[] => this.selectedTask()?.lines ?? []);
  protected readonly cartOptions = computed(() => {
    const current = this.wave()?.cart_id ?? null;
    return this.lookups
      .carts()
      .filter((cart) => cart.status === 'available' || cart.id === current);
  });

  constructor() {
    effect(() => {
      const id = this.id();
      void this.lookups.load();
      void this.store
        .load(id)
        .then(() => this.selectedTaskId.set(this.wave()?.tasks[0]?.id ?? null));
    });
  }

  protected statusColor(): string {
    const wave = this.wave();
    return wave ? waveStatusColor(wave.status) : 'default';
  }

  protected statusIcon(): string {
    const wave = this.wave();
    return wave ? waveStatusIcon(wave.status) : '';
  }

  protected assignment(): string {
    const wave = this.wave();

    if (wave === null) {
      return '-';
    }

    const operator = this.operatorName(wave.assigned_user_id);
    return wave.strategy === 'cluster' && wave.cart ? `${wave.cart.code} · ${operator}` : operator;
  }

  protected canCancel(): boolean {
    const status = this.wave()?.status;
    return (
      status === 'draft' ||
      status === 'released' ||
      status === 'in_progress' ||
      status === 'partially_picked'
    );
  }

  protected canExecute(task: WpTask): boolean {
    const status = this.wave()?.status;
    return (
      task.status !== 'completed' &&
      task.status !== 'cancelled' &&
      (status === 'released' || status === 'in_progress' || status === 'partially_picked')
    );
  }

  protected taskLabel(task: WpTask): string {
    return `${task.handoff_sequence} · ${this.zoneLabel(task)}`;
  }

  protected zoneLabel(task: WpTask): string {
    return task.lines?.[0]?.location?.zone_code ?? '-';
  }

  protected operatorName(userId: string | null): string {
    return this.lookups.operators().find((operator) => operator.id === userId)?.label ?? '-';
  }

  protected assignUser(id: string, userId: string | null): void {
    if (userId !== null) {
      void this.store.assignUser(id, userId);
    }
  }

  protected assignCart(id: string, cartId: string | null): void {
    if (cartId !== null) {
      void this.store.assignCart(id, cartId);
    }
  }

  protected async print(): Promise<void> {
    const wave = this.wave();
    const blob = wave ? await this.store.downloadPickList(wave.id) : null;

    if (wave !== null && blob !== null) {
      saveBlob(blob, `${wave.wave_number}.pdf`);
    }
  }

  protected address(line: WpTaskLine): string {
    return locationAddress(line.location);
  }

  protected destination(line: WpTaskLine): string {
    if (line.target_slot) {
      return line.target_slot.slot_code;
    }
    return (line.allocations ?? []).length > 0
      ? `${line.allocations?.length}×`
      : (line.sales_order_id ?? '-');
  }

  protected lineColor(line: WpTaskLine): string {
    return lineStatusColor(line.status);
  }

  protected orderColor = orderStatusColor;

  protected meters(value: string): string {
    return formatMeters(value);
  }

  protected trim(value: string): string {
    return trimQuantity(value);
  }
}
