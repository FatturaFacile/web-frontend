import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { computeTotals } from './pos-money';
import {
  buildCartMessage,
  isDisplayMessage,
  POS_BROADCAST_FACTORY,
  PosChannelLike,
  PosCustomerDisplayChannel,
  PosDisplayMessage,
} from './pos-customer-display.channel';
import { makeLine } from './pos-test-fixtures';

/** An in-memory BroadcastChannel hub: every channel receives what the others post, never its own messages. */
class MemoryHub {
  private readonly channels = new Set<MemoryChannel>();

  create(): PosChannelLike {
    const channel = new MemoryChannel(this);
    this.channels.add(channel);
    return channel;
  }

  deliver(from: MemoryChannel, data: unknown): void {
    for (const channel of this.channels) {
      if (channel !== from) {
        channel.onmessage?.({ data });
      }
    }
  }

  remove(channel: MemoryChannel): void {
    this.channels.delete(channel);
  }
}

class MemoryChannel implements PosChannelLike {
  onmessage: ((event: { data: unknown }) => void) | null = null;

  constructor(private readonly hub: MemoryHub) {}

  postMessage(message: unknown): void {
    this.hub.deliver(this, message);
  }

  close(): void {
    this.hub.remove(this);
  }
}

function service(hub: MemoryHub): PosCustomerDisplayChannel {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [{ provide: POS_BROADCAST_FACTORY, useValue: () => hub.create() }],
  });
  return TestBed.inject(PosCustomerDisplayChannel);
}

describe('buildCartMessage', () => {
  it('lists the lines with their gross totals, the running total and the discount given', () => {
    const lines = [
      makeLine({
        key: 'a',
        name: 'Beans',
        quantity: '2',
        unit_price_net: '10.00',
        discount_percent: '10',
      }),
      makeLine({ key: 'b', name: 'Tea', quantity: '1', unit_price_net: '4.50', vat_rate: '10' }),
    ];
    const message = buildCartMessage(lines, computeTotals(lines, false), 'EUR', 'Rossi Srl', 'b');

    expect(message).toMatchObject({
      type: 'cart',
      currency: 'EUR',
      customer_name: 'Rossi Srl',
      discount_total: '2.00',
      last_added: 'Tea',
    });
    if (message.type !== 'cart') {
      throw new Error('expected a cart message');
    }
    expect(message.lines.map((line) => line.total_gross)).toEqual(['21.96', '4.95']);
    expect(message.totals).toEqual({
      subtotal_net: '22.50',
      vat: '4.41',
      gross: '26.91',
      payable: '26.91',
      rounding: '0.00',
    });
  });

  it('carries the Swiss rounded amount to pay', () => {
    const lines = [makeLine({ unit_price_net: '9.27', vat_rate: '8.1' })];
    const message = buildCartMessage(lines, computeTotals(lines, true), 'CHF', null);
    expect(message.type === 'cart' && message.totals).toMatchObject({
      gross: '10.02',
      payable: '10.00',
      rounding: '-0.02',
    });
  });
});

describe('PosCustomerDisplayChannel', () => {
  it('validates the messages it accepts', () => {
    expect(isDisplayMessage({ type: 'cart' })).toBe(true);
    expect(isDisplayMessage({ type: 'unknown' })).toBe(false);
    expect(isDisplayMessage('cart')).toBe(false);
    expect(isDisplayMessage(null)).toBe(false);
  });

  it('delivers what the terminal publishes to the display in real time', () => {
    const hub = new MemoryHub();
    const terminal = service(hub);
    terminal.connect(true);
    const display = service(hub);
    display.connect(false);

    const thanks: PosDisplayMessage = {
      type: 'thanks',
      currency: 'CHF',
      total: '10.00',
      change: '2.00',
      qr_bill_url: null,
    };
    terminal.publish({
      type: 'payment',
      currency: 'CHF',
      method: 'twint',
      amount: '8.00',
      remaining: '2.00',
      qr_url: 'https://pay.example/twint',
    });
    expect(display.received()).toMatchObject({
      type: 'payment',
      method: 'twint',
      qr_url: 'https://pay.example/twint',
    });

    terminal.publish(thanks);
    expect(display.received()).toEqual(thanks);
  });

  it('answers a display that opens later with the last message of the terminal', () => {
    const hub = new MemoryHub();
    const terminal = service(hub);
    terminal.connect(true);
    terminal.publish({ type: 'idle' });
    terminal.publish({
      type: 'thanks',
      currency: 'EUR',
      total: '5.00',
      change: '0.00',
      qr_bill_url: null,
    });

    const display = service(hub);
    display.connect(false);
    expect(display.received().type).toBe('idle');
    display.requestState();

    expect(display.received().type).toBe('thanks');
  });

  it('ignores foreign data and works without a BroadcastChannel', () => {
    const hub = new MemoryHub();
    const display = service(hub);
    display.connect(false);
    hub.create().postMessage({ nonsense: true });
    expect(display.received().type).toBe('idle');

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [{ provide: POS_BROADCAST_FACTORY, useValue: () => null }],
    });
    const isolated = TestBed.inject(PosCustomerDisplayChannel);
    isolated.connect(true);
    expect(() => isolated.publish({ type: 'idle' })).not.toThrow();
    expect(() => isolated.requestState()).not.toThrow();
    isolated.disconnect();
  });
});
