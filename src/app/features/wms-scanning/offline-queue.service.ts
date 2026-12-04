import { HttpErrorResponse } from '@angular/common/http';
import { DOCUMENT } from '@angular/common';
import { computed, inject, Service, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import {
  WmsScanningApiService,
  WsGuidedWorkflow,
  WsOperation,
  WsQueuedEvent,
  WsSnapshot,
} from '@core';
import {
  countAutoResolved,
  isSnapshot,
  nextSequence,
  orderQueue,
  PUSH_BATCH_SIZE,
  QUEUE_KEY,
  readQueue,
  REJECTED_KEY,
  settleQueue,
  slimSnapshot,
  SNAPSHOT_KEY,
  SYNC_STATE_KEY,
  tallyResults,
  writeQueue,
} from './offline-queue.util';
import { readJson, WS_STORAGE, writeJson } from './ws.storage';
import { chunk, isNetworkFailure, sortPickLines } from './ws.util';

/** Result of the last attempt to send the queue. */
export interface WsSyncSummary {
  at: string;
  sent: number;
  processed: number;
  duplicates: number;
  conflicts: number;
  /** Events the server refused as invalid: they are kept apart for the operator. */
  rejected: number;
  /** Events the conflict policy of the device closed without a supervisor (counted in `processed` as well). */
  autoResolved?: number;
  /** The link failed before the whole queue was sent; the rest stays queued. */
  failed: boolean;
}

interface PersistedSyncState {
  conflicts: number;
  lastSync: WsSyncSummary | null;
}

function isSyncState(value: unknown): value is PersistedSyncState {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as Partial<PersistedSyncState>).conflicts === 'number'
  );
}

export interface NewQueuedEvent {
  deviceUid: string;
  workflow: WsGuidedWorkflow;
  operation: WsOperation;
  payload: Record<string, unknown>;
}

/**
 * The offline queue of a terminal. Every post of a guided flow carries a client uuid and a growing sequence number; when the
 * link is down (or the API does not answer) the event waits here, in the browser storage, and goes to `POST /wms/sync/push` as
 * soon as the connection is back. The server answers each event once (processed, duplicate or conflict), so resending after a
 * lost answer is safe; an event leaves the queue only when the server answered it.
 */
@Service()
export class OfflineQueueService {
  private readonly api = inject(WmsScanningApiService);
  private readonly storage = inject(WS_STORAGE);
  private readonly document = inject(DOCUMENT);
  private stopAuto: (() => void) | null = null;

  readonly online = signal(this.document.defaultView?.navigator.onLine !== false);
  readonly queue = signal<WsQueuedEvent[]>(orderQueue(readQueue(this.storage, QUEUE_KEY)));
  readonly rejected = signal<WsQueuedEvent[]>(readQueue(this.storage, REJECTED_KEY));
  readonly syncing = signal(false);
  readonly snapshot = signal<WsSnapshot | null>(
    readJson(
      this.storage,
      SNAPSHOT_KEY,
      null,
      (value): value is WsSnapshot | null => value === null || isSnapshot(value),
    ),
  );

  private readonly persisted = readJson<PersistedSyncState>(
    this.storage,
    SYNC_STATE_KEY,
    { conflicts: 0, lastSync: null },
    isSyncState,
  );
  /** Events that ended as a conflict or were refused, since the operator last looked. */
  readonly conflicts = signal(this.persisted.conflicts);
  readonly lastSync = signal<WsSyncSummary | null>(this.persisted.lastSync);

  readonly pending = computed(() => this.queue().length);
  readonly gs1Rules = computed(() => this.snapshot()?.gs1_rules ?? null);
  readonly pickLines = computed(() => sortPickLines(this.snapshot()?.tasks.pick_lines ?? []));
  readonly countSessions = computed(() => this.snapshot()?.tasks.count_sessions ?? []);
  readonly transferOrders = computed(() => this.snapshot()?.tasks.transfer_orders ?? []);
  /** The conflict policy the server applies to this terminal's refused events (null until a snapshot was pulled). */
  readonly conflictPolicy = computed(() => this.snapshot()?.sync?.conflict_policy ?? null);

