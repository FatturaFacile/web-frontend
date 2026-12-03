import { of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { operation } from '../testing/bulk-operations.fixtures';
import { BulkOperationsApi } from './bulk-operations-api.service';
import {
  BULK_POLL_INTERVAL_MS,
  isOperationFinished,
  isValidationDone,
  pollOperation,
} from './operation-poller';

describe('operation poller', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('knows when an operation is finished', () => {
    expect(isOperationFinished(operation({ status: 'processing' }))).toBe(false);
    expect(isOperationFinished(operation({ status: 'completed' }))).toBe(true);
    expect(isOperationFinished(operation({ status: 'failed' }))).toBe(true);
    expect(isOperationFinished(operation({ status: 'rolled_back' }))).toBe(true);
    expect(isOperationFinished(operation({ status: 'processing', is_finished: true }))).toBe(true);
  });

  it('treats the return from validating as the end of a dry-run', () => {
    expect(isValidationDone(operation({ status: 'validating' }))).toBe(false);
    expect(isValidationDone(operation({ status: 'pending' }))).toBe(true);
    expect(isValidationDone(operation({ status: 'failed' }))).toBe(true);
  });

  it('polls every interval and completes on the first finished answer', () => {
    const answers = [
      operation({ status: 'processing', progress_percent: 20 }),
      operation({ status: 'processing', progress_percent: 70 }),
      operation({ status: 'completed', progress_percent: 100, is_finished: true }),
      operation({ status: 'completed', progress_percent: 100, is_finished: true }),
    ];
    const getOperation = vi.fn(() => of(answers[getOperation.mock.calls.length - 1]));
    const api = { getOperation } as unknown as BulkOperationsApi;

    const seen: number[] = [];
    let completed = false;
    pollOperation(api, 'op-1').subscribe({
      next: (value) => seen.push(value.progress_percent),
      complete: () => (completed = true),
    });

    expect(getOperation).not.toHaveBeenCalled();
    vi.advanceTimersByTime(BULK_POLL_INTERVAL_MS);
    expect(seen).toEqual([20]);
    vi.advanceTimersByTime(BULK_POLL_INTERVAL_MS * 2);
    expect(seen).toEqual([20, 70, 100]);
    expect(completed).toBe(true);

    // The stream is over: no further request is made.
    vi.advanceTimersByTime(BULK_POLL_INTERVAL_MS * 5);
    expect(getOperation).toHaveBeenCalledTimes(3);
    expect(getOperation).toHaveBeenCalledWith('op-1');
  });

  it('stops polling when the subscriber unsubscribes', () => {
    const getOperation = vi.fn(() => of(operation({ status: 'processing' })));
    const api = { getOperation } as unknown as BulkOperationsApi;

    const subscription = pollOperation(api, 'op-1').subscribe();
    vi.advanceTimersByTime(BULK_POLL_INTERVAL_MS * 2);
    expect(getOperation).toHaveBeenCalledTimes(2);

    subscription.unsubscribe();
    vi.advanceTimersByTime(BULK_POLL_INTERVAL_MS * 5);
    expect(getOperation).toHaveBeenCalledTimes(2);
  });
});
