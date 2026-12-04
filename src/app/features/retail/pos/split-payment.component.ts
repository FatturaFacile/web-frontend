import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { RetailApiService, RetailGiftCard, RetailPaymentMethod } from '@core';
import { MoneyPipe, TranslatePipe } from '@shared';
import { canSettle, changeDueCents, defaultTenderAmount, fromCents, quickCashAmounts, remainingCents, TenderLine, tenderedCents } from './pos-math';

/** Methods that spend the balance of a gift card, voucher or store credit: they need its code. */
export const PREPAID_METHODS: RetailPaymentMethod[] = ['voucher', 'gift_card', 'store_credit'];

/**
 * Multi-tender checkout (pagamenti frazionati): quick-cash buttons, a numeric keypad, partial amounts spread over several
 * methods and the change due. Gift cards, vouchers and store credit are read by code and capped at their balance.
 */
@Component({
  selector: 'app-split-payment',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, MoneyPipe, NzButtonModule, NzInputModule, NzStatisticModule, NzTagModule, TranslatePipe],
  template: `
    <div class="split-payment">
      <div class="split-payment__summary">
        <nz-statistic [nzTitle]="'RETAIL_POS.TOTAL_DUE' | translate" [nzValue]="(totalCents() / 100 | money)!" />
        <nz-statistic [nzTitle]="'RETAIL_POS.REMAINING' | translate" [nzValue]="(remaining() | money)!" />
        <nz-statistic [nzTitle]="'RETAIL_POS.CHANGE_DUE' | translate" [nzValue]="(change() | money)!" />
      </div>

      <div class="split-payment__methods">
        @for (method of methods(); track method) {
          <button nz-button type="button" [nzType]="method === selected() ? 'primary' : 'default'" (click)="select(method)">
            {{ 'RETAIL_CASHIER.METHOD_' + method.toUpperCase() | translate }}
          </button>
        }
      </div>

      @if (isPrepaid()) {
        <div class="split-payment__card">
          <input nz-input [placeholder]="'RETAIL_POS.GIFT_CARD_CODE' | translate" [ngModel]="reference()" (ngModelChange)="reference.set($event)" />
          <button nz-button type="button" (click)="lookup()">{{ 'RETAIL_POS.GIFT_CARD_LOOKUP' | translate }}</button>
          @if (card(); as found) {
            <nz-tag [nzColor]="found.status === 'active' ? 'green' : 'red'">{{ found.code }} · {{ found.balance | money }}</nz-tag>
          }
        </div>
      }

      <div class="split-payment__entry">
        <div class="split-payment__display" data-testid="keypad-display">{{ display() | money }}</div>
        <div class="split-payment__keypad">
          @for (key of keys; track key) {
            <button nz-button type="button" nzSize="large" (click)="press(key)">{{ key }}</button>
          }
          <button nz-button type="button" nzSize="large" (click)="press('back')">&#9003;</button>
        </div>
        <div class="split-payment__quick">
          @for (amount of quick(); track amount) {
            <button nz-button type="button" nzSize="large" (click)="quickCash(amount)">{{ amount | money }}</button>
          }
        </div>
      </div>

      <button nz-button type="button" nzType="primary" nzBlock (click)="addTender()" [disabled]="!canAdd()">{{ 'RETAIL_POS.ADD_PAYMENT' | translate }}</button>

      <ul class="split-payment__tenders">
        @for (payment of payments(); track $index) {
          <li>
            <span>{{ 'RETAIL_CASHIER.METHOD_' + payment.method.toUpperCase() | translate }}{{ payment.reference ? ' (' + payment.reference + ')' : '' }}</span>
            <strong>{{ payment.amount | money }}</strong>
            <button nz-button nzType="link" type="button" (click)="removeTender($index)">&times;</button>
          </li>
        }
      </ul>

      <div class="split-payment__actions">
        <button nz-button type="button" (click)="cancelled.emit()">{{ 'RETAIL_POS.CANCEL' | translate }}</button>
        <button nz-button type="button" nzType="primary" nzSize="large" [disabled]="!settleable()" (click)="confirmed.emit(payments())">{{ 'RETAIL_POS.CONFIRM_PAYMENT' | translate }}</button>
      </div>
    </div>
  `,
  styles: `
    .split-payment { display: grid; gap: 12px; }
    .split-payment__summary { display: flex; gap: 24px; }
    .split-payment__methods, .split-payment__quick, .split-payment__card, .split-payment__actions { display: flex; flex-wrap: wrap; gap: 8px; }
    .split-payment__display { font-size: 28px; font-weight: 600; text-align: right; padding: 8px 12px; border: 1px solid var(--ant-color-border, #d9d9d9); border-radius: 6px; }
    .split-payment__keypad { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin: 8px 0; }
    .split-payment__tenders { list-style: none; margin: 0; padding: 0; }
    .split-payment__tenders li { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
    .split-payment__actions { justify-content: flex-end; }
  `,
})
export class SplitPaymentComponent {
  private readonly api = inject(RetailApiService);

