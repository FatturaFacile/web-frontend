import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { RmaApiService } from './rma-api.service';

describe('RmaApiService', () => {
  let service: RmaApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [RmaApiService, provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(RmaApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists the queue with the filters as query parameters and drops the empty ones', () => {
    service.getQueue({ stage: 'awaiting_inspection', carrier_code: 'gls', search: '' }).subscribe();

    const req = http.expectOne((r) => r.url.endsWith('/rma-engine/rmas'));
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('stage')).toBe('awaiting_inspection');
    expect(req.request.params.get('carrier_code')).toBe('gls');
    expect(req.request.params.has('search')).toBe(false);
    req.flush({ success: true, message: '', data: [], meta: { current_page: 1, last_page: 1, per_page: 25, total: 0 } });
  });

  it('loads the KPI strip and the carriers', () => {
    service.getSummary().subscribe();
    http.expectOne((r) => r.url.endsWith('/rma-engine/summary')).flush({ success: true, message: '', data: {} });

    service.getCarriers().subscribe();
    http.expectOne((r) => r.url.endsWith('/rma-engine/carriers')).flush({ success: true, message: '', data: [] });
  });

  it('searches the original sales of a customer', () => {
    service.getSources('c1', 'invoice', 'INV-1').subscribe();

    const req = http.expectOne((r) => r.url.endsWith('/rma-engine/sources'));
    expect(req.request.params.get('customer_id')).toBe('c1');
    expect(req.request.params.get('type')).toBe('invoice');
    expect(req.request.params.get('search')).toBe('INV-1');
    req.flush({ success: true, message: '', data: [] });
  });

  it('creates, approves, labels, inspects and settles a return', () => {
    service
      .createRma({ customer_id: 'c1', return_channel: 'pos', source_type: 'pos_sale', source_id: 's1', lines: [{ source_line_id: 'l1', requested_qty: 1, return_reason_code: 'defective' }] })
      .subscribe();
    const create = http.expectOne((r) => r.url.endsWith('/rma-engine/rmas') && r.method === 'POST');
    expect(create.request.body).toMatchObject({ source_type: 'pos_sale', lines: [{ source_line_id: 'l1' }] });
    create.flush({ success: true, message: '', data: {} });

    service.approve('r1', { carrier_code: 'swiss_post' }).subscribe();
    const approve = http.expectOne((r) => r.url.endsWith('/rma-engine/rmas/r1/approve'));
    expect(approve.request.body).toEqual({ carrier_code: 'swiss_post' });
    approve.flush({ success: true, message: '', data: {} });

    service.generateLabel('r1', 'dhl').subscribe();
    const label = http.expectOne((r) => r.url.endsWith('/rma-engine/rmas/r1/label') && r.method === 'POST');
    expect(label.request.body).toEqual({ carrier_code: 'dhl' });
    label.flush({ success: true, message: '', data: {} });

    service.receiveAndInspect('r1', { source: 'web', lines: [{ line_id: 'l1', disposition: 'restock_sellable' }] }).subscribe();
    http.expectOne((r) => r.url.endsWith('/rma-engine/rmas/r1/receive-inspect')).flush({ success: true, message: '', data: {} });

    service.previewSettlement('r1', { resolutions: [{ line_id: 'l1', financial_resolution: 'credit_note_refund' }] }).subscribe();
    http.expectOne((r) => r.url.endsWith('/rma-engine/rmas/r1/settlement/preview')).flush({ success: true, message: '', data: {} });

    service.settle('r1', { resolutions: [{ line_id: 'l1', financial_resolution: 'store_credit_gift_card' }], refund_method: 'bank_transfer', refund_iban: 'CH9300762011623852957' }).subscribe();
    const settle = http.expectOne((r) => r.url.endsWith('/rma-engine/rmas/r1/settle'));
    expect(settle.request.body).toMatchObject({ refund_method: 'bank_transfer' });
    settle.flush({ success: true, message: '', data: {} });
  });

  it('reads the label as text and uploads photos as multipart', () => {
    service.getLabelHtml('r1').subscribe((html) => expect(html).toBe('<div></div>'));
    const label = http.expectOne((r) => r.url.endsWith('/rma-engine/rmas/r1/label'));
    expect(label.request.responseType).toBe('text');
    label.flush('<div></div>');

    service.uploadPhotos([new File(['x'], 'a.jpg', { type: 'image/jpeg' })], 'warehouse').subscribe();
    const upload = http.expectOne((r) => r.url.endsWith('/rma-engine/photos'));
    expect(upload.request.body instanceof FormData).toBe(true);
    expect((upload.request.body as FormData).get('kind')).toBe('warehouse');
    upload.flush({ success: true, message: '', data: [] });
  });

  it('reads a photo by its storage path as an image', () => {
    service.getPhoto('rma-photos/t1/a.jpg').subscribe();

    const req = http.expectOne((r) => r.url.endsWith('/rma-engine/photos'));
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('path')).toBe('rma-photos/t1/a.jpg');
    expect(req.request.responseType).toBe('blob');
    req.flush(new Blob(['x'], { type: 'image/jpeg' }));
  });

  it('loads the return rate analytics with its filters', () => {
    service.getAnalytics({ from: '2028-01-01', channel: 'ecommerce' }).subscribe();

    const req = http.expectOne((r) => r.url.endsWith('/rma-engine/analytics/return-rates'));
    expect(req.request.params.get('from')).toBe('2028-01-01');
    expect(req.request.params.get('channel')).toBe('ecommerce');
    req.flush({ success: true, message: '', data: {} });
  });
});
