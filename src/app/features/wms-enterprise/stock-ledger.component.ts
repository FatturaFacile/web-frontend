import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  InventoryItemOption,
  InventoryValuationApiService,
  WePageMeta,
  WeMovement,
  WeQuant,
  WmsEnterpriseApiService,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { WeFeedbackComponent } from './we-shared.components';
import { WeLookupStore } from './we.stores';
import { failure, trimQuantity, WeFeedback } from './we.util';

const EMPTY_META: WePageMeta = { current_page: 1, last_page: 1, per_page: 25, total: 0 };

/** Types of the ledger movements the enterprise WMS posts or reads. */
const MOVEMENT_TYPES = [
  'receipt',
  'putaway',
  'load_unit_move',
  'shipment',
  'transfer',
  'pick',
  'adjustment',
] as const;

/**
 * Multi-dimensional stock inquiry (by warehouse, bin, SKU, lot, availability) and the immutable movement ledger. Cycle
 * counting and replenishment have their own screens of the inventory module, linked from here.
 */
@Component({
  selector: 'app-we-stock-ledger',
  imports: [
    DatePipe,
    DecimalPipe,
    FormsModule,
    RouterLink,
    NzButtonModule,
    NzCardModule,
    NzCheckboxModule,
    NzSelectModule,
    NzTableModule,
    NzTabsModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
    WeFeedbackComponent,
  ],
  styleUrl: './we.scss',
  template: `
    <app-page-header
      [title]="'WMSENT.UI.stock.title' | translate"
      [subtitle]="'WMSENT.UI.stock.subtitle' | translate"
    ></app-page-header>

    <app-we-feedback [feedback]="feedback()" (closed)="feedback.set(null)"></app-we-feedback>

    <div class="toolbar">
      <div class="field">
        <label for="we-stock-warehouse">{{ 'WMSENT.UI.common.warehouse' | translate }}</label>
        <nz-select
          id="we-stock-warehouse"
          style="min-width: 240px"
          [ngModel]="warehouseId()"
          (ngModelChange)="warehouseId.set($event); reload()"
          nzAllowClear
        >
          @for (option of lookups.warehouses(); track option.id) {
            <nz-option [nzValue]="option.id" [nzLabel]="option.label"></nz-option>
          }
        </nz-select>
      </div>
      <div class="field">
        <label for="we-stock-item">{{ 'WMSENT.UI.stock.item' | translate }}</label>
        <nz-select
          id="we-stock-item"
          style="min-width: 260px"
          [ngModel]="itemId()"
          (ngModelChange)="itemId.set($event); reload()"
          nzShowSearch
          nzServerSearch
          nzAllowClear
          (nzOnSearch)="searchItems($event)"
        >
          @for (item of itemOptions(); track item.id) {
            <nz-option
              [nzValue]="item.id"
              [nzLabel]="item.sku + ' · ' + (item.name ?? '')"
            ></nz-option>
          }
        </nz-select>
      </div>
      <label
        for="we-stock-available"
        nzId="we-stock-available"
        nz-checkbox
        [ngModel]="availableOnly()"
        (ngModelChange)="availableOnly.set($event); reload()"
        >{{ 'WMSENT.UI.stock.availableOnly' | translate }}</label
      >
      <div class="spacer"></div>
      <a nz-button routerLink="/inventory/counting"
        ><i class="fa-solid fa-clipboard-check" aria-hidden="true"></i>
        {{ 'WMSENT.UI.stock.counting' | translate }}</a
      >
      <a nz-button routerLink="/inventory/replenishment"
        ><i class="fa-solid fa-arrows-rotate" aria-hidden="true"></i>
        {{ 'WMSENT.UI.stock.replenishment' | translate }}</a
      >
    </div>

    <nz-tabs>
      <nz-tab [nzTitle]="'WMSENT.UI.stock.balances' | translate">
        <nz-table
          #quantTable
          [nzData]="quants()"
          [nzLoading]="loading()"
          [nzFrontPagination]="false"
          [nzTotal]="quantMeta().total"
          [nzPageIndex]="quantMeta().current_page"
          [nzPageSize]="quantMeta().per_page"
          nzSize="small"
          (nzPageIndexChange)="loadQuants($event)"
        >
          <thead>
            <tr>
              <th>{{ 'WMSENT.UI.stock.item' | translate }}</th>
              <th>{{ 'WMSENT.UI.units.location' | translate }}</th>
              <th>{{ 'WMSENT.UI.units.lot' | translate }}</th>
              <th>{{ 'WMSENT.UI.stock.onHand' | translate }}</th>
              <th>{{ 'WMSENT.UI.stock.reserved' | translate }}</th>
              <th>{{ 'WMSENT.UI.stock.available' | translate }}</th>
              <th>{{ 'WMSENT.UI.common.status' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (quant of quantTable.data; track quant.id) {
              <tr>
                <td>
                  {{ quant.item?.sku }} <span class="hint">{{ quant.item?.name }}</span>
                </td>
                <td>{{ quant.bin?.code ?? quant.warehouse_bin_id }}</td>
                <td>{{ quant.lot?.lot_number ?? '-' }}</td>
                <td>{{ trim(quant.quantity) }}</td>
                <td>{{ trim(quant.reserved_quantity) }}</td>
                <td>{{ trim(quant.available_quantity) }}</td>
                <td>
                  <nz-tag [nzColor]="statusColor(quant)">{{
                    'WMSENT.V.stock_' + statusOf(quant) | translate
                  }}</nz-tag>
                </td>
              </tr>
            } @empty {
              <tr>
                <td colspan="7" class="hint">{{ 'WMSENT.UI.stock.empty' | translate }}</td>
              </tr>
            }
          </tbody>
        </nz-table>
      </nz-tab>

      <nz-tab [nzTitle]="'WMSENT.UI.stock.ledger' | translate">
        <div class="toolbar">
          <div class="field">
            <label for="we-stock-type">{{ 'WMSENT.UI.stock.movementType' | translate }}</label>
            <nz-select
              id="we-stock-type"
              style="min-width: 200px"
              [ngModel]="movementType()"
              (ngModelChange)="movementType.set($event); reload()"
              nzAllowClear
            >
              @for (type of movementTypes; track type) {
                <nz-option
                  [nzValue]="type"
                  [nzLabel]="'WMSENT.V.movement_' + type | translate"
                ></nz-option>
              }
            </nz-select>
          </div>
        </div>
        <nz-table
          #movementTable
          [nzData]="movements()"
          [nzLoading]="loading()"
          [nzFrontPagination]="false"
          [nzTotal]="movementMeta().total"
          [nzPageIndex]="movementMeta().current_page"
          [nzPageSize]="movementMeta().per_page"
          nzSize="small"
          (nzPageIndexChange)="loadMovements($event)"
        >
          <thead>
            <tr>
              <th>{{ 'WMSENT.UI.common.date' | translate }}</th>
              <th>{{ 'WMSENT.UI.stock.movementType' | translate }}</th>
              <th>{{ 'WMSENT.UI.stock.item' | translate }}</th>
              <th>{{ 'WMSENT.UI.stock.from' | translate }}</th>
              <th>{{ 'WMSENT.UI.stock.to' | translate }}</th>
              <th>{{ 'WMSENT.UI.units.quantity' | translate }}</th>
              <th>{{ 'WMSENT.UI.stock.value' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (movement of movementTable.data; track movement.id) {
              <tr>
                <td>{{ movement.created_at | date: 'short' }}</td>
                <td>{{ movement.movement_type }}</td>
                <td>{{ movement.item?.sku }}</td>
                <td>{{ movement.source_bin?.code ?? '-' }}</td>
                <td>{{ movement.destination_bin?.code ?? '-' }}</td>
                <td>{{ trim(movement.signed_quantity) }}</td>
                <td>{{ movement.total_valuation | number: '1.2-2' }}</td>
              </tr>
            } @empty {
              <tr>
                <td colspan="7" class="hint">{{ 'WMSENT.UI.stock.emptyLedger' | translate }}</td>
              </tr>
            }
          </tbody>
        </nz-table>
      </nz-tab>
    </nz-tabs>
  `,
})
export class StockLedgerComponent implements OnInit {
  protected readonly lookups = inject(WeLookupStore);
  private readonly api = inject(WmsEnterpriseApiService);
  private readonly items = inject(InventoryValuationApiService);
  private readonly route = inject(ActivatedRoute);