  /** Amount to collect, in cents. */
  readonly totalCents = input.required<number>();
  readonly methods = input<RetailPaymentMethod[]>(['cash', 'card', 'mobile', 'gift_card', 'voucher', 'store_credit']);

  readonly confirmed = output<TenderLine[]>();
  readonly cancelled = output<void>();

  readonly keys = ['7', '8', '9', '4', '5', '6', '1', '2', '3', '0', '00', '.'];

  readonly payments = signal<TenderLine[]>([]);
  readonly selected = signal<RetailPaymentMethod>('cash');
  readonly typed = signal('');
  readonly reference = signal('');
  readonly card = signal<RetailGiftCard | null>(null);

  readonly remainingCents = computed(() => remainingCents(this.totalCents(), this.payments()));
  readonly remaining = computed(() => fromCents(this.remainingCents()));
  readonly change = computed(() => fromCents(changeDueCents(this.totalCents(), this.payments())));
  readonly tendered = computed(() => fromCents(tenderedCents(this.payments())));
  readonly settleable = computed(() => canSettle(this.totalCents(), this.payments()));
  readonly isPrepaid = computed(() => PREPAID_METHODS.includes(this.selected()));
  readonly quick = computed(() => (this.selected() === 'cash' ? quickCashAmounts(this.remainingCents()) : []));

  /** What the keypad shows: the typed amount, or the amount still due when nothing was typed. */
  readonly display = computed(() => {
    const typed = this.typed();

    return typed === '' ? this.defaultAmount() : Number(typed);
  });

  readonly canAdd = computed(() => {
    if (this.remainingCents() === 0 || this.display() <= 0) {
      return false;
    }

    return !this.isPrepaid() || this.reference().trim() !== '';
  });

  select(method: RetailPaymentMethod): void {
    this.selected.set(method);
    this.card.set(null);
    this.reference.set('');
    this.typed.set('');
  }

  press(key: string): void {
    if (key === 'back') {
      this.typed.update((value) => value.slice(0, -1));

      return;
    }

    if (key === '.' && this.typed().includes('.')) {
      return;
    }

    const next = this.typed() + (key === '.' && this.typed() === '' ? '0.' : key);
    const decimals = next.split('.')[1];

    if (decimals !== undefined && decimals.length > 2) {
      return;
    }

    this.typed.set(next);
  }

  quickCash(amount: number): void {
    this.typed.set(String(amount));
    this.addTender();
  }

  lookup(): void {
    const code = this.reference().trim();

    if (code === '') {
      return;
    }

    this.api.lookupGiftCard(code).subscribe({ next: (response) => this.card.set(response.data), error: () => this.card.set(null) });
  }

  addTender(): void {
    if (!this.canAdd()) {
      return;
    }

    const method = this.selected();
    let amount = defaultTenderAmount(this.totalCents(), this.payments(), method, this.typed() === '' ? null : Number(this.typed()));
    const card = this.card();

    if (this.isPrepaid() && card !== null) {
      amount = Math.min(amount, Number(card.balance));
    }

    if (amount <= 0) {
      return;
    }

    this.payments.update((payments) => [...payments, { method, amount, reference: this.isPrepaid() ? this.reference().trim().toUpperCase() : null }]);
    this.typed.set('');
    this.reference.set('');
    this.card.set(null);
  }

  removeTender(index: number): void {
    this.payments.update((payments) => payments.filter((_, position) => position !== index));
  }

  private defaultAmount(): number {
    return defaultTenderAmount(this.totalCents(), this.payments(), this.selected());
  }
}
