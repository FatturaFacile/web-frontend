import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { InvoicingExtraApiService } from '@core';
import { documentsErrorMessage, SalesDocumentsStore } from './sales-documents.store';

const row = { id: 'i1', invoice_number: 'PF-1', invoice_type: 'proforma', document_type: 'TD01', status: 'draft', date: '2027-01-15', due_date: null, currency: 'EUR', total_gross: 122, outstanding_balance: 122, payment_status: 'unpaid' };
const meta = { current_page: 1, last_page: 2, per_page: 25, total: 30 };

describe('SalesDocumentsStore', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let store: InstanceType<typeof SalesDocumentsStore>;

  beforeEach(() => {
    api = { listDocuments: vi.fn(() => of({ data: [row], meta })) };
    TestBed.configureTestingModule({ providers: [SalesDocumentsStore, { provide: InvoicingExtraApiService, useValue: api }] });
    store = TestBed.inject(SalesDocumentsStore);
  });

  it('shows the first page of a kind', async () => {
    expect(await store.show('credit_note')).toBe(true);
    expect(api['listDocuments']).toHaveBeenCalledWith('credit_note', 1);
    expect(store.kind()).toBe('credit_note');
    expect(store.rows()).toHaveLength(1);
    expect(store.meta()?.total).toBe(30);
  });

  it('goes to another page of the same kind', async () => {
    await store.show('self_invoice');
    await store.goToPage(2);
    expect(api['listDocuments']).toHaveBeenLastCalledWith('self_invoice', 2);
  });

  it('empties the list and reports the error when loading fails', async () => {
    await store.show('proforma');
    api['listDocuments'].mockReturnValue(throwError(() => new HttpErrorResponse({ status: 500, error: { message: 'Boom' } })));
    expect(await store.show('proforma')).toBe(false);
    expect(store.rows()).toEqual([]);
    expect(store.error()).toBe('Boom');
  });

  it('falls back to a translation key', async () => {
    api['listDocuments'].mockReturnValue(throwError(() => new Error('offline')));
    await store.show('proforma');
    expect(store.error()).toBe('SALES_DOCUMENTS.LOAD_ERROR');
    expect(documentsErrorMessage(new Error('x'))).toBeNull();
  });
});
