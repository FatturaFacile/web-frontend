import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AsnInput } from '../../domain/orders.model';
import { SUPPLIER_TEST_BASE, useTestApiBase } from '../../testing/supplier-area-fixtures';
import { SupplierOrdersRepository } from './supplier-orders.repository';
import { SupplierQualificationRepository } from './supplier-qualification.repository';
import { SupplierBillingRepository, SupplierRatingRepository } from './supplier-rating-billing.repositories';

/** Request shapes only: what the mappers do with the answers is covered by the mapper and store specs. */
describe('supplier resource repositories', () => {
  let controller: HttpTestingController;
  let restore: () => void;

  beforeEach(() => {
    restore = useTestApiBase();
    TestBed.configureTestingModule({
      providers: [
        SupplierOrdersRepository,
        SupplierQualificationRepository,
        SupplierRatingRepository,
        SupplierBillingRepository,
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    controller = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    controller.verify();
    restore();
  });

  const ignore = { error: () => undefined };

  describe('qualification', () => {
    it('reads the dossier and the history of a requirement', () => {
      const repository = TestBed.inject(SupplierQualificationRepository);
      repository.dossier().subscribe(ignore);
      controller.expectOne(`${SUPPLIER_TEST_BASE}/dossier`).flush({ data: {} });
      repository.history('r1').subscribe(ignore);
      controller.expectOne(`${SUPPLIER_TEST_BASE}/dossier/requirements/r1/history`).flush({ data: [] });
    });

    it('uploads the file as multipart with the snake case field names, skipping empty fields', () => {
      const repository = TestBed.inject(SupplierQualificationRepository);
      const file = new File(['x'], 'durc.pdf');
      repository
        .upload({ requirementId: 'r1', file, issuedAt: '2030-01-01', expiresAt: null, reference: ' REF-1 ', notes: '' })
        .subscribe(ignore);
      const req = controller.expectOne(`${SUPPLIER_TEST_BASE}/documents`);
      expect(req.request.method).toBe('POST');
      const body = req.request.body as FormData;
      expect(body.get('requirement_id')).toBe('r1');
      expect(body.get('issued_at')).toBe('2030-01-01');
      expect(body.get('reference')).toBe('REF-1');
      expect(body.has('expires_at')).toBe(false);
      expect(body.has('notes')).toBe(false);
      expect((body.get('file') as File).name).toBe('durc.pdf');
      req.flush({ data: {} });
    });

    it('fetches a file as a blob so the bearer header can travel with it', () => {
      TestBed.inject(SupplierQualificationRepository).file('d1').subscribe(ignore);
      const req = controller.expectOne(`${SUPPLIER_TEST_BASE}/dossier/documents/d1/file`);
      expect(req.request.responseType).toBe('blob');
      req.flush(new Blob(['x']));
    });
  });

  describe('orders', () => {
    it('reads the orders, the workspace and the attachments', () => {
      const repository = TestBed.inject(SupplierOrdersRepository);
      repository.orders().subscribe(ignore);
      controller.expectOne(`${SUPPLIER_TEST_BASE}/purchase-orders`).flush({ data: [] });
      repository.workspace('o1').subscribe(ignore);
      controller.expectOne(`${SUPPLIER_TEST_BASE}/purchase-orders/o1/workspace`).flush({ data: {} });
      repository.attachments('o1').subscribe(ignore);
      controller.expectOne(`${SUPPLIER_TEST_BASE}/purchase-orders/o1/attachments`).flush({ data: [] });
    });

    it('downloads an attachment as a blob', () => {
      TestBed.inject(SupplierOrdersRepository).downloadAttachment('o1', 's1').subscribe(ignore);
      const req = controller.expectOne(`${SUPPLIER_TEST_BASE}/purchase-orders/o1/attachments/s1/download`);
      expect(req.request.responseType).toBe('blob');
      req.flush(new Blob(['x']));
    });

    it('confirms an order, proposes a change and withdraws a proposal', () => {
      const repository = TestBed.inject(SupplierOrdersRepository);
      repository.confirm('o1', { confirmationNumber: 'C-1', notes: null }).subscribe(ignore);
      const confirm = controller.expectOne(`${SUPPLIER_TEST_BASE}/purchase-orders/o1/confirm`);
      expect(confirm.request.method).toBe('POST');
      confirm.flush({ data: {} });

      repository
        .propose('o1', {
          headerNote: 'later',
          lines: [{ purchaseOrderLineId: 'l1', quantity: 8, unitPrice: null, deliveryDate: '2030-02-01', note: null }],
        })
        .subscribe(ignore);
      const propose = controller.expectOne(`${SUPPLIER_TEST_BASE}/purchase-orders/o1/change-proposals`);
      expect(propose.request.method).toBe('POST');
      expect(JSON.stringify(propose.request.body)).toContain('l1');
      propose.flush({ data: {} });

      repository.withdrawProposal('p1').subscribe(ignore);
      controller.expectOne(`${SUPPLIER_TEST_BASE}/change-proposals/p1/withdraw`).flush({ data: {} });
    });

    it('pages the proposals and the notices on the server, with the status filter', () => {
      const repository = TestBed.inject(SupplierOrdersRepository);
      repository.proposals({ page: 2, status: 'PENDING' }).subscribe(ignore);
      const proposals = controller.expectOne((req) => req.url === `${SUPPLIER_TEST_BASE}/change-proposals`);
      expect(proposals.request.params.get('page')).toBe('2');
      expect(proposals.request.params.get('status')).toBe('PENDING');
      proposals.flush({ data: [], meta: {} });

      repository.asns({ page: 1, status: null }).subscribe(ignore);
      const asns = controller.expectOne((req) => req.url === `${SUPPLIER_TEST_BASE}/asns`);
      expect(asns.request.params.has('status')).toBe(false);
      asns.flush({ data: [], meta: {} });
    });

    it('creates a notice with the SSCC as 18 digits, updates a draft with PUT and no order, submits and cancels', () => {
      const repository = TestBed.inject(SupplierOrdersRepository);
      const input: AsnInput = {
        purchaseOrderId: 'o1',
        supplierDdtNumber: 'DDT-1',
        supplierDdtDate: null,
        shipDate: '2030-01-05',
        expectedArrivalDate: null,
        carrierName: null,
        trackingNumber: null,
        packagesCount: null,
        grossWeightKg: null,
        notes: null,
        lines: [],
        logisticUnits: [{ sscc: '(00) 106141411234567897', unitType: 'pallet', grossWeightKg: null, lines: [] }],
      };

      repository.createAsn(input).subscribe(ignore);
      const create = controller.expectOne(`${SUPPLIER_TEST_BASE}/asns`);
      expect(create.request.method).toBe('POST');
      expect(JSON.stringify(create.request.body)).toContain('"106141411234567897"');
      expect(JSON.stringify(create.request.body)).toContain('o1');
      create.flush({ data: {} });

      repository.updateAsn('a1', input).subscribe(ignore);
      const update = controller.expectOne(`${SUPPLIER_TEST_BASE}/asns/a1`);
      expect(update.request.method).toBe('PUT');
      expect(JSON.stringify(update.request.body)).not.toContain('purchase_order_id":"o1');
      update.flush({ data: {} });

      repository.submitAsn('a1').subscribe(ignore);
      controller.expectOne(`${SUPPLIER_TEST_BASE}/asns/a1/submit`).flush({ data: {} });

      repository.cancelAsn('a1', 'wrong goods').subscribe(ignore);
      const cancel = controller.expectOne(`${SUPPLIER_TEST_BASE}/asns/a1/cancel`);
      expect(cancel.request.body).toEqual({ reason: 'wrong goods' });
      cancel.flush({ data: {} });
    });
  });

  describe('rating and self-billing', () => {
    it('reads the own rating only', () => {
      TestBed.inject(SupplierRatingRepository).rating().subscribe(ignore);
      controller.expectOne(`${SUPPLIER_TEST_BASE}/vendor-rating`).flush({ data: {} });
    });

    it('lists the agreements and accepts one electronically', () => {
      const repository = TestBed.inject(SupplierBillingRepository);
      repository.agreements().subscribe(ignore);
      controller.expectOne(`${SUPPLIER_TEST_BASE}/self-billing/agreements`).flush({ data: [] });
      repository.accept('a1').subscribe(ignore);
      const accept = controller.expectOne(`${SUPPLIER_TEST_BASE}/self-billing/agreements/a1/accept`);
      expect(accept.request.method).toBe('POST');
      expect(accept.request.body).toEqual({ accepted: true });
      accept.flush({ data: {} });
    });

    it('lists the documents and downloads the PDF and the XML as blobs', () => {
      const repository = TestBed.inject(SupplierBillingRepository);
      repository.documents().subscribe(ignore);
      controller.expectOne(`${SUPPLIER_TEST_BASE}/self-billing/documents`).flush({ data: [] });
      for (const format of ['pdf', 'xml'] as const) {
        repository.download('d1', format).subscribe(ignore);
        const req = controller.expectOne(`${SUPPLIER_TEST_BASE}/self-billing/documents/d1/download/${format}`);
        expect(req.request.responseType).toBe('blob');
        req.flush(new Blob(['x']));
      }
    });
  });
});
