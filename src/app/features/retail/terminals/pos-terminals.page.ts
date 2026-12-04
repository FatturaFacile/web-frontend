import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { InventoryApiService, PriceListItem, RetailApiService, RetailPaymentMethod, RetailTerminal, RetailTerminalPayload, WarehouseItem } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';

const ALL_METHODS: RetailPaymentMethod[] = ['cash', 'card', 'mobile', 'gift_card', 'voucher', 'store_credit', 'bank_transfer', 'other'];

const emptyForm = (): RetailTerminalPayload => ({
  terminal_code: '',
  name: '',
  channel: 'physical',
  branch_name: null,
  warehouse_id: null,
  price_list_id: null,
  fiscal_printer_model: null,
  rt_serial_number: null,
  payment_terminal_provider: null,
  payment_methods: ['cash', 'card'],
  offline_enabled: true,
  receipt_prefix: null,
  is_active: true,
});

/**
 * Configuration of the tills: branch, warehouse, price list, fiscal printer (registratore telematico), payment
 * terminal, accepted payment methods and offline mode.
 */
@Component({
  selector: 'app-pos-terminals',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, NzButtonModule, NzInputModule, NzModalModule, NzSelectModule, NzSwitchModule, NzTableModule, NzTagModule, PageHeaderComponent, TranslatePipe],
  template: `
    <app-page-header [title]="'RES.PAGE.RETAIL_TERMINALS' | translate" />

    <div class="terminals-toolbar">
      <button nz-button nzType="primary" type="button" (click)="edit(null)">{{ 'RETAIL_POS.NEW_TERMINAL' | translate }}</button>
    </div>

    <nz-table #table [nzData]="terminals()" nzSize="small" [nzShowPagination]="false">
      <thead>
        <tr>
          <th>{{ 'RETAIL_POS.TERMINAL_CODE' | translate }}</th>
          <th>{{ 'RETAIL_POS.TERMINAL_NAME' | translate }}</th>
          <th>{{ 'RETAIL_POS.CHANNEL' | translate }}</th>
          <th>{{ 'RETAIL_POS.WAREHOUSE' | translate }}</th>
          <th>{{ 'RETAIL_POS.PRICE_LIST' | translate }}</th>
          <th>{{ 'RETAIL_POS.PAYMENT_METHODS' | translate }}</th>
          <th></th>
        </tr>
      </thead>
      <tbody>
        @for (terminal of table.data; track terminal.id) {
          <tr>
            <td>{{ terminal.terminal_code }}</td>
            <td>{{ terminal.name }} @if (!terminal.is_active) { <nz-tag>{{ 'RETAIL_POS.INACTIVE' | translate }}</nz-tag> }</td>
            <td>{{ 'RETAIL_POS.CHANNEL_' + terminal.channel.toUpperCase() | translate }}</td>
            <td>{{ warehouseName(terminal.warehouse_id) }}</td>
            <td>{{ priceListName(terminal.price_list_id) }}</td>
            <td>
              @for (method of terminal.payment_methods; track method) {
                <nz-tag>{{ 'RETAIL_CASHIER.METHOD_' + method.toUpperCase() | translate }}</nz-tag>
              }
            </td>
            <td>
              <button nz-button nzSize="small" type="button" (click)="edit(terminal)">{{ 'RETAIL_POS.EDIT' | translate }}</button>
              <button nz-button nzSize="small" nzDanger type="button" (click)="remove(terminal)">{{ 'RETAIL_POS.DELETE' | translate }}</button>
            </td>
          </tr>
        }
      </tbody>
    </nz-table>

    <nz-modal [nzVisible]="open()" [nzTitle]="'RETAIL_POS.TERMINAL' | translate" [nzWidth]="640" (nzOnCancel)="open.set(false)" (nzOnOk)="save()" [nzOkDisabled]="!form().terminal_code || !form().name">
      <ng-container *nzModalContent>
        <div class="terminals-form">
          <label>{{ 'RETAIL_POS.TERMINAL_CODE' | translate }}<input nz-input [ngModel]="form().terminal_code" (ngModelChange)="patch({ terminal_code: $event })" /></label>
          <label>{{ 'RETAIL_POS.TERMINAL_NAME' | translate }}<input nz-input [ngModel]="form().name" (ngModelChange)="patch({ name: $event })" /></label>
          <label>{{ 'RETAIL_POS.CHANNEL' | translate }}
            <nz-select [ngModel]="form().channel" (ngModelChange)="patch({ channel: $event })">
              <nz-option nzValue="physical" [nzLabel]="'RETAIL_POS.CHANNEL_PHYSICAL' | translate" />
              <nz-option nzValue="web" [nzLabel]="'RETAIL_POS.CHANNEL_WEB' | translate" />
            </nz-select>
          </label>
          <label>{{ 'RETAIL_POS.BRANCH' | translate }}<input nz-input [ngModel]="form().branch_name" (ngModelChange)="patch({ branch_name: $event || null })" /></label>
          <label>{{ 'RETAIL_POS.WAREHOUSE' | translate }}
            <nz-select nzAllowClear [ngModel]="form().warehouse_id" (ngModelChange)="patch({ warehouse_id: $event ?? null })">
              @for (warehouse of warehouses(); track warehouse.id) {
                <nz-option [nzValue]="warehouse.id" [nzLabel]="warehouse.name" />
              }
            </nz-select>
          </label>
          <label>{{ 'RETAIL_POS.PRICE_LIST' | translate }}
            <nz-select nzAllowClear [ngModel]="form().price_list_id" (ngModelChange)="patch({ price_list_id: $event ?? null })">
              @for (list of priceLists(); track list.id) {
                <nz-option [nzValue]="list.id" [nzLabel]="list.name" />
              }
            </nz-select>
          </label>
          <label>{{ 'RETAIL_POS.FISCAL_PRINTER' | translate }}<input nz-input [ngModel]="form().fiscal_printer_model" (ngModelChange)="patch({ fiscal_printer_model: $event || null })" /></label>
          <label>{{ 'RETAIL_POS.RT_SERIAL' | translate }}<input nz-input [ngModel]="form().rt_serial_number" (ngModelChange)="patch({ rt_serial_number: $event || null })" /></label>
          <label>{{ 'RETAIL_POS.PAYMENT_TERMINAL' | translate }}<input nz-input [ngModel]="form().payment_terminal_provider" (ngModelChange)="patch({ payment_terminal_provider: $event || null })" /></label>
          <label>{{ 'RETAIL_POS.RECEIPT_PREFIX' | translate }}<input nz-input [ngModel]="form().receipt_prefix" (ngModelChange)="patch({ receipt_prefix: $event || null })" /></label>
          <label class="terminals-form__wide">{{ 'RETAIL_POS.PAYMENT_METHODS' | translate }}
            <nz-select nzMode="multiple" [ngModel]="form().payment_methods" (ngModelChange)="patch({ payment_methods: $event })">
              @for (method of allMethods; track method) {
                <nz-option [nzValue]="method" [nzLabel]="'RETAIL_CASHIER.METHOD_' + method.toUpperCase() | translate" />
              }
            </nz-select>
          </label>
          <label>{{ 'RETAIL_POS.OFFLINE_ENABLED' | translate }} <nz-switch [ngModel]="form().offline_enabled" (ngModelChange)="patch({ offline_enabled: $event })" /></label>
          <label>{{ 'RETAIL_POS.ACTIVE' | translate }} <nz-switch [ngModel]="form().is_active" (ngModelChange)="patch({ is_active: $event })" /></label>
        </div>
      </ng-container>
    </nz-modal>
  `,
  styles: `
    .terminals-toolbar { margin-bottom: 12px; }
    .terminals-form { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
    .terminals-form label { display: grid; gap: 4px; }
    .terminals-form__wide { grid-column: 1 / -1; }
  `,
})
export class PosTerminalsComponent implements OnInit {
  private readonly api = inject(RetailApiService);
  private readonly inventory = inject(InventoryApiService);

