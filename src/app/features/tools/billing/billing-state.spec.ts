import { describe, expect, it } from 'vitest';
import {
  billingInput,
  initialBillingState,
  isUnreadable,
  restoreBillingState,
} from './billing-state';

const state = () => initialBillingState('2026-12-28');

describe('billing state', () => {
  it('asks for nothing before a customer or a line is entered', () => {
    expect(billingInput(state(), 'it-CH', 'it', 8.1)).toBeNull();
  });

  it('reads typed numbers and fills the standard rate', () => {
    const typed = state();
    typed.lines = [{ description: '', quantity: '2', unitPrice: "1'234.50", vatRate: null }];

    const input = billingInput(typed, 'it-CH', 'de', 8.1);

    expect(input?.lines).toEqual([
      { description: '', quantity: 2, unit_price: 1234.5, vat_rate: 8.1 },
    ]);
    expect(input?.language).toBe('de');
    expect(input?.closed_on).toBeNull();
  });

  it('sends nothing while a number cannot be read', () => {
    const typed = state();
    typed.lines = [{ description: 'A', quantity: 'two', unitPrice: '1', vatRate: 0 }];

    expect(billingInput(typed, 'it-CH', 'it', 0)).toBeNull();
    expect(isUnreadable('two', 'it-CH')).toBe(true);
    expect(isUnreadable(' ', 'it-CH')).toBe(false);
  });

  it('restores only values of the right kind', () => {
    const restored = restoreBillingState(state(), {
      number: '7',
      currency: 'USD',
      status: 'lost',
      logo: 'javascript:1',
      customer: { name: 'Anna', town: 3 },
      lines: [{ description: 'A', vatRate: 2.6 }],
      termDays: 'x',
    });

    expect(restored.number).toBe('7');
    expect(restored.currency).toBe('CHF');
    expect(restored.status).toBe('draft');
    expect(restored.logo).toBe('');
    expect(restored.customer.name).toBe('Anna');
    expect(restored.customer.town).toBe('');
    expect(restored.lines).toEqual([
      { description: 'A', quantity: '1', unitPrice: '', vatRate: 2.6 },
    ]);
    expect(restored.termDays).toBe(30);
  });
});
