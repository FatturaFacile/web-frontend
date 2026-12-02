import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '@env';
import { TaxPaymentsApiService } from '@core';

const ok = { success: true, message: '', data: {} };

describe('TaxPaymentsApiService', () => {
  let service: TaxPaymentsApiService;
  let httpMock: HttpTestingController;
  const base = `${environment.apiBaseUrl}/tax-payments`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [TaxPaymentsApiService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(TaxPaymentsApiService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('compiles an F24 from the ERP modules', () => {
    service
      .compileF24({ year: 2026, period_type: 'month', period: 2, sources: ['vat'] } as never)
      .subscribe();
    const request = httpMock.expectOne(`${base}/f24/compile`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toMatchObject({ year: 2026, sources: ['vat'] });
    request.flush(ok);
  });

  it('exports an F24 and downloads its telematic file as a blob', () => {
    service.exportF24('f1').subscribe();
    httpMock.expectOne(`${base}/f24/f1/export`).flush(ok);

    service.downloadF24('f1', 'telematic').subscribe();
    const download = httpMock.expectOne(`${base}/f24/f1/download/telematic`);
    expect(download.request.responseType).toBe('blob');
    download.flush(new Blob(['IB']));
  });

  it('uploads the quietanza as multipart form data', () => {
    service
      .reconcileF24('f1', { protocol_number: '12345678901234567', paid_on: '2026-03-16' })
      .subscribe();
    const request = httpMock.expectOne(`${base}/f24/f1/quietanza`);
    expect(request.request.body instanceof FormData).toBe(true);
    expect((request.request.body as FormData).get('protocol_number')).toBe('12345678901234567');
    request.flush(ok);
  });

  it('simulates a ravvedimento and applies it to an F24', () => {
    const input = {
      original_tax_code: '6002',
      original_tax_amount: '1000.00',
      original_due_date: '2025-03-17',
      planned_late_payment_date: '2025-03-20',
    };

    service.simulateRavvedimento(input as never).subscribe();
    httpMock.expectOne(`${base}/ravvedimento/simulate`).flush(ok);

    service.applyRavvedimentoToF24('f1', input as never).subscribe();
    const apply = httpMock.expectOne(`${base}/f24/f1/ravvedimento`);
    expect(apply.request.method).toBe('POST');
    apply.flush(ok);
  });

  it('reads the credits drawer and manages Swiss schedules', () => {
    service.getCreditsDrawer().subscribe();
    httpMock.expectOne(`${base}/credits/drawer`).flush(ok);

    service
      .syncSwissSchedule({ tax_year: 2026, authority_level: 'federal_direct_tax_ifd' } as never)
      .subscribe();
    httpMock.expectOne(`${base}/swiss/schedules/sync`).flush(ok);

    service
      .recordSwissPayment('s1', {
        installment_id: 'i1',
        paid_amount: '10',
        payment_date: '2026-03-31',
      } as never)
      .subscribe();
    httpMock.expectOne(`${base}/swiss/schedules/s1/payments`).flush(ok);

    service.downloadPain001('e1').subscribe();
    const xml = httpMock.expectOne(`${base}/swiss/pain001/e1/download`);
    expect(xml.request.responseType).toBe('blob');
    xml.flush(new Blob(['<xml/>']));
  });
});
