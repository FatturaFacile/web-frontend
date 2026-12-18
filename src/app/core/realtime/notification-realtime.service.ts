import { DestroyRef, inject, Service, signal } from '@angular/core';
import type { NotificationsChangedEvent } from '../models/platform.model';
import { toNotificationsChangedEvent, type NotificationsChangedPayload } from './realtime-events';
import { RealtimeConnectionService } from './realtime-connection.service';

/**
 * Live unread counter of the notification centre. Subscribes to the `NotificationsChanged` hub event of the user and
 * publishes every change of the user's notifications through `changes`. When the hub cannot be reached, `connected`
 * stays false and callers keep polling.
 */
@Service()
export class NotificationRealtimeService {
  private readonly hub = inject(RealtimeConnectionService);
  private unsubscribe: (() => void) | null = null;

  /** True while the hub connection delivers events. */
  readonly connected = this.hub.connected;
  /** Latest event received from the server; null until the first one. */
  readonly changes = signal<NotificationsChangedEvent | null>(null);

  constructor() {
    inject(DestroyRef).onDestroy(() => this.stop());
  }

  async start(): Promise<void> {
    if (this.unsubscribe !== null) {
      return;
    }
    this.unsubscribe = this.hub.on<NotificationsChangedPayload>('NotificationsChanged', (payload) =>
      this.changes.set(toNotificationsChangedEvent(payload)),
    );
    await this.hub.acquire();
  }

  stop(): void {
    if (this.unsubscribe === null) {
      return;
    }
    this.unsubscribe();
    this.unsubscribe = null;
    this.hub.release();
  }
}
