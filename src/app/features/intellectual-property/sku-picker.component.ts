import { Component, computed, inject, input, model, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { firstValueFrom } from 'rxjs';
import { TranslatePipe } from '@shared';
import { IpLookupOption, IpLookupsService } from './ip-lookups.service';

const SEARCH_DELAY_MS = 300;

/** Multiple picker of catalog items by SKU (the products a family protects, the SKUs a licence covers). */
@Component({
  selector: 'app-ip-sku-picker',
  imports: [FormsModule, NzSelectModule, TranslatePipe],
  template: `
    <nz-select
      nzMode="multiple"
      nzShowSearch
      nzServerSearch
      [nzId]="inputId()"
      [nzDisabled]="disabled()"
      [nzLoading]="loading()"
      [nzPlaceHolder]="'intellectualProperty.picker.searchSku' | translate"
      [ngModel]="value()"
      (ngModelChange)="value.set($event ?? [])"
      (nzOnSearch)="search($event)"
    >
      @for (option of options(); track option.id) {
        <nz-option [nzValue]="option.id" [nzLabel]="option.label"></nz-option>
      }
    </nz-select>
  `,
})
export class SkuPickerComponent {
  private readonly lookups = inject(IpLookupsService);

  readonly inputId = input.required<string>();
  readonly disabled = input(false);
  readonly value = model<string[]>([]);

  readonly loading = signal(false);
  private readonly results = signal<IpLookupOption[]>([]);
  private timer: ReturnType<typeof setTimeout> | null = null;
  private ticket = 0;

  /** The search results plus every selected SKU (a SKU keeps showing when the search moves on). */
  readonly options = computed(() => {
    const found = this.results();
    const missing = this.value()
      .filter((sku) => !found.some((option) => option.id === sku))
      .map((sku) => ({ id: sku, label: sku }));
    return [...missing, ...found];
  });

  search(term: string): void {
    if (this.timer !== null) {
      clearTimeout(this.timer);
    }
    this.timer = setTimeout(() => void this.run(term), SEARCH_DELAY_MS);
  }

  private async run(term: string): Promise<void> {
    const ticket = ++this.ticket;
    this.loading.set(true);
    try {
      const found = await firstValueFrom(this.lookups.searchSkus(term));
      if (ticket === this.ticket) {
        this.results.set(found);
      }
    } catch {
      if (ticket === this.ticket) {
        this.results.set([]);
      }
    } finally {
      if (ticket === this.ticket) {
        this.loading.set(false);
      }
    }
  }
}
