import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { en_US, provideNzI18n } from 'ng-zorro-antd/i18n';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { icons } from '../../icons-provider';
import { I18nService, PagoPaEbillApiService } from '@core';
import {
  bestSubscription,
  EbillHubInvoiceStatusComponent,
  EbillHubRecipientIndicatorComponent,
  PagoPaInvoiceNoticeComponent,
} from './pagopa-ebill-hooks.components';
import { debtPosition, subscription, transmission, translateSpy, wrap } from './pagopa-ebill.testing';

const notFound = () => throwError(() => new HttpErrorResponse({ status: 404 }));
const serverError = () => throwError(() => new HttpErrorResponse({ status: 500 }));

describe('pagopa ebill hooks', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;

  beforeEach(() => {
    api = {
      getDebtPositionByInvoice: vi.fn().mockReturnValue(wrap(debtPosition())),
      downloadNotice: vi.fn(),
      getTransmissionByInvoice: vi.fn().mockReturnValue(wrap(transmission())),
      getRecipientsOfCustomer: vi.fn().mockReturnValue(wrap([subscription()])),
    };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideNzIcons(icons),
        provideNzI18n(en_US),
        { provide: PagoPaEbillApiService, useValue: api },
        { provide: I18nService, useValue: translateSpy() },
      ],
    });
  });

  async function mount<T>(component: new () => T, input: string, value: string): Promise<ComponentFixture<T>> {
    const fixture = TestBed.createComponent(component);
    fixture.componentRef.setInput(input, value);
    fixture.detectChanges();
    await fixture.whenStable();
    // the components load in an async method that no zoneless pending task tracks: let it settle before the next render
    await new Promise<void>((resolve) => setTimeout(resolve));
    fixture.detectChanges();
    return fixture;
  }

  const html = (fixture: ComponentFixture<unknown>) => fixture.nativeElement as HTMLElement;

  describe('PagoPaInvoiceNoticeComponent', () => {
    it('shows the IUV, the notice number and the GPD status of the invoice', async () => {
      const fixture = await mount(PagoPaInvoiceNoticeComponent, 'invoiceId', 'inv-1');
      expect(api['getDebtPositionByInvoice']).toHaveBeenCalledWith('inv-1');
      expect(html(fixture).querySelector('[data-test="iuv"]')?.textContent).toContain('0123456789012');
      expect(html(fixture).querySelector('[data-test="notice-number"]')?.textContent).toContain('3020 1234');
      expect(html(fixture).querySelector('[data-test="badge-gpd"]')?.textContent).toContain('PAGOPA.V.GPD_STATUS.published');
      expect(html(fixture).querySelector('[data-test="download-notice"]')).not.toBeNull();
    });

    it('shows nothing while the invoice has no debt position', async () => {
      api['getDebtPositionByInvoice'].mockReturnValue(notFound());
      const fixture = await mount(PagoPaInvoiceNoticeComponent, 'invoiceId', 'inv-2');
      expect(html(fixture).querySelector('[data-test="pagopa-invoice"]')).toBeNull();
      expect(html(fixture).querySelector('[data-test="pagopa-failed"]')).toBeNull();
    });

    it('says so when the notice cannot be read', async () => {
      api['getDebtPositionByInvoice'].mockReturnValue(serverError());
      const fixture = await mount(PagoPaInvoiceNoticeComponent, 'invoiceId', 'inv-3');
      expect(html(fixture).querySelector('[data-test="pagopa-failed"]')).not.toBeNull();
    });
  });

  describe('EbillHubInvoiceStatusComponent', () => {
    it('shows the lifecycle badge of the latest transmission', async () => {
      const fixture = await mount(EbillHubInvoiceStatusComponent, 'invoiceId', 'inv-1');
      expect(html(fixture).querySelector('[data-test="badge-tx"]')?.textContent).toContain(
        'EBILL_HUB.V.TX_STATUS.delivered_to_ebanking',
      );
    });

    it('shows the rejection reason of a rejected eBill', async () => {
      api['getTransmissionByInvoice'].mockReturnValue(
        wrap(transmission({ status: 'rejected', rejection_reason_text: 'Account closed' })),
      );
      const fixture = await mount(EbillHubInvoiceStatusComponent, 'invoiceId', 'inv-1');
      expect(html(fixture).querySelector('[data-test="rejection"]')?.textContent).toContain('Account closed');
    });

    it('shows nothing without a transmission', async () => {
      api['getTransmissionByInvoice'].mockReturnValue(notFound());
      const fixture = await mount(EbillHubInvoiceStatusComponent, 'invoiceId', 'inv-2');
      expect(html(fixture).querySelector('[data-test="ebill-hub-status"]')).toBeNull();
    });
  });

  describe('EbillHubRecipientIndicatorComponent', () => {
    it('shows the subscription state of the customer', async () => {
      const fixture = await mount(EbillHubRecipientIndicatorComponent, 'customerId', 'cu-1');
      expect(api['getRecipientsOfCustomer']).toHaveBeenCalledWith('cu-1');
      expect(html(fixture).querySelector('[data-test="badge-subscription"]')?.textContent).toContain(
        'EBILL_HUB.V.SUB_STATUS.active',
      );
    });

    it('says the customer is not verified when the hub knows nothing', async () => {
      api['getRecipientsOfCustomer'].mockReturnValue(wrap([]));
      const fixture = await mount(EbillHubRecipientIndicatorComponent, 'customerId', 'cu-9');
      expect(html(fixture).querySelector('[data-test="not-verified"]')).not.toBeNull();
    });

    it('picks the best state when the customer is known by several billers', () => {
      const rows = [
        subscription({ id: 'a', subscription_status: 'not_subscribed' }),
        subscription({ id: 'b', subscription_status: 'active' }),
        subscription({ id: 'c', subscription_status: 'blocked' }),
      ];
      expect(bestSubscription(rows)?.id).toBe('b');
      expect(bestSubscription([])).toBeNull();
    });
  });
});
