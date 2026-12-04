import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '@env';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { TEST_API_BASE_URL } from '../../../testing/api';
import { GrIrClosingApiService } from './grir-closing-api.service';

describe('GrIrClosingApiService', () => {
  const base = `${TEST_API_BASE_URL}/procurement/grir-closings`;
  const originalApiBaseUrl = environment.apiBaseUrl;
  let api: GrIrClosingApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    environment.apiBaseUrl = TEST_API_BASE_URL;
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    api = TestBed.inject(GrIrClosingApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    environment.apiBaseUrl = originalApiBaseUrl;
  });

  it('previews a period and unwraps the envelope', () => {
    let total = '';
    api.preview('2028-11').subscribe((p) => (total = p.total_amount));
    const req = http.expectOne((r) => r.url === `${base}/preview`);
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('period')).toBe('2028-11');
    req.flush({ success: true, message: 'ok', data: { total_amount: '10.00' } });
    expect(total).toBe('10.00');
  });

  it('lists the closings, defaulting to an empty list', () => {
    let count = -1;
    api.list().subscribe((rows) => (count = rows.length));
    http.expectOne(base).flush({ success: true, message: 'ok', data: null });
    expect(count).toBe(0);
  });

  it('closes a period with a POST of the period key', () => {
    let id = '';
    api.run('2028-11').subscribe((r) => (id = r.id));
    const req = http.expectOne(base);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ period: '2028-11' });
    req.flush({ success: true, message: 'ok', data: { id: 'run-1' } });
    expect(id).toBe('run-1');
  });

  it('reads one closing and reverses it', () => {
    api.get('run-1').subscribe();
    http.expectOne(`${base}/run-1`).flush({ success: true, message: 'ok', data: { id: 'run-1' } });

    let status = '';
    api.reverse('run-1', { reason: 'x' }).subscribe((r) => (status = r.reversal_status));
    const req = http.expectOne(`${base}/run-1/reverse`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ reason: 'x' });
    req.flush({ success: true, message: 'ok', data: { id: 'run-1', reversal_status: 'posted' } });
    expect(status).toBe('posted');
  });
});
