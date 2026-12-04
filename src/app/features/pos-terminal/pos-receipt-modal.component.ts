import { DatePipe } from '@angular/common';
import { Component, input, output } from '@angular/core';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { TranslatePipe } from '@shared';
import { computeLine } from './pos-money';
import { PosMoneyPipe } from './pos-money.pipe';
import { PosCheckoutResult } from './pos-terminal.facade';

/** Change screen and receipt after a checkout (local receipt when the sale is queued), printable with `window.print()`. */
@Component({
  selector: 'app-pos-receipt-modal',
  imports: [DatePipe, NzAlertModule, NzButtonModule, NzModalModule, PosMoneyPipe, TranslatePipe],
  template: `
    <nz-modal
      [nzVisible]="result() !== null"
      [nzTitle]="'POSTERMINAL.UI.receipt.title' | translate"
      [nzFooter]="null"
      nzWidth="520px"
      nzWrapClassName="pos-receipt-wrap"
      (nzOnCancel)="closed.emit()"
    >
      <ng-container *nzModalContent>
        @if (result(); as r) {
          @if (r.summary.change_cents > 0) {
            <div class="change" data-testid="change-screen">
              <span>{{ 'POSTERMINAL.UI.receipt.change' | translate }}</span>
              <strong>{{ r.summary.change_cents | posMoney: r.currency }}</strong>
            </div>
          }
          @if (r.queued) {
            <nz-alert
              nzType="warning"
              nzShowIcon
              [nzMessage]="'POSTERMINAL.UI.receipt.queued' | translate"
              data-testid="receipt-queued"
            />
          }
          @if (r.unverifiedGiftCards) {
            <nz-alert
              nzType="warning"
              nzShowIcon
              [nzMessage]="'POSTERMINAL.UI.pay.giftUnverifiedWarning' | translate"
            />
          }

          <article class="receipt" id="pos-receipt" data-testid="receipt">
            <header>
              <strong>{{ r.terminalName }}</strong>
              <div>{{ 'POSTERMINAL.V.document_type.' + r.documentType | translate }}</div>
              <div data-testid="receipt-number">
                @if (r.orderNumber) {
                  {{ r.orderNumber }}
                } @else {
                  {{ 'POSTERMINAL.UI.receipt.localRef' | translate }} {{ r.localRef }}
                }
              </div>
              @if (r.invoiceNumber) {
                <div>{{ 'POSTERMINAL.UI.receipt.invoice' | translate }} {{ r.invoiceNumber }}</div>
              }
              <div>{{ r.issuedAt | date: 'short' }}</div>
              @if (r.customer) {
                <div>{{ r.customer.display_name }}</div>
              }
            </header>

            <table>
              <tbody>
                @for (line of r.lines; track line.key) {
                  <tr>
                    <td>{{ line.quantity }} × {{ line.name }}</td>
                    <td class="num">{{ gross(line) | posMoney: r.currency }}</td>
                  </tr>
                }
              </tbody>
            </table>

            <div class="row">
              <span>{{ 'POSTERMINAL.UI.cart.subtotal' | translate }}</span
              ><span>{{ r.totals.subtotal_net_cents | posMoney: r.currency }}</span>
            </div>
            @for (bucket of r.totals.vat_breakdown; track bucket.rate) {
              <div class="row muted">
                <span>{{ 'POSTERMINAL.UI.cart.vat' | translate: { rate: bucket.rate } }}</span>
                <span>{{ bucket.vat_cents | posMoney: r.currency }}</span>
              </div>
            }
            <div class="row total">
              <span>{{ 'POSTERMINAL.UI.cart.total' | translate }}</span
              ><span>{{ r.totals.total_gross_cents | posMoney: r.currency }}</span>
            </div>
            @if (r.summary.adjustment_cents !== 0) {
              <div class="row muted">
                <span>{{ 'POSTERMINAL.UI.cart.rounding' | translate }}</span
                ><span>{{ r.summary.adjustment_cents | posMoney: r.currency }}</span>
              </div>
            }
            @for (payment of r.payments; track $index) {
              <div class="row">
                <span>{{ 'POSTERMINAL.V.tender_type.' + payment.tender_type | translate }}</span>
                <span>{{ payment.cash_tendered ?? payment.amount | posMoney: r.currency }}</span>
              </div>
            }
            @if (r.summary.change_cents > 0) {
              <div class="row">
                <span>{{ 'POSTERMINAL.UI.receipt.change' | translate }}</span
                ><span>{{ r.summary.change_cents | posMoney: r.currency }}</span>
              </div>
            }
          </article>

          @if (r.qrBillUrl) {
            <a
              class="qr"
              [href]="r.qrBillUrl"
              target="_blank"
              rel="noopener"
              data-testid="qr-bill-link"
            >
              {{ 'POSTERMINAL.UI.receipt.qrBill' | translate }}
            </a>
          }

          <div class="actions">
            <button
              nz-button
              nzSize="large"
              type="button"
              data-testid="print-receipt"
              (click)="print()"
            >
              {{ 'POSTERMINAL.UI.receipt.print' | translate }}
            </button>
            <button
              nz-button
              nzType="primary"
              nzSize="large"
              type="button"
              data-testid="new-sale"
              (click)="closed.emit()"
            >
              {{ 'POSTERMINAL.UI.receipt.newSale' | translate }}
            </button>
          </div>
        }
      </ng-container>
    </nz-modal>
  `,
  styles: `
    .change {
      display: flex;
      flex-direction: column;
      align-items: center;
      padding: 16px;
      font-size: 18px;
    }
    .change strong {
      font-size: 44px;
      font-variant-numeric: tabular-nums;
    }
    .receipt {
      margin: 12px 0;
      padding: 12px;
      font-family: monospace;
      border: 1px dashed var(--ant-color-border, #d9d9d9);
    }
    .receipt header {
      text-align: center;
      margin-bottom: 8px;
    }
    table {
      width: 100%;
      margin-bottom: 8px;
    }
    .num {
      text-align: right;
    }
    .row {
      display: flex;
      justify-content: space-between;
    }
    .total {
      font-weight: 700;
    }
    .muted {
      color: var(--text-muted, rgba(0, 0, 0, 0.55));
    }
    .qr {
      display: block;
      margin-bottom: 12px;
    }
    .actions {
      display: flex;
      gap: 8px;
      justify-content: space-between;
    }
    @media print {
      :host ::ng-deep .actions,
      :host ::ng-deep nz-alert {
        display: none;
      }
    }
  `,
})
export class PosReceiptModalComponent {
  readonly result = input<PosCheckoutResult | null>(null);
  readonly closed = output<void>();

  protected gross(line: Parameters<typeof computeLine>[0]): number {
    return computeLine(line).gross_cents;
  }

  protected print(): void {
    window.print();
  }
}
