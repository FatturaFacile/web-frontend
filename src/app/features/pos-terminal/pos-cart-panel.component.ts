import { Component, computed, inject, output, signal } from '@angular/core';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { TranslatePipe } from '@shared';
import { PosMoneyPipe } from './pos-money.pipe';
import { PosNumpadComponent } from './pos-numpad.component';
import { PosTerminalFacade } from './pos-terminal.facade';
import { PosDocumentType } from './pos-terminal.models';
import { documentIssues, documentTypesFor } from './pos-util';

export type PosLineField = 'quantity' | 'discount' | 'price';

/** The cart: lines, touch editing of quantity / discount / price, VAT breakdown, rounding preview and the actions. */
@Component({
  selector: 'app-pos-cart-panel',
  imports: [
    NzAlertModule,
    NzButtonModule,
    NzTagModule,
    PosMoneyPipe,
    PosNumpadComponent,
    TranslatePipe,
  ],
  template: `
    <header class="head">
      <button
        type="button"
        class="customer"
        data-testid="customer-button"
        (click)="customerRequested.emit()"
      >
        <i class="fa-solid fa-user" aria-hidden="true"></i>
        @if (cart.customer(); as customer) {
          <span data-testid="customer-name">{{ customer.display_name }}</span>
          @if (customer.pending) {
            <nz-tag nzColor="orange">{{
              'POSTERMINAL.UI.cart.offlineCustomer' | translate
            }}</nz-tag>
          }
        } @else {
          <span class="muted">{{ 'POSTERMINAL.UI.cart.noCustomer' | translate }}</span>
        }
      </button>
      <button
        nz-button
        type="button"
        data-testid="label-button"
        [attr.aria-label]="'POSTERMINAL.UI.cart.label' | translate"
        (click)="labelRequested.emit()"
      >
        <i class="fa-solid fa-tag" aria-hidden="true"></i>
        @if (cart.tableLabel()) {
          <span>{{ cart.tableLabel() }}</span>
        }
      </button>
      @if (cart.customer()) {
        <button
          nz-button
          nzType="text"
          nzSize="small"
          type="button"
          [attr.aria-label]="'POSTERMINAL.UI.cart.removeCustomer' | translate"
          (click)="cart.setCustomer(null)"
        >
          <i class="fa-solid fa-xmark" aria-hidden="true"></i>
        </button>
      }
    </header>

    <div
      class="docs"
      role="group"
      [attr.aria-label]="'POSTERMINAL.UI.cart.documentType' | translate"
    >
      @for (type of documentTypes(); track type) {
        <button
          nz-button
          type="button"
          [nzType]="cart.documentType() === type ? 'primary' : 'default'"
          [attr.aria-pressed]="cart.documentType() === type"
          (click)="cart.setDocumentType(type)"
        >
          {{ 'POSTERMINAL.V.document_type.' + type | translate }}
        </button>
      }
    </div>
    @for (issue of issues(); track issue) {
      <nz-alert
        nzType="warning"
        nzShowIcon
        [nzMessage]="'POSTERMINAL.UI.issue.' + issue | translate"
        data-testid="document-issue"
      />
    }

    <ul class="lines" data-testid="cart-lines">
      @for (line of cart.lines(); track line.key) {
        <li
          class="line"
          data-testid="cart-line"
          [class.selected]="cart.selectedKey() === line.key"
          (click)="select(line.key)"
          (keydown.enter)="select(line.key)"
          tabindex="0"
        >
          <div class="line-main">
            <span class="name">{{ line.name }}</span>
            @if (line.lot_label) {
              <span class="sub"
                >{{ 'POSTERMINAL.UI.cart.lot' | translate }} {{ line.lot_label }}</span
              >
            }
            <span class="sub">
              {{ line.quantity }} × {{ line.unit_price_net | posMoney: facade.currency() }}
              @if (line.price_overridden) {
                <nz-tag nzColor="gold">{{
                  'POSTERMINAL.UI.cart.priceOverridden' | translate
                }}</nz-tag>
              }
              @if (line.discount_percent !== '0') {
                <nz-tag nzColor="blue">-{{ line.discount_percent }}%</nz-tag>
              }
            </span>
          </div>
          <span class="amount">{{
            cart.lineAmounts().get(line.key)?.gross_cents ?? 0 | posMoney: facade.currency()
          }}</span>
          <button
            nz-button
            nzType="text"
            nzSize="small"
            type="button"
            data-testid="remove-line"
            [attr.aria-label]="'POSTERMINAL.UI.cart.remove' | translate"
            (click)="remove(line.key, $event)"
          >
            <i class="fa-solid fa-trash" aria-hidden="true"></i>
          </button>
        </li>
      } @empty {
        <li class="empty" data-testid="cart-empty">
          {{ 'POSTERMINAL.UI.cart.empty' | translate }}
        </li>
      }
    </ul>

    @if (cart.selectedLine(); as line) {
      <section class="editor" data-testid="line-editor">
        <div class="fields" role="tablist">
          @for (field of fields; track field) {
            <button
              nz-button
              type="button"
              role="tab"
              [attr.aria-selected]="editField() === field"
              [nzType]="editField() === field ? 'primary' : 'default'"
              (click)="chooseField(field)"
            >
              {{ 'POSTERMINAL.UI.cart.field.' + field | translate }}
            </button>
          }
          @if (line.price_overridden) {
            <button nz-button type="button" (click)="cart.resetPrice(line.key)">
              {{ 'POSTERMINAL.UI.cart.resetPrice' | translate }}
            </button>
          }
        </div>
        <div class="editing" data-testid="edit-value">
          {{ editText() === '' ? currentValue(line) : editText() }}
        </div>
        <app-pos-numpad
          [(value)]="editText"
          [maxDecimals]="editField() === 'quantity' ? 4 : 2"
          confirmLabel="POSTERMINAL.UI.cart.apply"
          (confirmed)="applyEdit(line.key)"
        />
      </section>
    }

    <footer class="totals" data-testid="cart-totals">
      <div class="row">
        <span>{{ 'POSTERMINAL.UI.cart.subtotal' | translate }}</span>
        <span>{{ cart.totals().subtotal_net_cents | posMoney: facade.currency() }}</span>
      </div>
      @for (bucket of cart.totals().vat_breakdown; track bucket.rate) {
        <div class="row muted" data-testid="vat-row">
          <span>{{ 'POSTERMINAL.UI.cart.vat' | translate: { rate: bucket.rate } }}</span>
          <span>{{ bucket.vat_cents | posMoney: facade.currency() }}</span>
        </div>
      }
      <div class="row total">
        <span>{{ 'POSTERMINAL.UI.cart.total' | translate }}</span>
        <span data-testid="cart-total">{{
          cart.totals().total_gross_cents | posMoney: facade.currency()
        }}</span>
      </div>
      @if (facade.cashRounding() && cart.totals().rounding_cents !== 0) {
        <div class="row muted" data-testid="rounding-row">
          <span>{{ 'POSTERMINAL.UI.cart.rounding' | translate }}</span>
          <span>{{ cart.totals().rounding_cents | posMoney: facade.currency() }}</span>
        </div>
        <div class="row total">
          <span>{{ 'POSTERMINAL.UI.cart.toPay' | translate }}</span>
          <span data-testid="cart-payable">{{
            cart.totals().payable_cents | posMoney: facade.currency()
          }}</span>
        </div>
      }
    </footer>

    <div class="actions">
      <button
        nz-button
        nzSize="large"
        type="button"
        data-testid="park-button"
        (click)="parkRequested.emit()"
      >
        {{ 'POSTERMINAL.UI.cart.park' | translate }}
      </button>
      <button
        nz-button
        nzSize="large"
        nzDanger
        type="button"
        [disabled]="cart.isEmpty()"
        (click)="clearRequested.emit()"
      >
        {{ 'POSTERMINAL.UI.cart.clear' | translate }}
      </button>
      <button
        nz-button
        nzSize="large"
        type="button"
        data-testid="quick-cash-button"
        [disabled]="!canPay()"
        (click)="quickCashRequested.emit()"
      >
        {{ 'POSTERMINAL.UI.cart.quickCash' | translate }}
      </button>
      <button
        nz-button
        nzType="primary"
        nzSize="large"
        type="button"
        class="pay"
        data-testid="pay-button"
        [disabled]="!canPay()"
        (click)="checkoutRequested.emit()"
      >
        {{ 'POSTERMINAL.UI.cart.pay' | translate }}
      </button>
    </div>
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: 8px;
      height: 100%;
      min-height: 0;
    }
    .head {
      display: flex;
      align-items: center;
      gap: 4px;
    }
    .customer {
      flex: 1;
      display: flex;
      align-items: center;
      gap: 8px;
      min-height: 44px;
      padding: 0 12px;
      text-align: left;
      cursor: pointer;
      color: inherit;
      border: 1px dashed var(--ant-color-border, #d9d9d9);
      border-radius: 8px;
      background: transparent;
    }
    .docs {
      display: flex;
      gap: 6px;
      flex-wrap: wrap;
    }
    .muted {
      color: var(--text-muted, rgba(0, 0, 0, 0.55));
    }
    .lines {
      flex: 1;
      min-height: 80px;
      margin: 0;
      padding: 0;
      overflow-y: auto;
      list-style: none;
    }
    .line {
      display: grid;
      grid-template-columns: 1fr auto auto;
      gap: 8px;
      align-items: center;
      padding: 8px;
      cursor: pointer;
      border-bottom: 1px solid var(--ant-color-border-secondary, #f0f0f0);
    }
    .line.selected {
      background: var(--ant-color-primary-bg, #e6f4ff);
    }
    .line-main {
      display: flex;
      flex-direction: column;
    }
    .name {
      font-weight: 600;
    }
    .sub {
      font-size: 12px;
      color: var(--text-muted, rgba(0, 0, 0, 0.55));
    }
    .amount {
      font-variant-numeric: tabular-nums;
      font-weight: 600;
    }
    .empty {
      padding: 24px;
      text-align: center;
      color: var(--text-muted, rgba(0, 0, 0, 0.55));
    }
    .editor {
      display: flex;
      flex-direction: column;
      gap: 6px;
      padding: 8px;
      border: 1px solid var(--ant-color-border, #d9d9d9);
      border-radius: 8px;
    }
    .fields {
      display: flex;
      gap: 6px;
      flex-wrap: wrap;
    }
    .editing {
      font-size: 24px;
      text-align: right;
      font-variant-numeric: tabular-nums;
    }
    .totals .row {
      display: flex;
      justify-content: space-between;
      font-variant-numeric: tabular-nums;
    }
    .totals .total {
      font-size: 22px;
      font-weight: 700;
    }
    .actions {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 8px;
    }
    .pay {
      min-height: 56px;
    }
  `,
})
export class PosCartPanelComponent {
  protected readonly facade = inject(PosTerminalFacade);
  protected readonly cart = this.facade.cart;

