import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { InventoryPeriodClosingApiService } from './inventory-period-closing-api.service';

describe('InventoryPeriodClosingApiService', () => {
  let service: InventoryPeriodClosingApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(InventoryPeriodClosingApiService);
    http = TestBed.inject(HttpTestingController);
  });

  it('lists closings with filters and normalises the page', () => {
    let total = 0;
    service.list({ period: '2026-11', status: 'closed' }).subscribe((page) => (total = page.meta.total));

    const req = http.expectOne((r) => r.url.endsWith('/inventory/period-closings'));
    expect(req.request.params.get('period')).toBe('2026-11');
    expect(req.request.params.get('status')).toBe('closed');
    req.flush({ data: [{ id: 'c-1' }], meta: { total: 7 } });

    expect(total).toBe(7);
  });

  it('closes a period and returns the closings made', () => {
    let count = 0;
    service.close({ period: '2026-11', warehouse_id: null }).subscribe((made) => (count = made.length));

    const req = http.expectOne((r) => r.url.endsWith('/inventory/period-closings'));
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ period: '2026-11', warehouse_id: null });
    req.flush({ data: [{ id: 'c-1' }, { id: 'c-2' }] });

    expect(count).toBe(2);
  });

  it('reopens with the reason and unwraps the closing', () => {
    let status = '';
    service.reopen('c-1', 'Late invoice').subscribe((closing) => (status = closing.status));

    const req = http.expectOne((r) => r.url.endsWith('/inventory/period-closings/c-1/reopen'));
    expect(req.request.body).toEqual({ reason: 'Late invoice' });
    req.flush({ data: { id: 'c-1', status: 'reopened' } });

    expect(status).toBe('reopened');
  });

  it('gets one closing with its lines', () => {
    let lines = 0;
    service.get('c-1').subscribe((closing) => (lines = closing.lines?.length ?? 0));

    http.expectOne((r) => r.url.endsWith('/inventory/period-closings/c-1')).flush({ data: { id: 'c-1x', lines: [{ stock_item_id: 'i' }] } });

    expect(lines).toBe(1);
  });
});
