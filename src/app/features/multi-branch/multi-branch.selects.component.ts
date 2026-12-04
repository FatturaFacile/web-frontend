import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  model,
  OnInit,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { firstValueFrom } from 'rxjs';
import {
  BankAccountResource,
  InventoryApiService,
  InventoryValuationApiService,
  InventoryWarehouseOption,
  PcProduct,
  PriceListItem,
  ProductCatalogApiService,
  TreasuryApiService,
} from '@core';

const WIDTH = '.mb-select { width: 100%; min-width: 200px; }';

/** Product picker with server side search; the selected product id is the two-way `value`. */
@Component({
  selector: 'app-mb-product-select',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, NzSelectModule],
  template: `
    <nz-select
      nzShowSearch
      nzServerSearch
      nzAllowClear
      class="mb-select"
      [attr.data-test]="testId()"
      [ngModel]="value()"
      (ngModelChange)="value.set($event ?? null)"
      (nzOnSearch)="search($event)"
    >
      @for (product of products(); track product.id) {
        <nz-option
          [nzValue]="product.id"
          [nzLabel]="product.sku + ' — ' + product.name"
        ></nz-option>
      }
    </nz-select>
  `,
  styles: [WIDTH],
})
export class MultiBranchProductSelectComponent {
  private readonly api = inject(ProductCatalogApiService);

  readonly value = model<string | null>(null);
  readonly testId = input<string>('mb-product');
  protected readonly products = signal<PcProduct[]>([]);

  constructor() {
    void this.search('');
  }

  protected async search(term: string): Promise<void> {
    try {
      const page = await firstValueFrom(
        this.api.listProducts({ q: term, kind: 'catalog', per_page: 20 }),
      );
      this.products.set(page.data);
    } catch {
      this.products.set([]);
    }
  }
}

/** Warehouse picker over the inventory warehouses. */
@Component({
  selector: 'app-mb-warehouse-select',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, NzSelectModule],
  template: `
    <nz-select
      nzShowSearch
      nzAllowClear
      class="mb-select"
      [attr.data-test]="testId()"
      [ngModel]="value()"
      (ngModelChange)="value.set($event ?? null)"
    >
      @for (warehouse of warehouses(); track warehouse.id) {
        <nz-option
          [nzValue]="warehouse.id"
          [nzLabel]="warehouse.code ? warehouse.code + ' — ' + warehouse.name : warehouse.name"
        ></nz-option>
      }
    </nz-select>
  `,
  styles: [WIDTH],
})
export class MultiBranchWarehouseSelectComponent implements OnInit {
  private readonly api = inject(InventoryValuationApiService);

  readonly value = model<string | null>(null);
  readonly testId = input<string>('mb-warehouse');
  protected readonly warehouses = signal<InventoryWarehouseOption[]>([]);

  async ngOnInit(): Promise<void> {
    try {
      this.warehouses.set(await firstValueFrom(this.api.listWarehouses()));
    } catch {
      this.warehouses.set([]);
    }
  }
}

/** Bank account picker (the QR-IBAN account and the default account of a branch). */
@Component({
  selector: 'app-mb-bank-account-select',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, NzSelectModule],
  template: `
    <nz-select
      nzShowSearch
      nzAllowClear
      class="mb-select"
      [attr.data-test]="testId()"
      [ngModel]="value()"
      (ngModelChange)="value.set($event ?? null)"
    >
      @for (account of accounts(); track account.id) {
        <nz-option
          [nzValue]="account.id"
          [nzLabel]="account.bank_name + ' — ' + account.iban"
        ></nz-option>
      }
    </nz-select>
  `,
  styles: [WIDTH],
})
export class MultiBranchBankAccountSelectComponent implements OnInit {
  private readonly api = inject(TreasuryApiService);

  readonly value = model<string | null>(null);
  readonly testId = input<string>('mb-bank-account');
  protected readonly accounts = signal<BankAccountResource[]>([]);

  async ngOnInit(): Promise<void> {
    try {
      this.accounts.set((await firstValueFrom(this.api.getBankAccounts())).data);
    } catch {
      this.accounts.set([]);
    }
  }
}

/** Base (sales) price list picker of a geographic price list. */
@Component({
  selector: 'app-mb-base-price-list-select',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, NzSelectModule],
  template: `
    <nz-select
      nzShowSearch
      nzAllowClear
      class="mb-select"
      [attr.data-test]="testId()"
      [ngModel]="value()"
      (ngModelChange)="value.set($event ?? null)"
    >
      @for (list of lists(); track list.id) {
        <nz-option
          [nzValue]="list.id"
          [nzLabel]="list.name + ' (' + list.currency + ')'"
        ></nz-option>
      }
    </nz-select>
  `,
  styles: [WIDTH],
})
export class MultiBranchBasePriceListSelectComponent implements OnInit {
  private readonly api = inject(InventoryApiService);

  readonly value = model<string | null>(null);
  readonly testId = input<string>('mb-base-price-list');
  protected readonly lists = signal<PriceListItem[]>([]);

  async ngOnInit(): Promise<void> {
    try {
      this.lists.set((await firstValueFrom(this.api.getPriceLists())).data);
    } catch {
      this.lists.set([]);
    }
  }
}
