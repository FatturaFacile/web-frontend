import { Component, inject, OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NzTableModule } from 'ng-zorro-antd/table';
import { SUPPLIER_AREA_PATH } from '../../core/supplier-area.config';
import { SupplierFormat } from '../../core/supplier-format';
import { SupplierTranslatePipe } from '../../core/supplier-translator.service';
import { OrdersStore } from '../../state/orders.store';
import { orderStatusColor } from '../../ui/colors';
import { SupplierStateComponent, SupplierTagComponent } from '../../ui/supplier-ui.components';

/** `/supplier-area/orders`: the purchase orders the buyer sent to the supplier. */
@Component({
  selector: 'app-supplier-orders-list-page',
  imports: [NzTableModule, RouterLink, SupplierTranslatePipe, SupplierStateComponent, SupplierTagComponent],
  providers: [OrdersStore],
  template: `
    <h1>{{ 'SUPPLIER_ORDERS.NAV.ORDERS' | st }}</h1>
    <app-supplier-state
      [loading]="store.ordersLoading()"
      [error]="store.ordersError()"
      [empty]="store.orders().length === 0"
      emptyKey="SUPPLIER_ORDERS.WORKSPACE.NO_ORDERS"
      (retry)="store.loadOrders()"
    >
      <nz-table #table [nzData]="store.orders()" nzSize="middle" [nzPageSize]="25">
        <thead>
          <tr>
            <th scope="col">{{ 'SUPPLIER_ORDERS.WORKSPACE.ORDER_NUMBER' | st }}</th>
            <th scope="col">{{ 'SUPPLIER_ORDERS.WORKSPACE.STATUS' | st }}</th>
            <th scope="col">{{ 'SUPPLIER_ORDERS.WORKSPACE.DATE' | st }}</th>
            <th scope="col">{{ 'SUPPLIER_ORDERS.WORKSPACE.EXPECTED_DELIVERY' | st }}</th>
            <th scope="col">{{ 'SUPPLIER_ORDERS.WORKSPACE.TOTAL_NET' | st }}</th>
            <th scope="col">{{ 'SUPPLIER_ORDERS.WORKSPACE.TOTAL_GROSS' | st }}</th>
          </tr>
        </thead>
        <tbody>
          @for (order of table.data; track order.id) {
            <tr>
              <td>
                <a [routerLink]="base + '/orders/' + order.id">{{ order.orderNumber }}</a>
              </td>
              <td>
                <app-supplier-tag
                  prefix="SUPPLIER_ORDERS.ORDER_STATUS"
                  [value]="order.status"
                  [color]="statusColor(order.status)"
                  [upper]="true"
                />
              </td>
              <td>{{ fmt.date(order.date) }}</td>
              <td>{{ fmt.date(order.expectedDeliveryDate) }}</td>
              <td>{{ fmt.money(order.totalNet, order.currency) }}</td>
              <td>{{ fmt.money(order.totalGross, order.currency) }}</td>
            </tr>
          }
        </tbody>
      </nz-table>
    </app-supplier-state>
  `,
  styles: `
    h1 {
      margin-bottom: 16px;
      font-size: 22px;
    }
  `,
})
export class SupplierOrdersListPageComponent implements OnInit {
  protected readonly store = inject(OrdersStore);
  protected readonly fmt = inject(SupplierFormat);
  protected readonly base = SUPPLIER_AREA_PATH;
  protected readonly statusColor = orderStatusColor;

  ngOnInit(): void {
    void this.store.loadOrders();
  }
}