  /** A new event with its uuid, the next sequence number and the UTC time of the scan. */
  createEvent(input: NewQueuedEvent, now: Date = new Date()): WsQueuedEvent {
    return {
      client_event_uuid: crypto.randomUUID(),
      device_uid: input.deviceUid,
      sequence_number: nextSequence(this.storage),
      scanned_at: now.toISOString(),
      workflow: input.workflow,
      operation: input.operation,
      payload: input.payload,
    };
  }

  /** Puts an event at the end of the queue. False when the browser storage refused it (the event is then only in memory). */
  enqueue(event: WsQueuedEvent): boolean {
    this.queue.update((queue) => orderQueue([...queue, event]));
    return this.persistQueue();
  }

  /** Sends the queue to the API in batches; `null` when there is nothing to send or a send is already running. */
  async flush(): Promise<WsSyncSummary | null> {
    if (this.syncing() || this.queue().length === 0) {
      return null;
    }
    this.syncing.set(true);
    const summary: WsSyncSummary = {
      at: new Date().toISOString(),
      sent: 0,
      processed: 0,
      duplicates: 0,
      conflicts: 0,
      rejected: 0,
      autoResolved: 0,
      failed: false,
    };

    try {
      for (const batch of chunk(orderQueue(this.queue()), PUSH_BATCH_SIZE)) {
        const delivered = await this.pushBatch(batch, summary);
        if (!delivered) {
          summary.failed = true;
          break;
        }
      }
    } finally {
      this.syncing.set(false);
    }

    if (!summary.failed) {
      this.online.set(true);
    }
    this.lastSync.set(summary);
    this.conflicts.update((count) => count + summary.conflicts + summary.rejected);
    this.persistSyncState();
    return summary;
  }

  /** Downloads the snapshot (GS1 rules, open pick lines and count sessions, the profile of the device) and keeps it for offline work. */
  async pull(deviceUid: string, warehouseId: string | null): Promise<WsSnapshot | null> {
    try {
      // The terminal needs the rules and the tasks; the item list is not read offline, so the smallest page is asked.
      const response = await firstValueFrom(
        this.api.pullSnapshot({ device_uid: deviceUid, warehouse_id: warehouseId, limit: 1 }),
      );
      const snapshot = slimSnapshot(response.data);
      this.snapshot.set(snapshot);
      writeJson(this.storage, SNAPSHOT_KEY, snapshot);
      this.online.set(true);
      return snapshot;
    } catch (error) {
      if (isNetworkFailure(error)) {
        this.online.set(false);
      }
      return null;
    }
  }

  /** Drops a task of the snapshot that was done (a pick line posted), so the list shrinks while the terminal works offline. */
  completePickLine(pickLineId: string): void {
    const current = this.snapshot();
    if (current === null) {
      return;
    }
    const next: WsSnapshot = {
      ...current,
      tasks: {
        ...current.tasks,
        pick_lines: current.tasks.pick_lines.filter((line) => line.pick_line_id !== pickLineId),
      },
    };
    this.snapshot.set(next);
    writeJson(this.storage, SNAPSHOT_KEY, next);
  }

  /** Drops a transfer order of the snapshot that was shipped or received here, so it is not offered again while offline. */
  completeTransferOrder(orderId: string): void {
    const current = this.snapshot();
    if (current === null) {
      return;
    }
    const next: WsSnapshot = {
      ...current,
      tasks: {
        ...current.tasks,
        transfer_orders: (current.tasks.transfer_orders ?? []).filter(
          (order) => order.id !== orderId,
        ),
      },
    };
    this.snapshot.set(next);
    writeJson(this.storage, SNAPSHOT_KEY, next);
  }

  /** The operator has seen the conflicts: the counter starts again. */
  acknowledgeConflicts(): void {
    this.conflicts.set(0);
    this.persistSyncState();
  }

