import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '@env';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { OrderAttachmentsApiService } from './order-attachments-api.service';

const base = `${environment.apiBaseUrl}/supplier-portal`;

describe('OrderAttachmentsApiService', () => {
  let api: OrderAttachmentsApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    api = TestBed.inject(OrderAttachmentsApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists the files of an order and removes a share', () => {
    api.list('po-1').subscribe();
    http.expectOne(`${base}/purchase-orders/po-1/attachments`).flush({ data: [] });

    api.remove('s-1').subscribe();
    expect(http.expectOne(`${base}/order-attachment-shares/s-1`).request.method).toBe('DELETE');
  });

  it('searches the purchase orders by number', () => {
    api.orders(' PO-7 ').subscribe();

    const request = http.expectOne((candidate) => candidate.url === `${environment.apiBaseUrl}/purchases/orders`);
    expect(request.request.params.get('filter_like[order_number]')).toBe('PO-7');
    expect(request.request.params.get('per_page')).toBe('100');
    expect(request.request.params.getAll('filter[status][]')).not.toContain('draft');
    expect(request.request.params.getAll('filter[status][]')).toContain('sent');
    request.flush({ data: [] });
  });

  it('reclassifies a file already on the order and keeps its line', () => {
    api.share('po-1', { id: 's-1', purchase_order_line_id: 'l-1' }, 'certificate', '  Rev C ').subscribe();

    const request = http.expectOne(`${base}/purchase-orders/po-1/attachments/share`);
    expect(request.request.body).toEqual({ attachment_id: 's-1', kind: 'certificate', title: 'Rev C', purchase_order_line_id: 'l-1' });
    request.flush({ data: { id: 's-1' } });
  });

  it('uploads the file with its kind and a trimmed title', () => {
    api.upload('po-1', new File(['x'], 'part.pdf'), 'drawing', '  Rev B ').subscribe();

    const request = http.expectOne(`${base}/purchase-orders/po-1/attachments`);
    const body = request.request.body as FormData;
    expect(body.get('kind')).toBe('drawing');
    expect(body.get('title')).toBe('Rev B');
    request.flush({ data: { id: 's-1' } });
  });
});
