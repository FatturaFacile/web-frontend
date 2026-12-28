import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '@env';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { PaymentSlipInput, VcardInput, VcardPdfInput } from '../models/tool-qr.model';
import { ToolQrApiService } from './tool-qr-api.service';

describe('ToolQrApiService', () => {
  let service: ToolQrApiService;
  let http: HttpTestingController;
  const base = `${environment.apiBaseUrl}/tools`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(ToolQrApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  const post = (url: string, body: object, blob = false) => {
    const request = http.expectOne(`${base}/${url}`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toBe(body);
    expect(request.request.responseType).toBe(blob ? 'blob' : 'json');
    request.flush(blob ? new Blob() : { data: null });
  };

  it('posts the content of a QR code', () => {
    const input = { kind: 'url' as const, web_address: 'example.ch' };

    service.qrContent(input).subscribe();

    post('qr-generator/calculate', input);
  });

  it('posts a business card to calculate and to print', () => {
    const card = {} as VcardInput;
    const print = {} as VcardPdfInput;

    service.vcard(card).subscribe();
    post('vcard-qr/calculate', card);
    service.vcardPdf(print).subscribe();
    post('vcard-qr/pdf', print, true);
  });

  it('posts a payment slip to calculate and to print', () => {
    const slip = {} as PaymentSlipInput;

    service.paymentSlip(slip).subscribe();
    post('qr-payment-slip/calculate', slip);
    service.paymentSlipPdf(slip).subscribe();
    post('qr-payment-slip/pdf', slip, true);
  });
});
