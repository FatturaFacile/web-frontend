import { DestroyRef, inject, Service, signal } from '@angular/core';
import { RealtimeConnectionService } from '@core/realtime/realtime-connection.service';
import type {
  OmnichannelDeliveryUpdatedEvent,
  OmnichannelMessageReceivedEvent,
} from '../models/omnichannel.models';

/**
 * Live updates of the omnichannel inbox. It subscribes to the `OmnichannelMessageReceived` and
 * `OmnichannelDeliveryUpdated` hub events of the tenant and publishes the latest inbound message and delivery receipt
 * as signals. Without a hub connection `connected` stays false and the screens keep their manual refresh.
 */
@Service()
export class OmnichannelRealtimeService {
  private readonly hub = inject(RealtimeConnectionService);
  private unsubscribers: (() => void)[] = [];

  /** True while the hub connection delivers events. */
  readonly connected = this.hub.connected;
  /** Latest inbound message; null until the first one. */
  readonly lastMessage = signal<OmnichannelMessageReceivedEvent | null>(null);
  /** Latest delivery receipt (sent, delivered, read, failed); null until the first one. */
  readonly lastDeliveryUpdate = signal<OmnichannelDeliveryUpdatedEvent | null>(null);
  /** Unread messages received since the page was opened, for the counter badges. */
  readonly unreadDelta = signal(0);

  constructor() {
    inject(DestroyRef).onDestroy(() => this.stop());
  }

  async start(): Promise<void> {
    if (this.unsubscribers.length > 0) {
      return;
    }
    this.unsubscribers = [
      this.hub.on<OmnichannelMessageReceivedEvent>('OmnichannelMessageReceived', (event) =>
        this.onMessage(event),
      ),
      this.hub.on<OmnichannelDeliveryUpdatedEvent>('OmnichannelDeliveryUpdated', (event) =>
        this.lastDeliveryUpdate.set(event),
      ),
    ];
    await this.hub.acquire();
  }

  stop(): void {
    if (this.unsubscribers.length === 0) {
      return;
    }
    for (const unsubscribe of this.unsubscribers) {
      unsubscribe();
    }
    this.unsubscribers = [];
    this.hub.release();
  }

  resetUnreadDelta(): void {
    this.unreadDelta.set(0);
  }

  private onMessage(event: OmnichannelMessageReceivedEvent): void {
    this.lastMessage.set(event);
    if (event.message.direction === 'inbound') {
      this.unreadDelta.update((value) => value + 1);
    }
  }
}
