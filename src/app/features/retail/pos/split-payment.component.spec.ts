import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { RetailApiService } from '@core';
import { SplitPaymentComponent } from './split-payment.component';

function setup(totalCents: number) {
  const api = { lookupGiftCard: vi.fn(() => of({ data: { code: 'GC', balance: '5.00', status: 'active' } })) };

  TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), { provide: RetailApiService, useValue: api }] });
  const fixture = TestBed.createComponent(SplitPaymentComponent);
  fixture.componentRef.setInput('totalCents', totalCents);
  fixture.detectChanges();

  return { api, component: fixture.componentInstance };
}

describe('SplitPaymentComponent', () => {
  it('collects a gift card capped at its balance and the rest in cash with change', () => {
    const { api, component } = setup(1220);
    const confirmed = vi.fn();
    component.confirmed.subscribe(confirmed);

    component.select('gift_card');
    component.reference.set('gc');
    component.lookup();
    component.addTender();

    expect(api.lookupGiftCard).toHaveBeenCalledWith('gc');
    expect(component.payments()).toEqual([{ method: 'gift_card', amount: 5, reference: 'GC' }]);
    expect(component.remaining()).toBe(7.2);

    component.select('cash');
    component.press('1');
    component.press('0');
    component.addTender();

    expect(component.change()).toBe(2.8);
    expect(component.settleable()).toBe(true);
  });

  it('builds amounts with the keypad and ignores a third decimal', () => {
    const { component } = setup(1000);

    ['1', '2', '.', '5', '0', '9'].forEach((key) => component.press(key));
    expect(component.typed()).toBe('12.50');

    component.press('back');
    expect(component.typed()).toBe('12.5');
  });

  it('adds a quick cash amount at once and removes a tender', () => {
    const { component } = setup(1220);

    component.quickCash(20);
    expect(component.payments()).toHaveLength(1);
    expect(component.change()).toBe(7.8);

    component.removeTender(0);
    expect(component.payments()).toHaveLength(0);
    expect(component.settleable()).toBe(false);
  });

  it('needs a code for prepaid methods', () => {
    const { component } = setup(1000);

    component.select('store_credit');
    expect(component.canAdd()).toBe(false);

    component.reference.set('SC-1');
    expect(component.canAdd()).toBe(true);
  });
});
