import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import {
  WP_CART_STATUSES,
  WP_DELIVERY_PRIORITIES,
  WP_SCALE_MODES,
  WP_STRATEGIES,
  WpCart,
  WpCartPayload,
  WpRule,
  WpRulePayload,
  WpStation,
  WpStationPayload,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { PickingSettingsStore, WavePickingLookupStore } from './wms-picking.stores';
import { WpTagComponent } from './wp-tag.component';

/** Splits a comma separated field into trimmed, non-empty values. */
const splitList = (value: string): string[] =>
  value
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part !== '');

/** Wave rules, picking carts (with printable compartment barcodes) and packing stations. */
@Component({
  selector: 'app-picking-settings',
  imports: [
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSwitchModule,
    NzTableModule,
    NzTabsModule,
    PageHeaderComponent,
    TranslatePipe,
    WpTagComponent,
  ],
  providers: [PickingSettingsStore],
  styleUrl: './wms-picking.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.WMS_PICKING_SETTINGS' | translate"
      [subtitle]="'WMSPICK.UI.settings.subtitle' | translate"
    ></app-page-header>

    @if (store.feedback(); as f) {
      <nz-alert
        class="feedback"
        data-test="settings-feedback"
        [nzType]="f.type"
        nzShowIcon
        [nzMessage]="f.text ?? (f.key | translate: f.params)"
      ></nz-alert>
    }

    <nz-tabs>
      <nz-tab [nzTitle]="'WMSPICK.UI.settings.rules' | translate">
        <div class="toolbar">
          <button nz-button nzType="primary" data-test="rule-new" (click)="editRule(null)">
            {{ 'WMSPICK.UI.settings.newRule' | translate }}
          </button>
        </div>
        <nz-table
          #rules
          nzSize="small"
          data-test="rules-table"
          [nzData]="store.rules()"
          [nzLoading]="store.loading()"
          [nzShowPagination]="false"
        >
          <thead>
            <tr>
              <th>{{ 'WMSPICK.UI.field.code' | translate }}</th>
              <th>{{ 'WMSPICK.UI.field.name' | translate }}</th>
              <th>{{ 'WMSPICK.UI.field.strategy' | translate }}</th>
              <th>{{ 'WMSPICK.UI.field.priority' | translate }}</th>
              <th>{{ 'WMSPICK.UI.field.active' | translate }}</th>
              <th>{{ 'WMSPICK.UI.column.actions' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (rule of rules.data; track rule.id) {
              <tr>
                <td class="mono">{{ rule.code }}</td>
                <td>{{ rule.name }}</td>
                <td><app-wp-tag [value]="rule.default_picking_strategy" /></td>
                <td>{{ rule.priority }}</td>
                <td>
                  {{ (rule.is_active ? 'WMSPICK.V.active' : 'WMSPICK.V.inactive') | translate }}
                </td>
                <td class="actions">
                  <button nz-button nzSize="small" (click)="editRule(rule)">
                    {{ 'WMSPICK.UI.action.edit' | translate }}
                  </button>
                  <button
                    nz-button
                    nzSize="small"
                    nzDanger
                    nz-popconfirm
                    [nzPopconfirmTitle]="'WMSPICK.UI.confirm.delete' | translate"
                    (nzOnConfirm)="store.deleteRule(rule.id)"
                  >
                    {{ 'WMSPICK.UI.action.delete' | translate }}
                  </button>
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
      </nz-tab>

      <nz-tab [nzTitle]="'WMSPICK.UI.settings.carts' | translate">
        <div class="toolbar">
          <button nz-button nzType="primary" data-test="cart-new" (click)="editCart(null)">
            {{ 'WMSPICK.UI.settings.newCart' | translate }}
          </button>
          <button nz-button (click)="printSlots()">
            <i class="fa-solid fa-print" aria-hidden="true"></i>
            {{ 'WMSPICK.UI.settings.printSlots' | translate }}
          </button>
        </div>
        <nz-table
          #carts
          nzSize="small"
          data-test="carts-table"
          [nzData]="store.carts()"
          [nzLoading]="store.loading()"
          [nzShowPagination]="false"
        >
          <thead>
            <tr>
              <th>{{ 'WMSPICK.UI.field.code' | translate }}</th>
              <th>{{ 'WMSPICK.UI.field.barcode' | translate }}</th>
              <th>{{ 'WMSPICK.UI.field.slotCount' | translate }}</th>
              <th>{{ 'WMSPICK.UI.column.status' | translate }}</th>
              <th>{{ 'WMSPICK.UI.column.actions' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (cart of carts.data; track cart.id) {
              <tr>
                <td class="mono">{{ cart.code }}</td>
                <td class="mono">{{ cart.barcode }}</td>
                <td>{{ cart.slot_count }}</td>
                <td><app-wp-tag [value]="cart.status" /></td>
                <td class="actions">
                  <button nz-button nzSize="small" (click)="editCart(cart)">
                    {{ 'WMSPICK.UI.action.edit' | translate }}
                  </button>
                  <button
                    nz-button
                    nzSize="small"
                    nzDanger
                    nz-popconfirm
                    [nzPopconfirmTitle]="'WMSPICK.UI.confirm.delete' | translate"
                    (nzOnConfirm)="store.deleteCart(cart.id)"
                  >
                    {{ 'WMSPICK.UI.action.delete' | translate }}
                  </button>
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
      </nz-tab>

      <nz-tab [nzTitle]="'WMSPICK.UI.settings.stations' | translate">
        <div class="toolbar">
          <button nz-button nzType="primary" data-test="station-new" (click)="editStation(null)">
            {{ 'WMSPICK.UI.settings.newStation' | translate }}
          </button>
        </div>
        <nz-table
          #stations
          nzSize="small"
          data-test="stations-table"
          [nzData]="store.stations()"
          [nzLoading]="store.loading()"
          [nzShowPagination]="false"
        >
          <thead>
            <tr>
              <th>{{ 'WMSPICK.UI.field.code' | translate }}</th>
              <th>{{ 'WMSPICK.UI.field.name' | translate }}</th>
              <th>{{ 'WMSPICK.UI.field.scaleMode' | translate }}</th>
              <th>{{ 'WMSPICK.UI.field.active' | translate }}</th>
              <th>{{ 'WMSPICK.UI.column.actions' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (station of stations.data; track station.id) {
              <tr>
                <td class="mono">{{ station.code }}</td>
                <td>{{ station.name }}</td>
                <td><app-wp-tag [value]="station.scale_mode" /></td>
                <td>
                  {{ (station.is_active ? 'WMSPICK.V.active' : 'WMSPICK.V.inactive') | translate }}
                </td>
                <td class="actions">
                  <button nz-button nzSize="small" (click)="editStation(station)">
                    {{ 'WMSPICK.UI.action.edit' | translate }}
                  </button>
                  <button
                    nz-button
                    nzSize="small"
                    nzDanger
                    nz-popconfirm
                    [nzPopconfirmTitle]="'WMSPICK.UI.confirm.delete' | translate"
                    (nzOnConfirm)="store.deleteStation(station.id)"
                  >
                    {{ 'WMSPICK.UI.action.delete' | translate }}
                  </button>
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
      </nz-tab>
    </nz-tabs>

    <!-- Rule -->
    <nz-modal
      [nzVisible]="rule() !== null"
      [nzTitle]="'WMSPICK.UI.settings.rule' | translate"
      [nzOkLoading]="store.saving()"
      (nzOnCancel)="rule.set(null)"
      (nzOnOk)="saveRule()"
    >
      <ng-container *nzModalContent>
        @if (rule(); as draft) {
          <div class="form-grid">
            @if (ruleId() === null) {
              <label class="field" for="rule-warehouse">
                <span>{{ 'WMSPICK.UI.field.warehouse' | translate }}</span>
                <nz-select
                  nzId="rule-warehouse"
                  [ngModel]="draft.warehouse_id"
                  (ngModelChange)="patchRule({ warehouse_id: $event })"
                >
                  @for (warehouse of lookups.warehouses(); track warehouse.id) {
                    <nz-option [nzValue]="warehouse.id" [nzLabel]="warehouse.label"></nz-option>
                  }
                </nz-select>
              </label>
            }
            <label class="field" for="rule-code"
              ><span>{{ 'WMSPICK.UI.field.code' | translate }}</span
              ><input
                nz-input
                id="rule-code"
                [ngModel]="draft.code"
                (ngModelChange)="patchRule({ code: $event })"
            /></label>
            <label class="field" for="rule-name"
              ><span>{{ 'WMSPICK.UI.field.name' | translate }}</span
              ><input
                nz-input
                id="rule-name"
                [ngModel]="draft.name"
                (ngModelChange)="patchRule({ name: $event })"
            /></label>
            <label class="field" for="rule-strategy">
              <span>{{ 'WMSPICK.UI.field.strategy' | translate }}</span>
              <nz-select
                nzId="rule-strategy"
                [ngModel]="draft.default_picking_strategy"
                (ngModelChange)="patchRule({ default_picking_strategy: $event })"
              >
                @for (strategy of strategies; track strategy) {
                  <nz-option
                    [nzValue]="strategy"
                    [nzLabel]="'WMSPICK.V.' + strategy | translate"
                  ></nz-option>
                }
              </nz-select>
            </label>
            <label class="field" for="rule-priority"
              ><span>{{ 'WMSPICK.UI.field.priority' | translate }}</span
              ><nz-input-number
                nzId="rule-priority"
                [nzMin]="0"
                [ngModel]="draft.priority"
                (ngModelChange)="patchRule({ priority: $event ?? 0 })"
              ></nz-input-number
            ></label>
            <label class="field" for="rule-carriers">
              <span>{{ 'WMSPICK.UI.field.carriers' | translate }}</span>
              <nz-select
                nzId="rule-carriers"
                nzMode="multiple"
                [ngModel]="draft.carrier_ids"
                (ngModelChange)="patchRule({ carrier_ids: $event })"
              >
                @for (carrier of lookups.carriers(); track carrier.id) {
                  <nz-option [nzValue]="carrier.id" [nzLabel]="carrier.name"></nz-option>
                }
              </nz-select>
            </label>
            <label class="field" for="rule-delivery">
              <span>{{ 'WMSPICK.UI.field.deliveryPriority' | translate }}</span>
              <nz-select
                nzId="rule-delivery"
                [ngModel]="draft.delivery_priority"
                (ngModelChange)="patchRule({ delivery_priority: $event })"
              >
                @for (priority of priorities; track priority) {
                  <nz-option
                    [nzValue]="priority"
                    [nzLabel]="'WMSPICK.V.' + priority | translate"
                  ></nz-option>
                }
              </nz-select>
            </label>
            <label class="field" for="rule-cutoff"
              ><span>{{ 'WMSPICK.UI.field.cutoff' | translate }}</span
              ><input
                nz-input
                id="rule-cutoff"
                type="time"
                [ngModel]="draft.cutoff_time"
                (ngModelChange)="patchRule({ cutoff_time: $event || null })"
            /></label>
            <label class="field" for="rule-zone"
              ><span>{{ 'WMSPICK.UI.field.shippingZone' | translate }}</span
              ><input
                nz-input
                id="rule-zone"
                [ngModel]="draft.shipping_zone"
                (ngModelChange)="patchRule({ shipping_zone: $event || null })"
            /></label>
            <label class="field" for="rule-countries"
              ><span>{{ 'WMSPICK.UI.field.countries' | translate }}</span
              ><input
                nz-input
                id="rule-countries"
                [ngModel]="draft.country_codes.join(', ')"
                (ngModelChange)="patchRule({ country_codes: split($event) })"
            /></label>
            <label class="field" for="rule-postal"
              ><span>{{ 'WMSPICK.UI.field.postalPrefixes' | translate }}</span
              ><input
                nz-input
                id="rule-postal"
                [ngModel]="draft.postal_code_prefixes.join(', ')"
                (ngModelChange)="patchRule({ postal_code_prefixes: split($event) })"
            /></label>
            <label class="field" for="rule-orders"
              ><span>{{ 'WMSPICK.UI.field.maxOrders' | translate }}</span
              ><nz-input-number
                nzId="rule-orders"
                [nzMin]="1"
                [ngModel]="draft.max_orders_per_wave"
                (ngModelChange)="patchRule({ max_orders_per_wave: $event })"
              ></nz-input-number
            ></label>
            <label class="field" for="rule-lines"
              ><span>{{ 'WMSPICK.UI.field.maxLines' | translate }}</span
              ><nz-input-number
                nzId="rule-lines"
                [nzMin]="1"
                [ngModel]="draft.max_lines_per_wave"
                (ngModelChange)="patchRule({ max_lines_per_wave: $event })"
              ></nz-input-number
            ></label>
            <label class="field" for="rule-weight"
              ><span>{{ 'WMSPICK.UI.field.maxWeight' | translate }}</span
              ><nz-input-number
                nzId="rule-weight"
                [nzMin]="0"
                [ngModel]="draft.max_total_weight_kg"
                (ngModelChange)="patchRule({ max_total_weight_kg: $event })"
              ></nz-input-number
            ></label>
            <label class="field" for="rule-single"
              ><span>{{ 'WMSPICK.UI.field.singleLine' | translate }}</span
              ><nz-switch
                nzId="rule-single"
                [ngModel]="draft.single_line_only"
                (ngModelChange)="patchRule({ single_line_only: $event })"
              ></nz-switch
            ></label>
            <label class="field" for="rule-auto"
              ><span>{{ 'WMSPICK.UI.field.autoRelease' | translate }}</span
              ><nz-switch
                nzId="rule-auto"
                [ngModel]="draft.auto_release"
                (ngModelChange)="patchRule({ auto_release: $event })"
              ></nz-switch
            ></label>
            <label class="field" for="rule-active"
              ><span>{{ 'WMSPICK.UI.field.active' | translate }}</span
              ><nz-switch
                nzId="rule-active"
                [ngModel]="draft.is_active"
                (ngModelChange)="patchRule({ is_active: $event })"
              ></nz-switch
            ></label>
          </div>
        }
      </ng-container>
    </nz-modal>

    <!-- Cart -->
    <nz-modal
      [nzVisible]="cart() !== null"
      [nzTitle]="'WMSPICK.UI.settings.cart' | translate"
      [nzOkLoading]="store.saving()"
      (nzOnCancel)="cart.set(null)"
      (nzOnOk)="saveCart()"
    >
      <ng-container *nzModalContent>
        @if (cart(); as draft) {
          <div class="form-grid">
            @if (cartId() === null) {
              <label class="field" for="cart-warehouse">
                <span>{{ 'WMSPICK.UI.field.warehouse' | translate }}</span>
                <nz-select
                  nzId="cart-warehouse"
                  [ngModel]="draft.warehouse_id"
                  (ngModelChange)="patchCart({ warehouse_id: $event })"
                >
                  @for (warehouse of lookups.warehouses(); track warehouse.id) {
                    <nz-option [nzValue]="warehouse.id" [nzLabel]="warehouse.label"></nz-option>
                  }
                </nz-select>
              </label>
            }
            <label class="field" for="cart-code"
              ><span>{{ 'WMSPICK.UI.field.code' | translate }}</span
              ><input
                nz-input
                id="cart-code"
                [ngModel]="draft.code"
                (ngModelChange)="patchCart({ code: $event })"
            /></label>
            <label class="field" for="cart-barcode"
              ><span>{{ 'WMSPICK.UI.field.barcode' | translate }}</span
              ><input
                nz-input
                id="cart-barcode"
                [ngModel]="draft.barcode"
                (ngModelChange)="patchCart({ barcode: $event || null })"
            /></label>
            <label class="field" for="cart-slots"
              ><span>{{ 'WMSPICK.UI.field.slotCount' | translate }}</span
              ><nz-input-number
                nzId="cart-slots"
                [nzMin]="1"
                [nzMax]="48"
                [ngModel]="draft.slot_count"
                (ngModelChange)="patchCart({ slot_count: $event ?? 1 })"
              ></nz-input-number
            ></label>
            <label class="field" for="cart-status">
              <span>{{ 'WMSPICK.UI.column.status' | translate }}</span>
              <nz-select
                nzId="cart-status"
                [ngModel]="draft.status"
                (ngModelChange)="patchCart({ status: $event })"
              >
                @for (status of cartStatuses; track status) {
                  <nz-option
                    [nzValue]="status"
                    [nzLabel]="'WMSPICK.V.' + status | translate"
                  ></nz-option>
                }
              </nz-select>
            </label>
          </div>
        }
      </ng-container>
    </nz-modal>

    <!-- Station -->
    <nz-modal
      [nzVisible]="station() !== null"
      [nzTitle]="'WMSPICK.UI.settings.station' | translate"
      [nzOkLoading]="store.saving()"
      (nzOnCancel)="station.set(null)"
      (nzOnOk)="saveStation()"
    >
      <ng-container *nzModalContent>
        @if (station(); as draft) {
          <div class="form-grid">
            @if (stationId() === null) {
              <label class="field" for="station-warehouse">
                <span>{{ 'WMSPICK.UI.field.warehouse' | translate }}</span>
                <nz-select
                  nzId="station-warehouse"
                  [ngModel]="draft.warehouse_id"
                  (ngModelChange)="patchStation({ warehouse_id: $event })"
                >
                  @for (warehouse of lookups.warehouses(); track warehouse.id) {
                    <nz-option [nzValue]="warehouse.id" [nzLabel]="warehouse.label"></nz-option>
                  }
                </nz-select>
              </label>
            }
            <label class="field" for="station-code"
              ><span>{{ 'WMSPICK.UI.field.code' | translate }}</span
              ><input
                nz-input
                id="station-code"
                [ngModel]="draft.code"
                (ngModelChange)="patchStation({ code: $event })"
            /></label>
            <label class="field" for="station-name"
              ><span>{{ 'WMSPICK.UI.field.name' | translate }}</span
              ><input
                nz-input
                id="station-name"
                [ngModel]="draft.name"
                (ngModelChange)="patchStation({ name: $event })"
            /></label>
            <label class="field" for="station-mode">
              <span>{{ 'WMSPICK.UI.field.scaleMode' | translate }}</span>
              <nz-select
                nzId="station-mode"
                [ngModel]="draft.scale_mode"
                (ngModelChange)="patchStation({ scale_mode: $event })"
              >
                @for (mode of scaleModes; track mode) {
                  <nz-option
                    [nzValue]="mode"
                    [nzLabel]="'WMSPICK.V.' + mode | translate"
                  ></nz-option>
                }
              </nz-select>
            </label>
            <label class="field" for="station-endpoint"
              ><span>{{ 'WMSPICK.UI.field.scaleEndpoint' | translate }}</span
              ><input
                nz-input
                id="station-endpoint"
                [ngModel]="draft.scale_endpoint"
                (ngModelChange)="patchStation({ scale_endpoint: $event || null })"
            /></label>
            <label class="field" for="station-label"
              ><span>{{ 'WMSPICK.UI.field.labelPrinter' | translate }}</span
              ><input
                nz-input
                id="station-label"
                [ngModel]="draft.label_printer_name"
                (ngModelChange)="patchStation({ label_printer_name: $event || null })"
            /></label>
            <label class="field" for="station-doc"
              ><span>{{ 'WMSPICK.UI.field.docPrinter' | translate }}</span
              ><input
                nz-input
                id="station-doc"
                [ngModel]="draft.doc_printer_name"
                (ngModelChange)="patchStation({ doc_printer_name: $event || null })"
            /></label>
            <label class="field" for="station-active"
              ><span>{{ 'WMSPICK.UI.field.active' | translate }}</span
              ><nz-switch
                nzId="station-active"
                [ngModel]="draft.is_active"
                (ngModelChange)="patchStation({ is_active: $event })"
              ></nz-switch
            ></label>
          </div>
        }
      </ng-container>
    </nz-modal>
  `,
  styles: [
    '.form-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px}',
    '.form-grid .field{display:flex;flex-direction:column;gap:4px}',
    'nz-input-number,nz-select{width:100%}',
  ],
})
export class PickingSettingsComponent {
  protected readonly store = inject(PickingSettingsStore);
  protected readonly lookups = inject(WavePickingLookupStore);

  protected readonly strategies = WP_STRATEGIES;
  protected readonly priorities = WP_DELIVERY_PRIORITIES;
  protected readonly cartStatuses = WP_CART_STATUSES;
  protected readonly scaleModes = WP_SCALE_MODES;
  protected readonly split = splitList;

  protected readonly rule = signal<(WpRulePayload & { warehouse_id: string }) | null>(null);
  protected readonly ruleId = signal<string | null>(null);
  protected readonly cart = signal<(WpCartPayload & { warehouse_id: string }) | null>(null);
  protected readonly cartId = signal<string | null>(null);
  protected readonly station = signal<(WpStationPayload & { warehouse_id: string }) | null>(null);
  protected readonly stationId = signal<string | null>(null);

  private readonly defaultWarehouse = computed(() => this.lookups.warehouses()[0]?.id ?? '');

  constructor() {
    void this.lookups.load();
    void this.store.load();
  }

  // --- Rule ---

  protected editRule(rule: WpRule | null): void {
    this.ruleId.set(rule?.id ?? null);
    this.rule.set(
      rule
        ? {
            ...rule,
            max_total_weight_kg:
              rule.max_total_weight_kg === null ? null : Number(rule.max_total_weight_kg),
          }
        : {
            warehouse_id: this.defaultWarehouse(),
            name: '',
            code: '',
            is_active: true,
            priority: 100,
            carrier_ids: [],
            cutoff_time: null,
            delivery_priority: 'all',
            shipping_zone: null,
            country_codes: [],
            postal_code_prefixes: [],
            single_line_only: false,
            max_orders_per_wave: null,
            max_lines_per_wave: null,
            max_total_weight_kg: null,
            default_picking_strategy: 'wave',
            auto_release: false,
            notes: null,
          },
    );
  }

  protected patchRule(change: Partial<WpRulePayload>): void {
    this.rule.update((draft) => (draft ? { ...draft, ...change } : draft));
  }

  protected async saveRule(): Promise<void> {
    const draft = this.rule();
    if (
      draft &&
      (await this.store.saveRule(
        this.ruleId() === null ? draft : this.withoutWarehouse(draft),
        this.ruleId() ?? undefined,
      ))
    ) {
      this.rule.set(null);
    }
  }

  // --- Cart ---

  protected editCart(cart: WpCart | null): void {
    this.cartId.set(cart?.id ?? null);
    this.cart.set(
      cart
        ? {
            warehouse_id: cart.warehouse_id,
            code: cart.code,
            barcode: cart.barcode,
            slot_count: cart.slot_count,
            status: cart.status,
            notes: cart.notes,
          }
        : {
            warehouse_id: this.defaultWarehouse(),
            code: '',
            barcode: null,
            slot_count: 12,
            status: 'available',
            notes: null,
          },
    );
  }

  protected patchCart(change: Partial<WpCartPayload>): void {
    this.cart.update((draft) => (draft ? { ...draft, ...change } : draft));
  }

  protected async saveCart(): Promise<void> {
    const draft = this.cart();
    if (
      draft &&
      (await this.store.saveCart(
        this.cartId() === null ? draft : this.withoutWarehouse(draft),
        this.cartId() ?? undefined,
      ))
    ) {
      this.cart.set(null);
    }
  }

  /** The barcodes of the compartments of every cart on a printable page (the browser print dialog). */
  protected printSlots(): void {
    const popup = window.open('', '_blank');

    if (popup === null) {
      return;
    }

    const rows = this.store
      .carts()
      .map(
        (cart) =>
          `<h2>${this.escape(cart.code)} — ${this.escape(cart.barcode)}</h2><p>${this.slotCodes(cart)}</p>`,
      )
      .join('');
    popup.document.body.innerHTML = rows;
    popup.print();
  }

  // --- Station ---

  protected editStation(station: WpStation | null): void {
    this.stationId.set(station?.id ?? null);
    this.station.set(
      station
        ? {
            warehouse_id: station.warehouse_id,
            code: station.code,
            name: station.name,
            scale_mode: station.scale_mode,
            scale_endpoint: station.scale_endpoint,
            label_printer_name: station.label_printer_name,
            doc_printer_name: station.doc_printer_name,
            is_active: station.is_active,
          }
        : {
            warehouse_id: this.defaultWarehouse(),
            code: '',
            name: '',
            scale_mode: 'manual',
            scale_endpoint: null,
            label_printer_name: null,
            doc_printer_name: null,
            is_active: true,
          },
    );
  }

  protected patchStation(change: Partial<WpStationPayload>): void {
    this.station.update((draft) => (draft ? { ...draft, ...change } : draft));
  }

  protected async saveStation(): Promise<void> {
    const draft = this.station();
    if (
      draft &&
      (await this.store.saveStation(
        this.stationId() === null ? draft : this.withoutWarehouse(draft),
        this.stationId() ?? undefined,
      ))
    ) {
      this.station.set(null);
    }
  }

  // --- Helpers ---

  /** The warehouse of an existing record cannot change. */
  private withoutWarehouse<T extends { warehouse_id: string }>(draft: T): Omit<T, 'warehouse_id'> {
    const { warehouse_id: _ignored, ...rest } = draft;
    return rest;
  }

  private slotCodes(cart: WpCart): string {
    const slots =
      cart.slots ??
      Array.from({ length: cart.slot_count }, (_, index) => ({
        slot_code: `${cart.code}-${index + 1}`,
      }));
    return slots.map((slot) => `<code>${this.escape(slot.slot_code)}</code>`).join(' ');
  }

  private escape(value: string): string {
    return value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
  }
}
