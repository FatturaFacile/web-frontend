import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '@env';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ClmContractsApiService } from './clm-contracts-api.service';

describe('ClmContractsApiService', () => {
  let service: ClmContractsApiService;
  let httpMock: HttpTestingController;
  const base = `${environment.apiBaseUrl}/clm`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(ClmContractsApiService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('calls GET /clm/contracts/cancellation-radar', () => {
    service.getCancellationRadar().subscribe();
    const req = httpMock.expectOne(`${base}/contracts/cancellation-radar`);
    expect(req.request.method).toBe('GET');
    req.flush({ success: true, message: 'OK', data: { as_of: '2026-06-01', overdue_obligations_count: 0, buckets: {} } });
  });

  it('calls PUT /clm/obligations/{obligationId}', () => {
    service.updateObligation('o-1', { title: 'Audit', due_date: '2026-06-30' }).subscribe();
    const req = httpMock.expectOne(`${base}/obligations/o-1`);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ title: 'Audit', due_date: '2026-06-30' });
    req.flush({ success: true, message: 'OK', data: {} });
  });

  it('calls POST /clm/contracts/{id}/signatures/double-art-1341', () => {
    service
      .signDoubleArt1341('c-1', {
        acknowledged_clause_ids: ['cl-1'],
        acknowledgment_confirmed: true,
      })
      .subscribe();
    const req = httpMock.expectOne(`${base}/contracts/c-1/signatures/double-art-1341`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      acknowledged_clause_ids: ['cl-1'],
      acknowledgment_confirmed: true,
    });
    req.flush({ success: true, message: 'OK', data: {} });
  });
});
