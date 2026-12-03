import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { MfcLedgerStatus, MfcOrderLedger, MfcValuationMethod } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { MfcErrorComponent } from './mfc-error.component';
import { ManufacturingCostingStore } from './manufacturing-costing.store';
import {
  ledgerActualTotal,
  ledgerPlannedTotal,
  ledgerStatusColor,
  MFC_LEDGER_STATUSES,
  MFC_VALUATION_METHODS,
  varianceClass,
} from './manufacturing-costing.util';

/** Production orders with a cost ledger: filter by ledger status and valuation method, open the cost sheet of an order. */
@Component({
  selector: 'app-mfc-orders',
  imports: [
    DecimalPipe,
    FormsModule,
    MfcErrorComponent,
    PageHeaderComponent,
    RouterLink,
    TranslatePipe,
    NzButtonModule,
    NzInputModule,
    NzSelectModule,
    NzTableModule,
    NzTagModule,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-page-header
      [title]="'manufacturing.costing.orders.title' | translate"
      [subtitle]="'manufacturing.costing.orders.subtitle' | translate"
    />
    <app-mfc-error />

    <div class="mfc-toolbar" data-testid="mfc-order-filters">
      <nz-select
        class="mfc-filter"
        nzAllowClear
        [nzPlaceHolder]="'manufacturing.costing.orders.filter.status' | translate"
        [ngModel]="store.orderStatus()"
        (ngModelChange)="onStatus($event ?? null)"
        [attr.aria-label]="'manufacturing.costing.orders.filter.status' | translate"
        data-testid="mfc-filter-status"
      >
        @for (status of statuses; track status) {
          <nz-option
            [nzValue]="status"
            [nzLabel]="'manufacturing.costing.enum.ledger_status.' + status | translate"
          />
        }
      </nz-select>
      <nz-select
        class="mfc-filter"
        nzAllowClear
        [nzPlaceHolder]="'manufacturing.costing.orders.filter.valuation' | translate"
        [ngModel]="store.orderValuation()"
        (ngModelChange)="onValuation($event ?? null)"
        [attr.aria-label]="'manufacturing.costing.orders.filter.valuation' | translate"
        data-testid="mfc-filter-valuation"
      >
        @for (method of methods; track method) {
          <nz-option
            [nzValue]="method"
            [nzLabel]="'manufacturing.costing.enum.valuation_method.' + method | translate"
          />
        }
      </nz-select>
      <input
        nz-input
        class="mfc-filter"
        [ngModel]="store.orderSearch()"
        (ngModelChange)="store.setOrderFilters({ search: $event })"
        (keydown.enter)="reload()"
        [placeholder]="'manufacturing.costing.orders.filter.search' | translate"
        data-testid="mfc-filter-search"
      />
      <button nz-button (click)="reload()" data-testid="mfc-orders-search">
        {{ 'manufacturing.costing.action.search' | translate }}
      </button>
    </div>

    <nz-table
      [nzData]="store.visibleOrders()"
      [nzFrontPagination]="false"
      [nzTotal]="store.ordersTotal()"
      [nzPageIndex]="store.ordersPage()"
      [nzPageSize]="25"
      (nzPageIndexChange)="store.loadOrders($event)"
      [nzLoading]="store.loading()"
      nzSize="small"
      [nzScroll]="{ x: '1000px' }"
      data-testid="mfc-orders-table"
    >
      <thead>
        <tr>
          <th>{{ 'manufacturing.costing.orders.col.order' | translate }}</th>
          <th>{{ 'manufacturing.costing.orders.col.item' | translate }}</th>
          <th>{{ 'manufacturing.costing.orders.col.status' | translate }}</th>
          <th>{{ 'manufacturing.costing.orders.col.valuation' | translate }}</th>
          <th class="num">{{ 'manufacturing.costing.orders.col.planned' | translate }}</th>
          <th class="num">{{ 'manufacturing.costing.orders.col.actual' | translate }}</th>
          <th class="num">{{ 'manufacturing.costing.orders.col.wip' | translate }}</th>
          <th class="num">{{ 'manufacturing.costing.orders.col.variance' | translate }}</th>
        </tr>
      </thead>
      <tbody>
        @for (order of store.visibleOrders(); track order.id) {
          <tr data-testid="mfc-order-row">
            <td>
              <a
                [routerLink]="['/manufacturing-costing/orders', order.production_order_id]"
                data-testid="mfc-order-link"
                >{{ order.order_number }}</a
              >
            </td>
            <td>{{ order.item_code }} {{ order.item_name }}</td>
            <td>
              <nz-tag [nzColor]="statusColor(order.status)">
                {{ 'manufacturing.costing.enum.ledger_status.' + order.status | translate }}
              </nz-tag>
            </td>
            <td>
              {{
                'manufacturing.costing.enum.valuation_method.' + order.valuation_method | translate
              }}
            </td>
            <td class="num">{{ planned(order) | number: '1.2-2' }}</td>
            <td class="num">{{ actual(order) | number: '1.2-2' }}</td>
            <td class="num">{{ order.current_wip_balance | number: '1.2-2' }}</td>
            <td class="num" [class]="varianceTone(order)">
              {{ actual(order) - planned(order) | number: '1.2-2' }}
            </td>
          </tr>
        }
      </tbody>
    </nz-table>
  `,
  styles: [
    '.mfc-toolbar{display:flex;flex-wrap:wrap;gap:12px;align-items:center;margin-bottom:16px}.mfc-filter{width:220px}.num{text-align:right;white-space:nowrap}.favorable{color:#389e0d}.unfavorable{color:#cf1322}',
  ],
})
export class MfcOrdersComponent implements OnInit {
  protected readonly store = inject(ManufacturingCostingStore);

  protected readonly statuses = MFC_LEDGER_STATUSES;
  protected readonly methods = MFC_VALUATION_METHODS;

  ngOnInit(): Promise<void> {
    return this.reload();
  }

  protected reload(): Promise<void> {
    return this.store.loadOrders(1);
  }

  protected onStatus(status: MfcLedgerStatus | null): Promise<void> {
    this.store.setOrderFilters({ status });

    return this.reload();
  }

  protected onValuation(method: MfcValuationMethod | null): void {
    this.store.setOrderFilters({ valuation: method });
  }

  protected statusColor(status: MfcLedgerStatus): string {
    return ledgerStatusColor(status);
  }

  protected planned(order: MfcOrderLedger): number {
    return ledgerPlannedTotal(order);
  }

  protected actual(order: MfcOrderLedger): number {
    return ledgerActualTotal(order);
  }

  protected varianceTone(order: MfcOrderLedger): string {
    return varianceClass(this.actual(order) - this.planned(order));
  }
}
