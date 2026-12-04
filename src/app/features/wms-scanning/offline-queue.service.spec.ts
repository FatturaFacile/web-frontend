import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  WmsScanningApiService,
  WsPushResult,
  WsQueuedEvent,
  WsSnapshot,
  WsSubmitResult,
} from '@core';
import { MemoryStorage } from '../../../testing/memory-storage';
import { OfflineQueueService } from './offline-queue.service';
import { QUEUE_KEY, REJECTED_KEY, SNAPSHOT_KEY } from './offline-queue.util';
import { WS_STORAGE } from './ws.storage';

const answer = (uuid: string, overrides: Partial<WsSubmitResult> = {}): WsSubmitResult => ({
  client_event_uuid: uuid,
  sequence_number: 0,
  status: 'processed',
  already_processed: false,
  result: null,
  conflict: null,
  ...overrides,
});

const pushed = (results: WsSubmitResult[]): { data: WsPushResult } => ({
  data: { processed: results.length, duplicates: 0, conflicts: 0, results },
});

const snapshot = {
  server_time: '2026-01-01T08:00:00Z',
  cursor: '2026-01-01T08:00:00Z',
  full: true,
  has_more: false,
  next_offset: null,
  items: [],
  bins: [],
  gs1_rules: {
    near_expiry_days: 30,
    group_separator_ascii: 29,
    internal_roles: {},
    application_identifiers: [],
  },
  tasks: {
    pick_lines: [
      {
        pick_line_id: 'p-2',
        pick_list_id: 'l-1',
        pick_list_number: 'PL-1',
        sequence: 2,
        quantity_to_pick: '1',
      },
      {
        pick_line_id: 'p-1',
        pick_list_id: 'l-1',
        pick_list_number: 'PL-1',
        sequence: 1,
        quantity_to_pick: '2',
      },
    ],
    count_sessions: [
      { id: 's-1', session_number: 'CNT-1', warehouse_id: 'w-1', is_blind: true, lines: [] },
    ],
  },
  device: null,
} as unknown as WsSnapshot;

