import { DatePipe } from '@angular/common';
import { Component, computed, inject, input, output } from '@angular/core';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  ChatAppointmentCardPayload,
  ChatCard,
  ChatCitationCardPayload,
  ChatInvoiceCardPayload,
  ChatOrderCardPayload,
  ChatPaymentCardPayload,
  ChatPaymentMethod,
  ChatStockCardPayload,
  ChatTicketCardPayload,
  TranslateService,
} from '@core';
import { TranslatePipe } from '@shared';
import { ChatCitationPillsComponent } from './chat-citation-pills.component';
import { formatMoney, formatSlot, safeUrl } from './portal-chatbot.util';

export interface ChatInvoicePayment {
  invoiceId: string;
  method: ChatPaymentMethod | null;
}

/**
 * Interactive rich card rendered inside a chat bubble: invoice (PDF download, pay now), order and shipment tracking, payment methods, stock and verified
 * price, ticket / RMA confirmation, appointment slots and RAG source citations. The data is what the tools read for the signed-in account; the card
 * only presents it and reports what the user pressed.
 */
@Component({
  selector: 'app-chat-rich-card',
  imports: [DatePipe, NzButtonModule, NzTagModule, TranslatePipe, ChatCitationPillsComponent],
  styleUrl: './portal-chatbot.scss',
  template: `
    @if (invoice(); as inv) {
      <section
        class="pcb-card"
        data-testid="pcb-card-invoice"
        [attr.aria-label]="'portalChatbot.card.invoice.title' | translate"
      >
        <header class="pcb-card-head">
          <i class="fa-solid fa-file-invoice-dollar" aria-hidden="true"></i>
          <strong
            >{{ 'portalChatbot.card.invoice.title' | translate }} {{ inv.invoice_number }}</strong
          >
          <nz-tag [nzColor]="statusColor(inv.payment_status)">{{
            statusLabel(inv.payment_status)
          }}</nz-tag>
        </header>
        <dl class="pcb-facts">
          <dt>{{ 'portalChatbot.card.invoice.date' | translate }}</dt>
          <dd>{{ inv.date ? (inv.date | date: 'mediumDate') : '–' }}</dd>
          <dt>{{ 'portalChatbot.card.invoice.dueDate' | translate }}</dt>
          <dd>{{ inv.due_date ? (inv.due_date | date: 'mediumDate') : '–' }}</dd>
          <dt>{{ 'portalChatbot.card.invoice.total' | translate }}</dt>
          <dd>{{ money(inv.total, inv.currency) }}</dd>
          <dt>{{ 'portalChatbot.card.invoice.balance' | translate }}</dt>
          <dd data-testid="pcb-invoice-balance">{{ money(inv.balance, inv.currency) }}</dd>
        </dl>
        @if (inv.download_url !== null || inv.payment_methods.length > 0) {
          <footer class="pcb-card-actions">
            @if (inv.download_url !== null) {
              <button
                nz-button
                nzSize="small"
                type="button"
                data-testid="pcb-invoice-download"
                (click)="downloadInvoice.emit(inv.invoice_id)"
              >
                <i class="fa-solid fa-file-pdf" aria-hidden="true"></i>
                {{ 'portalChatbot.card.invoice.downloadPdf' | translate }}
              </button>
            }
            @for (method of inv.payment_methods; track method) {
              <button
                nz-button
                nzType="primary"
                nzSize="small"
                type="button"
                [attr.data-testid]="'pcb-invoice-pay-' + method"
                (click)="payInvoice.emit({ invoiceId: inv.invoice_id, method })"
              >
                {{ 'portalChatbot.card.invoice.payNow' | translate }} ·
                {{ 'portalChatbot.paymentMethod.' + method | translate }}
              </button>
            }
          </footer>
        }
      </section>
    }

    @if (payment(); as pay) {
      <section
        class="pcb-card"
        data-testid="pcb-card-payment"
        [attr.aria-label]="'portalChatbot.card.payment.title' | translate"
      >
        <header class="pcb-card-head">
          <i class="fa-solid fa-credit-card" aria-hidden="true"></i>
          <strong
            >{{ 'portalChatbot.card.payment.title' | translate }} {{ pay.invoice_number }}</strong
          >
        </header>
        <p class="pcb-amount" data-testid="pcb-payment-amount">
          {{ money(pay.amount, pay.currency) }}
        </p>
        <footer class="pcb-card-actions">
          @for (method of pay.methods; track method) {
            <button
              nz-button
              nzSize="small"
              type="button"
              [attr.data-testid]="'pcb-payment-' + method"
              (click)="payInvoice.emit({ invoiceId: pay.invoice_id, method })"
            >
              {{ 'portalChatbot.paymentMethod.' + method | translate }}
            </button>
          }
        </footer>
      </section>
    }

    @if (order(); as ord) {
      <section
        class="pcb-card"
        data-testid="pcb-card-order"
        [attr.aria-label]="'portalChatbot.card.order.title' | translate"
      >
        <header class="pcb-card-head">
          <i class="fa-solid fa-truck-fast" aria-hidden="true"></i>
          <strong>{{ 'portalChatbot.card.order.title' | translate }} {{ ord.order_number }}</strong>
          <nz-tag [nzColor]="statusColor(ord.status)">{{ statusLabel(ord.status) }}</nz-tag>
        </header>
        <ol
          class="pcb-timeline"
          [attr.aria-label]="'portalChatbot.card.order.timeline' | translate"
        >
          @for (step of ord.timeline; track step.step) {
            <li [class.pcb-done]="step.done" [attr.data-testid]="'pcb-step-' + step.step">
              <i
                class="fa-solid"
                [class.fa-circle-check]="step.done"
                [class.fa-circle]="!step.done"
                aria-hidden="true"
              ></i>
              {{ 'portalChatbot.card.order.step.' + step.step | translate }}
            </li>
          }
        </ol>
        <dl class="pcb-facts">
          <dt>{{ 'portalChatbot.card.order.total' | translate }}</dt>
          <dd>{{ money(ord.total, ord.currency) }}</dd>
          <dt>{{ 'portalChatbot.card.order.eta' | translate }}</dt>
          <dd data-testid="pcb-order-eta">{{ ord.eta ? (ord.eta | date: 'mediumDate') : '–' }}</dd>
          @if (ord.shipment; as ship) {
            <dt>{{ 'portalChatbot.card.order.carrier' | translate }}</dt>
            <dd>{{ ship.carrier ?? '–' }}</dd>
            <dt>{{ 'portalChatbot.card.order.tracking' | translate }}</dt>
            <dd>
              @if (trackingUrl(ship.tracking_url); as url) {
                <a
                  [href]="url"
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid="pcb-tracking-link"
                  >{{ ship.tracking_number }}</a
                >
              } @else {
                <span data-testid="pcb-tracking-code">{{ ship.tracking_number ?? '–' }}</span>
              }
            </dd>
          }
        </dl>
        @if (ord.lines.length > 0) {
          <ul class="pcb-lines">
            @for (line of ord.lines; track $index) {
              <li>{{ line.quantity }} × {{ line.description }}</li>
            }
          </ul>
        }
      </section>
    }

    @if (stock(); as item) {
      <section
        class="pcb-card"
        data-testid="pcb-card-stock"
        [attr.aria-label]="'portalChatbot.card.stock.title' | translate"
      >
        <header class="pcb-card-head">
          <i class="fa-solid fa-boxes-stacked" aria-hidden="true"></i>
          <strong>{{ item.name }}</strong>
          <nz-tag>{{ item.sku }}</nz-tag>
        </header>
        <p class="pcb-availability" data-testid="pcb-stock-availability">
          @if (item.available_qty === null) {
            <nz-tag>{{ 'portalChatbot.card.stock.untracked' | translate }}</nz-tag>
          } @else if (item.in_stock) {
            <nz-tag nzColor="green">{{
              'portalChatbot.card.stock.inStock' | translate: { qty: item.available_qty }
            }}</nz-tag>
          } @else {
            <nz-tag nzColor="red">{{ 'portalChatbot.card.stock.outOfStock' | translate }}</nz-tag>
          }
        </p>
        <p class="pcb-amount" data-testid="pcb-stock-price">
          {{ money(item.unit_price, item.currency) }}
          <small>/ {{ item.unit_measure }}</small>
          @if (item.discount_percent !== null) {
            <nz-tag nzColor="gold">−{{ item.discount_percent }}%</nz-tag>
          }
        </p>
        <small class="pcb-hint">
          {{
            (item.price_kind === 'price_list'
              ? 'portalChatbot.card.stock.yourPrice'
              : 'portalChatbot.card.stock.listPrice'
            ) | translate
          }}
        </small>
        <footer class="pcb-card-actions">
          <button
            nz-button
            nzSize="small"
            type="button"
            data-testid="pcb-stock-inquire"
            (click)="inquire.emit(item.sku)"
          >
            {{ 'portalChatbot.card.stock.inquire' | translate }}
          </button>
        </footer>
      </section>
    }

    @if (ticket(); as tk) {
      <section
        class="pcb-card"
        data-testid="pcb-card-ticket"
        [attr.aria-label]="'portalChatbot.card.ticket.title' | translate"
      >
        <header class="pcb-card-head">
          <i class="fa-solid fa-ticket" aria-hidden="true"></i>
          <strong
            >{{ 'portalChatbot.card.ticket.title' | translate }} {{ tk.ticket_number }}</strong
          >
        </header>
        <dl class="pcb-facts">
          <dt>{{ 'portalChatbot.card.ticket.category' | translate }}</dt>
          <dd>{{ 'portalChatbot.ticketCategory.' + tk.category | translate }}</dd>
          <dt>{{ 'portalChatbot.card.ticket.priority' | translate }}</dt>
          <dd>{{ 'portalChatbot.ticketPriority.' + tk.priority | translate }}</dd>
          <dt>{{ 'portalChatbot.card.ticket.sla' | translate }}</dt>
          <dd data-testid="pcb-ticket-sla">
            {{ tk.sla_due_at ? (tk.sla_due_at | date: 'medium') : '–' }}
          </dd>
        </dl>
      </section>
    }

    @if (appointment(); as appt) {
      <section
        class="pcb-card"
        data-testid="pcb-card-appointment"
        [attr.aria-label]="'portalChatbot.card.appointment.title' | translate"
      >
        <header class="pcb-card-head">
          <i class="fa-solid fa-calendar-check" aria-hidden="true"></i>
          <strong>
            {{ 'portalChatbot.card.appointment.title' | translate }}
            @if (appt.appointment_number) {
              {{ appt.appointment_number }}
            }
          </strong>
        </header>
        @if (appt.starts_at) {
          <p data-testid="pcb-appointment-when">{{ appt.starts_at | date: 'medium' }}</p>
        }
        @if (appt.slots.length > 0) {
          <p class="pcb-hint">{{ 'portalChatbot.card.appointment.pick' | translate }}</p>
          <div
            class="pcb-slots"
            role="group"
            [attr.aria-label]="'portalChatbot.card.appointment.slots' | translate"
          >
            @for (slot of appt.slots; track slot) {
              <button
                nz-button
                nzSize="small"
                type="button"
                [attr.data-testid]="'pcb-slot-' + slot"
                (click)="slotSelected.emit(slot)"
              >
                {{ slotLabel(slot) }}
              </button>
            }
          </div>
        }
      </section>
    }

    @if (citations(); as cited) {
      <app-chat-citation-pills [citations]="cited.citations" />
    }
  `,
})
export class ChatRichCardComponent {
  private readonly i18n = inject(TranslateService);

