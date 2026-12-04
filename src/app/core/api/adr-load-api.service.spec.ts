import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '@env';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AdrLoadApiService } from './adr-load-api.service';

describe('AdrLoadApiService', () => {
  let service: AdrLoadApiService;
  let http: HttpTestingController;
  const base = `${environment.apiBaseUrl}/wms/cross-dock-orders`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [AdrLoadApiService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(AdrLoadApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists the cross-dock orders filtered by status', () => {
    service.listCrossDockOrders({ status: 'planned' }).subscribe((page) => expect(page.data).toEqual([]));

    const request = http.expectOne((r) => r.url === base);
    expect(request.request.method).toBe('GET');
    expect(request.request.params.get('status')).toBe('planned');
    request.flush({ data: [] });
  });

  it('re-checks the ADR compliance of an order', () => {
    service.checkCrossDockAdr('cd-1').subscribe((response) => expect(response.data.adr.total_points).toBe(150));

    const request = http.expectOne(`${base}/cd-1/adr-check`);
    expect(request.request.method).toBe('POST');
    request.flush({ data: { id: 'cd-1', adr: { total_points: 150 } } });
  });
});
