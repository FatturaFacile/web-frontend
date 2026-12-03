import { Observable, switchMap, takeWhile, timer } from 'rxjs';
import { BulkOperation } from '../models/bulk-operations.models';
import { BulkOperationsApi } from './bulk-operations-api.service';

/** Delay between two polls of a running operation. */
export const BULK_POLL_INTERVAL_MS = 1500;

/** An operation the API has finished with: nothing more will change. */
export function isOperationFinished(operation: BulkOperation): boolean {
  return (
    operation.is_finished ||
    operation.status === 'completed' ||
    operation.status === 'failed' ||
    operation.status === 'rolled_back'
  );
}

/** The pre-flight validation is over once the operation leaves `validating`. */
export function isValidationDone(operation: BulkOperation): boolean {
  return operation.status !== 'validating' || isOperationFinished(operation);
}

/**
 * Polls `GET /operations/{id}` every `intervalMs` and emits every answer; the stream completes after the first answer for
 * which `done` is true (that answer is emitted too). Unsubscribing stops the polling.
 */
export function pollOperation(
  api: BulkOperationsApi,
  id: string,
  done: (operation: BulkOperation) => boolean = isOperationFinished,
  intervalMs = BULK_POLL_INTERVAL_MS,
): Observable<BulkOperation> {
  return timer(intervalMs, intervalMs).pipe(
    switchMap(() => api.getOperation(id)),
    takeWhile((operation) => !done(operation), true),
  );
}
