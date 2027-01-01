import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '@env';
import { IoServiceLevels } from '../models/inventory-optimization.models';
import { InventoryOptimizationApiService } from './inventory-optimization-api.service';

describe('InventoryOptimizationApiService', () => {
  let service: InventoryOptimizationApiService;
  let httpTesting: HttpTestingController;
  const base = `${environment.apiBaseUrl}/inventory-optimization`;
  const levels = { AX: 99.5 } as IoServiceLevels;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [InventoryOptimizationApiService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(InventoryOptimizationApiService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  it('reads and saves the policies', () => {
    service.getPolicies().subscribe();
    httpTesting.expectOne(`${base}/policies`).flush({ data: {} });

    service.savePolicy({ warehouse_id: 'w-1' } as never).subscribe();
    const put = httpTesting.expectOne(`${base}/policies`);
    expect(put.request.method).toBe('PUT');
    expect(put.request.body).toEqual({ warehouse_id: 'w-1' });
    put.flush({ data: {} });
  });

  it('recalculates with or without a warehouse', () => {
    service.recalculate().subscribe();
    const all = httpTesting.expectOne(`${base}/recalculate`);
    expect(all.request.body).toEqual({});
    all.flush({ data: {} });

    service.recalculate('w-1').subscribe();
    const one = httpTesting.expectOne(`${base}/recalculate`);
    expect(one.request.body).toEqual({ warehouse_id: 'w-1' });
    one.flush({ data: {} });
  });

  it('reads the matrix, its items and the seasonal indices with their filters', () => {
    service.getMatrix('w-1').subscribe();
    const matrix = httpTesting.expectOne((req) => req.url === `${base}/matrix`);
    expect(matrix.request.params.get('warehouse_id')).toBe('w-1');
    matrix.flush({ data: {} });

    let totals: unknown;
    service.getMatrix().subscribe((response) => (totals = response.data.totals));
    httpTesting
      .expectOne((req) => req.url === `${base}/matrix`)
      .flush({ data: { quadrants: [], items: 7, stock_value: 5000, intermittent_count: 1 } });
    expect(totals).toEqual({ items: 7, stock_value: 5000, intermittent_count: 1 });

    service.listMatrixItems({ quadrant: 'AX', page: 2, search: 'bolt' }).subscribe();
    const items = httpTesting.expectOne((req) => req.url === `${base}/matrix/items`);
    expect(items.request.params.get('quadrant')).toBe('AX');
    expect(items.request.params.get('page')).toBe('2');
    expect(items.request.params.get('search')).toBe('bolt');
    items.flush({ data: [], meta: {} });

    service.getSeasonalIndices({ stock_item_id: 'i-1' }).subscribe();
    const seasonal = httpTesting.expectOne((req) => req.url === `${base}/seasonal-indices`);
    expect(seasonal.request.params.get('stock_item_id')).toBe('i-1');
    seasonal.flush({ data: [] });
  });

  it('lists the parameters with the reorder filter and reads one detail', () => {
    service.listParameters({ reorder_status: 'below_rop', quadrant: 'BY' }).subscribe();
    const list = httpTesting.expectOne((req) => req.url === `${base}/parameters`);
    expect(list.request.params.get('reorder_status')).toBe('below_rop');
    expect(list.request.params.get('quadrant')).toBe('BY');
    list.flush({ data: [], meta: {} });

    let detail: { sku: string; seasonality: unknown[] } | undefined;
    service.getParameter('p-1').subscribe((response) => (detail = response.data));
    httpTesting
      .expectOne(`${base}/parameters/p-1`)
      .flush({ data: { calculation: { sku: 'BOLT' }, seasonality: [], lead_time: null } });
    expect(detail?.sku).toBe('BOLT');
    expect(detail?.seasonality).toEqual([]);
  });

  it('lists, approves, rejects and bulk approves the transfer proposals', () => {
    service.listTransfers({ status: 'PENDING' }).subscribe();
    const list = httpTesting.expectOne((req) => req.url === `${base}/transfers`);
    expect(list.request.params.get('status')).toBe('PENDING');
    list.flush({ data: [], meta: {} });

    service.approveTransfer('t-1').subscribe();
    const approve = httpTesting.expectOne(`${base}/transfers/t-1/approve`);
    expect(approve.request.method).toBe('POST');
    approve.flush({ data: {} });

    service.rejectTransfer('t-1', 'no need').subscribe();
    const reject = httpTesting.expectOne(`${base}/transfers/t-1/reject`);
    expect(reject.request.body).toEqual({ reason: 'no need' });
    reject.flush({ data: {} });

    service.bulkApproveTransfers(['a', 'b']).subscribe();
    const bulk = httpTesting.expectOne(`${base}/transfers/bulk-approve`);
    expect(bulk.request.body).toEqual({ ids: ['a', 'b'] });
    bulk.flush({ data: { approved: 2, failed: [] } });
  });

  it('reads the analytics and simulates without or with applying', () => {
    service.getAnalytics('w-1').subscribe();
    const analytics = httpTesting.expectOne((req) => req.url === `${base}/analytics`);
    expect(analytics.request.params.get('warehouse_id')).toBe('w-1');
    analytics.flush({ data: {} });

    service.simulate({ service_levels: levels }).subscribe();
    const simulate = httpTesting.expectOne(`${base}/simulate`);
    expect(simulate.request.body).toEqual({ service_levels: levels });
    simulate.flush({ data: {} });

    service.applySimulation({ service_levels: levels }).subscribe();
    httpTesting.expectOne(`${base}/simulate/apply`).flush({ data: {} });
  });
});