  protected readonly movementTypes = MOVEMENT_TYPES;
  protected readonly warehouseId = signal<string | undefined>(undefined);
  protected readonly itemId = signal<string | undefined>(undefined);
  protected readonly movementType = signal<string | undefined>(undefined);
  protected readonly availableOnly = signal(false);
  protected readonly itemOptions = signal<InventoryItemOption[]>([]);

  protected readonly quants = signal<WeQuant[]>([]);
  protected readonly quantMeta = signal<WePageMeta>(EMPTY_META);
  protected readonly movements = signal<WeMovement[]>([]);
  protected readonly movementMeta = signal<WePageMeta>(EMPTY_META);
  protected readonly loading = signal(false);
  protected readonly feedback = signal<WeFeedback | null>(null);
  private binId: string | undefined;

  ngOnInit(): void {
    void this.lookups.load();
    this.binId = this.route.snapshot.queryParamMap.get('bin') ?? undefined;
    void this.searchItems('');
    this.reload();
  }

  protected trim(value: string | number | null | undefined): string {
    return trimQuantity(value);
  }

  /** The stock status of a balance: blocked and quarantined lots, reserved, damaged, else available. */
  protected statusOf(quant: WeQuant): string {
    if (quant.lot?.compliance_status !== undefined && quant.lot.compliance_status !== 'released') {
      return 'blocked';
    }
    if (quant.lot?.is_quarantined === true) {
      return 'quarantine';
    }
    return quant.reserved_quantity > 0 ? 'reserved' : 'available';
  }