  readonly allMethods = ALL_METHODS;
  readonly terminals = signal<RetailTerminal[]>([]);
  readonly warehouses = signal<WarehouseItem[]>([]);
  readonly priceLists = signal<PriceListItem[]>([]);
  readonly open = signal(false);
  readonly form = signal<RetailTerminalPayload>(emptyForm());
  private editingId: string | null = null;

  ngOnInit(): void {
    this.reload();
    this.inventory.getWarehouses().subscribe({ next: (response) => this.warehouses.set(response.data) });
    this.inventory.getPriceLists().subscribe({ next: (response) => this.priceLists.set(response.data) });
  }

  reload(): void {
    this.api.getTerminals().subscribe({ next: (response) => this.terminals.set(response.data) });
  }

  warehouseName(id: string | null): string {
    return this.warehouses().find((warehouse) => warehouse.id === id)?.name ?? '';
  }

  priceListName(id: string | null): string {
    return this.priceLists().find((list) => list.id === id)?.name ?? '';
  }

  edit(terminal: RetailTerminal | null): void {
    this.editingId = terminal?.id ?? null;
    this.form.set(terminal === null ? emptyForm() : { ...terminal });
    this.open.set(true);
  }

  patch(change: Partial<RetailTerminalPayload>): void {
    this.form.update((form) => ({ ...form, ...change }));
  }

  save(): void {
    const payload = this.form();
    const request = this.editingId === null ? this.api.createTerminal(payload) : this.api.updateTerminal(this.editingId, payload);

    request.subscribe({
      next: () => {
        this.open.set(false);
        this.reload();
      },
    });
  }

  remove(terminal: RetailTerminal): void {
    this.api.deleteTerminal(terminal.id).subscribe({ next: () => this.reload() });
  }
}
