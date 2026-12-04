import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, OnDestroy, OnInit, signal, ViewEncapsulation } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzBadgeModule } from 'ng-zorro-antd/badge';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzGridModule } from 'ng-zorro-antd/grid';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  LoyaltyApiService,
  LoyaltyCard,
  RetailApiService,
  RetailCatalogItem,
  RetailOfflineSale,
  RetailPosSession,
  RetailRefundMethod,
  RetailTerminal,
  RetailTicket,
  RetailTicketLinePayload,
  RetailTicketPreview,
  TranslateService,
} from '@core';
import { MoneyPipe, PageHeaderComponent, TranslatePipe } from '@shared';
import { OfflineSaleQueueService } from './offline-sale-queue.service';
import { CartLine, cartTotals, changeDueCents, fromCents, newClientUuid, TenderLine, toCents, vatSummary } from './pos-math';
import { SplitPaymentComponent } from './split-payment.component';

const TERMINAL_KEY = 'ff-pos-terminal';

/** Receipt as shown and printed: built from the server ticket, or from the cart when the sale was made offline. */
export interface ReceiptView {
  number: string;
  saleId: string | null;
  offline: boolean;
  date: string;
  lines: { description: string; quantity: number; unitPrice: number; total: number }[];
  discount: number;
  net: number;
  tax: number;
  gross: number;
  payments: { method: string; amount: number }[];
  changeDue: number;
  vat: { rate: number; net: number; tax: number }[];
}

/**
 * Touchscreen register: product grid with stock and promotion badges, instant search with a scanner-friendly input,
 * cart with steppers and line discounts, loyalty customer, split payment, receipt (print, gift, invoice) and a quick
 * return drawer. Without a connection the catalogue comes from the cache and sales are queued for the background sync.
 */