  readonly customerRequested = output<void>();
  readonly labelRequested = output<void>();
  readonly parkRequested = output<void>();
  readonly clearRequested = output<void>();
  readonly checkoutRequested = output<void>();
  readonly quickCashRequested = output<void>();

  protected readonly fields: PosLineField[] = ['quantity', 'discount', 'price'];
  protected readonly editField = signal<PosLineField>('quantity');
  protected readonly editText = signal('');

  protected readonly documentTypes = computed<PosDocumentType[]>(() =>
    documentTypesFor(this.facade.jurisdiction()),
  );
  protected readonly issues = computed(() =>
    documentIssues(this.cart.documentType(), this.cart.customer()),
  );
  protected readonly canPay = computed(() => !this.cart.isEmpty() && this.issues().length === 0);

  protected select(key: string): void {
    this.cart.select(key);
    this.editText.set('');
  }

  protected remove(key: string, event: Event): void {
    event.stopPropagation();
    this.cart.removeLine(key);
  }

  protected chooseField(field: PosLineField): void {
    this.editField.set(field);
    this.editText.set('');
  }

  protected currentValue(line: {
    quantity: string;
    discount_percent: string;
    unit_price_net: string;
  }): string {
    switch (this.editField()) {
      case 'quantity':
        return line.quantity;
      case 'discount':
        return line.discount_percent;
      default:
        return line.unit_price_net;
    }
  }

  protected applyEdit(key: string): void {
    const text = this.editText();
    if (text !== '') {
      switch (this.editField()) {
        case 'quantity':
          this.cart.setQuantity(key, text);
          break;
        case 'discount':
          this.cart.setDiscount(key, text);
          break;
        default:
          this.cart.overridePrice(key, text);
      }
    }
    this.editText.set('');
  }
}
