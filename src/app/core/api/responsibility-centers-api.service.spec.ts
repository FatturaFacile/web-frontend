import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '@env';
import { ResponsibilityCentersApiService } from '@core';

const ok = { success: true, message: '', data: {} };

describe('ResponsibilityCentersApiService', () => {
  let service: ResponsibilityCentersApiService;
  let httpMock: HttpTestingController;
  const base = `${environment.apiBaseUrl}/responsibility-centers`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [ResponsibilityCentersApiService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(ResponsibilityCentersApiService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('reads the dictionary and the tree', () => {
    service.getDictionary().subscribe();
    httpMock.expectOne(`${base}/dictionary`).flush(ok);

    service.getTree().subscribe();
    const tree = httpMock.expectOne(`${base}/tree`);
    expect(tree.request.method).toBe('GET');
    tree.flush(ok);
  });

  it('lists the centers with the filters and drops the empty ones', () => {
    service
      .listCenters({ q: 'lug', center_type: 'PROFIT', is_active: true, parent_id: null, page: 2 })
      .subscribe();
    const request = httpMock.expectOne((candidate) => candidate.url === base);
    expect(request.request.params.get('q')).toBe('lug');
    expect(request.request.params.get('center_type')).toBe('PROFIT');
    expect(request.request.params.get('is_active')).toBe('true');
    expect(request.request.params.has('parent_id')).toBe(false);
    expect(request.request.params.get('page')).toBe('2');
    request.flush({
      ...ok,
      data: [],
      meta: { current_page: 2, per_page: 20, total: 0, last_page: 1 },
    });
  });

  it('creates, changes and deletes a center', () => {
    const payload = {
      parent_id: null,
      company_id: null,
      analytical_cost_center_id: null,
      code: 'LUG',
      name: 'Lugano hub',
      description: null,
      center_type: 'PROFIT' as const,
      manager_user_id: null,
      manager_name: 'A. Rossi',
      currency: 'CHF',
      invested_capital: '1000000.00',
      internal_transfer_pricing_rule: 'COST_PLUS' as const,
      internal_markup_pct: '5.0000',
      is_active: true,
      valid_from: null,
      valid_to: null,
    };

    service.createCenter(payload).subscribe();
    const create = httpMock.expectOne(base);
    expect(create.request.method).toBe('POST');
    expect(create.request.body).toEqual(payload);
    create.flush(ok);

    service.updateCenter('c1', payload).subscribe();
    const update = httpMock.expectOne(`${base}/c1`);
    expect(update.request.method).toBe('PUT');
    update.flush(ok);

    service.deleteCenter('c1').subscribe();
    const remove = httpMock.expectOne(`${base}/c1`);
    expect(remove.request.method).toBe('DELETE');
    remove.flush(ok);
  });

  it('asks for the P&L of a period', () => {
    service.getPnl('c1', { from: '2028-01-01', to: '2028-06-30' }).subscribe();
    const pnl = httpMock.expectOne((candidate) => candidate.url === `${base}/c1/pnl`);
    expect(pnl.request.params.get('from')).toBe('2028-01-01');
    expect(pnl.request.params.get('to')).toBe('2028-06-30');
    pnl.flush(ok);

    service.getPnlOverview({ from: '2028-01-01', to: '2028-06-30' }).subscribe();
    httpMock.expectOne((candidate) => candidate.url === `${base}/pnl-overview`).flush(ok);
  });

  it('records, lists and deletes internal transfers', () => {
    service.listTransfers({ center_id: 'c1', from: '2028-01-01' }).subscribe();
    const list = httpMock.expectOne((candidate) => candidate.url === `${base}/internal-transfers`);
    expect(list.request.params.get('center_id')).toBe('c1');
    list.flush({
      ...ok,
      data: [],
      meta: { current_page: 1, per_page: 20, total: 0, last_page: 1 },
    });

    service
      .createTransfer({
        from_center_id: 'a',
        to_center_id: 'b',
        transfer_date: '2028-02-01',
        description: 'IT support',
        quantity: 10,
        unit_cost: 12.5,
      })
      .subscribe();
    const create = httpMock.expectOne(`${base}/internal-transfers`);
    expect(create.request.method).toBe('POST');
    create.flush(ok);

    service.deleteTransfer('t1').subscribe();
    const remove = httpMock.expectOne(`${base}/internal-transfers/t1`);
    expect(remove.request.method).toBe('DELETE');
    remove.flush(ok);
  });
});
