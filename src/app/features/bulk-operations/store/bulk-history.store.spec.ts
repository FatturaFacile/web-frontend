import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BulkOperationActions } from '../data-access/bulk-operation-actions.service';
import { BulkOperationsApi } from '../data-access/bulk-operations-api.service';
import { BULK_POLL_INTERVAL_MS } from '../data-access/operation-poller';
import { META, operation } from '../testing/bulk-operations.fixtures';
import { BulkHistoryStore } from './bulk-history.store';

describe('BulkHistoryStore', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let actions: Record<string, ReturnType<typeof vi.fn>>;
  let store: InstanceType<typeof BulkHistoryStore>;

  beforeEach(() => {
    vi.useFakeTimers();
    api = {
      listOperations: vi.fn(() =>
        of({
          data: [operation({ status: 'completed', is_finished: true })],
          meta: { ...META, total: 40, last_page: 3 },
        }),
      ),
    };
    actions = {
      downloadErrorReport: vi.fn(() => Promise.resolve()),
      downloadOutput: vi.fn(() => Promise.resolve()),
      rollback: vi.fn(),
    };
    TestBed.configureTestingModule({
      providers: [
        BulkHistoryStore,
        { provide: BulkOperationsApi, useValue: api },
        { provide: BulkOperationActions, useValue: actions },
      ],
    });
    store = TestBed.inject(BulkHistoryStore);
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    vi.useRealTimers();
  });

  it('loads the first page and keeps the pagination meta', async () => {
    await store.load();
    expect(api['listOperations']).toHaveBeenCalledWith(
      { type: null, status: null, entity_type: null },
      1,
      15,
    );
    expect(store.items()).toHaveLength(1);
    expect(store.meta().total).toBe(40);
    expect(store.loading()).toBe(false);
  });

  it('reloads from page 1 when a filter changes and resets the filters', async () => {
    await store.load();
    await store.setPage(3);
    expect(api['listOperations']).toHaveBeenLastCalledWith(expect.anything(), 3, 15);

    await store.setFilter('status', 'failed');
    expect(api['listOperations']).toHaveBeenLastCalledWith(
      { type: null, status: 'failed', entity_type: null },
      1,
      15,
    );

    await store.setFilter('entity_type', 'customers');
    await store.setPageSize(50);
    expect(api['listOperations']).toHaveBeenLastCalledWith(
      { type: null, status: 'failed', entity_type: 'customers' },
      1,
      50,
    );

    await store.resetFilters();
    expect(store.filters()).toEqual({ type: null, status: null, entity_type: null });
  });

  it('refreshes silently while an operation is running and idles once everything is finished', async () => {
    api['listOperations']
      .mockReturnValueOnce(of({ data: [operation({ status: 'processing' })], meta: META }))
      .mockReturnValueOnce(
        of({ data: [operation({ status: 'processing', progress_percent: 60 })], meta: META }),
      )
      .mockReturnValue(
        of({ data: [operation({ status: 'completed', is_finished: true })], meta: META }),
      );

    await store.load();
    expect(store.hasActive()).toBe(true);
    store.startAutoRefresh();

    await vi.advanceTimersByTimeAsync(BULK_POLL_INTERVAL_MS);
    expect(store.items()[0].progress_percent).toBe(60);
    await vi.advanceTimersByTimeAsync(BULK_POLL_INTERVAL_MS);
    expect(store.items()[0].status).toBe('completed');
    expect(store.hasActive()).toBe(false);
    expect(api['listOperations']).toHaveBeenCalledTimes(3);

    // Nothing is running any more: the table is not reloaded.
    await vi.advanceTimersByTimeAsync(BULK_POLL_INTERVAL_MS * 4);
    expect(api['listOperations']).toHaveBeenCalledTimes(3);
  });

  it('stops the auto refresh when the store is destroyed', async () => {
    api['listOperations'].mockReturnValue(
      of({ data: [operation({ status: 'pending' })], meta: META }),
    );
    await store.load();
    store.startAutoRefresh();
    await vi.advanceTimersByTimeAsync(BULK_POLL_INTERVAL_MS);
    expect(api['listOperations']).toHaveBeenCalledTimes(2);

    TestBed.resetTestingModule();
    await vi.advanceTimersByTimeAsync(BULK_POLL_INTERVAL_MS * 4);
    expect(api['listOperations']).toHaveBeenCalledTimes(2);
  });

  it('treats pending, validating and processing as active', async () => {
    for (const status of ['pending', 'validating', 'processing'] as const) {
      api['listOperations'].mockReturnValueOnce(of({ data: [operation({ status })], meta: META }));
      await store.load();
      expect(store.hasActive()).toBe(true);
    }
    api['listOperations'].mockReturnValueOnce(
      of({ data: [operation({ status: 'failed', is_finished: true })], meta: META }),
    );
    await store.load();
    expect(store.hasActive()).toBe(false);
  });

  it('rolls an operation back and replaces its row', async () => {
    api['listOperations'].mockReturnValue(
      of({
        data: [operation({ status: 'completed', can_rollback: true, is_finished: true })],
        meta: META,
      }),
    );
    actions['rollback'].mockResolvedValue(
      operation({ status: 'rolled_back', can_rollback: false, is_finished: true }),
    );
    await store.load();

    await store.rollback(store.items()[0]);

    expect(store.items()[0].status).toBe('rolled_back');
    expect(store.busyId()).toBeNull();
    expect(store.feedback()?.key).toBe('BULKUI.feedback.rolledBack');
  });

  it('does not call the API to roll back an operation that cannot be rolled back', async () => {
    await store.load();
    await store.rollback(operation({ can_rollback: false }));
    expect(actions['rollback']).not.toHaveBeenCalled();
  });

  it('keeps the row and shows the API message when the rollback is blocked', async () => {
    api['listOperations'].mockReturnValue(
      of({
        data: [operation({ status: 'completed', can_rollback: true, is_finished: true })],
        meta: META,
      }),
    );
    actions['rollback'].mockRejectedValue(
      new HttpErrorResponse({ status: 409, error: { detail: 'Blocked by later changes.' } }),
    );
    await store.load();

    await store.rollback(store.items()[0]);

    expect(store.items()[0].status).toBe('completed');
    expect(store.feedback()).toEqual({
      type: 'error',
      key: 'BULKUI.error.rollback',
      text: 'Blocked by later changes.',
    });
  });

  it('downloads the error report and the output file', async () => {
    const op = operation({ has_error_report: true, has_output_file: true });
    await store.downloadErrorReport(op, 'xlsx');
    await store.downloadOutput(op);
    expect(actions['downloadErrorReport']).toHaveBeenCalledWith(op, 'xlsx');
    expect(actions['downloadOutput']).toHaveBeenCalledWith(op);
  });
});