  discardRejected(uuid?: string): void {
    this.rejected.update((events) =>
      uuid === undefined ? [] : events.filter((event) => event.client_event_uuid !== uuid),
    );
    writeQueue(this.storage, this.rejected(), REJECTED_KEY);
  }

  /**
   * Follows the connection and sends the queue when it comes back or on a timer. Returns the function that stops it. Called once
   * by the terminal; a second call replaces the first.
   */
  startAutoSync(intervalMs = 30_000): () => void {
    this.stopAuto?.();
    const view = this.document.defaultView;
    const goOnline = (): void => {
      this.online.set(true);
      void this.flush();
    };
    const goOffline = (): void => this.online.set(false);
    view?.addEventListener('online', goOnline);
    view?.addEventListener('offline', goOffline);
    const timer = setInterval(() => {
      // A failed request marks the link as down, but only a new attempt tells when the API answers again.
      if (this.queue().length > 0) {
        void this.flush();
      }
    }, intervalMs);
    if (this.online() && this.queue().length > 0) {
      void this.flush();
    }

    this.stopAuto = () => {
      view?.removeEventListener('online', goOnline);
      view?.removeEventListener('offline', goOffline);
      clearInterval(timer);
      this.stopAuto = null;
    };
    return () => this.stopAuto?.();
  }

  /** Sends one batch and settles the queue; false when the link failed and the rest must wait. */
  private async pushBatch(batch: WsQueuedEvent[], summary: WsSyncSummary): Promise<boolean> {
    try {
      const response = await firstValueFrom(this.api.pushEvents({ events: batch }));
      const results = response.data.results;
      const tally = tallyResults(results);
      summary.sent += batch.length;
      summary.processed += tally.processed;
      summary.duplicates += tally.duplicates;
      summary.conflicts += tally.conflicts;
      summary.autoResolved = (summary.autoResolved ?? 0) + countAutoResolved(results);
      this.queue.update((queue) => settleQueue(queue, results));
      this.persistQueue();
      return true;
    } catch (error) {
      if (error instanceof HttpErrorResponse && error.status === 422) {
        return this.pushApart(batch, summary);
      }
      if (isNetworkFailure(error)) {
        this.online.set(false);
      }
      return false;
    }
  }

  /**
   * The API refuses a whole batch when one event is malformed. The events go one by one, so a single bad event is kept apart
   * and never blocks the rest of the queue.
   */
  private async pushApart(batch: WsQueuedEvent[], summary: WsSyncSummary): Promise<boolean> {
    if (batch.length > 1) {
      for (const event of batch) {
        if (!(await this.pushApart([event], summary))) {
          return false;
        }
      }
      return true;
    }

    const [event] = batch;
    try {
      const response = await firstValueFrom(this.api.pushEvents({ events: [event] }));
      const tally = tallyResults(response.data.results);
      summary.sent += 1;
      summary.processed += tally.processed;
      summary.duplicates += tally.duplicates;
      summary.conflicts += tally.conflicts;
      summary.autoResolved =
        (summary.autoResolved ?? 0) + countAutoResolved(response.data.results);
      this.queue.update((queue) => settleQueue(queue, response.data.results));
      this.persistQueue();
      return true;
    } catch (error) {
      if (error instanceof HttpErrorResponse && error.status === 422) {
        summary.rejected += 1;
        this.queue.update((queue) =>
          queue.filter((queued) => queued.client_event_uuid !== event.client_event_uuid),
        );
        this.rejected.update((events) => [...events, event]);
        this.persistQueue();
        writeQueue(this.storage, this.rejected(), REJECTED_KEY);
        return true;
      }
      if (isNetworkFailure(error)) {
        this.online.set(false);
      }
      return false;
    }
  }

  private persistQueue(): boolean {
    return writeQueue(this.storage, this.queue(), QUEUE_KEY);
  }

  private persistSyncState(): void {
    writeJson(this.storage, SYNC_STATE_KEY, {
      conflicts: this.conflicts(),
      lastSync: this.lastSync(),
    } satisfies PersistedSyncState);
  }
}
