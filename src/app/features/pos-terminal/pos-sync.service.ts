import { HttpErrorResponse } from '@angular/common/http';
import { computed, inject, Service, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { PosOfflineDbService } from './pos-offline-db.service';
import { PosTerminalApiService } from './pos-terminal-api.service';
import {
  PosCashMovementInput,
  PosCashMovementSyncResult,
  PosConnectionState,
  PosOrderInput,
  PosOrderSyncResult,
  PosQueueItem,
  PosSyncIssue,
  PosSyncRequest,
} from './pos-terminal.models';

const BACKOFF_BASE_MS = 2_000;
const BACKOFF_MAX_MS = 5 * 60_000;
const HEARTBEAT_MS = 15_000;

/**
 * Delay before the next attempt after `failures` failed attempts: exponential (2 s, 4 s, 8 s ... capped at 5 min) with
 * a jitter between 50% and 100% of the delay, so many terminals back online together do not hit the API in lockstep.
 */
export function backoffDelayMs(
  failures: number,
  random: () => number = Math.random,
  baseMs = BACKOFF_BASE_MS,
  maxMs = BACKOFF_MAX_MS,
): number {
  const exponential = Math.min(maxMs, baseMs * 2 ** Math.max(0, failures - 1));
  return Math.round(exponential * (0.5 + random() * 0.5));
}

function describeError(error: unknown): string {
  if (error instanceof HttpErrorResponse) {
    const body = error.error as { message?: unknown } | null;
    return typeof body?.message === 'string' && body.message !== ''
      ? body.message
      : error.status === 0
        ? 'network'
        : `HTTP ${error.status}`;
  }
  return error instanceof Error ? error.message : 'error';
}

/**
 * Connectivity monitor and outbound queue of the POS: it watches `navigator.onLine` and a periodic backend heartbeat,
 * flushes the persisted queue (orders and cash movements) through `POST /orders/sync` as soon as the network is back,
 * and applies the result of every `client_offline_uuid`: `synced` / `already_synced` leave the queue, `conflict` leaves
 * it but stays visible as an issue, `failed` is retried with exponential backoff. Nothing is held only in memory, so a
 * reload while offline loses nothing.
 */
@Service()
export class PosSyncService {
  private readonly db = inject(PosOfflineDbService);
  private readonly api = inject(PosTerminalApiService);

  readonly online = signal(typeof navigator === 'undefined' ? true : navigator.onLine);
  readonly syncing = signal(false);
  readonly pendingCount = signal(0);
  readonly issues = signal<PosSyncIssue[]>([]);
  readonly lastSyncedAt = signal<string | null>(null);

  readonly connection = computed<PosConnectionState>(() =>
    this.syncing() ? 'syncing' : this.online() ? 'online' : 'offline',
  );

  private flushing: Promise<void> | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private started = false;

  private readonly handleOnline = (): void => {
    void this.checkNow();
  };

  private readonly handleOffline = (): void => {
    this.online.set(false);
  };

  // --- Lifecycle ---

  /** Restores the persisted queue and starts the listeners and the heartbeat (idempotent). */
  async start(): Promise<void> {
    if (this.started) {
      return;
    }
    this.started = true;
    await this.restore();

    if (typeof window !== 'undefined') {
      window.addEventListener('online', this.handleOnline);
      window.addEventListener('offline', this.handleOffline);
    }
    this.heartbeatTimer = setInterval(() => void this.heartbeat(), HEARTBEAT_MS);
    void this.heartbeat();
  }

  stop(): void {
    if (typeof window !== 'undefined') {
      window.removeEventListener('online', this.handleOnline);
      window.removeEventListener('offline', this.handleOffline);
    }
    if (this.heartbeatTimer !== null) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    this.clearTimer();
    this.started = false;
  }

  /** Reloads the counters and the issues from IndexedDB. */
  async restore(): Promise<void> {
    this.pendingCount.set(await this.db.countQueue());
    this.issues.set(await this.db.listIssues());
  }

  // --- Queue ---

  async enqueueOrder(order: PosOrderInput): Promise<void> {
    await this.enqueue({
      id: order.client_offline_uuid,
      kind: 'order',
      pos_session_id: order.pos_session_id,
      payload: order,
    });
  }

  async enqueueCashMovement(sessionId: string, movement: PosCashMovementInput): Promise<void> {
    await this.enqueue({
      id: movement.client_offline_uuid,
      kind: 'cash_movement',
      pos_session_id: sessionId,
      payload: { ...movement, pos_session_id: sessionId },
    });
  }

  private async enqueue(
    entry: Pick<PosQueueItem, 'id' | 'kind' | 'pos_session_id' | 'payload'>,
  ): Promise<void> {
    await this.db.putQueueItem({
      ...entry,
      created_at: new Date().toISOString(),
      attempts: 0,
      next_attempt_at: 0,
      last_error: null,
    });
    this.pendingCount.set(await this.db.countQueue());
    if (this.online()) {
      void this.flush();
    }
  }

  // --- Connectivity ---

  /** One heartbeat: marks the terminal online or offline and flushes the queue when it is reachable. */
  async heartbeat(autoFlush = true): Promise<boolean> {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      this.online.set(false);
      return false;
    }

    const wasOffline = !this.online();
    try {
      await firstValueFrom(this.api.ping());
      this.online.set(true);
    } catch (error) {
      // An HTTP answer (even a refusal) proves the network works; only a transport failure means offline.
      const reachable = error instanceof HttpErrorResponse && error.status !== 0;
      this.online.set(reachable);
      if (!reachable) {
        return false;
      }
    }

    if (autoFlush && (wasOffline || this.pendingCount() > 0)) {
      void this.flush(wasOffline);
    }
    return true;
  }

  /** The "sync now" action: checks connectivity and flushes everything, ignoring the backoff timers. */
  async checkNow(): Promise<void> {
    if (await this.heartbeat(false)) {
      await this.flush(true);
    }
  }

  // --- Flush ---

  /** Sends the due queue items; `force` ignores the backoff of the items. Concurrent calls share one run. */
  flush(force = false): Promise<void> {
    if (this.flushing && force) {
      return this.flushing.then(() => this.flush(true));
    }
    this.flushing ??= this.run(force).finally(() => {
      this.flushing = null;
    });
    return this.flushing;
  }

  private async run(force: boolean): Promise<void> {
    this.clearTimer();
    const items = await this.db.listQueue();
    const now = Date.now();
    const due = items.filter((item) => force || item.next_attempt_at <= now);

    if (due.length === 0) {
      this.pendingCount.set(items.length);
      this.scheduleNext(items);
      return;
    }

    this.syncing.set(true);
    try {
      const request: PosSyncRequest = {
        orders: due
          .filter((item) => item.kind === 'order')
          .map((item) => item.payload as PosOrderInput),
        cash_movements: due
          .filter((item) => item.kind === 'cash_movement')
          .map((item) => item.payload as PosSyncRequest['cash_movements'][number]),
      };

      try {
        const response = await firstValueFrom(this.api.syncOrders(request));
        this.online.set(true);
        await this.applyResults(due, response.results ?? [], response.cash_movement_results ?? []);
        this.lastSyncedAt.set(new Date().toISOString());
      } catch (error) {
        if (error instanceof HttpErrorResponse && error.status === 0) {
          this.online.set(false);
        }
        await Promise.all(due.map((item) => this.retryLater(item, describeError(error))));
      }
    } finally {
      this.syncing.set(false);
      await this.restore();
      this.scheduleNext(await this.db.listQueue());
    }
  }

  private async applyResults(
    due: readonly PosQueueItem[],
    orderResults: readonly PosOrderSyncResult[],
    movementResults: readonly PosCashMovementSyncResult[],
  ): Promise<void> {
    const orders = new Map(orderResults.map((result) => [result.client_offline_uuid, result]));
    const movements = new Map(
      movementResults.map((result) => [result.client_offline_uuid, result]),
    );

    for (const item of due) {
      const result = item.kind === 'order' ? orders.get(item.id) : movements.get(item.id);

      if (!result) {
        await this.retryLater(item, 'missing_result');
        continue;
      }

      switch (result.status) {
        case 'synced':
        case 'already_synced':
          await this.db.deleteQueueItem(item.id);
          await this.db.deleteIssue(`failed:${item.id}`);
          if (item.kind === 'order') {
            await this.db.updateLocalOrder(item.id, {
              status: 'synced',
              order_number: (result as PosOrderSyncResult).order_number ?? null,
            });
          } else {
            await this.db.markCashMovementSynced(item.id);
          }
          break;
        case 'conflict': {
          const conflicts =
            item.kind === 'order' ? ((result as PosOrderSyncResult).conflicts ?? []) : [];
          await this.db.deleteQueueItem(item.id);
          await this.db.deleteIssue(`failed:${item.id}`);
          await this.db.putIssue({
            id: `conflict:${item.id}`,
            kind: 'conflict',
            item_kind: item.kind,
            reference: item.id,
            code: conflicts[0]?.code ?? null,
            message:
              conflicts
                .map((conflict) => conflict.message)
                .filter(Boolean)
                .join(' | ') ||
              ((result as PosOrderSyncResult).message ?? null),
            at: new Date().toISOString(),
          });
          if (item.kind === 'order') {
            await this.db.updateLocalOrder(item.id, { status: 'conflict' });
          } else {
            await this.db.markCashMovementSynced(item.id);
          }
          break;
        }
        default:
          await this.retryLater(item, (result as PosOrderSyncResult).message ?? 'failed');
      }
    }
  }

  /** Keeps the item in the queue with the next attempt moved by the backoff, and records the error. */
  private async retryLater(item: PosQueueItem, message: string): Promise<void> {
    const attempts = item.attempts + 1;
    await this.db.putQueueItem({
      ...item,
      attempts,
      next_attempt_at: Date.now() + backoffDelayMs(attempts),
      last_error: message,
    });
    await this.db.putIssue({
      id: `failed:${item.id}`,
      kind: 'failed',
      item_kind: item.kind,
      reference: item.id,
      code: null,
      message,
      at: new Date().toISOString(),
    });
  }

  // --- Issues ---

  async dismissIssue(id: string): Promise<void> {
    await this.db.deleteIssue(id);
    this.issues.set(await this.db.listIssues());
  }

  // --- Timers ---

  private scheduleNext(items: readonly PosQueueItem[]): void {
    this.clearTimer();
    if (items.length === 0 || !this.started) {
      return;
    }
    const next = Math.min(...items.map((item) => item.next_attempt_at));
    this.timer = setTimeout(() => void this.flush(), Math.max(1_000, next - Date.now()));
  }

  private clearTimer(): void {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }
}
