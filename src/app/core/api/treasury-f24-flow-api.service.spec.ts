import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { environment } from '@env';
import { TreasuryBankingApiService } from './treasury-banking-api.service';

describe('TreasuryBankingApiService F24 telematic flow (#288)', () => {
  let service: TreasuryBankingApiService;
  let http: HttpTestingController;
  const base = `${environment.apiBaseUrl}/treasury`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [TreasuryBankingApiService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(TreasuryBankingApiService);
    http = TestBed.inject(HttpTestingController);
  });

  it('exports the Entratel flow and submits it with the channel reference', () => {
    service.exportF24Entratel('d-1').subscribe();
    expect(http.expectOne(`${base}/f24/delegations/d-1/export-entratel`).request.method).toBe(
      'POST',
    );

    service.submitF24('d-1', 'REF-1').subscribe();
    const submit = http.expectOne(`${base}/f24/delegations/d-1/submit`);
    expect(submit.request.body).toEqual({ reference: 'REF-1' });
    submit.flush({ success: true, data: {} });

    service.submitF24('d-1').subscribe();
    const bare = http.expectOne(`${base}/f24/delegations/d-1/submit`);
    expect(bare.request.body).toEqual({ reference: null });
    bare.flush({ success: true, data: {} });
  });

  it('rejects and reopens a delegation', () => {
    service.rejectF24('d-1', 'Scarto Entratel').subscribe();
    const reject = http.expectOne(`${base}/f24/delegations/d-1/reject`);
    expect(reject.request.body).toEqual({ reason: 'Scarto Entratel' });
    reject.flush({ success: true, data: {} });

    service.reopenF24('d-1').subscribe();
    expect(http.expectOne(`${base}/f24/delegations/d-1/reopen`).request.method).toBe('POST');
  });

  it('registers the quietanza as multipart form data', () => {
    service
      .registerF24Quietanza('d-1', {
        quietanza_date: '2026-12-16',
        quietanza_protocol: 'PROT-1',
      })
      .subscribe();
    const req = http.expectOne(`${base}/f24/delegations/d-1/quietanza`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body instanceof FormData).toBe(true);
    expect((req.request.body as FormData).get('quietanza_protocol')).toBe('PROT-1');
    req.flush({ success: true, data: {} });
  });
});
