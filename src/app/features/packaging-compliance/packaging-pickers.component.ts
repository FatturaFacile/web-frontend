import { Component, inject, input, model, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { firstValueFrom } from 'rxjs';
import { ContactResource, CrmApiService, PcProduct, ProductCatalogApiService } from '@core';

/** Name of a contact for the pickers: the company name, else first and last name. */
export function contactLabel(contact: ContactResource): string {
  const person = [contact.first_name, contact.last_name].filter((part) => !!part).join(' ');
  return contact.company_name ?? (person !== '' ? person : contact.id);
}

/** Product picker with server side search; the selected product id is the two-way `value`. */
@Component({
  selector: 'app-pkg-product-select',
  imports: [FormsModule, NzSelectModule],
  template: `
    <nz-select
      nzShowSearch
      nzServerSearch
      nzAllowClear
      class="pkg-select"
      [attr.data-test]="testId()"
      [nzId]="inputId()"
      [nzDisabled]="disabled()"
      [ngModel]="value()"
      (ngModelChange)="value.set($event ?? null)"
      (nzOnSearch)="search($event)"
    >
      @for (product of products(); track product.id) {
        <nz-option
          [nzValue]="product.id"
          [nzLabel]="product.sku + ' - ' + product.name"
        ></nz-option>
      }
    </nz-select>
  `,
  styles: ['.pkg-select { width: 100%; min-width: 220px; }'],
})
export class PkgProductSelectComponent implements OnInit {
  private readonly api = inject(ProductCatalogApiService);

  readonly value = model<string | null>(null);
  readonly testId = input<string>('pkg-product');
  readonly inputId = input<string | null>(null);
  readonly disabled = input<boolean>(false);
  protected readonly products = signal<PcProduct[]>([]);

  ngOnInit(): void {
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

/** Partner (customer, supplier or carrier) picker with server side search; the selected contact id is the two-way `value`. */
@Component({
  selector: 'app-pkg-partner-select',
  imports: [FormsModule, NzSelectModule],
  template: `
    <nz-select
      nzShowSearch
      nzServerSearch
      nzAllowClear
      class="pkg-select"
      [attr.data-test]="testId()"
      [nzId]="inputId()"
      [nzDisabled]="disabled()"
      [ngModel]="value()"
      (ngModelChange)="value.set($event ?? null)"
      (nzOnSearch)="search($event)"
    >
      @if (value(); as selected) {
        @if (!isListed(selected)) {
          <nz-option [nzValue]="selected" [nzLabel]="knownName() ?? selected"></nz-option>
        }
      }
      @for (contact of contacts(); track contact.id) {
        <nz-option [nzValue]="contact.id" [nzLabel]="label(contact)"></nz-option>
      }
    </nz-select>
  `,
  styles: ['.pkg-select { width: 100%; min-width: 220px; }'],
})
export class PkgPartnerSelectComponent implements OnInit {
  private readonly api = inject(CrmApiService);

  readonly value = model<string | null>(null);
  readonly testId = input<string>('pkg-partner');
  readonly inputId = input<string | null>(null);
  /** Name of the partner already chosen, shown before the search has found it. */
  readonly knownName = input<string | null>(null);
  readonly disabled = input<boolean>(false);
  protected readonly contacts = signal<ContactResource[]>([]);
  protected readonly label = contactLabel;

  ngOnInit(): void {
    void this.search('');
  }

  protected isListed(id: string): boolean {
    return this.contacts().some((contact) => contact.id === id);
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