@Component({
  selector: 'app-pos-register',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  imports: [
    FormsModule,
    MoneyPipe,
    NzBadgeModule,
    NzButtonModule,
    NzCardModule,
    NzDrawerModule,
    NzGridModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzSelectModule,
    NzSwitchModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    SplitPaymentComponent,
    TranslatePipe,
  ],
  template: `
    <app-page-header [title]="'RES.PAGE.RETAIL_REGISTER' | translate" />

    <div class="pos-status" data-testid="sync-status">
      <nz-tag [nzColor]="statusColor()">{{ 'RETAIL_POS.STATUS_' + queue.status().toUpperCase() | translate }}</nz-tag>
      @if (queue.pendingCount() > 0) {
        <nz-tag nzColor="orange">{{ 'RETAIL_POS.QUEUED_SALES' | translate }}: {{ queue.pendingCount() }}</nz-tag>
        <button nz-button nzSize="small" type="button" [disabled]="!queue.online() || queue.syncing()" (click)="syncNow()">{{ 'RETAIL_POS.SYNC_NOW' | translate }}</button>
      }
      <nz-select class="pos-terminal" [ngModel]="terminalId()" (ngModelChange)="selectTerminal($event)" [nzPlaceHolder]="'RETAIL_POS.SELECT_TERMINAL' | translate">
        @for (terminal of terminals(); track terminal.id) {
          <nz-option [nzValue]="terminal.id" [nzLabel]="terminal.name + ' (' + terminal.terminal_code + ')'" />
        }
      </nz-select>
      <button nz-button type="button" (click)="returnsOpen.set(true)">{{ 'RETAIL_POS.RETURNS' | translate }}</button>
    </div>

    @if (!session()) {
      <nz-card><p>{{ 'RETAIL_CASHIER.NO_SESSION' | translate }}</p></nz-card>
    } @else {
      <div nz-row [nzGutter]="16">
        <div nz-col [nzXs]="24" [nzLg]="14">
          <input
            #searchBox
            nz-input
            nzSize="large"
            class="pos-search"
            data-testid="pos-search"
            [placeholder]="'RETAIL_POS.SCAN_OR_SEARCH' | translate"
            [ngModel]="search()"
            (ngModelChange)="search.set($event)"
            (keydown.enter)="scan()"
            (blur)="keepFocus(searchBox)"
          />
          <div class="pos-categories">
            <button nz-button type="button" [nzType]="category() === null ? 'primary' : 'default'" (click)="category.set(null)">{{ 'RETAIL_POS.ALL_CATEGORIES' | translate }}</button>
            @for (entry of categories(); track entry.id) {
              <button nz-button type="button" [nzType]="category() === entry.id ? 'primary' : 'default'" (click)="category.set(entry.id)">{{ entry.name }}</button>
            }
          </div>
          <div class="pos-grid">
            @for (item of visibleProducts(); track item.id) {
              <button type="button" class="pos-tile" [disabled]="item.tracks_stock && item.available !== null && Number(item.available) <= 0 && queue.online()" (click)="addProduct(item)">
                <span class="pos-tile__name">{{ item.name }}</span>
                <span class="pos-tile__price">{{ item.unit_price | money }}</span>
                @if (item.tracks_stock && item.available !== null) {
                  <nz-badge [nzStatus]="Number(item.available) > 0 ? 'success' : 'error'" [nzText]="item.available" />
                }
                @for (promotion of item.promotions; track promotion.code) {
                  <nz-tag nzColor="gold">{{ promotion.name }}</nz-tag>
                }
              </button>
            } @empty {
              <p>{{ 'RETAIL_POS.NO_PRODUCTS' | translate }}</p>
            }
          </div>
        </div>

        <div nz-col [nzXs]="24" [nzLg]="10">
          <nz-card [nzTitle]="'RETAIL_CASHIER.TICKET' | translate">
            <div class="pos-customer">
              <nz-select
                nzShowSearch
                nzServerSearch
                nzAllowClear
                [nzPlaceHolder]="'RETAIL_POS.LOYALTY_CUSTOMER' | translate"
                [ngModel]="loyaltyCard()"
                (nzOnSearch)="searchLoyalty($event)"
                (ngModelChange)="setLoyaltyCard($event)"
              >
                @for (card of loyaltyResults(); track card.id) {
                  <nz-option [nzValue]="card" [nzLabel]="card.card_number" />
                }
              </nz-select>
              @if (loyaltyCard(); as card) {
                <nz-tag nzColor="purple">{{ 'RETAIL_POS.LOYALTY_TYPE_' + card.type.toUpperCase() | translate }}</nz-tag>
                <nz-tag nzColor="blue">{{ 'RETAIL_POS.POINTS' | translate }}: {{ card.balance }}</nz-tag>
              }
            </div>

            <nz-table #cart [nzData]="lines()" nzSize="small" [nzShowPagination]="false">
              <thead>
                <tr>
                  <th>{{ 'RETAIL_CASHIER.DESCRIPTION' | translate }}</th>
                  <th>{{ 'RETAIL_CASHIER.QUANTITY' | translate }}</th>
                  <th>{{ 'RETAIL_POS.DISCOUNT_PERCENT' | translate }}</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                @for (line of cart.data; track line.key) {
                  <tr>
                    <td>{{ line.description }}</td>
                    <td class="pos-stepper">
                      <button nz-button nzSize="small" type="button" (click)="step(line.key, -1)">&minus;</button>
                      <span>{{ line.quantity }}</span>
                      <button nz-button nzSize="small" type="button" (click)="step(line.key, 1)">+</button>
                    </td>
                    <td><nz-input-number [ngModel]="line.discountPercent" (ngModelChange)="setDiscount(line.key, $event)" [nzMin]="0" [nzMax]="100" /></td>
                    <td><button nz-button nzType="link" type="button" (click)="removeLine(line.key)">&times;</button></td>
                  </tr>
                }
              </tbody>
            </nz-table>

            @if (preview(); as quote) {
              @for (promotion of quote.promotions; track promotion.code) {
                <nz-tag nzColor="gold">{{ promotion.name }}: -{{ promotion.discount_net | money }}</nz-tag>
              }
            }

            <div class="pos-totals" data-testid="pos-totals">
              <div>{{ 'RETAIL_POS.NET' | translate }}: {{ totals().net | money }}</div>
              @for (row of vat(); track row.rate) {
                <div>{{ 'RETAIL_POS.VAT' | translate }} {{ row.rate }}%: {{ row.tax | money }}</div>
              }
              @if (totals().discount > 0) {
                <div>{{ 'RETAIL_CASHIER.DISCOUNT' | translate }}: {{ totals().discount | money }}</div>
              }
              <h2>{{ 'RETAIL_CASHIER.TOTAL' | translate }}: {{ totals().gross | money }}</h2>
              @if (!preview() && lines().length > 0) {
                <small>{{ 'RETAIL_POS.ESTIMATED_TOTAL' | translate }}</small>
              }
            </div>

            <div class="pos-actions">
              <button nz-button type="button" (click)="clearCart()" [disabled]="lines().length === 0">{{ 'RETAIL_POS.CLEAR_CART' | translate }}</button>
              <button nz-button nzType="primary" nzSize="large" type="button" data-testid="pay-button" [disabled]="!canPay()" (click)="paymentOpen.set(true)">{{ 'RETAIL_POS.PAY' | translate }}</button>
            </div>
          </nz-card>
        </div>
      </div>
    }

    <nz-modal [nzVisible]="paymentOpen()" [nzTitle]="'RETAIL_POS.SPLIT_PAYMENT' | translate" [nzFooter]="null" [nzWidth]="640" (nzOnCancel)="paymentOpen.set(false)">
      <ng-container *nzModalContent>
        <app-split-payment [totalCents]="totalCents()" [methods]="paymentMethods()" (confirmed)="pay($event)" (cancelled)="paymentOpen.set(false)" />
      </ng-container>
    </nz-modal>

    <nz-modal [nzVisible]="receipt() !== null" [nzTitle]="'RETAIL_POS.RECEIPT' | translate" [nzFooter]="null" (nzOnCancel)="receipt.set(null)">
      <ng-container *nzModalContent>
        @if (receipt(); as r) {
          <div class="pos-receipt" data-testid="pos-receipt">
            <p class="pos-receipt__header">{{ 'RETAIL_POS.RECEIPT_HEADER' | translate }}</p>
            <p>{{ giftReceipt() ? ('RETAIL_POS.GIFT_RECEIPT' | translate) : ('RETAIL_POS.COMMERCIAL_DOCUMENT' | translate) }} {{ r.number }}{{ r.offline ? ' (' + ('RETAIL_POS.OFFLINE' | translate) + ')' : '' }}</p>
            <p>{{ r.date }}</p>
            @for (line of r.lines; track $index) {
              <div class="pos-receipt__line">
                <span>{{ line.quantity }} × {{ line.description }}</span>
                @if (!giftReceipt()) {
                  <span>{{ line.total | money }}</span>
                }
              </div>
            }
            @if (!giftReceipt()) {
              @for (row of r.vat; track row.rate) {
                <div class="pos-receipt__line"><span>{{ 'RETAIL_POS.VAT' | translate }} {{ row.rate }}%</span><span>{{ row.tax | money }}</span></div>
              }
              <div class="pos-receipt__line"><strong>{{ 'RETAIL_CASHIER.TOTAL' | translate }}</strong><strong>{{ r.gross | money }}</strong></div>
              @for (payment of r.payments; track $index) {
                <div class="pos-receipt__line"><span>{{ 'RETAIL_CASHIER.METHOD_' + payment.method.toUpperCase() | translate }}</span><span>{{ payment.amount | money }}</span></div>
              }
              @if (r.changeDue > 0) {
                <div class="pos-receipt__line"><span>{{ 'RETAIL_POS.CHANGE_DUE' | translate }}</span><span>{{ r.changeDue | money }}</span></div>
              }
            }
            <p class="pos-receipt__footer">{{ 'RETAIL_POS.RECEIPT_FOOTER' | translate }}</p>
          </div>
          <div class="pos-receipt__actions">
            <label>{{ 'RETAIL_POS.GIFT_RECEIPT' | translate }} <nz-switch [ngModel]="giftReceipt()" (ngModelChange)="giftReceipt.set($event)" /></label>
            <button nz-button type="button" (click)="print()">{{ 'RETAIL_POS.PRINT' | translate }}</button>
            @if (r.saleId) {
              <label>{{ 'RETAIL_POS.SIMPLIFIED_INVOICE' | translate }} <nz-switch [ngModel]="simplifiedInvoice()" (ngModelChange)="simplifiedInvoice.set($event)" /></label>
              <button nz-button type="button" (click)="requestInvoice(r.saleId)">{{ 'RETAIL_POS.REQUEST_INVOICE' | translate }}</button>
            }
          </div>
        }
      </ng-container>
    </nz-modal>

    <nz-drawer [nzVisible]="returnsOpen()" [nzTitle]="'RETAIL_POS.RETURNS' | translate" nzPlacement="right" [nzWidth]="460" (nzOnClose)="returnsOpen.set(false)">
      <ng-container *nzDrawerContent>
        <input nz-input [placeholder]="'RETAIL_POS.SALE_ID' | translate" [ngModel]="returnSaleId()" (ngModelChange)="returnSaleId.set($event)" />
        <button nz-button type="button" (click)="loadReturnSale()">{{ 'RETAIL_POS.LOAD_SALE' | translate }}</button>
        @if (returnSale(); as sale) {
          @for (item of sale.items; track item.id) {
            @if (Number(item.returnable_quantity ?? 0) > 0) {
              <div class="pos-return-line">
                <span>{{ item.description }}</span>
                <nz-input-number [ngModel]="returnQuantities()[item.id] ?? 0" (ngModelChange)="setReturnQuantity(item.id, $event)" [nzMin]="0" [nzMax]="Number(item.returnable_quantity)" />
              </div>
            }
          }
          <nz-select [ngModel]="refundMethod()" (ngModelChange)="refundMethod.set($event)">
            @for (method of refundMethods; track method) {
              <nz-option [nzValue]="method" [nzLabel]="'RETAIL_POS.REFUND_' + method.toUpperCase() | translate" />
            }
          </nz-select>
          <button nz-button type="button" (click)="returnSelected()">{{ 'RETAIL_CASHIER.RETURN_SELECTED' | translate }}</button>
          <button nz-button nzDanger type="button" (click)="voidSale()">{{ 'RETAIL_POS.VOID_SALE' | translate }}</button>
        }
        @if (storeCreditCode()) {
          <nz-tag nzColor="green">{{ 'RETAIL_POS.STORE_CREDIT_CODE' | translate }}: {{ storeCreditCode() }}</nz-tag>
        }
      </ng-container>
    </nz-drawer>
  `,
  styles: `
    .pos-status { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-bottom: 12px; }
    .pos-terminal { min-width: 220px; }
    .pos-search { margin-bottom: 8px; }
    .pos-categories { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 8px; }
    .pos-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 8px; }
    .pos-tile { display: flex; flex-direction: column; gap: 4px; align-items: flex-start; min-height: 96px; padding: 10px; border: 1px solid var(--ant-color-border, #d9d9d9); border-radius: 8px; background: var(--ant-color-bg-container, #fff); cursor: pointer; text-align: left; }
    .pos-tile:disabled { opacity: 0.5; cursor: not-allowed; }
    .pos-tile__name { font-weight: 600; }
    .pos-customer, .pos-actions { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-bottom: 8px; }
    .pos-actions { justify-content: flex-end; }
    .pos-stepper { white-space: nowrap; }
    .pos-stepper span { display: inline-block; min-width: 24px; text-align: center; }
    .pos-return-line, .pos-receipt__line { display: flex; justify-content: space-between; gap: 8px; }
    .pos-receipt__actions { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; margin-top: 12px; }
    @media print {
      body * { visibility: hidden; }
      .pos-receipt, .pos-receipt * { visibility: visible; }
      .pos-receipt { position: absolute; left: 0; top: 0; width: 80mm; }
    }
  `,
})
export class PosRegisterComponent implements OnInit, OnDestroy {
  private readonly api = inject(RetailApiService);
  private readonly loyalty = inject(LoyaltyApiService);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);
  readonly queue = inject(OfflineSaleQueueService);

  protected readonly Number = Number;
  readonly refundMethods: RetailRefundMethod[] = ['cash', 'card', 'store_credit'];

  readonly terminals = signal<RetailTerminal[]>([]);
  readonly terminalId = signal<string | null>(null);
  readonly session = signal<RetailPosSession | null>(null);
  readonly catalog = signal<RetailCatalogItem[]>([]);
  readonly categories = signal<{ id: string; name: string }[]>([]);
  readonly category = signal<string | null>(null);
  readonly search = signal('');

  readonly lines = signal<CartLine[]>([]);
  readonly preview = signal<RetailTicketPreview | null>(null);
  readonly loyaltyCard = signal<LoyaltyCard | null>(null);
  readonly loyaltyResults = signal<LoyaltyCard[]>([]);

  readonly paymentOpen = signal(false);
  readonly receipt = signal<ReceiptView | null>(null);
  readonly giftReceipt = signal(false);
  readonly simplifiedInvoice = signal(false);
  readonly busy = signal(false);

  readonly returnsOpen = signal(false);
  readonly returnSaleId = signal('');
  readonly returnSale = signal<RetailTicket | null>(null);
  readonly returnQuantities = signal<Record<string, number>>({});
  readonly refundMethod = signal<RetailRefundMethod>('cash');
  readonly storeCreditCode = signal<string | null>(null);

  private nextKey = 1;
  private cleanupSync: (() => void) | null = null;

  readonly terminal = computed(() => this.terminals().find((candidate) => candidate.id === this.terminalId()) ?? null);
  readonly paymentMethods = computed(() => {
    const configured = this.terminal()?.payment_methods ?? [];

    return configured.length > 0 ? configured : (['cash', 'card', 'mobile', 'gift_card', 'voucher', 'store_credit'] as const).map((method) => method);
  });

  readonly visibleProducts = computed(() => {
    const term = this.search().trim().toLowerCase();
    const category = this.category();

    return this.catalog()
      .filter((item) => category === null || item.category_id === category)
      .filter((item) => term === '' || [item.name, item.sku ?? '', item.barcode ?? ''].some((value) => value.toLowerCase().includes(term)))
      .slice(0, 120);
  });

  /** The server quote when we have one (promotions applied), else the estimate computed on the till. */
  readonly totals = computed(() => {
    const quote = this.preview();

    if (quote !== null) {
      return { net: Number(quote.total_net), tax: Number(quote.total_tax), gross: Number(quote.total_gross), discount: Number(quote.discount_total) };
    }

    return cartTotals(this.lines());
  });
  readonly totalCents = computed(() => toCents(this.totals().gross));
  readonly vat = computed(() => vatSummary(this.lines()));
  readonly canPay = computed(() => this.session() !== null && this.lines().length > 0 && this.totalCents() > 0 && !this.busy());
  readonly statusColor = computed(() => ({ online: 'green', syncing: 'blue', pending: 'orange', offline: 'red' })[this.queue.status()]);

  ngOnInit(): void {
    void this.start();
  }

  ngOnDestroy(): void {
    this.cleanupSync?.();
  }

  private async start(): Promise<void> {
    await this.queue.init();
    const saved = await this.queue.loadCart();

    if (saved !== undefined) {
      this.lines.set(saved.lines);
      this.nextKey = saved.lines.reduce((max, line) => Math.max(max, line.key), 0) + 1;
      this.refreshPreview();
    }

    this.api.getTerminals().subscribe({
      next: (response) => {
        this.terminals.set(response.data);
        const remembered = localStorage.getItem(TERMINAL_KEY);
        const first = response.data.find((terminal) => terminal.id === remembered) ?? response.data.find((terminal) => terminal.is_active) ?? null;

        if (first !== null) {
          this.selectTerminal(first.id);
        }
      },
    });

    this.cleanupSync = this.queue.startAutoSync(() => this.terminalId());
  }

  selectTerminal(id: string | null): void {
    this.terminalId.set(id);

    if (id === null) {
      return;
    }

    localStorage.setItem(TERMINAL_KEY, id);
    this.api.getPosSessions().subscribe({
      next: (response) => this.session.set(response.data.data.find((candidate) => candidate.pos_terminal_id === id && candidate.status === 'open') ?? null),
    });
    this.loadCatalog();
  }

  loadCatalog(): void {
    this.api.getCatalog({ pos_terminal_id: this.terminalId() ?? undefined, limit: 500 }).subscribe({
      next: (catalog) => {
        this.catalog.set(catalog.data);
        this.categories.set(catalog.meta.categories);
        void this.queue.cacheCatalog(catalog.data);
      },
      error: () => {
        void this.queue.cachedCatalog().then((cached) => {
          if (cached !== undefined) {
            this.catalog.set(cached.items);
            this.message.warning(this.translate.instant('RETAIL_POS.CATALOG_FROM_CACHE'));
          }
        });
      },
    });
  }

  /** A scanner types the code and presses Enter: an exact barcode or SKU match goes straight into the cart. */
  scan(): void {
    const term = this.search().trim().toLowerCase();

    if (term === '') {
      return;
    }

    const exact = this.catalog().find((item) => item.barcode?.toLowerCase() === term || item.sku?.toLowerCase() === term);
    const match = exact ?? (this.visibleProducts().length === 1 ? this.visibleProducts()[0] : undefined);

    if (match !== undefined) {
      this.addProduct(match);
      this.search.set('');
    }
  }

  /** Keeps the cursor in the search box so the scanner always types into it. */
  keepFocus(box: HTMLInputElement): void {
    if (!this.paymentOpen() && this.receipt() === null && !this.returnsOpen()) {
      setTimeout(() => box.focus());
    }
  }

  addProduct(item: RetailCatalogItem): void {
    this.lines.update((lines) => {
      const existing = lines.find((line) => line.productId === item.id && line.discountPercent === 0);

      if (existing !== undefined) {
        return lines.map((line) => (line === existing ? { ...line, quantity: line.quantity + 1 } : line));
      }

      return [...lines, { key: this.nextKey++, productId: item.id, description: item.name, quantity: 1, unitPrice: Number(item.unit_price), taxRate: Number(item.tax_rate), discountPercent: 0 }];
    });
    this.cartChanged();
  }

  step(key: number, delta: number): void {
    this.lines.update((lines) => lines.map((line) => (line.key === key ? { ...line, quantity: Math.max(1, line.quantity + delta) } : line)).filter((line) => line.quantity > 0));
    this.cartChanged();
  }

  setDiscount(key: number, percent: number | null): void {
    this.lines.update((lines) => lines.map((line) => (line.key === key ? { ...line, discountPercent: Math.min(100, Math.max(0, percent ?? 0)) } : line)));
    this.cartChanged();
  }

  removeLine(key: number): void {
    this.lines.update((lines) => lines.filter((line) => line.key !== key));
    this.cartChanged();
  }

  clearCart(): void {
    this.lines.set([]);
    this.preview.set(null);
    void this.queue.saveCart(null);
  }

  searchLoyalty(term: string): void {
    if (term.trim().length < 2 || !this.queue.online()) {
      return;
    }

    this.loyalty.getCards({ search: term, per_page: 8 }).subscribe({ next: (response) => this.loyaltyResults.set(response.data) });
  }

  setLoyaltyCard(card: LoyaltyCard | null): void {
    this.loyaltyCard.set(card);
  }

  /** Prices the cart on the server (promotions, price list of the till). Offline the estimate on the till stands. */
  refreshPreview(): void {
    if (this.lines().length === 0 || !this.queue.online()) {
      this.preview.set(null);

      return;
    }

    this.api.previewTicket(this.ticketItems(), this.terminalId()).subscribe({
      next: (response) => this.preview.set(response.data),
      error: () => this.preview.set(null),
    });
  }

  pay(tenders: TenderLine[]): void {
    const session = this.session();

    if (session === null || !this.canPay()) {
      return;
    }

    this.paymentOpen.set(false);
    this.busy.set(true);

    const uuid = newClientUuid();
    const contactId = this.loyaltyCard()?.contact_id ?? null;
    const payments = tenders.map((tender) => ({ method: tender.method, amount: tender.amount, reference: tender.reference ?? null }));
    const view = this.localReceipt(tenders);

    if (!this.queue.online()) {
      void this.enqueueSale(uuid, session.id, contactId, payments, view);

      return;
    }

    this.api.createTicket({ pos_session_id: session.id, contact_id: contactId, client_uuid: uuid, items: this.ticketItems(), payments }).subscribe({
      next: (response) => {
        this.busy.set(false);
        this.finishSale({ ...view, number: response.data.receipt_number, saleId: response.data.id, offline: false });
      },
      error: (error: HttpErrorResponse) => {
        // No answer (connection lost while paying): the sale is queued and retried with the same client_uuid.
        if (error.status === 0) {
          void this.enqueueSale(uuid, session.id, contactId, payments, view);

          return;
        }

        this.busy.set(false);
      },
    });
  }

  syncNow(): void {
    void this.queue.sync(this.terminalId()).then((summary) => {
      if (summary.created + summary.duplicate > 0) {
        this.message.success(this.translate.instant('RETAIL_POS.SYNC_DONE'));
        this.loadCatalog();
      }

      if (summary.conflict > 0) {
        this.message.warning(this.translate.instant('RETAIL_POS.SYNC_CONFLICTS'));
      }
    });
  }

  print(): void {
    window.print();
  }

  requestInvoice(saleId: string): void {
    const contactId = this.loyaltyCard()?.contact_id ?? null;

    if (contactId === null) {
      this.message.warning(this.translate.instant('RETAIL_POS.INVOICE_NEEDS_CUSTOMER'));

      return;
    }

    this.api.invoiceSale(saleId, contactId, this.simplifiedInvoice()).subscribe({
      next: (response) => this.message.success(`${this.translate.instant('RETAIL_POS.INVOICE_ISSUED')} ${response.data.invoice_number ?? ''}`),
    });
  }

  loadReturnSale(): void {
    const id = this.returnSaleId().trim();

    if (id === '') {
      return;
    }

    this.api.getTicket(id).subscribe({
      next: (response) => {
        this.returnSale.set(response.data);
        this.returnQuantities.set({});
        this.storeCreditCode.set(null);
      },
    });
  }

  setReturnQuantity(itemId: string, quantity: number | null): void {
    this.returnQuantities.update((quantities) => ({ ...quantities, [itemId]: quantity ?? 0 }));
  }

  returnSelected(): void {
    const session = this.session();
    const sale = this.returnSale();
    const lines = Object.entries(this.returnQuantities())
      .filter(([, quantity]) => quantity > 0)
      .map(([itemId, quantity]) => ({ pos_sale_item_id: itemId, quantity }));

    if (session === null || sale === null) {
      return;
    }

    if (lines.length === 0) {
      this.message.warning(this.translate.instant('RETAIL_CASHIER.NOTHING_TO_RETURN'));

      return;
    }

    this.api.createReturn(sale.id, { pos_session_id: session.id, lines, refund_method: this.refundMethod() }).subscribe({ next: (response) => this.afterReturn(sale.id, response.data.store_credit_code ?? null) });
  }

  voidSale(): void {
    const session = this.session();
    const sale = this.returnSale();

    if (session === null || sale === null) {
      return;
    }

    this.api.refundSale(sale.id, { pos_session_id: session.id, refund_method: this.refundMethod() }).subscribe({ next: (response) => this.afterReturn(sale.id, response.data.store_credit_code ?? null) });
  }

  private afterReturn(saleId: string, storeCreditCode: string | null): void {
    this.message.success(this.translate.instant('RETAIL_CASHIER.RETURN_DONE'));
    this.storeCreditCode.set(storeCreditCode);
    this.returnSaleId.set(saleId);
    this.api.getTicket(saleId).subscribe({ next: (response) => this.returnSale.set(response.data) });
    this.loadCatalog();
  }

  private cartChanged(): void {
    this.refreshPreview();
    void this.queue.saveCart({ lines: this.lines(), contactId: this.loyaltyCard()?.contact_id ?? null, savedAt: new Date().toISOString() });
  }

  private async enqueueSale(uuid: string, sessionId: string, contactId: string | null, payments: RetailOfflineSale['payments'], view: ReceiptView): Promise<void> {
    const number = await this.queue.nextReceiptNumber(this.terminal()?.receipt_prefix ?? null);

    await this.queue.enqueue({
      client_uuid: uuid,
      pos_session_id: sessionId,
      offline_receipt_number: number,
      offline_created_at: new Date().toISOString(),
      contact_id: contactId,
      items: this.ticketItems(),
      payments,
    });

    this.busy.set(false);
    this.message.info(this.translate.instant('RETAIL_POS.SALE_QUEUED'));
    this.finishSale({ ...view, number, saleId: null, offline: true });
  }

  private finishSale(view: ReceiptView): void {
    this.receipt.set(view);
    this.giftReceipt.set(false);
    this.clearCart();

    if (this.queue.online()) {
      this.loadCatalog();
    }
  }

  private localReceipt(tenders: TenderLine[]): ReceiptView {
    const totals = this.totals();

    return {
      number: '',
      saleId: null,
      offline: false,
      date: new Date().toLocaleString(),
      lines: this.lines().map((line) => {
        const unit = line.unitPrice * (1 - line.discountPercent / 100);

        return { description: line.description, quantity: line.quantity, unitPrice: unit, total: unit * line.quantity * (1 + line.taxRate / 100) };
      }),
      discount: totals.discount,
      net: totals.net,
      tax: totals.tax,
      gross: totals.gross,
      payments: tenders.map((tender) => ({ method: tender.method, amount: tender.amount })),
      changeDue: fromCents(changeDueCents(this.totalCents(), tenders)),
      vat: this.vat(),
    };
  }

  /** Product lines are priced by the server; a line discount is sent as the discounted net price. */
  private ticketItems(): RetailTicketLinePayload[] {
    return this.lines().map((line) => {
      const unitPrice = Math.round(line.unitPrice * (1 - line.discountPercent / 100) * 10000) / 10000;

      if (line.productId !== null) {
        return line.discountPercent > 0 ? { product_id: line.productId, quantity: line.quantity, unit_price: unitPrice } : { product_id: line.productId, quantity: line.quantity };
      }

      return { description: line.description, quantity: line.quantity, unit_price: unitPrice, tax_rate: line.taxRate };
    });
  }
}
