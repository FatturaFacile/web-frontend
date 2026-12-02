import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NzMessageService } from 'ng-zorro-antd/message';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { en_US, provideNzI18n } from 'ng-zorro-antd/i18n';
import { provideNzDateFnsAdapter } from 'ng-zorro-antd/core/time';
import { icons } from '../../../../icons-provider';
import {
  CatalogApiService,
  ClientApiService,
  CurrencyApiService,
  I18nService,
  InvoiceApiService,
  PublicAdministrationApiService,
} from '@core';
import { InvoiceFormDrawerComponent } from './invoice-form-drawer.component';

describe('InvoiceFormDrawerComponent', () => {
  let fixture: ComponentFixture<InvoiceFormDrawerComponent>;
  let component: InvoiceFormDrawerComponent;
  let invoiceApi: { create: ReturnType<typeof vi.fn> };
  let message: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };
  let currencyApi: { getSettings: ReturnType<typeof vi.fn>; resolveRate: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    invoiceApi = { create: vi.fn().mockReturnValue(of({ data: { id: 'inv-1' } })) };
    message = { success: vi.fn(), error: vi.fn() };
    currencyApi = {
      getSettings: vi.fn().mockReturnValue(
        of({
          data: {
            functional_currency: 'CHF',
            active_currencies: ['CHF', 'EUR'],
            alert_threshold_percent: '2.50',
            unrealized_gain_treatment: 'recognise',
            vat_rate_method: 'estv_monthly',
          },
        }),
      ),
      resolveRate: vi.fn().mockReturnValue(
        of({
          data: {
            base: 'EUR',
            quote: 'CHF',
            rate: '0.941200',
            rate_type: 'mid',
            source: 'ecb',
            valid_on: '2026-11-20',
            requested_date: '2026-11-20',
            is_derived: false,
            is_contract: false,
            is_fallback_date: false,
            rate_id: 'r-1',
          },
        }),
      ),
    };

    TestBed.configureTestingModule({
      imports: [InvoiceFormDrawerComponent],
      providers: [
        provideNzIcons(icons),
        provideNzI18n(en_US),
        provideNzDateFnsAdapter(),
        { provide: InvoiceApiService, useValue: invoiceApi },
        {
          provide: ClientApiService,
          useValue: {
            list: vi.fn().mockReturnValue(
              of({
                data: [
                  { id: 'cl-pa', company_name: 'Comune di Lugano', country: 'IT', is_public_administration: true },
                ],
              }),
            ),
          },
        },
        {
          provide: PublicAdministrationApiService,
          useValue: {
            getDictionary: vi.fn().mockReturnValue(of({ data: { locale: 'it', texts: {}, catalogs: null } })),
            previewSplitPayment: vi.fn().mockReturnValue(of({ data: null })),
          },
        },
        {
          provide: CatalogApiService,
          useValue: {
            getPaymentTerms: vi
              .fn()
              .mockReturnValue(of({ data: [{ id: 'pt-30', code: 'TP30', name: '30 days', days: 30 }] })),
          },
        },
        { provide: CurrencyApiService, useValue: currencyApi },
        { provide: NzMessageService, useValue: message },
        { provide: I18nService, useValue: { translate: vi.fn((key: string) => key) } },
      ],
    });

    fixture = TestBed.createComponent(InvoiceFormDrawerComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();
  });

  const fillValidForm = (): void => {
    component.form.patchValue({ contact_id: 'cl-1', currency: 'EUR', jurisdiction: 'IT' });
    component.form.controls.items.at(0).patchValue({ description: 'Consulting', unit_price: 100 });
  };

  it('never offers an editable invoice number and does not send one', () => {
    expect(component.form.contains('invoice_number')).toBe(false);
    expect(fixture.nativeElement.querySelector('#invoice_number')).toBeNull();

    fillValidForm();
    component.submit();
    expect(invoiceApi.create).toHaveBeenCalledTimes(1);
    expect(invoiceApi.create.mock.calls[0][0]).not.toHaveProperty('invoice_number');
  });

  it('sends the payment term chosen from the catalog', () => {
    expect(component['paymentTerms']().map((t) => t.id)).toEqual(['pt-30']);

    fillValidForm();
    component.form.patchValue({ payment_term_id: 'pt-30' });
    component.submit();
    expect(invoiceApi.create.mock.calls[0][0]).toMatchObject({ payment_term_id: 'pt-30', currency: 'EUR' });
  });

  it('sends null when no payment term is chosen', () => {
    fillValidForm();
    component.submit();
    expect(invoiceApi.create.mock.calls[0][0].payment_term_id).toBeNull();
  });

  it('explains a 422 on exchange_rate with the currency and the date', () => {
    invoiceApi.create.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 422,
            error: { message: 'invalid', errors: { exchange_rate: ['No exchange rate for that date'] } },
          }),
      ),
    );
    fillValidForm();
    component.submit();
    expect(message.error).toHaveBeenCalledTimes(1);
    expect(message.error.mock.calls[0][0]).toBe('SALES.INVOICES.ERRORS.NO_EXCHANGE_RATE');
    expect(component.saving()).toBe(false);
  });

  it('does not send an exchange rate the user did not type (the server resolves it for the date)', () => {
    fillValidForm();
    component.submit();
    expect(invoiceApi.create.mock.calls[0][0]).not.toHaveProperty('exchange_rate');
  });

  it('sends a typed exchange rate as a decimal string and never an invalid one', () => {
    fillValidForm();
    component['rateManual'].set(true);
    component['exchangeRate'].set('0.9412345');
    component.submit();
    expect(invoiceApi.create).not.toHaveBeenCalled();

    component['exchangeRate'].set('0.941234');
    component.submit();
    expect(invoiceApi.create.mock.calls[0][0]).toMatchObject({ currency: 'EUR', exchange_rate: '0.941234' });
  });

  it('does not call the API when submitted empty', () => {
    component.submit();
    expect(invoiceApi.create).not.toHaveBeenCalled();
    expect(component.form.controls.contact_id.touched).toBe(true);
  });

  it('rejects a tax rate above 100', () => {
    fillValidForm();
    component.form.controls.items.at(0).patchValue({ tax_rate: 120 });
    component.submit();
    expect(invoiceApi.create).not.toHaveBeenCalled();
    expect(component.errorTip('items.0.tax_rate')).toBe('COMMON.VALIDATION.INVALID_VALUE');
  });

  it('sends valid competence dates and blocks incomplete competence pairs', () => {
    fillValidForm();
    component['onItemCompetenceChange'](0, { start: '2026-10-01', end: null });
    component.submit();
    expect(invoiceApi.create).not.toHaveBeenCalled();
    expect(message.error).toHaveBeenCalledWith('GL.COMPETENCE_PAIR_REQUIRED');

    component['onItemCompetenceChange'](0, { start: '2026-10-01', end: '2027-09-30' });
    component.submit();
    expect(invoiceApi.create).toHaveBeenCalledTimes(1);
    expect(invoiceApi.create.mock.calls[0][0].items[0]).toMatchObject({
      competence_start_date: '2026-10-01',
      competence_end_date: '2027-09-30',
    });
  });

  describe('public administration', () => {
    const fillPaForm = (): void => {
      component.form.patchValue({ contact_id: 'cl-pa', currency: 'EUR', jurisdiction: 'IT' });
      component.form.controls.items.at(0).patchValue({ description: 'Consulting', unit_price: 100 });
      fixture.detectChanges();
    };

    it('shows the PA section with the FPA12 format for a public administration customer', () => {
      fillPaForm();

      expect(component['paCustomer']()).toBe(true);
      expect(component['paVisible']()).toBe(true);
      expect(fixture.nativeElement.querySelector('[data-testid="pa-invoice-section"]')).not.toBeNull();
      expect(fixture.nativeElement.querySelector('[data-testid="pa-format"]')?.textContent).toContain(
        'PA.UI.invoice.format_badge',
      );
    });

    it('keeps the section closed for a private customer until the user opens it', () => {
      component.form.patchValue({ contact_id: 'cl-1', currency: 'EUR', jurisdiction: 'IT' });
      fixture.detectChanges();

      expect(component['paVisible']()).toBe(false);
      component['paOpened'].set(true);
      expect(component['paVisible']()).toBe(true);
    });

    it('turns the split payment on by itself and leaves it out of the payload', () => {
      fillPaForm();

      expect(component.form.controls.split_payment.value).toBe(true);
      component.submit();

      expect(invoiceApi.create).toHaveBeenCalledTimes(1);
      expect(invoiceApi.create.mock.calls[0][0]).not.toHaveProperty('split_payment');
    });

    it('sends split_payment false with the exemption reason once the user turns it off', () => {
      fillPaForm();
      component.form.controls.split_payment.setValue(false);
      component.form.controls.split_payment.markAsDirty();
      fixture.detectChanges();

      expect(component['splitOverride']()).toBe(true);
      component.submit();
      expect(invoiceApi.create).not.toHaveBeenCalled();
      expect(component.form.controls.pa_split_payment_exemption.hasError('required')).toBe(true);

      component.form.controls.pa_split_payment_exemption.setValue('reverse_charge');
      component.submit();

      expect(invoiceApi.create.mock.calls[0][0]).toMatchObject({
        split_payment: false,
        pa_split_payment_exemption: 'reverse_charge',
      });
    });

    it('upper-cases CIG and CUP of the header and the lines and sends them', () => {
      fillPaForm();
      component.form.patchValue({ pa_cig: 'z1a2b3c4d5', pa_cup: 'b12c34567890123' });
      component.form.controls.items.at(0).patchValue({ pa_cig: 'y9x8w7v6u5' });

      component.submit();

      const payload = invoiceApi.create.mock.calls[0][0];
      expect(payload).toMatchObject({ pa_cig: 'Z1A2B3C4D5', pa_cup: 'B12C34567890123' });
      expect(payload.items[0]).toMatchObject({ pa_cig: 'Y9X8W7V6U5' });
      expect(payload.items[0]).not.toHaveProperty('pa_cup');
    });

    it('blocks a malformed CIG and explains it with the dictionary text', () => {
      fillPaForm();
      component.form.patchValue({ pa_cig: 'short' });

      component.submit();

      expect(invoiceApi.create).not.toHaveBeenCalled();
      expect(component.form.controls.pa_cig.hasError('paCig')).toBe(true);
      expect(component.errorTip('pa_cig')).toBe('PA.ERR.cig_invalid');
    });
  });
});
