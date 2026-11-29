import { Component, computed, inject, input, model, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { firstValueFrom } from 'rxjs';
import { PcProduct, ProductCatalogApiService } from '@core';

/** Product picker with server side search: the dosing rules link a chemical to a product of the ERP catalog. */
@Component({
  selector: 'app-pool-product-select',
  imports: [FormsModule, NzSelectModule],
  template: `
    <nz-select
      nzShowSearch
      nzServerSearch
      nzAllowClear
      class="product-select"
      [nzId]="inputId()"
      [ngModel]="value()"
      (ngModelChange)="choose($event ?? null)"
      (nzOnSearch)="search($event)"
    >
      @if (current(); as selected) {
        <nz-option [nzValue]="selected.id" [nzLabel]="selected.label"></nz-option>
      }
      @for (product of products(); track product.id) {
        <nz-option
          [nzValue]="product.id"
          [nzLabel]="product.sku + ' — ' + product.name"
        ></nz-option>
      }
    </nz-select>
  `,
  styles: ['.product-select{width:100%}'],
})
export class PoolProductSelectComponent {
  private readonly api = inject(ProductCatalogApiService);

  /** Id of the selected product. */
  readonly value = model<string | null>(null);
  readonly inputId = input<string>('pw-product');
  /** Name to show for the selected product while it is not among the search results. */
  readonly label = input<string | null>(null);
  /** The picked product (id and name), null when the selection is cleared. */
  readonly picked = output<{ id: string; name: string } | null>();

  protected readonly products = signal<PcProduct[]>([]);
  /** The selected product when the search results do not list it. */
  protected readonly current = computed(() => {
    const id = this.value();
    return id === null || this.products().some((product) => product.id === id)
      ? null
      : { id, label: this.label() ?? id };
  });

  constructor() {
    void this.search('');
  }

  protected choose(id: string | null): void {
    this.value.set(id);
    const product = this.products().find((item) => item.id === id);
    this.picked.emit(product === undefined ? null : { id: product.id, name: product.name });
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
