import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CollectionRemittancesApiService } from '@core';
import { BatchesStore } from './batches.store';

describe('BatchesStore', () => {
  const api = {
    listBatches: vi.fn(),
    getBatch: vi.fn(),
    submitBatch: vi.fn(),
    recallItem: vi.fn(),
    settleMatured: vi.fn(),
  };

  beforeEach(() => {
    vi.resetAllMocks();
    api.listBatches.mockReturnValue(of({ data: [{ id: 'b1' }], meta: { current_page: 1 } }));
    api.getBatch.mockReturnValue(of({ data: { id: 'b1', status: 'submitted' } }));
    TestBed.configureTestingModule({
      providers: [BatchesStore, { provide: CollectionRemittancesApiService, useValue: api }],
    });
  });

  it('loads the list with the default filters', async () => {
    const store = TestBed.inject(BatchesStore);

    await store.load();

    expect(api.listBatches).toHaveBeenCalledWith({ page: 1, per_page: 20 });
    expect(store.rows()).toHaveLength(1);
    expect(store.loading()).toBe(false);
  });

  it('resets the page on a filter change and keeps it when paging', async () => {
    const store = TestBed.inject(BatchesStore);

    await store.setPage(4);
    expect(store.filters().page).toBe(4);

    await store.setFilters({ per_page: 50 });
    expect(store.filters()).toMatchObject({ page: 1, per_page: 50 });
  });

  it('opens and closes the detail', async () => {
    const store = TestBed.inject(BatchesStore);

    await store.open('b1');
    expect(store.detail()?.id).toBe('b1');
    expect(store.busy()).toBe(false);

    store.closeDetail();
    expect(store.detail()).toBeNull();
  });

  it('keeps the error key when the detail cannot be opened', async () => {
    api.getBatch.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 404, error: { code: 'batch_not_found' } })));
    const store = TestBed.inject(BatchesStore);

    await store.open('missing');

    expect(store.detail()).toBeNull();
    expect(store.error()).toBe('collections.error.batch_not_found');
  });

  it('refreshes the detail and the list after submitting', async () => {
    api.submitBatch.mockReturnValue(of({}));
    const store = TestBed.inject(BatchesStore);

    const outcome = await store.submit('b1');

    expect(outcome.ok).toBe(true);
    expect(api.getBatch).toHaveBeenCalledWith('b1');
    expect(store.detail()?.status).toBe('submitted');
    expect(api.listBatches).toHaveBeenCalledOnce();
    expect(store.busy()).toBe(false);
  });

  it('recalls an item of a batch and reloads that batch', async () => {
    api.recallItem.mockReturnValue(of({}));
    const store = TestBed.inject(BatchesStore);

    await store.recall('b1', 'i9');

    expect(api.recallItem).toHaveBeenCalledWith('i9');
    expect(api.getBatch).toHaveBeenCalledWith('b1');
  });

  it('returns the summary of the maturity settlement', async () => {
    api.settleMatured.mockReturnValue(of({ data: { settled: 3 } }));
    const store = TestBed.inject(BatchesStore);

    const result = await store.settleMatured();

    expect(result.outcome.ok).toBe(true);
    expect(result.summary).toEqual({ settled: 3 });
    expect(api.getBatch).not.toHaveBeenCalled();
  });

  it('reports a refused action and does not reload the list', async () => {
    api.submitBatch.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 409, error: { code: 'credit_line_exceeded' } })));
    const store = TestBed.inject(BatchesStore);

    const outcome = await store.submit('b1');

    expect(outcome.ok).toBe(false);
    expect(store.error()).toBe('collections.error.credit_line_exceeded');
    expect(store.busy()).toBe(false);
    expect(api.listBatches).not.toHaveBeenCalled();
  });
});
