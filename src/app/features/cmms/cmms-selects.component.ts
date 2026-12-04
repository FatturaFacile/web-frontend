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
  CmmsApiService,
  CmmsAsset,
  InventoryValuationApiService,
  InventoryWarehouseOption,
  PcProduct,
  ProductCatalogApiService,
  SettingsApiService,
  UserResource,
} from '@core';

/** Asset picker with server side search over the CMMS asset registry. */
@Component({
  selector: 'app-cmms-asset-select',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, NzSelectModule],
  template: `
    <nz-select
      nzShowSearch
      nzServerSearch
      nzAllowClear
      class="cmms-select"
      [attr.data-test]="testId()"
      [ngModel]="value()"
      (ngModelChange)="value.set($event ?? null)"
      (nzOnSearch)="search($event)"
    >
      @for (asset of assets(); track asset.id) {
        <nz-option [nzValue]="asset.id" [nzLabel]="asset.code + ' — ' + asset.name"></nz-option>
      }
    </nz-select>
  `,
  styles: ['.cmms-select { width: 100%; min-width: 200px; }'],
})
export class CmmsAssetSelectComponent {
  private readonly api = inject(CmmsApiService);

  readonly value = model<string | null>(null);
  readonly testId = input<string>('cmms-asset');
  protected readonly assets = signal<CmmsAsset[]>([]);

  constructor() {
    void this.search('');
  }

  protected async search(term: string): Promise<void> {
    try {
      const page = await firstValueFrom(this.api.listAssets({ search: term, per_page: 20 }));
      this.assets.set(page.data);
    } catch {
      this.assets.set([]);
    }
  }
}

/** Product picker with server side search; the selected product id is the two-way `value`. */
@Component({
  selector: 'app-cmms-product-select',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, NzSelectModule],
  template: `
    <nz-select
      nzShowSearch
      nzServerSearch
      nzAllowClear
      class="cmms-select"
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
  styles: ['.cmms-select { width: 100%; min-width: 200px; }'],
})
export class CmmsProductSelectComponent {
  private readonly api = inject(ProductCatalogApiService);

  readonly value = model<string | null>(null);
  readonly testId = input<string>('cmms-product');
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
  selector: 'app-cmms-warehouse-select',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, NzSelectModule],
  template: `
    <nz-select
      nzShowSearch
      nzAllowClear
      class="cmms-select"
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
  styles: ['.cmms-select { width: 100%; min-width: 200px; }'],
})
export class CmmsWarehouseSelectComponent implements OnInit {
  private readonly api = inject(InventoryValuationApiService);

  readonly value = model<string | null>(null);
  readonly testId = input<string>('cmms-warehouse');
  protected readonly warehouses = signal<InventoryWarehouseOption[]>([]);

  async ngOnInit(): Promise<void> {
    try {
      this.warehouses.set(await firstValueFrom(this.api.listWarehouses()));
    } catch {
      this.warehouses.set([]);
    }
  }
}

/** Technician / assignee picker over the members of the active company. */
@Component({
  selector: 'app-cmms-user-select',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, NzSelectModule],
  template: `
    <nz-select
      nzShowSearch
      nzAllowClear
      class="cmms-select"
      [attr.data-test]="testId()"
      [ngModel]="value()"
      (ngModelChange)="value.set($event ?? null)"
    >
      @for (user of users(); track user.id) {
        <nz-option [nzValue]="user.id" [nzLabel]="user.name"></nz-option>
      }
    </nz-select>
  `,
  styles: ['.cmms-select { width: 100%; min-width: 200px; }'],
})
export class CmmsUserSelectComponent implements OnInit {
  private readonly api = inject(SettingsApiService);

  readonly value = model<string | null>(null);
  readonly testId = input<string>('cmms-user');
  protected readonly users = signal<UserResource[]>([]);

  async ngOnInit(): Promise<void> {
    try {
      this.users.set((await firstValueFrom(this.api.getTenantUsers())).data);
    } catch {
      this.users.set([]);
    }
  }
}
