import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { catchError, debounceTime, distinctUntilChanged, firstValueFrom, of, Subject, switchMap } from 'rxjs';
import { SupItem, SupPromoteResult, SupplierCatalogApiService } from '@core';
import { TranslatePipe } from '@shared';
import { discountChain, failureOf } from './supplier-catalog.util';

/**
 * "Search the virtual supplier catalogue" for the screens that pick a product (quote, order and document lines): the estimator searches the
 * staged articles, picks one and it is promoted to a product just in time; the product comes back to the caller.
 */
@Component({
  selector: 'app-supplier-catalog-picker',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, FormsModule, NzAlertModule, NzButtonModule, NzInputModule, NzModalModule, NzTableModule, NzTagModule, TranslatePipe],
  styleUrl: './supplier-catalog.scss',
  template: `
    <nz-modal [nzVisible]="visible()" [nzTitle]="'SUPCAT.UI.picker.title' | translate" [nzWidth]="900" [nzFooter]="null" (nzOnCancel)="closed.emit()">
      <ng-container *nzModalContent>
        <input nz-input data-test="picker-search" [ngModel]="query()" (ngModelChange)="onQuery($event)" [placeholder]="'SUPCAT.UI.catalog.search_placeholder' | translate" [attr.aria-label]="'SUPCAT.UI.catalog.search_placeholder' | translate" />
        @if (error(); as failure) {
          <nz-alert class="feedback" data-test="picker-error" nzType="error" nzShowIcon [nzMessage]="failure.text ?? ('SUPCAT.UI.error.unknown' | translate)"></nz-alert>
        }
        <nz-table class="section-title" nzSize="small" data-test="picker-items" [nzData]="items()" [nzLoading]="loading()" [nzFrontPagination]="false" [nzShowPagination]="false">
          <thead>
            <tr>
              <th>{{ 'SUPCAT.UI.col.supplier' | translate }}</th>
              <th>{{ 'SUPCAT.UI.col.mpn' | translate }}</th>
              <th>{{ 'SUPCAT.UI.col.description' | translate }}</th>
              <th class="num">{{ 'SUPCAT.UI.col.net_price' | translate }}</th>
              <th>{{ 'SUPCAT.UI.col.discount' | translate }}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            @for (item of items(); track item.id) {
              <tr>
                <td>{{ item.supplier_name }}</td>
                <td class="nowrap">{{ item.manufacturer_code ?? item.supplier_sku }}</td>
                <td>{{ item.short_description }}</td>
                <td class="num">{{ item.net_price | currency: item.currency : 'symbol' : '1.2-4' }}</td>
                <td class="nowrap">{{ chain(item) }}</td>
                <td>
                  <button nz-button nzType="primary" nzSize="small" type="button" [attr.data-test]="'pick-' + item.id" [nzLoading]="picking() === item.id" (click)="pick(item)">
                    {{ (item.is_promoted ? 'SUPCAT.UI.picker.use' : 'SUPCAT.UI.picker.promote') | translate }}
                  </button>
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
      </ng-container>
    </nz-modal>
  `,
})
export class SupplierCatalogPickerComponent {
  private readonly api = inject(SupplierCatalogApiService);
  private readonly destroyRef = inject(DestroyRef);

  readonly visible = input.required<boolean>();
  readonly closed = output<void>();
  /** The product the picked article was promoted to (or linked with). */
  readonly promoted = output<SupPromoteResult>();

  protected readonly query = signal('');
  protected readonly items = signal<SupItem[]>([]);
  protected readonly loading = signal(false);
  protected readonly picking = signal<string | null>(null);
  protected readonly error = signal<{ text: string | null } | null>(null);
  private readonly typed$ = new Subject<string>();

  constructor() {
    this.typed$
      .pipe(
        debounceTime(300),
        distinctUntilChanged(),
        switchMap((text) => {
          if (text.length < 2) {
            return of({ data: [] as SupItem[] });
          }
          this.loading.set(true);
          return this.api.searchItems({ q: text, per_page: 20 }).pipe(catchError(() => of({ data: [] as SupItem[] })));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((result) => {
        this.items.set(result.data);
        this.loading.set(false);
      });
  }

  protected onQuery(text: string): void {
    this.query.set(text);
    this.typed$.next(text.trim());
  }

  protected chain(item: SupItem): string {
    return discountChain(item.discounts);
  }

  protected async pick(item: SupItem): Promise<void> {
    this.picking.set(item.id);
    this.error.set(null);

    try {
      const result = (await firstValueFrom(this.api.promoteItem(item.id))).data;
      this.items.update((items) => items.map((current) => (current.id === item.id ? { ...current, is_promoted: true, promoted_product_id: result.product_id } : current)));
      this.promoted.emit(result);
      this.closed.emit();
    } catch (failure) {
      this.error.set({ text: failureOf(failure).message });
    } finally {
      this.picking.set(null);
    }
  }
}
