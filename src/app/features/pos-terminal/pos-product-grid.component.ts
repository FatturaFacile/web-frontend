import { Component, computed, ElementRef, inject, output, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { TranslatePipe } from '@shared';
import { computeLine, resolveUnitPrice, toScaled } from './pos-money';
import { PosMoneyPipe } from './pos-money.pipe';
import { PosOfflineDbService } from './pos-offline-db.service';
import { PosTerminalFacade } from './pos-terminal.facade';
import { PosProduct } from './pos-terminal.models';

export interface PosProductPick {
  product: PosProduct;
  /** The code that was typed or scanned, when the product was found by it. */
  barcode: string | null;
}

const LOW_STOCK_UNITS = 5;

/** Category pills, the barcode/search bar and the touch grid of product cards. */
@Component({
  selector: 'app-pos-product-grid',
  imports: [FormsModule, NzButtonModule, NzInputModule, NzTagModule, PosMoneyPipe, TranslatePipe],
  template: `
    <div class="bar">
      <input
        #search
        nz-input
        nzSize="large"
        type="search"
        autocomplete="off"
        data-pos-barcode
        data-testid="barcode-bar"
        [placeholder]="'POSTERMINAL.UI.grid.searchPlaceholder' | translate"
        [attr.aria-label]="'POSTERMINAL.UI.grid.search' | translate"
        [ngModel]="query()"
        (ngModelChange)="query.set($event)"
        (keydown.enter)="submit()"
      />
    </div>

    <div
      class="pills"
      role="tablist"
      [attr.aria-label]="'POSTERMINAL.UI.grid.categories' | translate"
    >
      <button
        nz-button
        type="button"
        role="tab"
        [attr.aria-selected]="categoryId() === null"
        [nzType]="categoryId() === null ? 'primary' : 'default'"
        (click)="categoryId.set(null)"
      >
        {{ 'POSTERMINAL.UI.grid.allCategories' | translate }}
      </button>
      @for (category of categories(); track category.id) {
        <button
          nz-button
          type="button"
          role="tab"
          [attr.aria-selected]="categoryId() === category.id"
          [nzType]="categoryId() === category.id ? 'primary' : 'default'"
          (click)="categoryId.set(category.id)"
        >
          {{ category.name }}
        </button>
      }
    </div>

    <div class="grid" data-testid="product-grid">
      @for (card of cards(); track card.product.id) {
        <button type="button" class="card" data-testid="product-card" (click)="pick(card.product)">
          <span class="name">{{ card.product.name }}</span>
          <span class="sku">{{ card.product.sku }}</span>
          <span class="price">{{ card.priceCents | posMoney: facade.currency() }}</span>
          @if (card.stock !== 'untracked') {
            <nz-tag
              [nzColor]="card.stock === 'out' ? 'red' : card.stock === 'low' ? 'orange' : 'green'"
              data-testid="stock-badge"
            >
              @if (card.stock === 'out') {
                {{ 'POSTERMINAL.UI.grid.outOfStock' | translate }}
              } @else {
                {{ 'POSTERMINAL.UI.grid.stock' | translate: { qty: card.product.stock_quantity } }}
              }
            </nz-tag>
          }
        </button>
      } @empty {
        <p class="empty" data-testid="grid-empty">{{ 'POSTERMINAL.UI.grid.empty' | translate }}</p>
      }
    </div>
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: 12px;
      min-height: 0;
      height: 100%;
    }
    .pills {
      display: flex;
      gap: 8px;
      overflow-x: auto;
      padding-bottom: 4px;
    }
    .pills button {
      flex: 0 0 auto;
      min-height: 44px;
    }
    .grid {
      flex: 1;
      min-height: 0;
      overflow-y: auto;
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
      gap: 10px;
      align-content: start;
    }
    .card {
      display: flex;
      flex-direction: column;
      gap: 4px;
      align-items: flex-start;
      min-height: 108px;
      padding: 12px;
      text-align: left;
      cursor: pointer;
      color: inherit;
      border: 1px solid var(--ant-color-border, #d9d9d9);
      border-radius: 8px;
      background: var(--ant-color-bg-container, #fff);
    }
    .card:hover,
    .card:focus-visible {
      border-color: var(--ant-color-primary, #1677ff);
    }
    .card:active {
      transform: scale(0.98);
    }
    .name {
      font-weight: 600;
      line-height: 1.2;
    }
    .sku {
      font-size: 12px;
      color: var(--text-muted, rgba(0, 0, 0, 0.55));
    }
    .price {
      margin-top: auto;
      font-size: 18px;
      font-variant-numeric: tabular-nums;
    }
    .empty {
      grid-column: 1 / -1;
      text-align: center;
      color: var(--text-muted, rgba(0, 0, 0, 0.55));
    }
  `,
})
export class PosProductGridComponent {
  protected readonly facade = inject(PosTerminalFacade);
  private readonly db = inject(PosOfflineDbService);

  private readonly searchInput = viewChild.required<ElementRef<HTMLInputElement>>('search');

  readonly picked = output<PosProductPick>();
  /** Enter in the bar with a text that matches no product. */
  readonly notFound = output<string>();

  protected readonly query = signal('');
  protected readonly categoryId = signal<string | null>(null);

  protected readonly categories = computed(() => this.facade.catalog()?.categories ?? []);

  private readonly products = computed(() => {
    this.facade.catalog();
    return this.db.searchProducts(this.query(), this.categoryId());
  });

  protected readonly cards = computed(() => {
    const priceList = this.facade.cart.priceList();
    return this.products().map((product) => {
      const priceCents = computeLine({
        quantity: '1',
        unit_price_net: resolveUnitPrice(product, '1', priceList),
        discount_percent: '0',
        vat_rate: product.vat_rate,
      }).gross_cents;
      const units = toScaled(product.stock_quantity, 4);
      const stock = !product.track_inventory
        ? ('untracked' as const)
        : units <= 0
          ? ('out' as const)
          : units <= LOW_STOCK_UNITS * 10000
            ? ('low' as const)
            : ('ok' as const);
      return { product, priceCents, stock };
    });
  });

  focus(): void {
    const element = this.searchInput().nativeElement;
    element.focus();
    element.select();
  }

  protected pick(product: PosProduct): void {
    this.picked.emit({ product, barcode: null });
  }

  /** Enter in the bar: an exact barcode/SKU match is added, else a single remaining result, else "not found". */
  protected submit(): void {
    const text = this.query().trim();
    if (text === '') {
      return;
    }

    const exact = this.db.findByBarcode(text);
    const only = this.products().length === 1 ? this.products()[0] : undefined;
    const product = exact ?? only;

    if (product) {
      this.picked.emit({ product, barcode: exact ? text : null });
      this.query.set('');
    } else {
      this.notFound.emit(text);
    }
  }
}
