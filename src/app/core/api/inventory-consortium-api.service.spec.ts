import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '@env';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { InventoryConsortiumApiService } from './inventory-consortium-api.service';

describe('InventoryConsortiumApiService', () => {
  const base = `${environment.apiBaseUrl}/inventory-optimization`;
  let service: InventoryConsortiumApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(InventoryConsortiumApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('invites a company with its share', () => {
    service.inviteMember('c-1', 't-9', 25).subscribe();
    const request = http.expectOne(`${base}/consortia/c-1/members`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ member_tenant_id: 't-9', share_pct: 25 });
    request.flush({ data: {} });
  });

  it('answers an invitation', () => {
    service.respondInvitation('i-1', 'accept').subscribe();
    const request = http.expectOne(`${base}/consortium-invitations/i-1/respond`);
    expect(request.request.body).toEqual({ decision: 'accept' });
    request.flush({ data: {} });
  });

  it('replaces the price breaks', () => {
    service.savePriceBreaks('c-1', [{ item_sku: null, min_quantity: 10, unit_price: 2 }]).subscribe();
    const request = http.expectOne(`${base}/consortia/c-1/price-breaks`);
    expect(request.request.method).toBe('PUT');
    expect(request.request.body.breaks).toHaveLength(1);
    request.flush({ data: {} });
  });

  it('generates, approves and orders a run', () => {
    service.generateRun('c-1').subscribe();
    http.expectOne(`${base}/consortia/c-1/runs`).flush({ data: {} });
    service.approveRun('r-1').subscribe();
    http.expectOne(`${base}/consortium-runs/r-1/approve`).flush({ data: {} });
    service.orderRun('r-1').subscribe();
    http.expectOne(`${base}/consortium-runs/r-1/order`).flush({ data: {} });
  });

  it('creates purchase drafts from the calculations', () => {
    service.createPurchaseDrafts(['a', 'b']).subscribe();
    const request = http.expectOne(`${base}/purchase-drafts`);
    expect(request.request.body).toEqual({ calculation_ids: ['a', 'b'] });
    request.flush({ data: {} });
  });
});
