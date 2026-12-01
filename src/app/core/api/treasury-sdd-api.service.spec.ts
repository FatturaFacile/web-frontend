import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { environment } from '@env';
import { TreasurySddApiService } from './treasury-sdd-api.service';

describe('TreasurySddApiService', () => {
  let service: TreasurySddApiService;
  let http: HttpTestingController;
  const base = `${environment.apiBaseUrl}/treasury/sdd`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [TreasurySddApiService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(TreasurySddApiService);
    http = TestBed.inject(HttpTestingController);
  });

  it('moves a mandate through suspension, reactivation and revocation with the reason', () => {
    service.suspendMandate('m-1', 'Customer request').subscribe();
    const suspend = http.expectOne(`${base}/mandates/m-1/suspend`);
    expect(suspend.request.method).toBe('POST');
    expect(suspend.request.body).toEqual({ reason: 'Customer request' });
    suspend.flush({ success: true, data: {} });

    service.reactivateMandate('m-1').subscribe();
    expect(http.expectOne(`${base}/mandates/m-1/reactivate`).request.method).toBe('POST');

    service.revokeMandate('m-1', 'Closed').subscribe();
    const revoke = http.expectOne(`${base}/mandates/m-1/revoke`);
    expect(revoke.request.body).toEqual({ reason: 'Closed' });
    revoke.flush({ success: true, data: {} });
  });

  it('drives a collection batch from export to settlement', () => {
    service.exportBatch('b-1').subscribe();
    expect(http.expectOne(`${base}/batches/b-1/export`).request.method).toBe('POST');

    service.submitBatch('b-1').subscribe();
    expect(http.expectOne(`${base}/batches/b-1/submit`).request.method).toBe('POST');

    service.settleBatch('b-1', '2026-12-17').subscribe();
    const settle = http.expectOne(`${base}/batches/b-1/settle`);
    expect(settle.request.body).toEqual({ value_date: '2026-12-17' });
    settle.flush({ success: true, data: {} });

    service.settleBatch('b-1').subscribe();
    const noDate = http.expectOne(`${base}/batches/b-1/settle`);
    expect(noDate.request.body).toEqual({ value_date: null });
    noDate.flush({ success: true, data: {} });
  });

  it('downloads the collection file as a blob', () => {
    service.downloadBatch('b-1').subscribe();
    const req = http.expectOne(`${base}/batches/b-1/download`);
    expect(req.request.responseType).toBe('blob');
    req.flush(new Blob(['<xml/>']));
  });
});
