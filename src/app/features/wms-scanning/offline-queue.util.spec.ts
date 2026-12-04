import { describe, expect, it } from 'vitest';
import { WsQueuedEvent, WsSnapshot, WsSubmitResult } from '@core';
import { MemoryStorage } from '../../../testing/memory-storage';
import {
  isQueuedEvent,
  nextSequence,
  orderQueue,
  QUEUE_KEY,
  readQueue,
  SEQUENCE_KEY,
  settleQueue,
  slimSnapshot,
  tallyResults,
  writeQueue,
} from './offline-queue.util';

const event = (sequence: number, overrides: Partial<WsQueuedEvent> = {}): WsQueuedEvent => ({
  client_event_uuid: `uuid-${sequence}`,
  device_uid: 'web-1',
  sequence_number: sequence,
  scanned_at: `2026-01-01T10:00:0${sequence}.000Z`,
  workflow: 'receiving',
  operation: 'commit',
  payload: { scan: '4006381333931' },
  ...overrides,
});

const result = (uuid: string, overrides: Partial<WsSubmitResult> = {}): WsSubmitResult => ({
  client_event_uuid: uuid,
  sequence_number: 1,
  status: 'processed',
  already_processed: false,
  result: null,
  conflict: null,
  ...overrides,
});

describe('offline queue helpers', () => {
  it('numbers the events with a sequence that only grows, also across reloads', () => {
    const storage = new MemoryStorage();

    expect([nextSequence(storage), nextSequence(storage), nextSequence(storage)]).toEqual([
      1, 2, 3,
    ]);
    expect(storage.getItem(SEQUENCE_KEY)).toBe('3');
    expect(nextSequence(storage)).toBe(4);
  });

  it('starts again from 1 when the stored counter is damaged', () => {
    const storage = new MemoryStorage();
    storage.setItem(SEQUENCE_KEY, '"oops"');

    expect(nextSequence(storage)).toBe(1);
  });

  it('writes and reads the queue, and drops what is not an event', () => {
    const storage = new MemoryStorage();

    expect(writeQueue(storage, [event(1), event(2)])).toBe(true);
    expect(readQueue(storage).map((queued) => queued.sequence_number)).toEqual([1, 2]);

    storage.setItem(QUEUE_KEY, JSON.stringify([event(1), { nonsense: true }]));
    expect(readQueue(storage)).toEqual([]);

    storage.setItem(QUEUE_KEY, '{not json');
    expect(readQueue(storage)).toEqual([]);
  });

  it('reports a storage that refuses the write', () => {
    const storage = new MemoryStorage();
    storage.failWrites = true;

    expect(writeQueue(storage, [event(1)])).toBe(false);
    expect(writeQueue(null, [event(1)])).toBe(false);
  });

  it('accepts only the guided workflows and the two operations', () => {
    expect(isQueuedEvent(event(1))).toBe(true);
    expect(isQueuedEvent({ ...event(1), workflow: 'lookup' })).toBe(false);
    expect(isQueuedEvent({ ...event(1), operation: 'delete' })).toBe(false);
    expect(isQueuedEvent(null)).toBe(false);
  });

  it('orders the queue by sequence number, then by the time of the scan', () => {
    const ordered = orderQueue([
      event(3),
      event(1),
      event(2, { scanned_at: '2026-01-01T09:00:00.000Z' }),
    ]);

    expect(ordered.map((queued) => queued.sequence_number)).toEqual([1, 2, 3]);
  });

  it('removes the events the server answered whatever the answer and keeps the others', () => {
    const queue = [event(1), event(2), event(3), event(4)];
    const answers = [
      result('uuid-1'),
      result('uuid-2', { already_processed: true }),
      result('uuid-3', { status: 'conflict' }),
    ];

    expect(settleQueue(queue, answers).map((queued) => queued.client_event_uuid)).toEqual([
      'uuid-4',
    ]);
  });

  it('counts the processed, duplicate and conflicting answers', () => {
    expect(
      tallyResults([
        result('a'),
        result('b'),
        result('c', { already_processed: true }),
        result('d', { status: 'conflict' }),
        result('e', { status: 'conflict', already_processed: true }),
      ]),
    ).toEqual({ processed: 2, duplicates: 2, conflicts: 1 });
  });

  it('keeps a small snapshot as it is and drops the item and bin lists of a large one', () => {
    const snapshot = {
      server_time: '2026-01-01T00:00:00Z',
      cursor: '2026-01-01T00:00:00Z',
      full: true,
      has_more: false,
      next_offset: null,
      items: [{ id: 'i-1' }],
      bins: [{ id: 'b-1' }],
      gs1_rules: {
        near_expiry_days: 30,
        group_separator_ascii: 29,
        internal_roles: {},
        application_identifiers: [],
      },
      tasks: { pick_lines: [], count_sessions: [] },
      device: null,
    } as unknown as WsSnapshot;

    expect(slimSnapshot(snapshot)).toBe(snapshot);

    const slim = slimSnapshot(snapshot, 10);
    expect(slim.items).toEqual([]);
    expect(slim.bins).toEqual([]);
    expect(slim.gs1_rules).toBe(snapshot.gs1_rules);
  });
});