  readonly card = input.required<ChatCard>();

  readonly downloadInvoice = output<string>();
  readonly payInvoice = output<ChatInvoicePayment>();
  readonly inquire = output<string>();
  readonly slotSelected = output<string>();

  protected readonly invoice = computed<ChatInvoiceCardPayload | null>(() => {
    const card = this.card();
    return card.type === 'invoice_card' ? card.payload : null;
  });
  protected readonly payment = computed<ChatPaymentCardPayload | null>(() => {
    const card = this.card();
    return card.type === 'payment_link_card' ? card.payload : null;
  });
  protected readonly order = computed<ChatOrderCardPayload | null>(() => {
    const card = this.card();
    return card.type === 'order_shipment_card' ? card.payload : null;
  });
  protected readonly stock = computed<ChatStockCardPayload | null>(() => {
    const card = this.card();
    return card.type === 'stock_availability_card' ? card.payload : null;
  });
  protected readonly ticket = computed<ChatTicketCardPayload | null>(() => {
    const card = this.card();
    return card.type === 'ticket_created_card' ? card.payload : null;
  });
  protected readonly appointment = computed<ChatAppointmentCardPayload | null>(() => {
    const card = this.card();
    return card.type === 'appointment_card' ? card.payload : null;
  });
  protected readonly citations = computed<ChatCitationCardPayload | null>(() => {
    const card = this.card();
    return card.type === 'rag_citation_card' ? card.payload : null;
  });

  protected money(amount: number, currency: string): string {
    return formatMoney(amount, currency, this.i18n.currentLanguage());
  }

  protected slotLabel(slot: string): string {
    return formatSlot(slot, this.i18n.currentLanguage());
  }

  protected trackingUrl(url: string | null): string | null {
    return safeUrl(url);
  }

  /** The translated status; the code the API reported when the dictionary has no word for it (statuses of other modules). */
  protected statusLabel(status: string): string {
    const key = `portalChatbot.status.${status}`;
    const text = this.i18n.instant(key);

    return text === key ? status : text;
  }

  protected statusColor(status: string): string {
    switch (status) {
      case 'paid':
      case 'delivered':
      case 'completed':
        return 'green';
      case 'overdue':
      case 'cancelled':
        return 'red';
      case 'partial':
      case 'processing':
        return 'orange';
      default:
        return 'blue';
    }
  }
}
