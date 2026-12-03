import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ChatCard, I18nService } from '@core';
import { ChatRichCardComponent } from './chat-rich-card.component';

const invoice: ChatCard = {
  type: 'invoice_card',
  payload: {
    invoice_id: 'i-1',
    invoice_number: 'INV-2027-0001',
    date: '2027-01-05',
    due_date: '2027-02-04',
    currency: 'CHF',
    total: 1500,
    balance: 1000,
    payment_status: 'partial',
    is_open: true,
    download_url: 'https://files.example/inv.pdf',
    payment_methods: ['twint', 'card'],
  },
};

function settled(): ChatCard {
  return invoice.type === 'invoice_card'
    ? { type: 'invoice_card', payload: { ...invoice.payload, is_open: false, payment_methods: [] } }
    : invoice;
}

function order(trackingUrl: string): ChatCard {
  return {
    type: 'order_shipment_card',
    payload: {
      kind: 'sales_order',
      order_number: 'SO-1',
      date: '2027-01-10',
      status: 'confirmed',
      fulfillment_status: 'shipped',
      currency: 'CHF',
      total: 500,
      eta: '2027-01-20',
      lines: [],
      shipment: {
        ddt_number: 'DDT-1',
        carrier: 'Post',
        tracking_number: 'TRK1',
        tracking_url: trackingUrl,
        shipping_status: 'shipped',
        shipped_at: null,
        delivered_at: null,
      },
      timeline: [
        { step: 'confirmed', done: true },
        { step: 'shipped', done: true },
        { step: 'delivered', done: false },
      ],
    },
  };
}

describe('ChatRichCardComponent', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: I18nService,
          useValue: {
            instant: vi.fn((key: string) => key),
            translate: vi.fn((key: string) => key),
            currentLanguage: signal('en'),
            locale: signal('en'),
            setLanguage: vi.fn(() => Promise.resolve({})),
          },
        },
      ],
    });
  });

  function render(card: ChatCard) {
    const fixture = TestBed.createComponent(ChatRichCardComponent);
    fixture.componentRef.setInput('card', card);
    fixture.detectChanges();

    return { fixture, root: fixture.nativeElement as HTMLElement };
  }

  it('shows the open balance of an invoice and emits the download and the payment', () => {
    const { fixture, root } = render(invoice);
    const downloads: string[] = [];
    const payments: unknown[] = [];
    fixture.componentInstance.downloadInvoice.subscribe((id) => downloads.push(id));
    fixture.componentInstance.payInvoice.subscribe((payment) => payments.push(payment));

    expect(root.querySelector('[data-testid="pcb-invoice-balance"]')).not.toBeNull();
    (root.querySelector('[data-testid="pcb-invoice-download"]') as HTMLElement).click();
    (root.querySelector('[data-testid="pcb-invoice-pay-twint"]') as HTMLElement).click();

    expect(downloads).toEqual(['i-1']);
    expect(payments).toEqual([{ invoiceId: 'i-1', method: 'twint' }]);
  });

  it('offers no payment on a settled invoice', () => {
    const { root } = render(settled());

    expect(root.querySelector('[data-testid="pcb-invoice-pay-twint"]')).toBeNull();
  });

  it('draws the timeline of an order and links the tracking page', () => {
    const { root } = render(order('https://tracking.example/TRK1'));

    expect(root.querySelector('[data-testid="pcb-step-shipped"]')?.className).toContain('pcb-done');
    expect(root.querySelector('[data-testid="pcb-step-delivered"]')?.className).not.toContain(
      'pcb-done',
    );
    expect(root.querySelector('[data-testid="pcb-tracking-link"]')).not.toBeNull();
  });

  it('does not link a javascript: tracking address', () => {
    const { root } = render(order('javascript:alert(1)'));

    expect(root.querySelector('[data-testid="pcb-tracking-link"]')).toBeNull();
    expect(root.querySelector('[data-testid="pcb-tracking-code"]')?.textContent).toContain('TRK1');
  });

  it('emits the SKU of a product the user asks about', () => {
    const { fixture, root } = render({
      type: 'stock_availability_card',
      payload: {
        sku: 'INV-5K',
        name: 'Inverter 5kW',
        unit_measure: 'pcs',
        currency: 'CHF',
        unit_price: 500,
        price_kind: 'price_list',
        list_price: 550,
        discount_percent: 9,
        available_qty: 12,
        tracked: true,
        in_stock: true,
      },
    });
    const asked: string[] = [];
    fixture.componentInstance.inquire.subscribe((sku) => asked.push(sku));
    (root.querySelector('[data-testid="pcb-stock-inquire"]') as HTMLElement).click();

    expect(asked).toEqual(['INV-5K']);
    expect(root.querySelector('[data-testid="pcb-stock-price"]')).not.toBeNull();
  });

  it('lets the user pick one of the free appointment slots', () => {
    const { fixture, root } = render({
      type: 'appointment_card',
      payload: { slots: ['2027-01-19 10:00', '2027-01-19 11:00'] },
    });
    const picked: string[] = [];
    fixture.componentInstance.slotSelected.subscribe((slot) => picked.push(slot));
    (root.querySelector('[data-testid="pcb-slot-2027-01-19 11:00"]') as HTMLElement).click();

    expect(picked).toEqual(['2027-01-19 11:00']);
  });

  it('shows the number and the SLA of a registered ticket', () => {
    const { root } = render({
      type: 'ticket_created_card',
      payload: {
        ticket_id: 't-1',
        ticket_number: 'TCK-1',
        subject: 'Broken unit',
        category: 'defective_goods',
        priority: 'high',
        sla_due_at: '2027-01-20T10:00:00Z',
        related: null,
        portal_path: '/portal/tickets/t-1',
      },
    });

    expect(root.querySelector('[data-testid="pcb-card-ticket"]')?.textContent).toContain('TCK-1');
    expect(root.querySelector('[data-testid="pcb-ticket-sla"]')).not.toBeNull();
  });
});
