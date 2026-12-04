import { Component, DestroyRef, inject, OnInit } from '@angular/core';
import { TranslatePipe } from '@shared';
import { PosCustomerDisplayChannel } from './pos-customer-display.channel';
import { PosMoneyPipe } from './pos-money.pipe';

/**
 * `/pos/customer-display`: the customer-facing second screen. It only renders what the terminal broadcasts: scanned
 * items, discounts, the running total, the TWINT / QR-Bill payment prompt and the thank-you / change screen.
 */
@Component({
  selector: 'app-pos-customer-display-page',
  imports: [PosMoneyPipe, TranslatePipe],
  template: `
    <main
      class="display"
      id="main-content"
      data-testid="customer-display"
      [attr.data-view]="message().type"
    >
      @switch (message().type) {
        @case ('cart') {
          @if (cart(); as c) {
            <section class="cart">
              <h1>{{ 'POSTERMINAL.UI.display.yourOrder' | translate }}</h1>
              @if (c.customer_name) {
                <p class="customer">{{ c.customer_name }}</p>
              }
              <ul class="lines" data-testid="display-lines">
                @for (line of c.lines; track $index) {
                  <li [class.latest]="line.name === c.last_added">
                    <span class="name">{{ line.quantity }} × {{ line.name }}</span>
                    @if (line.discount_percent !== '0') {
                      <span class="discount">-{{ line.discount_percent }}%</span>
                    }
                    <span class="amount">{{ line.total_gross | posMoney: c.currency }}</span>
                  </li>
                }
              </ul>
              <div class="totals">
                @if (c.discount_total !== '0.00') {
                  <div class="row discount" data-testid="display-discount">
                    <span>{{ 'POSTERMINAL.UI.display.discount' | translate }}</span>
                    <span>-{{ c.discount_total | posMoney: c.currency }}</span>
                  </div>
                }
                <div class="row">
                  <span>{{ 'POSTERMINAL.UI.display.vat' | translate }}</span
                  ><span>{{ c.totals.vat | posMoney: c.currency }}</span>
                </div>
                @if (c.totals.rounding !== '0.00') {
                  <div class="row">
                    <span>{{ 'POSTERMINAL.UI.cart.rounding' | translate }}</span
                    ><span>{{ c.totals.rounding | posMoney: c.currency }}</span>
                  </div>
                }
                <div class="row total">
                  <span>{{ 'POSTERMINAL.UI.display.total' | translate }}</span>
                  <span data-testid="display-total">{{
                    c.totals.payable | posMoney: c.currency
                  }}</span>
                </div>
              </div>
            </section>
          }
        }
        @case ('payment') {
          @if (payment(); as p) {
            <section class="center" data-testid="display-payment">
              <h1>{{ 'POSTERMINAL.UI.display.toPay' | translate }}</h1>
              <div class="huge">{{ p.remaining | posMoney: p.currency }}</div>
              <p class="prompt">{{ 'POSTERMINAL.UI.display.pay.' + p.method | translate }}</p>
              @if (p.qr_url) {
                <a class="qr" [href]="p.qr_url" target="_blank" rel="noopener">{{ p.qr_url }}</a>
              }
            </section>
          }
        }
        @case ('thanks') {
          @if (thanks(); as t) {
            <section class="center" data-testid="display-thanks">
              <h1>{{ 'POSTERMINAL.UI.display.thanks' | translate }}</h1>
              <div class="huge">{{ t.total | posMoney: t.currency }}</div>
              @if (t.change !== '0.00') {
                <p class="prompt" data-testid="display-change">
                  {{ 'POSTERMINAL.UI.display.change' | translate }}:
                  {{ t.change | posMoney: t.currency }}
                </p>
              }
              @if (t.qr_bill_url) {
                <a class="qr" [href]="t.qr_bill_url" target="_blank" rel="noopener">{{
                  'POSTERMINAL.UI.receipt.qrBill' | translate
                }}</a>
              }
            </section>
          }
        }
        @default {
          <section class="center" data-testid="display-idle">
            <h1>{{ 'POSTERMINAL.UI.display.welcome' | translate }}</h1>
          </section>
        }
      }
    </main>
  `,
  styles: `
    :host {
      display: block;
    }
    .display {
      min-height: 100vh;
      padding: 32px 48px;
      color: #fff;
      background: #0b2545;
      font-size: 24px;
    }
    h1 {
      margin: 0 0 16px;
      font-size: 40px;
      color: inherit;
    }
    .center {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      min-height: calc(100vh - 64px);
      text-align: center;
      gap: 16px;
    }
    .huge {
      font-size: 96px;
      font-weight: 700;
      font-variant-numeric: tabular-nums;
    }
    .prompt {
      font-size: 32px;
    }
    .qr {
      color: #8ecae6;
      word-break: break-all;
    }
    .customer {
      opacity: 0.8;
    }
    .lines {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .lines li {
      display: grid;
      grid-template-columns: 1fr auto auto;
      gap: 16px;
      padding: 10px 0;
      border-bottom: 1px solid rgba(255, 255, 255, 0.15);
    }
    .lines li.latest {
      background: rgba(255, 255, 255, 0.08);
    }
    .amount,
    .row span:last-child {
      font-variant-numeric: tabular-nums;
    }
    .discount {
      color: #ffd166;
    }
    .totals {
      margin-top: 24px;
    }
    .row {
      display: flex;
      justify-content: space-between;
    }
    .total {
      font-size: 56px;
      font-weight: 700;
    }
  `,
})
export class PosCustomerDisplayPageComponent implements OnInit {
  private readonly channel = inject(PosCustomerDisplayChannel);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly message = this.channel.received;

  protected cart() {
    const message = this.message();
    return message.type === 'cart' ? message : null;
  }

  protected payment() {
    const message = this.message();
    return message.type === 'payment' ? message : null;
  }

  protected thanks() {
    const message = this.message();
    return message.type === 'thanks' ? message : null;
  }

  ngOnInit(): void {
    this.channel.connect(false);
    this.channel.requestState();
    this.destroyRef.onDestroy(() => this.channel.disconnect());
  }
}
