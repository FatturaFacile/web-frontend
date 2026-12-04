import { DatePipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { WTS_WORK_ORDER_STATUSES, WtsWorkOrderStatus } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { WtsWorkOrdersStore } from './workshop-tire-shop.stores';
import { T, workOrderColor } from './workshop-tire-shop.util';

/** Work orders of the workshop with the search by number or plate and the filter by status. */
@Component({
  selector: 'app-wts-work-orders',
  imports: [
    DatePipe,
    FormsModule,
    RouterLink,
    NzButtonModule,
    NzCardModule,
    NzInputModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  providers: [WtsWorkOrdersStore],
  styleUrl: './workshop-tire-shop.scss',
  template: `
    <app-page-header [title]="'PAGE_TITLE.WTS_WORK_ORDERS' | translate"></app-page-header>

    <nz-card>
      <div class="toolbar">
        <label class="field grow">
          <span>{{ T + '.btn.search' | translate }}</span>
          <input
            nz-input
            data-test="order-search"
            [ngModel]="search()"
            (ngModelChange)="search.set($event)"
            (keyup.enter)="reload()"
          />
        </label>
        <label class="field">
          <span>{{ T + '.general.status' | translate }}</span>
          <nz-select
            nzAllowClear
            class="wts-select"
            data-test="order-status"
            [ngModel]="status()"
            (ngModelChange)="status.set($event ?? null); reload()"
          >
            @for (item of statuses; track item) {
              <nz-option
                [nzValue]="item"
                [nzLabel]="T + '.enum.WORK_ORDER_STATUS.' + item | translate"
              ></nz-option>
            }
          </nz-select>
        </label>
        <button nz-button type="button" (click)="reload()">
          {{ T + '.btn.search' | translate }}
        </button>
        <a
          nz-button
          nzType="primary"
          data-test="new-order"
          routerLink="/workshop-tire-shop/work-orders/new"
          >{{ T + '.btn.newWorkOrder' | translate }}</a
        >
      </div>
      <nz-spin [nzSpinning]="store.loading()">
        <nz-table
          #table
          nzSize="small"
          data-test="orders"
          [nzFrontPagination]="false"
          [nzData]="store.orders()"
          [nzTotal]="store.meta()?.total ?? 0"
          [nzPageSize]="store.meta()?.per_page ?? 25"
          [nzPageIndex]="store.meta()?.current_page ?? 1"
          (nzPageIndexChange)="page($event)"
        >
          <thead>
            <tr>
              <th>{{ T + '.order.number' | translate }}</th>
              <th>{{ T + '.order.vehicle' | translate }}</th>
              <th>{{ T + '.order.customer' | translate }}</th>
              <th>{{ T + '.order.serviceKind' | translate }}</th>
              <th>{{ T + '.order.start' | translate }}</th>
              <th>{{ T + '.general.status' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (order of table.data; track order.id) {
              <tr [attr.data-test]="'order-' + order.order_number">
                <td>
                  <a [routerLink]="['/workshop-tire-shop/work-orders', order.id]">{{
                    order.order_number
                  }}</a>
                </td>
                <td>{{ order.license_plate }}</td>
                <td>{{ order.customer_name }}</td>
                <td>{{ T + '.enum.BAY_TYPE.' + order.service_kind | translate }}</td>
                <td>{{ order.scheduled_start | date: 'short' }}</td>
                <td>
                  <nz-tag [nzColor]="statusColor(order.status)">{{
                    T + '.enum.WORK_ORDER_STATUS.' + order.status | translate
                  }}</nz-tag>
                </td>
              </tr>
            } @empty {
              <tr>
                <td colspan="6">{{ T + '.general.noResults' | translate }}</td>
              </tr>
            }
          </tbody>
        </nz-table>
      </nz-spin>
    </nz-card>
  `,
})
export class WtsWorkOrdersComponent implements OnInit {
  protected readonly store = inject(WtsWorkOrdersStore);

  protected readonly T = T;
  protected readonly statuses = WTS_WORK_ORDER_STATUSES;
  protected readonly statusColor = workOrderColor;
  protected readonly search = signal('');
  protected readonly status = signal<WtsWorkOrderStatus | null>(null);

  ngOnInit(): void {
    void this.store.load();
  }

  protected reload(): Promise<void> {
    return this.store.load({
      ...this.store.filters(),
      search: this.search().trim(),
      status: this.status() ?? '',
      page: 1,
    });
  }

  protected page(index: number): Promise<void> {
    return this.store.load({ ...this.store.filters(), page: index });
  }
}
