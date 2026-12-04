import { ChangeDetectionStrategy, Component, inject, input, model, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { firstValueFrom } from 'rxjs';
import { PcProduct, ProductCatalogApiService } from '@core';

/** Product picker with server side search for the ADR screens; the selected product id is the two-way `value`. */
@Component({
  selector: 'app-adr-product-select',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, NzSelectModule],
  template: `
    <nz-select
      nzShowSearch
      nzServerSearch
      nzAllowClear
      class="adr-product-select"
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
  styles: ['.adr-product-select { width: 100%; min-width: 220px; }'],
})
export class AdrProductSelectComponent {
  private readonly api = inject(ProductCatalogApiService);

  readonly value = model<string | null>(null);
  readonly testId = input<string>('adr-product');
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