describe('OfflineQueueService', () => {
  let storage: MemoryStorage;
  let api: { pushEvents: ReturnType<typeof vi.fn>; pullSnapshot: ReturnType<typeof vi.fn> };
  let counter: number;

  function create(): OfflineQueueService {
    return TestBed.inject(OfflineQueueService);
  }

  function queued(service: OfflineQueueService, count: number): WsQueuedEvent[] {
    const events: WsQueuedEvent[] = [];
    for (let index = 0; index < count; index += 1) {
      const event = service.createEvent({
        deviceUid: 'web-1',
        workflow: 'receiving',
        operation: 'commit',
        payload: { scan: `code-${index}` },
      });
      service.enqueue(event);
      events.push(event);
    }
    return events;
  }

  beforeEach(() => {
    counter = 0;
    vi.stubGlobal('crypto', { randomUUID: () => `uuid-${++counter}` });
    storage = new MemoryStorage();
    api = { pushEvents: vi.fn(), pullSnapshot: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        { provide: WS_STORAGE, useValue: storage },
        { provide: WmsScanningApiService, useValue: api },
      ],
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('creates events with a uuid, a growing sequence number and the UTC time of the scan', () => {
    const service = create();
    const first = service.createEvent(
      { deviceUid: 'web-1', workflow: 'picking', operation: 'commit', payload: { scan: 'a' } },
      new Date('2026-03-01T10:15:30.000Z'),
    );
    const second = service.createEvent({
      deviceUid: 'web-1',
      workflow: 'picking',
      operation: 'commit',
      payload: {},
    });

    expect(first.client_event_uuid).toBe('uuid-1');
    expect(first.scanned_at).toBe('2026-03-01T10:15:30.000Z');
    expect(second.sequence_number).toBe(first.sequence_number + 1);
    expect(second.client_event_uuid).not.toBe(first.client_event_uuid);
  });

  it('keeps the queue in the storage so it survives a reload', () => {
    const service = create();
    queued(service, 2);
    expect(service.pending()).toBe(2);
    expect(JSON.parse(storage.getItem(QUEUE_KEY) ?? '[]')).toHaveLength(2);

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        { provide: WS_STORAGE, useValue: storage },
        { provide: WmsScanningApiService, useValue: api },
      ],
    });

    expect(create().pending()).toBe(2);
  });

  it('says so when the storage refuses an event (it stays in memory)', () => {
    const service = create();
    storage.failWrites = true;

    expect(
      service.enqueue(
        service.createEvent({
          deviceUid: 'web-1',
          workflow: 'putaway',
          operation: 'commit',
          payload: {},
        }),
      ),
    ).toBe(false);
    expect(service.pending()).toBe(1);
  });

  it('sends the queue and removes every event the server answered: processed, duplicate or conflict', async () => {
    const service = create();
    const events = queued(service, 4);
    api.pushEvents.mockReturnValue(
      of(
        pushed([
          answer(events[0].client_event_uuid),
          answer(events[1].client_event_uuid, { already_processed: true }),
          answer(events[2].client_event_uuid, {
            status: 'conflict',
            conflict: { code: 'wrong_bin', message: 'x' },
          }),
        ]),
      ),
    );

    const summary = await service.flush();

    expect(api.pushEvents).toHaveBeenCalledTimes(1);
    expect(
      api.pushEvents.mock.calls[0][0].events.map((event: WsQueuedEvent) => event.sequence_number),
    ).toEqual(events.map((event) => event.sequence_number));
    expect(summary).toMatchObject({
      sent: 4,
      processed: 1,
      duplicates: 1,
      conflicts: 1,
      failed: false,
    });
    expect(service.queue().map((event) => event.client_event_uuid)).toEqual([
      events[3].client_event_uuid,
    ]);
    expect(service.conflicts()).toBe(1);
    expect(service.lastSync()).toEqual(summary);
  });

  it('keeps the events on a network error and marks the link as down', async () => {
    const service = create();
    queued(service, 2);
    api.pushEvents.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 0 })));

    const summary = await service.flush();

    expect(summary?.failed).toBe(true);
    expect(service.pending()).toBe(2);
    expect(service.online()).toBe(false);
    expect(service.syncing()).toBe(false);
  });

  it('sends a long queue in batches and stops at the first batch that fails', async () => {
    const service = create();
    const events = queued(service, 230);
    api.pushEvents
      .mockImplementationOnce((request: { events: WsQueuedEvent[] }) =>
        of(pushed(request.events.map((event) => answer(event.client_event_uuid)))),
      )
      .mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 503 })));

    const summary = await service.flush();

    expect(api.pushEvents.mock.calls.map((call) => call[0].events.length)).toEqual([100, 100]);
    expect(summary).toMatchObject({ sent: 100, failed: true });
    expect(service.pending()).toBe(events.length - 100);
  });

  it('sets aside a malformed event the server refuses so the rest of the queue goes through', async () => {
    const service = create();
    const events = queued(service, 3);
    const bad = events[1].client_event_uuid;
    api.pushEvents.mockImplementation((request: { events: WsQueuedEvent[] }) =>
      request.events.some((event) => event.client_event_uuid === bad)
        ? throwError(() => new HttpErrorResponse({ status: 422, error: { errors: {} } }))
        : of(pushed(request.events.map((event) => answer(event.client_event_uuid)))),
    );

    const summary = await service.flush();

    expect(summary).toMatchObject({ processed: 2, rejected: 1, failed: false });
    expect(service.queue()).toEqual([]);
    expect(service.rejected().map((event) => event.client_event_uuid)).toEqual([bad]);
    expect(JSON.parse(storage.getItem(REJECTED_KEY) ?? '[]')).toHaveLength(1);
    expect(service.conflicts()).toBe(1);

    service.discardRejected(bad);
    expect(service.rejected()).toEqual([]);
  });

  it('does nothing when the queue is empty', async () => {
    const service = create();

    expect(await service.flush()).toBeNull();
    expect(api.pushEvents).not.toHaveBeenCalled();
  });

  it('forgets the conflicts once the operator has seen them', async () => {
    const service = create();
    const [event] = queued(service, 1);
    api.pushEvents.mockReturnValue(
      of(pushed([answer(event.client_event_uuid, { status: 'conflict' })])),
    );
    await service.flush();
    expect(service.conflicts()).toBe(1);

    service.acknowledgeConflicts();

    expect(service.conflicts()).toBe(0);
  });

  it('downloads the snapshot, keeps it, and lists the pick lines in route order', async () => {
    const service = create();
    api.pullSnapshot.mockReturnValue(of({ data: snapshot }));

    const pulled = await service.pull('web-1', 'w-1');

    expect(api.pullSnapshot).toHaveBeenCalledWith({
      device_uid: 'web-1',
      warehouse_id: 'w-1',
      limit: 1,
    });
    expect(pulled).not.toBeNull();
    expect(storage.getItem(SNAPSHOT_KEY)).not.toBeNull();
    expect(service.pickLines().map((line) => line.pick_line_id)).toEqual(['p-1', 'p-2']);
    expect(service.countSessions()[0].is_blind).toBe(true);
    expect(service.gs1Rules()?.group_separator_ascii).toBe(29);

    service.completePickLine('p-1');
    expect(service.pickLines().map((line) => line.pick_line_id)).toEqual(['p-2']);
  });

  it('keeps the old snapshot when the download fails', async () => {
    const service = create();
    api.pullSnapshot.mockReturnValueOnce(of({ data: snapshot }));
    await service.pull('web-1', null);
    api.pullSnapshot.mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 0 })));

    expect(await service.pull('web-1', null)).toBeNull();
    expect(service.snapshot()).not.toBeNull();
    expect(service.online()).toBe(false);
  });

  it('follows the connection: back online it sends the queue', async () => {
    const service = create();
    service.online.set(false);
    const [event] = queued(service, 1);
    api.pushEvents.mockReturnValue(of(pushed([answer(event.client_event_uuid)])));
    const stop = service.startAutoSync(60_000);

    expect(api.pushEvents).not.toHaveBeenCalled();
    window.dispatchEvent(new Event('offline'));
    expect(service.online()).toBe(false);
    window.dispatchEvent(new Event('online'));
    await vi.waitFor(() => expect(service.pending()).toBe(0));

    expect(service.online()).toBe(true);
    stop();
  });
});
