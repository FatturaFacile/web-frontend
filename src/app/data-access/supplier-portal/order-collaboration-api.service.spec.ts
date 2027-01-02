import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { LOCALLY_HANDLED_ERROR_STATUSES } from '@core/http/error-handling.context';
import { environment } from '@env';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { OrderCollaborationApiService } from './order-collaboration-api.service';

const base = `${environment.apiBaseUrl}/supplier-portal`;

const proposal = { id: 'p-1', status: 'APPROVED', purchase_order_id: 'po-1', supplier_id: 's-1', header_note: null, submitted_at: null, original_total_net: '1.00', proposed_total_net: '2.00', total_variance_percent: '100.0000', decided_by: 'u-1', decided_at: null, decision_reason: null, confirmation_id: 'c-1', lines: [] };
const asn = { id: 'a-1', asn_number: 'ASN-1', status: 'RECEIVING', purchase_order_id: 'po-1', supplier_id: 's-1', supplier_ddt_number: null, supplier_ddt_date: null, ship_date: null, expected_arrival_date: null, carrier_name: null, tracking_number: null, packages_count: null, gross_weight_kg: null, notes: null, submitted_at: null, receiving_started_at: null, received_at: null, cancelled_at: null, cancel_reason: null, last_purchase_receipt_id: null };
const receiving = { asn: { id: 'a-1', asn_number: 'ASN-1', status: 'SUBMITTED', supplier_ddt_number: null }, purchase_order: { id: 'po-1', order_number: 'PO-1' }, supplier_id: 's-1', receivable: true, logistic_unit: null, logistic_units: [], lines: [], receipt: { purchase_order_id: 'po-1', supplier_delivery_note_ref: null, lines: [] } };

describe('OrderCollaborationApiService', () => {
  let api: OrderCollaborationApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    api = TestBed.inject(OrderCollaborationApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('downloads the PDF documents of a notice', () => {
    api.asnDocument('a-1', 'packing-list').subscribe();

    const request = http.expectOne((candidate) => candidate.url.endsWith('/supplier-portal/asns/a-1/packing-list'));
    expect(request.request.responseType).toBe('blob');
    request.flush(new Blob(['pdf']));
  });

  it('lists the proposals filtered by status', () => {
    api.proposals({ status: 'PENDING', page: 2, perPage: 10 }).subscribe();

    const request = http.expectOne((req) => req.url === `${base}/change-proposals`);
    expect(request.request.params.get('status')).toBe('PENDING');
    expect(request.request.params.get('page')).toBe('2');
    request.flush({ data: [proposal], meta: { current_page: 2, per_page: 10, total: 11, last_page: 2 } });
  });

  it('approves with an optional reason and rejects with the required one, the business errors handled locally', () => {
    api.approveProposal('p-1', null).subscribe();
    const approve = http.expectOne(`${base}/change-proposals/p-1/approve`);
    expect(approve.request.body).toEqual({ reason: null });
    expect(approve.request.context.get(LOCALLY_HANDLED_ERROR_STATUSES)).toContain(404);
    approve.flush({ data: proposal });

    api.rejectProposal('p-1', '  Price not acceptable ').subscribe();
    const reject = http.expectOne(`${base}/change-proposals/p-1/reject`);
    expect(reject.request.body).toEqual({ reason: 'Price not acceptable' });
    reject.flush({ data: { ...proposal, status: 'REJECTED' } });
  });

  it('lists the notices with the delivery note and SSCC filters', () => {
    api.asns({ status: 'SUBMITTED', ddt: 'DDT-1', sscc: '306141410000000014' }).subscribe();

    const request = http.expectOne((req) => req.url === `${base}/asns`);
    expect(request.request.params.get('ddt')).toBe('DDT-1');
    expect(request.request.params.get('sscc')).toBe('306141410000000014');
    request.flush({ data: [asn] });
  });

  it('looks a code up and reads the receiving data of a notice or of one of its pallets', () => {
    api.lookup('  306141410000000014 ').subscribe();
    const lookup = http.expectOne((req) => req.url === `${base}/asns/lookup`);
    expect(lookup.request.params.get('code')).toBe('306141410000000014');
    lookup.flush({ data: receiving });

    api.receiving('a-1', '306141410000000014').subscribe();
    const pallet = http.expectOne((req) => req.url === `${base}/asns/a-1/receiving`);
    expect(pallet.request.params.get('sscc')).toBe('306141410000000014');
    pallet.flush({ data: receiving });

    api.receiving('a-1').subscribe();
    const whole = http.expectOne((req) => req.url === `${base}/asns/a-1/receiving`);
    expect(whole.request.params.has('sscc')).toBe(false);
    whole.flush({ data: receiving });
  });

  it('starts the receiving and links a posted goods receipt', () => {
    let status = '';
    api.startReceiving('a-1').subscribe((value) => (status = value.status));
    http.expectOne(`${base}/asns/a-1/start-receiving`).flush({ data: asn });
    expect(status).toBe('RECEIVING');

    api.linkReceipt('a-1', ' receipt-9 ').subscribe();
    const link = http.expectOne(`${base}/asns/a-1/receipts`);
    expect(link.request.body).toEqual({ purchase_receipt_id: 'receipt-9' });
    link.flush({ data: asn });
  });
});
