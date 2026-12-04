import { WS_GUIDED_WORKFLOWS, WsQueuedEvent, WsSnapshot, WsSubmitResult } from '@core';
import { readJson, writeJson } from './ws.storage';

export const QUEUE_KEY = 'ff.wms.scan.queue';
export const REJECTED_KEY = 'ff.wms.scan.rejected';
export const SEQUENCE_KEY = 'ff.wms.scan.sequence';
export const SNAPSHOT_KEY = 'ff.wms.scan.snapshot';
export const SYNC_STATE_KEY = 'ff.wms.scan.syncState';

/** The events the API takes in one push (`max:500`); a smaller batch keeps a slow link from timing out. */
export const PUSH_BATCH_SIZE = 100;
/** The cached snapshot stays under this size so the storage quota is never the reason a scan is lost. */
export const SNAPSHOT_MAX_BYTES = 1_500_000;

export function isQueuedEvent(value: unknown): value is WsQueuedEvent {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const event = value as Partial<WsQueuedEvent>;
  return (
    typeof event.client_event_uuid === 'string' &&
    typeof event.device_uid === 'string' &&
    typeof event.sequence_number === 'number' &&
    typeof event.scanned_at === 'string' &&
    typeof event.workflow === 'string' &&
    (WS_GUIDED_WORKFLOWS as readonly string[]).includes(event.workflow) &&
    (event.operation === 'commit' || event.operation === 'burst') &&
    typeof event.payload === 'object' &&
    event.payload !== null
  );
}

function isQueue(value: unknown): value is WsQueuedEvent[] {
  return Array.isArray(value) && value.every(isQueuedEvent);
}

export function readQueue(
  storage: Pick<Storage, 'getItem'> | null,
  key = QUEUE_KEY,
): WsQueuedEvent[] {
  return readJson(storage, key, [], isQueue);
}

export function writeQueue(
  storage: Pick<Storage, 'setItem'> | null,
  queue: readonly WsQueuedEvent[],
  key = QUEUE_KEY,
): boolean {
  return writeJson(storage, key, queue);
}

/** The next sequence number of the terminal: it only grows, also across reloads, so the server applies the events in order. */
export function nextSequence(storage: Pick<Storage, 'getItem' | 'setItem'> | null): number {
  const current = readJson(
    storage,
    SEQUENCE_KEY,
    0,
    (value): value is number => typeof value === 'number' && Number.isFinite(value),
  );
  const next = current + 1;
  writeJson(storage, SEQUENCE_KEY, next);
  return next;
}

/** The queue ordered as the server applies it: by sequence number, then by the time of the scan. */
export function orderQueue(queue: readonly WsQueuedEvent[]): WsQueuedEvent[] {
  return [...queue].sort(
    (a, b) => a.sequence_number - b.sequence_number || a.scanned_at.localeCompare(b.scanned_at),
  );
}

/**
 * What stays in the queue after a push: the events the server did not answer. An answer of any kind (processed, duplicate or
 * conflict) takes the event out: a conflict now lives on the server for a supervisor, and a duplicate was already applied.
 */
export function settleQueue(
  queue: readonly WsQueuedEvent[],
  results: readonly Pick<WsSubmitResult, 'client_event_uuid'>[],
): WsQueuedEvent[] {
  const answered = new Set(results.map((result) => result.client_event_uuid));
  return queue.filter((event) => !answered.has(event.client_event_uuid));
}

export interface PushTally {
  processed: number;
  duplicates: number;
  conflicts: number;
}

/** Counts the answers of a push by what happened to each event. */
export function tallyResults(results: readonly WsSubmitResult[]): PushTally {
  const tally: PushTally = { processed: 0, duplicates: 0, conflicts: 0 };
  for (const result of results) {
    if (result.already_processed) {
      tally.duplicates += 1;
    } else if (result.status === 'conflict') {
      tally.conflicts += 1;
    } else {
      tally.processed += 1;
    }
  }
  return tally;
}

/** How many answers of a push are events a conflict policy closed (applied again or dropped) without a supervisor. */
export function countAutoResolved(results: readonly WsSubmitResult[]): number {
  return results.filter(
    (result) =>
      !result.already_processed &&
      result.auto_resolution !== undefined &&
      result.auto_resolution !== null,
  ).length;
}

/** The part of a snapshot a terminal needs offline (the GS1 rules, the tasks and its profile); the item and bin lists only if small. */
export function slimSnapshot(snapshot: WsSnapshot, maxBytes = SNAPSHOT_MAX_BYTES): WsSnapshot {
  if (JSON.stringify(snapshot).length <= maxBytes) {
    return snapshot;
  }
  return { ...snapshot, items: [], bins: [] };
}

export function isSnapshot(value: unknown): value is WsSnapshot {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const snapshot = value as Partial<WsSnapshot>;
  return (
    typeof snapshot.cursor === 'string' &&
    typeof snapshot.tasks === 'object' &&
    snapshot.tasks !== null
  );
}
