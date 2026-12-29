import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '@env';
import { beforeEach, describe, expect, it } from 'vitest';
import type { BillingInput, LetterInput } from '../models/tool-documents.model';
import { ToolDocumentsApiService } from './tool-documents-api.service';

const base = `${environment.apiBaseUrl}/tools`;

describe('ToolDocumentsApiService', () => {
  let api: ToolDocumentsApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(ToolDocumentsApiService);
    http = TestBed.inject(HttpTestingController);
  });

  it('reads the sender, the overview and the letter catalog', () => {
    api.sender().subscribe();
    api.overview('quote').subscribe();
    api.letterCatalog('de').subscribe();

    expect(http.expectOne(`${base}/sender`).request.method).toBe('GET');
    expect(http.expectOne(`${base}/quote/overview`).request.method).toBe('GET');
    expect(http.expectOne(`${base}/commercial-letter/templates?language=de`).request.method).toBe(
      'GET',
    );
  });

  it('posts an invoice to be checked and printed', () => {
    const input = { number: '2026-001' } as BillingInput;

    api.billing('qr-invoice', input).subscribe();
    api.billingPdf('qr-invoice', input).subscribe();

    expect(http.expectOne(`${base}/qr-invoice/calculate`).request.body).toBe(input);
    expect(http.expectOne(`${base}/qr-invoice/pdf`).request.responseType).toBe('blob');
  });

  it('makes an invoice of a quote', () => {
    api.createInvoice('q1', '2026-12-28').subscribe();

    const request = http.expectOne(`${base}/quote/documents/q1/invoice`).request;
    expect(request.method).toBe('POST');
    expect(request.body).toEqual({ date: '2026-12-28' });
  });

  it('posts a letter to be checked and printed', () => {
    const input = { subject: 'Subject' } as LetterInput;

    api.letter(input).subscribe();
    api.letterPdf(input).subscribe();

    expect(http.expectOne(`${base}/commercial-letter/calculate`).request.body).toBe(input);
    expect(http.expectOne(`${base}/commercial-letter/pdf`).request.responseType).toBe('blob');
  });
});
