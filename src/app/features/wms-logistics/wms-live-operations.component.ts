import { DatePipe } from '@angular/common';
import { Component, input } from '@angular/core';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { WmsDashboard } from '@core';
import { TranslatePipe } from '@shared';
import { WlTagComponent } from './wl-tag.component';
import { dockColor, dockIcon, expiryColor } from './wms-logistics.util';

/**
 * The live part of the warehouse dashboard: dock bay status, stock alerts (low stock against the reorder rules, expiring
 * lots, quarantined stock), the inbound queue (expected ASNs, open receipts, goods in transit) and the outbound queue
 * (orders waiting to be waved, picked, packed and shipped).
 */
@Component({
  selector: 'app-wms-live-operations',
  imports: [
    DatePipe,
    NzCardModule,
    NzEmptyModule,
    NzStatisticModule,
    NzTableModule,
    NzTagModule,
    TranslatePipe,
    WlTagComponent,
  ],
  template: `
    @let data = dashboard();

    <nz-card [nzTitle]="'WMSLOG.UI.dash.docks.title' | translate" class="live-card" data-test="dash-docks">
      <div class="live-stats">
        <nz-statistic [nzTitle]="'WMSLOG.V.free' | translate" [nzValue]="data.dock_bays.totals.free"></nz-statistic>
        <nz-statistic [nzTitle]="'WMSLOG.V.occupied' | translate" [nzValue]="data.dock_bays.totals.occupied"></nz-statistic>
        <nz-statistic [nzTitle]="'WMSLOG.V.blocked' | translate" [nzValue]="data.dock_bays.totals.blocked"></nz-statistic>
      </div>
      @if (data.dock_bays.doors.length === 0) {
        <nz-empty [nzNotFoundContent]="'WMSLOG.UI.dash.docks.none' | translate"></nz-empty>
      } @else {
        <div class="bay-grid">
          @for (door of data.dock_bays.doors; track door.door_id) {
            <div class="bay" [attr.data-status]="door.status">
              <div class="bay-head">
                <strong class="mono">{{ door.code }}</strong>
                <app-wl-tag [value]="door.status" [color]="dockColor(door.status)" [icon]="dockIcon(door.status)" />
              </div>
              <div class="hint">{{ 'WMSLOG.V.dir_' + door.direction | translate }}</div>
              @if (door.current; as current) {
                <div>
                  {{ 'WMSLOG.UI.dash.docks.current' | translate }}: {{ current.carrier_name }}
                  @if (current.reference) {
                    · {{ current.reference }}
                  }
                </div>
              }
              @if (door.next; as next) {
                <div class="hint">
                  {{ 'WMSLOG.UI.dash.docks.next' | translate }}: {{ next.carrier_name }} ·
                  {{ next.starts_at | date: 'short' }}
                </div>
              }
            </div>
          }
        </div>
      }
    </nz-card>

    <nz-card [nzTitle]="'WMSLOG.UI.dash.stock.title' | translate" class="live-card" data-test="dash-stock">
      <div class="live-stats">
        <nz-statistic [nzTitle]="'WMSLOG.UI.dash.stock.low' | translate" [nzValue]="data.stock_alerts.totals.low_stock"></nz-statistic>
        <nz-statistic [nzTitle]="'WMSLOG.UI.dash.stock.critical' | translate" [nzValue]="data.stock_alerts.totals.critical"></nz-statistic>
        <nz-statistic [nzTitle]="'WMSLOG.UI.dash.stock.expiring' | translate" [nzValue]="data.stock_alerts.totals.expiring_lots"></nz-statistic>
        <nz-statistic [nzTitle]="'WMSLOG.UI.dash.stock.expired' | translate" [nzValue]="data.stock_alerts.totals.expired_lots"></nz-statistic>
        <nz-statistic [nzTitle]="'WMSLOG.UI.dash.stock.quarantined' | translate" [nzValue]="data.stock_alerts.totals.quarantined"></nz-statistic>
      </div>

      <h4>{{ 'WMSLOG.UI.dash.stock.lowTitle' | translate }}</h4>
      <nz-table nzSize="small" [nzData]="data.stock_alerts.low_stock" [nzShowPagination]="false" [nzNoResult]="none">
        <thead>
          <tr>
            <th>{{ 'WMSLOG.UI.profile.sku' | translate }}</th>
            <th>{{ 'WMSLOG.UI.field.name' | translate }}</th>
            <th>{{ 'WMSLOG.UI.dash.col.warehouse' | translate }}</th>
            <th>{{ 'WMSLOG.UI.dash.col.available' | translate }}</th>
            <th>{{ 'WMSLOG.UI.dash.col.reorder' | translate }}</th>
            <th>{{ 'WMSLOG.UI.column.status' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (row of data.stock_alerts.low_stock; track row.stock_item_id + row.warehouse_id) {
            <tr>
              <td class="mono">{{ row.sku }}</td>
              <td>{{ row.name }}</td>
              <td>{{ row.warehouse_name ?? '-' }}</td>
              <td>{{ row.available }}</td>
              <td>{{ row.reorder_point }}</td>
              <td>
                <app-wl-tag
                  [value]="row.level"
                  [color]="row.level === 'critical' ? 'error' : 'warning'"
                  [icon]="row.level === 'critical' ? 'fa-solid fa-circle-exclamation' : 'fa-solid fa-triangle-exclamation'"
                />
              </td>
            </tr>
          }
        </tbody>
      </nz-table>

      <h4>{{ 'WMSLOG.UI.dash.stock.expiringTitle' | translate }}</h4>
      <nz-table nzSize="small" [nzData]="data.stock_alerts.expiring_lots" [nzShowPagination]="false" [nzNoResult]="none">
        <thead>
          <tr>
            <th>{{ 'WMSLOG.UI.profile.sku' | translate }}</th>
            <th>{{ 'WMSLOG.UI.dash.col.lot' | translate }}</th>
            <th>{{ 'WMSLOG.UI.dash.col.expires' | translate }}</th>
            <th>{{ 'WMSLOG.UI.dash.col.daysLeft' | translate }}</th>
            <th>{{ 'WMSLOG.UI.dash.col.quantity' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (row of data.stock_alerts.expiring_lots; track row.lot_id) {
            <tr>
              <td class="mono">{{ row.sku }}</td>
              <td class="mono">{{ row.lot_number }}</td>
              <td>{{ row.expires_on }}</td>
              <td>
                <nz-tag [nzColor]="expiryColor(row.days_left)">
                  @if (row.days_left < 0) {
                    {{ 'WMSLOG.UI.dash.stock.expiredTag' | translate }}
                  } @else {
                    {{ row.days_left }}
                  }
                </nz-tag>
              </td>
              <td>{{ row.quantity }}</td>
            </tr>
          }
        </tbody>
      </nz-table>

      <h4>{{ 'WMSLOG.UI.dash.stock.quarantinedTitle' | translate }}</h4>
      <nz-table nzSize="small" [nzData]="data.stock_alerts.quarantined" [nzShowPagination]="false" [nzNoResult]="none">
        <thead>
          <tr>
            <th>{{ 'WMSLOG.UI.profile.sku' | translate }}</th>
            <th>{{ 'WMSLOG.UI.dash.col.lot' | translate }}</th>
            <th>{{ 'WMSLOG.UI.dash.col.quantity' | translate }}</th>
            <th>{{ 'WMSLOG.UI.dash.col.reason' | translate }}</th>
            <th>{{ 'WMSLOG.UI.dash.col.since' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (row of data.stock_alerts.quarantined; track row.stock_item_id + (row.lot_id ?? '')) {
            <tr>
              <td class="mono">{{ row.sku }}</td>
              <td class="mono">{{ row.lot_number ?? '-' }}</td>
              <td>{{ row.quantity }}</td>
              <td>{{ row.reason ?? '-' }}</td>
              <td>{{ row.since ? (row.since | date: 'short') : '-' }}</td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-card>

    <nz-card [nzTitle]="'WMSLOG.UI.dash.inbound.title' | translate" class="live-card" data-test="dash-inbound">
      <div class="live-stats">
        <nz-statistic [nzTitle]="'WMSLOG.UI.dash.inbound.asns' | translate" [nzValue]="data.inbound_queue.totals.asns"></nz-statistic>
        <nz-statistic [nzTitle]="'WMSLOG.UI.dash.inbound.overdue' | translate" [nzValue]="data.inbound_queue.totals.asns_overdue"></nz-statistic>
        <nz-statistic [nzTitle]="'WMSLOG.UI.dash.inbound.receipts' | translate" [nzValue]="data.inbound_queue.totals.receipts"></nz-statistic>
        <nz-statistic [nzTitle]="'WMSLOG.UI.dash.inbound.inTransit' | translate" [nzValue]="data.inbound_queue.totals.in_transit"></nz-statistic>
        <nz-statistic [nzTitle]="'WMSLOG.UI.dash.inbound.units' | translate" [nzValue]="data.inbound_queue.totals.units_in_transit"></nz-statistic>
      </div>

      <h4>{{ 'WMSLOG.UI.dash.inbound.asns' | translate }}</h4>
      <nz-table nzSize="small" [nzData]="data.inbound_queue.asns" [nzShowPagination]="false" [nzNoResult]="none">
        <thead>
          <tr>
            <th>{{ 'WMSLOG.UI.dash.col.asn' | translate }}</th>
            <th>{{ 'WMSLOG.UI.dash.col.ddt' | translate }}</th>
            <th>{{ 'WMSLOG.UI.dash.col.carrier' | translate }}</th>
            <th>{{ 'WMSLOG.UI.dash.col.expected' | translate }}</th>
            <th>{{ 'WMSLOG.UI.dash.col.packages' | translate }}</th>
            <th>{{ 'WMSLOG.UI.column.status' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (row of data.inbound_queue.asns; track row.id) {
            <tr>
              <td class="mono">{{ row.asn_number }}</td>
              <td>{{ row.supplier_ddt_number }}</td>
              <td>{{ row.carrier_name ?? '-' }}</td>
              <td>{{ row.expected_arrival_date ?? '-' }}</td>
              <td>{{ row.packages_count ?? '-' }}</td>
              <td>
                @if (row.is_overdue) {
                  <app-wl-tag value="overdue" color="error" icon="fa-solid fa-clock" />
                } @else {
                  <app-wl-tag [value]="'asn_' + row.status" color="processing" icon="fa-solid fa-truck" />
                }
              </td>
            </tr>
          }
        </tbody>
      </nz-table>

      <h4>{{ 'WMSLOG.UI.dash.inbound.receipts' | translate }}</h4>
      <nz-table nzSize="small" [nzData]="data.inbound_queue.receipts" [nzShowPagination]="false" [nzNoResult]="none">
        <thead>
          <tr>
            <th>{{ 'WMSLOG.UI.dash.col.receipt' | translate }}</th>
            <th>{{ 'WMSLOG.UI.dash.col.arrival' | translate }}</th>
            <th>{{ 'WMSLOG.UI.dash.col.carrier' | translate }}</th>
            <th>{{ 'WMSLOG.UI.dash.col.packages' | translate }}</th>
            <th>{{ 'WMSLOG.UI.column.status' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (row of data.inbound_queue.receipts; track row.id) {
            <tr>
              <td class="mono">{{ row.receipt_number }}</td>
              <td>{{ row.arrival_date }}</td>
              <td>{{ row.carrier_name ?? '-' }}</td>
              <td>{{ row.package_count }}</td>
              <td><app-wl-tag [value]="'receipt_' + row.status" color="default" icon="fa-solid fa-dolly" /></td>
            </tr>
          }
        </tbody>
      </nz-table>

      <h4>{{ 'WMSLOG.UI.dash.inbound.inTransit' | translate }}</h4>
      <nz-table nzSize="small" [nzData]="data.inbound_queue.in_transit" [nzShowPagination]="false" [nzNoResult]="none">
        <thead>
          <tr>
            <th>{{ 'WMSLOG.UI.dash.col.transfer' | translate }}</th>
            <th>{{ 'WMSLOG.UI.dash.col.from' | translate }}</th>
            <th>{{ 'WMSLOG.UI.dash.col.to' | translate }}</th>
            <th>{{ 'WMSLOG.UI.dash.col.shipped' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (row of data.inbound_queue.in_transit; track row.id) {
            <tr>
              <td class="mono">{{ row.transfer_number }}</td>
              <td>{{ row.source_warehouse ?? '-' }}</td>
              <td>{{ row.destination_warehouse ?? '-' }}</td>
              <td>{{ row.shipped_at ? (row.shipped_at | date: 'short') : '-' }}</td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-card>

    <nz-card [nzTitle]="'WMSLOG.UI.dash.outbound.title' | translate" class="live-card" data-test="dash-outbound">
      <div class="live-stats">
        <nz-statistic [nzTitle]="'WMSLOG.UI.dash.outbound.awaitingWave' | translate" [nzValue]="data.outbound_queue.totals.awaiting_wave"></nz-statistic>
        <nz-statistic [nzTitle]="'WMSLOG.UI.dash.outbound.awaitingPick' | translate" [nzValue]="data.outbound_queue.totals.awaiting_pick"></nz-statistic>
        <nz-statistic [nzTitle]="'WMSLOG.UI.dash.outbound.awaitingPack' | translate" [nzValue]="data.outbound_queue.totals.awaiting_pack"></nz-statistic>
        <nz-statistic [nzTitle]="'WMSLOG.UI.dash.outbound.awaitingShip' | translate" [nzValue]="data.outbound_queue.totals.awaiting_ship"></nz-statistic>
      </div>

      <h4>{{ 'WMSLOG.UI.dash.outbound.orders' | translate }}</h4>
      <nz-table nzSize="small" [nzData]="data.outbound_queue.orders" [nzShowPagination]="false" [nzNoResult]="none">
        <thead>
          <tr>
            <th>{{ 'WMSLOG.UI.dash.col.order' | translate }}</th>
            <th>{{ 'WMSLOG.UI.dash.col.wave' | translate }}</th>
            <th>{{ 'WMSLOG.UI.dash.col.stage' | translate }}</th>
            <th>{{ 'WMSLOG.UI.dash.col.since' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (row of data.outbound_queue.orders; track row.wave_id + row.sales_order_id) {
            <tr>
              <td class="mono">{{ row.order_number ?? '-' }}</td>
              <td class="mono">{{ row.wave_number ?? '-' }}</td>
              <td>
                <app-wl-tag
                  [value]="'stage_' + row.stage"
                  [color]="row.stage === 'pick' ? 'processing' : 'purple'"
                  [icon]="row.stage === 'pick' ? 'fa-solid fa-route' : 'fa-solid fa-box-open'"
                />
              </td>
              <td>{{ row.since ? (row.since | date: 'short') : '-' }}</td>
            </tr>
          }
        </tbody>
      </nz-table>

      <h4>{{ 'WMSLOG.UI.dash.outbound.shipments' | translate }}</h4>
      <nz-table nzSize="small" [nzData]="data.outbound_queue.shipments" [nzShowPagination]="false" [nzNoResult]="none">
        <thead>
          <tr>
            <th>{{ 'WMSLOG.UI.dash.col.shipment' | translate }}</th>
            <th>{{ 'WMSLOG.UI.dash.col.planned' | translate }}</th>
            <th>{{ 'WMSLOG.UI.dash.col.parcels' | translate }}</th>
            <th>{{ 'WMSLOG.UI.dash.col.pallets' | translate }}</th>
            <th>{{ 'WMSLOG.UI.column.status' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (row of data.outbound_queue.shipments; track row.id) {
            <tr>
              <td class="mono">{{ row.shipment_number }}</td>
              <td>{{ row.planned_at ? (row.planned_at | date: 'short') : '-' }}</td>
              <td>{{ row.parcels_count }}</td>
              <td>{{ row.pallets_count }}</td>
              <td><app-wl-tag [value]="'shipment_' + row.status" color="default" icon="fa-solid fa-truck-fast" /></td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-card>

    <ng-template #none>
      <span class="hint">{{ 'WMSLOG.UI.dash.none' | translate }}</span>
    </ng-template>
  `,
  styles: [
    `
      .live-card {
        margin-bottom: 16px;
      }
      .live-stats {
        display: flex;
        flex-wrap: wrap;
        gap: 32px;
        margin-bottom: 16px;
      }
      .bay-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
        gap: 12px;
      }
      .bay {
        display: flex;
        flex-direction: column;
        gap: 4px;
        padding: 12px;
        border: 1px solid var(--ff-color-border, var(--ant-color-border));
        border-radius: 8px;
      }
      .bay-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      h4 {
        margin: 16px 0 8px;
      }
    `,
  ],
})
export class WmsLiveOperationsComponent {
  /** The dashboard payload of the API. */
  readonly dashboard = input.required<WmsDashboard>();

  protected readonly dockColor = dockColor;
  protected readonly dockIcon = dockIcon;
  protected readonly expiryColor = expiryColor;
}
