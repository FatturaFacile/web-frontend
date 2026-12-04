import { TestBed } from '@angular/core/testing';
import { HttpResponse } from '@angular/common/http';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nService } from '@core/i18n/i18n.service';
import { SupplierOrdersRepository } from '../data-access/repositories/supplier-orders.repository';
import { Asn, AsnInput, OrderWorkspace } from '../domain/orders.model';
import { httpError, i18nStub } from '../testing/supplier-area-fixtures';
import { AsnStore } from './asn.store';

const INPUT = { supplierDdtNumber: 'DDT-1' } as AsnInput;

describe('AsnStore', () => {
  let repository: Record<'asns' | 'asn' | 'workspace' | 'createAsn' | 'updateAsn' | 'submitAsn' | 'cancelAsn' | 'downloadAsnDocument', ReturnType<typeof vi.fn>>;

  beforeEach(() => {
    repository = {
      asns: vi.fn(),
      asn: vi.fn(),
      workspace: vi.fn(),
      createAsn: vi.fn(),
      updateAsn: vi.fn(),
      submitAsn: vi.fn(),
      cancelAsn: vi.fn(),
      downloadAsnDocument: vi.fn(),
    };
    TestBed.configureTestingModule({
      providers: [
        AsnStore,
        { provide: SupplierOrdersRepository, useValue: repository },
        { provide: I18nService, useValue: i18nStub() },
      ],
    });
  });

  it('loads a page of notices with the status filter', async () => {
    repository.asns.mockReturnValue(of({ items: [{ id: 'a1' }], total: 1, perPage: 25 }));
    const store = TestBed.inject(AsnStore);
    await store.loadAsns(2, 'DRAFT');
    expect(repository.asns).toHaveBeenCalledWith({ page: 2, status: 'DRAFT' });
    expect(store.asns()?.items).toHaveLength(1);
  });

  it('shows an error text when the list fails', async () => {
    repository.asns.mockReturnValue(throwError(() => httpError(0)));
    const store = TestBed.inject(AsnStore);
    await store.loadAsns();
    expect(store.error()).toBe('SUPPLIER_AREA.ERROR.NETWORK');
  });

  it('loads one notice and the order it belongs to', async () => {
    repository.asn.mockReturnValue(of({ id: 'a1', purchaseOrderId: 'o1' } as Asn));
    repository.workspace.mockReturnValue(of({ id: 'o1' } as OrderWorkspace));
    const store = TestBed.inject(AsnStore);
    await store.loadAsn('a1');
    await store.loadOrder('o1');
    expect(store.current()?.id).toBe('a1');
    expect(store.order()?.id).toBe('o1');
  });

  it('keeps no notice and an error when it cannot be loaded', async () => {
    repository.asn.mockReturnValue(throwError(() => httpError(404)));
    const store = TestBed.inject(AsnStore);
    await store.loadAsn('missing');
    expect(store.current()).toBeNull();
    expect(store.currentError()).toBe('SUPPLIER_AREA.ERROR.NOT_FOUND');
  });

  it('creates, updates, submits and cancels, keeping the answer as the current notice', async () => {
    const store = TestBed.inject(AsnStore);

    repository.createAsn.mockReturnValue(of({ id: 'a1', status: 'DRAFT' } as Asn));
    expect((await store.create(INPUT)).ok).toBe(true);
    expect(store.current()?.status).toBe('DRAFT');

    repository.updateAsn.mockReturnValue(of({ id: 'a1', status: 'DRAFT', supplierDdtNumber: 'DDT-2' } as Asn));
    await store.update('a1', INPUT);
    expect(repository.updateAsn).toHaveBeenCalledWith('a1', INPUT);

    repository.submitAsn.mockReturnValue(of({ id: 'a1', status: 'SUBMITTED' } as Asn));
    await store.submit('a1');
    expect(store.current()?.status).toBe('SUBMITTED');

    repository.cancelAsn.mockReturnValue(of({ id: 'a1', status: 'CANCELLED' } as Asn));
    await store.cancel('a1', 'wrong goods');
    expect(repository.cancelAsn).toHaveBeenCalledWith('a1', 'wrong goods');
    expect(store.current()?.status).toBe('CANCELLED');
    expect(store.saving()).toBe(false);
  });

  it('updates the notice inside the loaded page', async () => {
    repository.asns.mockReturnValue(of({ items: [{ id: 'a1', status: 'DRAFT' }], total: 1, perPage: 25 }));
    repository.submitAsn.mockReturnValue(of({ id: 'a1', status: 'SUBMITTED' } as Asn));
    const store = TestBed.inject(AsnStore);
    await store.loadAsns();
    await store.submit('a1');
    expect(store.asns()?.items[0].status).toBe('SUBMITTED');
  });

  it('reports a refused save with the code the API gave', async () => {
    TestBed.inject(I18nService).translate = (key: string) =>
      key === 'SUPPLIER_ORDERS.ERROR.ASN_SSCC_INVALID' ? 'SSCC {{sscc}} is not valid' : key;
    repository.createAsn.mockReturnValue(
      throwError(() => httpError(422, { code: 'ASN_SSCC_INVALID', params: { sscc: '123' } })),
    );
    const store = TestBed.inject(AsnStore);
    const outcome = await store.create(INPUT);
    expect(outcome).toMatchObject({ ok: false, message: 'SSCC 123 is not valid' });
    expect(store.saving()).toBe(false);
  });

  it('saves the packing list of a notice and reports a failure with the fallback text', async () => {
    URL.createObjectURL = vi.fn().mockReturnValue('blob:x');
    URL.revokeObjectURL = vi.fn();
    repository.downloadAsnDocument.mockReturnValueOnce(of(new HttpResponse({ body: new Blob(['%PDF']) })));
    const store = TestBed.inject(AsnStore);
    const saved = await store.downloadDocument({ id: 'a1', asnNumber: 'ASN-1' }, 'packing-list');
    expect(saved.ok).toBe(true);
    expect(repository.downloadAsnDocument).toHaveBeenCalledWith('a1', 'packing-list', null);
    expect(store.downloading()).toBeNull();

    repository.downloadAsnDocument.mockReturnValueOnce(throwError(() => httpError(500)));
    const failed = await store.downloadDocument({ id: 'a1', asnNumber: 'ASN-1' }, 'sscc-labels', '306141411234567897');
    expect(failed.ok).toBe(false);
    expect(repository.downloadAsnDocument).toHaveBeenLastCalledWith('a1', 'sscc-labels', '306141411234567897');
    expect(store.downloading()).toBeNull();
  });
});
