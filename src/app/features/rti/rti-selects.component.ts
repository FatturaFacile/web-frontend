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
  ContactResource,
  contactDisplayName,
  CrmApiService,
  InventoryValuationApiService,
  InventoryWarehouseOption,
  RtiApiService,
  RtiContainerType,
  RtiTrackingMode,
} from '@core';

/** Counterparty picker (customer, supplier or carrier are contacts of the CRM) with server side search. */
@Component({
  selector: 'app-rti-contact-select',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, NzSelectModule],
  template: `
    <nz-select
      nzShowSearch
      nzServerSearch
      nzAllowClear
      class="rti-select"
      [attr.data-test]="testId()"
      [ngModel]="value()"
      (ngModelChange)="value.set($event ?? null)"
      (nzOnSearch)="search($event)"
    >
      @for (contact of contacts(); track contact.id) {
        <nz-option [nzValue]="contact.id" [nzLabel]="label(contact)"></nz-option>
      }
    </nz-select>
  `,
  styles: ['.rti-select { width: 100%; min-width: 200px; }'],
})
export class RtiContactSelectComponent {
  private readonly api = inject(CrmApiService);

  readonly value = model<string | null>(null);
  readonly testId = input<string>('rti-contact');
  protected readonly contacts = signal<ContactResource[]>([]);

  constructor() {
    void this.search('');
  }

  protected label(contact: ContactResource): string {
    return contactDisplayName(contact);
  }

  protected async search(term: string): Promise<void> {
    try {
      const page = await firstValueFrom(this.api.getContacts({ search: term, per_page: 20 }));
      this.contacts.set(page.data);
    } catch {
      this.contacts.set([]);
    }
  }
}

/** Container type picker; `trackingMode` limits the list to serialized or to pool types. */
@Component({
  selector: 'app-rti-type-select',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, NzSelectModule],
  template: `
    <nz-select
      nzShowSearch
      nzAllowClear
      class="rti-select"
      [attr.data-test]="testId()"
      [ngModel]="value()"
      (ngModelChange)="value.set($event ?? null)"
    >
      @for (type of types(); track type.id) {
        <nz-option [nzValue]="type.id" [nzLabel]="type.code + ' — ' + type.name"></nz-option>
      }
    </nz-select>
  `,
  styles: ['.rti-select { width: 100%; min-width: 200px; }'],
})
export class RtiTypeSelectComponent implements OnInit {
  private readonly api = inject(RtiApiService);

  readonly value = model<string | null>(null);
  readonly testId = input<string>('rti-type');
  readonly trackingMode = input<RtiTrackingMode | null>(null);
  protected readonly types = signal<RtiContainerType[]>([]);

  async ngOnInit(): Promise<void> {
    try {
      const mode = this.trackingMode();
      const page = await firstValueFrom(
        this.api.listTypes({
          per_page: 100,
          is_active: true,
          ...(mode ? { tracking_mode: mode } : {}),
        }),
      );
      this.types.set(page.data);
    } catch {
      this.types.set([]);
    }
  }
}

/** Warehouse picker over the inventory warehouses. */
@Component({
  selector: 'app-rti-warehouse-select',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, NzSelectModule],
  template: `
    <nz-select
      nzShowSearch
      nzAllowClear
      class="rti-select"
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
  styles: ['.rti-select { width: 100%; min-width: 200px; }'],
})
export class RtiWarehouseSelectComponent implements OnInit {
  private readonly api = inject(InventoryValuationApiService);

  readonly value = model<string | null>(null);
  readonly testId = input<string>('rti-warehouse');
  protected readonly warehouses = signal<InventoryWarehouseOption[]>([]);

  async ngOnInit(): Promise<void> {
    try {
      this.warehouses.set(await firstValueFrom(this.api.listWarehouses()));
    } catch {
      this.warehouses.set([]);
    }
  }
}
