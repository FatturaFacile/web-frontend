import { DatePipe, DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzSegmentedModule } from 'ng-zorro-antd/segmented';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { EamEnumPipe, EamEventsService } from './eam-catalog.service';
import { EamDowntimeTimerComponent } from './eam-downtime-timer.component';
import { EamAssetSelectComponent } from './eam-selects.component';
import { EamTPipe, EamTranslationService } from './eam-translation.service';
import { EamWorkOrderDrawerComponent } from './eam-work-order-drawer.component';
import { EamWorkOrderFormComponent } from './eam-work-order-form.component';
import {
  EAM_MAINTENANCE_TYPES,
  EAM_PRIORITIES,
  EAM_WO_STATUSES,
  EamMaintenanceType,
  EamPriority,
  EamWorkOrder,
  EamWorkOrderStatus,
} from './eam.models';
import { EamWorkOrdersStore, EamWorkOrderView } from './eam.stores';
import {
  activeFilters,
  isMachineStopped,
  isoDateOrNull,
  priorityColor,
  workOrderStatusColor,
} from './eam.util';

/** Work orders: filterable table and Kanban board (one column per status); a row / card opens the detail drawer with the actions of the state machine. */
@Component({
  selector: 'app-eam-work-orders',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    DecimalPipe,
    EamAssetSelectComponent,
    EamDowntimeTimerComponent,
    EamEnumPipe,
    EamTPipe,
    EamWorkOrderDrawerComponent,
    EamWorkOrderFormComponent,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzDatePickerModule,
    NzInputModule,
    NzSegmentedModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  providers: [EamWorkOrdersStore],
  styleUrl: './eam.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.EAM_WORK_ORDERS' | translate"
      [subtitle]="'EAM.UI.work_orders_hint' | eamT"
    >
      <nz-segmented
        header-actions
        data-test="wo-view"
        [nzOptions]="viewOptions()"
        [ngModel]="store.view()"
        (ngModelChange)="setView($event)"
      ></nz-segmented>
      <button
        nz-button
        nzType="primary"
        type="button"
        header-actions
        data-test="new-work-order"
        (click)="formVisible.set(true)"
      >
        {{ 'EAM.UI.new_work_order' | eamT }}
      </button>
    </app-page-header>

    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        data-test="load-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="error.detail ?? ('EAM.UI.load_error' | eamT)"
      ></nz-alert>
    }

    <div class="toolbar">
      <label class="field grow">
        <span>{{ 'EAM.UI.search' | eamT }}</span>
        <input
          nz-input
          data-test="wo-search"
          [placeholder]="'EAM.UI.wo_search_placeholder' | eamT"
          [ngModel]="q()"
          (ngModelChange)="q.set($event)"
          (keydown.enter)="apply()"
        />
      </label>
      <label class="field">
        <span>{{ 'EAM.UI.col_status' | eamT }}</span>
        <nz-select
          nzAllowClear
          data-test="wo-filter-status"
          [ngModel]="status()"
          (ngModelChange)="status.set($event); apply()"
        >
          @for (value of statuses; track value) {
            <nz-option [nzValue]="value" [nzLabel]="value | eamEnum: 'workOrderStatus'"></nz-option>
          }
        </nz-select>
      </label>
      <label class="field">
        <span>{{ 'EAM.UI.col_type' | eamT }}</span>
        <nz-select
          nzAllowClear
          data-test="wo-filter-type"
          [ngModel]="type()"
          (ngModelChange)="type.set($event); apply()"
        >
          @for (value of types; track value) {
            <nz-option [nzValue]="value" [nzLabel]="value | eamEnum: 'maintenanceType'"></nz-option>
          }
        </nz-select>
      </label>
      <label class="field">
        <span>{{ 'EAM.UI.col_priority' | eamT }}</span>
        <nz-select
          nzAllowClear
          data-test="wo-filter-priority"
          [ngModel]="priority()"
          (ngModelChange)="priority.set($event); apply()"
        >
          @for (value of priorities; track value) {
            <nz-option [nzValue]="value" [nzLabel]="value | eamEnum: 'priority'"></nz-option>
          }
        </nz-select>
      </label>
      <div class="field">
        <span>{{ 'EAM.UI.col_asset' | eamT }}</span>
        <app-eam-asset-select
          testId="wo-filter-asset"
          [value]="assetId()"
          (valueChange)="assetId.set($event); apply()"
        />
      </div>
      <label class="field">
        <span>{{ 'EAM.UI.date_range' | eamT }}</span>
        <nz-range-picker
          data-test="wo-filter-range"
          [ngModel]="range()"
          (ngModelChange)="range.set($event); apply()"
        />
      </label>
      <button nz-button type="button" data-test="wo-apply" (click)="apply()">
        {{ 'EAM.UI.search' | eamT }}
      </button>
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      @if (store.view() === 'table') {
        <nz-table
          nzSize="small"
          [nzFrontPagination]="false"
          data-test="wo-table"
          [nzData]="store.items()"
          [nzTotal]="store.meta()?.total ?? store.items().length"
          [nzPageSize]="store.meta()?.per_page ?? 25"
          [nzPageIndex]="store.meta()?.current_page ?? 1"
          [nzNoResult]="'EAM.UI.empty' | eamT"
          (nzPageIndexChange)="page($event)"
        >
          <thead>
            <tr>
              <th>{{ 'EAM.UI.col_wo_number' | eamT }}</th>
              <th>{{ 'EAM.UI.col_asset' | eamT }}</th>
              <th>{{ 'EAM.UI.col_type' | eamT }}</th>
              <th>{{ 'EAM.UI.col_priority' | eamT }}</th>
              <th>{{ 'EAM.UI.col_status' | eamT }}</th>
              <th>{{ 'EAM.UI.col_downtime' | eamT }}</th>
              <th>{{ 'EAM.UI.assigned_technician' | eamT }}</th>
              <th>{{ 'EAM.UI.scheduled_for' | eamT }}</th>
              <th class="num">{{ 'EAM.UI.cost_total' | eamT }}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            @for (order of store.items(); track order.id) {
              <tr [attr.data-test]="'wo-' + order.id">
                <td>{{ order.work_order_number }}</td>
                <td>{{ order.asset ? order.asset.asset_code + ' — ' + order.asset.name : '—' }}</td>
                <td>{{ order.maintenance_type | eamEnum: 'maintenanceType' }}</td>
                <td>
                  <nz-tag [nzColor]="priorityTone(order.priority)">{{
                    order.priority | eamEnum: 'priority'
                  }}</nz-tag>
                </td>
                <td>
                  <nz-tag [nzColor]="statusTone(order.status)">{{
                    order.status | eamEnum: 'workOrderStatus'
                  }}</nz-tag>
                </td>
                <td>
                  @if (stopped(order)) {
                    <app-eam-downtime-timer
                      [stoppedAt]="order.machine_stopped_at"
                      [restartedAt]="order.machine_restarted_at"
                      [finalMinutes]="order.actual_downtime_minutes"
                    />
                  } @else {
                    —
                  }
                </td>
                <td>{{ order.assigned_technician_name ?? order.external_vendor_name ?? '—' }}</td>
                <td>{{ order.scheduled_for ? (order.scheduled_for | date: 'short') : '—' }}</td>
                <td class="num">
                  {{ order.total_cost !== null ? (order.total_cost | number: '1.2-2') : '—' }}
                </td>
                <td>
                  <button
                    nz-button
                    nzSize="small"
                    type="button"
                    data-test="wo-open"
                    (click)="open(order.id)"
                  >
                    {{ 'EAM.UI.open' | eamT }}
                  </button>
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
      } @else {
        <div class="board" data-test="wo-board">
          @for (column of statuses; track column) {
            <div class="board-column" [attr.data-test]="'column-' + column">
              <h4>
                <nz-tag [nzColor]="statusTone(column)">{{
                  column | eamEnum: 'workOrderStatus'
                }}</nz-tag>
                {{ (store.byStatus()[column] ?? []).length }}
              </h4>
              @for (order of store.byStatus()[column] ?? []; track order.id) {
                <button
                  type="button"
                  class="board-card"
                  [class.stopped]="stopped(order)"
                  [attr.data-test]="'card-' + order.id"
                  (click)="open(order.id)"
                >
                  <strong>{{ order.work_order_number }}</strong>
                  <span>{{
                    order.asset ? order.asset.asset_code + ' — ' + order.asset.name : ''
                  }}</span>
                  <span>
                    <nz-tag [nzColor]="priorityTone(order.priority)">{{
                      order.priority | eamEnum: 'priority'
                    }}</nz-tag>
                    <nz-tag>{{ order.maintenance_type | eamEnum: 'maintenanceType' }}</nz-tag>
                  </span>
                  @if (stopped(order)) {
                    <app-eam-downtime-timer
                      [stoppedAt]="order.machine_stopped_at"
                      [restartedAt]="order.machine_restarted_at"
                      [finalMinutes]="order.actual_downtime_minutes"
                    />
                  }
                </button>
              }
            </div>
          }
        </div>
      }
    </nz-spin>

    <app-eam-work-order-form [(visible)]="formVisible" (saved)="onCreated($event)" />
    <app-eam-work-order-drawer
      [(visible)]="drawerVisible"
      [orderId]="openId()"
      (changed)="store.replace($event)"
    />
  `,
})
export class EamWorkOrdersComponent {
  protected readonly store = inject(EamWorkOrdersStore);
  private readonly events = inject(EamEventsService);
  private readonly texts = inject(EamTranslationService);
  private readonly route = inject(ActivatedRoute);

  protected readonly statuses = EAM_WO_STATUSES;
  protected readonly types = EAM_MAINTENANCE_TYPES;
  protected readonly priorities = EAM_PRIORITIES;

  protected readonly q = signal('');
  protected readonly status = signal<EamWorkOrderStatus | null>(null);
  protected readonly type = signal<EamMaintenanceType | null>(null);
  protected readonly priority = signal<EamPriority | null>(null);
  protected readonly assetId = signal<string | null>(null);
  protected readonly range = signal<Date[]>([]);
  protected readonly formVisible = signal(false);
  protected readonly drawerVisible = signal(false);
  protected readonly openId = signal<string | null>(null);

  protected readonly viewOptions = computed<{ label: string; value: EamWorkOrderView }[]>(() => [
    { label: this.texts.t('EAM.UI.view_table'), value: 'table' },
    { label: this.texts.t('EAM.UI.view_board'), value: 'board' },
  ]);

  constructor() {
    effect(() => {
      this.events.changes();
      untracked(() => void this.apply());
    });

    // A link such as `/eam/work-orders?open=<id>` (dashboard, asset KPIs, the breakdown report) opens the drawer.
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      const id = params.get('open');
      if (id !== null) {
        this.open(id);
      }
    });
  }

  protected apply(): Promise<void> {
    const [from, to] = this.range();
    return this.store.load(
      activeFilters({
        q: this.q().trim() || undefined,
        status: this.status() ?? undefined,
        maintenance_type: this.type() ?? undefined,
        priority: this.priority() ?? undefined,
        asset_id: this.assetId() ?? undefined,
        from: isoDateOrNull(from) ?? undefined,
        to: isoDateOrNull(to) ?? undefined,
      }),
    );
  }

  protected page(page: number): void {
    void this.store.load({ ...this.store.filters(), page });
  }

  protected setView(view: EamWorkOrderView | string | number): void {
    this.store.setView(view === 'board' ? 'board' : 'table');
    void this.apply();
  }

  protected open(id: string): void {
    this.openId.set(id);
    this.drawerVisible.set(true);
  }

  protected onCreated(order: EamWorkOrder): void {
    this.events.notify();
    this.open(order.id);
  }

  protected stopped(order: EamWorkOrder): boolean {
    return (
      order.machine_stopped_at !== null &&
      (isMachineStopped(order) || order.actual_downtime_minutes !== null)
    );
  }

  protected priorityTone = priorityColor;
  protected statusTone = workOrderStatusColor;
}