  protected statusColor(quant: WeQuant): string {
    switch (this.statusOf(quant)) {
      case 'blocked':
        return 'error';
      case 'quarantine':
        return 'warning';
      case 'reserved':
        return 'blue';
      default:
        return 'success';
    }
  }

  protected async searchItems(term: string): Promise<void> {
    this.itemOptions.set(await firstValueFrom(this.items.searchItems(term || undefined)));
  }

  protected reload(): void {
    void this.loadQuants(1);
    void this.loadMovements(1);
  }

  protected async loadQuants(page: number): Promise<void> {
    this.loading.set(true);
    try {
      const result = await firstValueFrom(
        this.api.listQuants({
          warehouse_id: this.warehouseId(),
          warehouse_bin_id: this.binId,
          stock_item_id: this.itemId(),
          available_only: this.availableOnly() || undefined,
          page,
        }),
      );
      this.quants.set(result.data);
      this.quantMeta.set(result.meta);
    } catch (error) {
      this.feedback.set(failure(error, 'WMSENT.UI.error.load'));
    } finally {
      this.loading.set(false);
    }
  }

  protected async loadMovements(page: number): Promise<void> {
    try {
      const result = await firstValueFrom(
        this.api.listMovements({
          warehouse_id: this.warehouseId(),
          stock_item_id: this.itemId(),
          movement_type: this.movementType(),
          page,
        }),
      );
      this.movements.set(result.data);
      this.movementMeta.set(result.meta);
    } catch (error) {
      this.feedback.set(failure(error, 'WMSENT.UI.error.load'));
    }
  }
}
