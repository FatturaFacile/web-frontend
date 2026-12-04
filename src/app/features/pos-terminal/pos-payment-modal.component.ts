import { Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { I18nService } from '@core/i18n';
import { TranslatePipe } from '@shared';
import { PosCustomerDisplayChannel } from './pos-customer-display.channel';
import { centsToDecimal, toCents } from './pos-money';
import { PosMoneyPipe } from './pos-money.pipe';
import { PosNumpadComponent } from './pos-numpad.component';
import {
  exactCashCents,
  loyaltyValueCents,
  pointsForCents,
  PosPaymentEntry,
  quickCashSuggestions,
  summarizePayments,
} from './pos-payment';
import {
  errorMessageOf,
  isRetryableFailure,
  PosCheckoutResult,
  PosTerminalFacade,
} from './pos-terminal.facade';
import {
  PosGiftCardLookup,
  PosLoyaltyLookup,
  PosTenderType,
  POS_TENDER_TYPES,
} from './pos-terminal.models';
import { newUuid } from './pos-util';

/** Split / mixed payments: tenders add up to the live remaining balance until the sale is settled. */
@Component({
  selector: 'app-pos-payment-modal',
  imports: [
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzInputModule,
    NzModalModule,
    NzTagModule,
    PosMoneyPipe,
    PosNumpadComponent,
    TranslatePipe,
  ],
  template: `
    <nz-modal
      [nzVisible]="open()"
      [nzTitle]="'POSTERMINAL.UI.pay.title' | translate"
      [nzFooter]="null"
      [nzMaskClosable]="false"
      nzWidth="960px"
      (nzOnCancel)="cancel()"
    >
      <ng-container *nzModalContent>
        <div class="layout">
          <section class="left" aria-live="polite">
            <div class="row">
              <span>{{ 'POSTERMINAL.UI.pay.total' | translate }}</span>
              <span data-testid="pay-total">{{
                summary().gross_cents | posMoney: facade.currency()
              }}</span>
            </div>
            @if (summary().adjustment_cents !== 0) {
              <div class="row muted" data-testid="pay-rounding">
                <span>{{ 'POSTERMINAL.UI.pay.rounding' | translate }}</span>
                <span>{{ summary().adjustment_cents | posMoney: facade.currency() }}</span>
              </div>
            }
            <div class="row">
              <span>{{ 'POSTERMINAL.UI.pay.paid' | translate }}</span>
              <span data-testid="pay-paid">{{
                summary().paid_cents | posMoney: facade.currency()
              }}</span>
            </div>
            <div class="row remaining" [class.done]="summary().settled">
              <span>{{ 'POSTERMINAL.UI.pay.remaining' | translate }}</span>
              <span data-testid="pay-remaining">{{
                summary().remaining_cents | posMoney: facade.currency()
              }}</span>
            </div>
            @if (summary().change_cents > 0) {
              <div class="row change">
                <span>{{ 'POSTERMINAL.UI.pay.change' | translate }}</span>
                <span data-testid="pay-change">{{
                  summary().change_cents | posMoney: facade.currency()
                }}</span>
              </div>
            }

            <ul class="entries" data-testid="pay-entries">
              @for (entry of entries(); track entry.id) {
                <li class="entry" data-testid="pay-entry">
                  <span>
                    {{ 'POSTERMINAL.V.tender_type.' + entry.tender_type | translate }}
                    @if (entry.unverified) {
                      <nz-tag nzColor="orange">{{
                        'POSTERMINAL.UI.pay.unverified' | translate
                      }}</nz-tag>
                    }
                  </span>
                  <span>{{ entry.amount_cents | posMoney: facade.currency() }}</span>
                  <button
                    nz-button
                    nzType="text"
                    nzSize="small"
                    type="button"
                    [attr.aria-label]="'POSTERMINAL.UI.pay.removeTender' | translate"
                    (click)="removeEntry(entry.id)"
                  >
                    <i class="fa-solid fa-xmark" aria-hidden="true"></i>
                  </button>
                </li>
              }
            </ul>

            @if (summary().overpaid) {
              <nz-alert
                nzType="error"
                nzShowIcon
                [nzMessage]="'POSTERMINAL.UI.pay.overpaid' | translate"
              />
            }
            @if (hasUnverifiedGiftCard()) {
              <nz-alert
                nzType="warning"
                nzShowIcon
                [nzMessage]="'POSTERMINAL.UI.pay.giftUnverifiedWarning' | translate"
                data-testid="gift-warning"
              />
            }
            @if (error(); as message) {
              <nz-alert nzType="error" nzShowIcon [nzMessage]="message" data-testid="pay-error" />
            }

            <button
              nz-button
              nzType="primary"
              nzSize="large"
              type="button"
              class="confirm"
              data-testid="pay-confirm"
              [disabled]="!canConfirm()"
              (click)="confirm()"
            >
              {{ 'POSTERMINAL.UI.pay.confirm' | translate }}
            </button>
          </section>

          <section class="right">
            <div class="tenders" role="tablist">
              @for (tender of availableTenders(); track tender) {
                <button
                  nz-button
                  type="button"
                  role="tab"
                  [attr.aria-selected]="tender === selectedTender()"
                  [nzType]="tender === selectedTender() ? 'primary' : 'default'"
                  [attr.data-testid]="'tender-' + tender"
                  (click)="selectTender(tender)"
                >
                  {{ 'POSTERMINAL.V.tender_type.' + tender | translate }}
                </button>
              }
            </div>

            @switch (selectedTender()) {
              @case ('cash') {
                <div class="quick" data-testid="quick-cash">
                  @for (cents of suggestions(); track cents) {
                    <button nz-button nzSize="large" type="button" (click)="addCash(cents)">
                      {{ cents | posMoney: facade.currency() }}
                    </button>
                  }
                </div>
              }
              @case ('gift_card') {
                <div class="gift">
                  <label for="pos-gift-code">{{ 'POSTERMINAL.UI.pay.giftCode' | translate }}</label>
                  <div class="gift-row">
                    <input
                      nz-input
                      nzSize="large"
                      id="pos-gift-code"
                      data-testid="gift-code"
                      [ngModel]="giftCode()"
                      (ngModelChange)="giftCode.set($event)"
                    />
                    <button
                      nz-button
                      nzSize="large"
                      type="button"
                      data-testid="gift-lookup"
                      [disabled]="giftCode().trim() === '' || busy()"
                      (click)="lookupGift()"
                    >
                      {{ 'POSTERMINAL.UI.pay.lookup' | translate }}
                    </button>
                  </div>
                  @if (giftInfo(); as info) {
                    <p class="muted" data-testid="gift-balance">
                      {{ 'POSTERMINAL.UI.pay.giftBalance' | translate }}
                      {{ info.balance | posMoney: info.currency }}
                    </p>
                  }
                  @if (giftOffline()) {
                    <nz-alert
                      nzType="warning"
                      nzShowIcon
                      [nzMessage]="'POSTERMINAL.UI.pay.giftOffline' | translate"
                    />
                  }
                </div>
              }
              @case ('loyalty_points') {
                <div class="gift" data-testid="loyalty">
                  @if (loyaltyInfo(); as info) {
                    <p>
                      {{ 'POSTERMINAL.UI.pay.loyaltyPoints' | translate: { points: info.points } }}
                      ({{ info.currency_value | posMoney: facade.currency() }})
                    </p>
                    <p class="muted">{{ 'POSTERMINAL.UI.pay.enterPoints' | translate }}</p>
                  } @else {
                    <nz-alert
                      nzType="warning"
                      nzShowIcon
                      [nzMessage]="'POSTERMINAL.UI.pay.loyaltyUnavailable' | translate"
                    />
                  }
                </div>
              }
              @case ('card_eft') {
                <div class="gift">
                  <label for="pos-card-ref">{{ 'POSTERMINAL.UI.pay.reference' | translate }}</label>
                  <input
                    nz-input
                    nzSize="large"
                    id="pos-card-ref"
                    [ngModel]="reference()"
                    (ngModelChange)="reference.set($event)"
                  />
                </div>
              }
            }

            <div class="entry-value" data-testid="entry-value">
              @if (selectedTender() === 'loyalty_points') {
                {{ text() === '' ? 0 : text() }}
              } @else {
                {{ amountPreview() | posMoney: facade.currency() }}
              }
            </div>
            <app-pos-numpad
              [(value)]="text"
              [allowDecimal]="selectedTender() !== 'loyalty_points'"
              confirmLabel="POSTERMINAL.UI.pay.addTender"
              (confirmed)="addFromNumpad()"
            />
            <button
              nz-button
              type="button"
              data-testid="fill-remaining"
              [disabled]="summary().remaining_cents === 0"
              (click)="fillRemaining()"
            >
              {{ 'POSTERMINAL.UI.pay.fillRemaining' | translate }}
            </button>
          </section>
        </div>
      </ng-container>
    </nz-modal>
  `,
  styles: `
    .layout {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 24px;
    }
    .left,
    .right {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .row {
      display: flex;
      justify-content: space-between;
      font-variant-numeric: tabular-nums;
    }
    .muted {
      color: var(--text-muted, rgba(0, 0, 0, 0.55));
    }
    .remaining {
      font-size: 28px;
      font-weight: 700;
      color: var(--ant-color-error, #ff4d4f);
    }
    .remaining.done {
      color: var(--ant-color-success, #52c41a);
    }
    .change {
      font-size: 24px;
      font-weight: 600;
    }
    .entries {
      margin: 0;
      padding: 0;
      list-style: none;
      min-height: 60px;
    }
    .entry {
      display: grid;
      grid-template-columns: 1fr auto auto;
      gap: 8px;
      align-items: center;
      padding: 4px 0;
      border-bottom: 1px solid var(--ant-color-border-secondary, #f0f0f0);
    }
    .confirm {
      margin-top: auto;
      min-height: 56px;
    }
    .tenders,
    .quick {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    .gift {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .gift-row {
      display: flex;
      gap: 8px;
    }
    .entry-value {
      font-size: 28px;
      text-align: right;
      font-variant-numeric: tabular-nums;
    }
  `,
})
export class PosPaymentModalComponent {
  protected readonly facade = inject(PosTerminalFacade);
  private readonly display = inject(PosCustomerDisplayChannel);
  private readonly i18n = inject(I18nService);

  readonly open = input(false);
  readonly completed = output<PosCheckoutResult>();
  readonly closed = output<void>();

  protected readonly entries = signal<PosPaymentEntry[]>([]);
  protected readonly selectedTender = signal<PosTenderType>('cash');
  protected readonly text = signal('');
  protected readonly reference = signal('');
  protected readonly giftCode = signal('');
  protected readonly giftInfo = signal<PosGiftCardLookup | null>(null);
  protected readonly giftOffline = signal(false);
  protected readonly loyaltyInfo = signal<PosLoyaltyLookup | null>(null);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly summary = computed(() =>
    summarizePayments(
      this.facade.cart.totals().total_gross_cents,
      this.entries(),
      this.facade.cashRounding(),
    ),
  );

  protected readonly canConfirm = computed(() => {
    const summary = this.summary();
    return (
      !this.busy() && summary.settled && (this.entries().length > 0 || summary.gross_cents === 0)
    );
  });

  protected readonly hasUnverifiedGiftCard = computed(() =>
    this.entries().some((entry) => entry.unverified),
  );

  /** Tenders that make sense now: loyalty points and customer account need a customer known to the server. */
  protected readonly availableTenders = computed<PosTenderType[]>(() => {
    const customer = this.facade.cart.customer();
    const known = customer !== null && customer.pending !== true;
    return POS_TENDER_TYPES.filter((tender) =>
      tender === 'loyalty_points' || tender === 'customer_account' ? known : true,
    );
  });

  protected readonly suggestions = computed(() =>
    quickCashSuggestions(
      exactCashCents(this.summary().remaining_cents, this.facade.cashRounding()),
      this.facade.denominations(),
    ),
  );

  protected readonly amountPreview = computed(() => toCents(this.text()));

  private readonly resetOnOpen = effect(() => {
    if (!this.open()) {
      return;
    }
    this.entries.set([]);
    this.selectedTender.set('cash');
    this.text.set('');
    this.reference.set('');
    this.giftCode.set('');
    this.giftInfo.set(null);
    this.giftOffline.set(false);
    this.loyaltyInfo.set(null);
    this.error.set(null);
  });

  /** Tells the customer screen how the customer is paying (TWINT / QR-Bill prompt) and what is left. */
  private readonly publishPayment = effect(() => {
    if (!this.open()) {
      return;
    }
    const tender = this.selectedTender();
    const qrBill = this.facade.cart.documentType() === 'swiss_qr_bill';
    this.display.publish({
      type: 'payment',
      currency: this.facade.currency(),
      method:
        qrBill && tender !== 'cash' && tender !== 'card_eft' && tender !== 'twint'
          ? 'qr_bill'
          : tender,
      amount: centsToDecimal(this.summary().payable_cents),
      remaining: centsToDecimal(this.summary().remaining_cents),
      qr_url: null,
    });
  });

  protected selectTender(tender: PosTenderType): void {
    this.selectedTender.set(tender);
    this.text.set('');
    this.error.set(null);
    if (tender === 'loyalty_points') {
      void this.loadLoyalty();
    }
  }

  protected removeEntry(id: string): void {
    this.entries.update((entries) => entries.filter((entry) => entry.id !== id));
  }

  protected fillRemaining(): void {
    const remaining = this.summary().remaining_cents;
    const cents =
      this.selectedTender() === 'cash'
        ? exactCashCents(remaining, this.facade.cashRounding())
        : remaining;
    if (this.selectedTender() === 'loyalty_points') {
      this.text.set(String(pointsForCents(remaining, this.facade.loyaltyPointValue())));
    } else {
      this.text.set(centsToDecimal(cents));
    }
  }

  protected addCash(cents: number): void {
    if (cents <= 0) {
      return;
    }
    this.entries.update((entries) => [
      ...entries,
      { id: newUuid(), tender_type: 'cash', amount_cents: cents },
    ]);
    this.text.set('');
  }

  protected addFromNumpad(): void {
    this.error.set(null);
    const tender = this.selectedTender();
    const typed = toCents(this.text());

    if (tender === 'cash') {
      this.addCash(typed);
      return;
    }

    if (tender === 'loyalty_points') {
      this.addLoyalty(Math.trunc(Number(this.text() || '0')));
      return;
    }

    const cap = this.summary().remaining_cents;
    let amount = Math.min(typed, cap);

    const entry: PosPaymentEntry = { id: newUuid(), tender_type: tender, amount_cents: 0 };

    if (tender === 'gift_card') {
      const code = this.giftCode().trim();
      if (code === '') {
        return;
      }
      const info = this.giftInfo();
      if (info) {
        amount = Math.min(amount, toCents(info.balance));
      }
      entry.gift_card_code = code;
      entry.unverified = info === null;
    }
    if (tender === 'card_eft' && this.reference().trim() !== '') {
      entry.terminal_transaction_ref = this.reference().trim();
    }

    if (amount <= 0) {
      return;
    }
    entry.amount_cents = amount;
    this.entries.update((entries) => [...entries, entry]);
    this.text.set('');
    this.reference.set('');
    if (tender === 'gift_card') {
      this.giftCode.set('');
      this.giftInfo.set(null);
      this.giftOffline.set(false);
    }
  }

  private addLoyalty(points: number): void {
    const info = this.loyaltyInfo();
    if (!info || points <= 0) {
      return;
    }
    const pointValue = this.facade.loyaltyPointValue();
    const allowed = Math.min(points, info.points);
    let amount = loyaltyValueCents(allowed, pointValue);
    let redeemed = allowed;
    if (amount > this.summary().remaining_cents) {
      amount = this.summary().remaining_cents;
      redeemed = pointsForCents(amount, pointValue);
    }
    if (amount <= 0) {
      return;
    }
    this.entries.update((entries) => [
      ...entries,
      {
        id: newUuid(),
        tender_type: 'loyalty_points',
        amount_cents: amount,
        loyalty_points: redeemed,
      },
    ]);
    this.text.set('');
    this.loyaltyInfo.update((current) =>
      current ? { ...current, points: current.points - redeemed } : current,
    );
  }

  /** Gift card: the balance is checked online; offline the code is accepted and the server validates it at sync. */
  protected async lookupGift(): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    this.giftOffline.set(false);
    try {
      const info = await this.facade.lookupGiftCard(this.giftCode().trim());
      if (info.status !== 'active') {
        this.giftInfo.set(null);
        this.error.set(this.i18n.translate('POSTERMINAL.UI.pay.giftInactive'));
      } else {
        this.giftInfo.set(info);
        this.text.set(
          centsToDecimal(Math.min(toCents(info.balance), this.summary().remaining_cents)),
        );
      }
    } catch (error) {
      if (isRetryableFailure(error)) {
        this.giftInfo.set(null);
        this.giftOffline.set(true);
      } else {
        this.error.set(this.i18n.translate('POSTERMINAL.UI.pay.giftUnknown'));
      }
    } finally {
      this.busy.set(false);
    }
  }

  private async loadLoyalty(): Promise<void> {
    const customer = this.facade.cart.customer();
    if (!customer || customer.pending || this.loyaltyInfo()) {
      return;
    }
    try {
      this.loyaltyInfo.set(await this.facade.lookupLoyalty(customer.id));
    } catch {
      this.loyaltyInfo.set(null);
    }
  }

  protected async confirm(): Promise<void> {
    if (!this.canConfirm()) {
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    try {
      const result = await this.facade.checkout(this.entries(), this.summary());
      this.completed.emit(result);
    } catch (error) {
      this.error.set(errorMessageOf(error) ?? this.i18n.translate('POSTERMINAL.UI.pay.failed'));
    } finally {
      this.busy.set(false);
    }
  }

  protected cancel(): void {
    if (!this.busy()) {
      this.closed.emit();
    }
  }
}
