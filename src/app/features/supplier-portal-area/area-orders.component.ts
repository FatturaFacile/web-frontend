import { ChangeDetectionStrategy, Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { AreaRecord, SupplierPortalAreaApiService } from '@core';
import { TranslatePipe } from '@shared';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { CONFIRMATION_STATES, statusStyle, text } from './supplier-area.utils';

/** The purchase orders sent to the supplier, with where each stands in the confirmation. */
@Component({
  selector: 'app-area-orders',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NzAlertModule, NzEmptyModule, NzTableModule, NzTagModule, RouterLink, TranslatePipe],
  template: `
    <h2>{{ 'SUPPLIER_AREA.ORDERS_TITLE' | translate }}</h2>
    @if (error()) {
      <nz-alert nzType="error" nzShowIcon [nzMessage]="'SUPPLIER_AREA.LOAD_ERROR' | translate" />
    }
    <nz-table #table [nzData]="orders()" [nzLoading]="loading()" [nzShowPagination]="false" nzSize="small">
      <thead>
        <tr>
          <th>{{ 'SUPPLIER_AREA.ORDER_NUMBER' | translate }}</th>
          <th>{{ 'SUPPLIER_AREA.DATE' | translate }}</th>
          <th>{{ 'SUPPLIER_AREA.EXPECTED_DELIVERY' | translate }}</th>
          <th>{{ 'SUPPLIER_AREA.TOTAL' | translate }}</th>
          <th>{{ 'SUPPLIER_AREA.STATUS' | translate }}</th>
          <th></th>
        </tr>
      </thead>
      <tbody>
        @for (order of table.data; track order['id']) {
          <tr>
            <td>{{ text(order, 'order_number') }}</td>
            <td>{{ text(order, 'date') }}</td>
            <td>{{ text(order, 'expected_delivery_date') }}</td>
            <td>{{ text(order, 'total_gross') }} {{ text(order, 'currency') }}</td>
            <td><nz-tag [nzColor]="style(order).color">{{ style(order).label | translate }}</nz-tag></td>
            <td><a [routerLink]="['/supplier-portal-area/orders', order['id']]">{{ 'SUPPLIER_AREA.OPEN' | translate }}</a></td>
          </tr>
        }
      </tbody>
    </nz-table>
    @if (!loading() && orders().length === 0) {
      <nz-empty [nzNotFoundContent]="'SUPPLIER_AREA.ORDERS_EMPTY' | translate" />
    }
  `,
})
export class AreaOrdersComponent implements OnInit {
  private readonly api = inject(SupplierPortalAreaApiService);
  private readonly destroyRef = inject(DestroyRef);

  readonly orders = signal<AreaRecord[]>([]);
  readonly loading = signal(true);
  readonly error = signal(false);
  readonly text = text;

  style(order: AreaRecord) {
    return statusStyle(CONFIRMATION_STATES, order['confirmation_state']);
  }

  ngOnInit(): void {
    this.api
      .getPurchaseOrders()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.orders.set(res.data);
          this.loading.set(false);
        },
        error: () => {
          this.error.set(true);
          this.loading.set(false);
        },
      });
  }
}
