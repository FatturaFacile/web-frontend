import { DestroyRef, inject, Service, signal } from '@angular/core';
import type { SalesBoardUpdatedEvent } from '../models/sales-pipeline.model';
import { toSalesBoardUpdatedEvent, type SalesPipelineChangedPayload } from './realtime-events';
import { RealtimeConnectionService } from './realtime-connection.service';

/**
 * Live sync of the sales board across users and devices. It subscribes to the `SalesPipelineChanged` hub event of the
 * tenant and publishes every board change through `changes`. When the hub cannot be reached, `connected` stays false
 * and the board falls back to periodic refresh.
 */
@Service()
export class SalesPipelineRealtimeService {
  private readonly hub = inject(RealtimeConnectionService);
  private unsubscribe: (() => void) | null = null;

  /** True while the hub connection delivers events. */
  readonly connected = this.hub.connected;
  /** Latest board change received; null until the first one. */
  readonly changes = signal<SalesBoardUpdatedEvent | null>(null);

  constructor() {
    inject(DestroyRef).onDestroy(() => this.stop());
  }

  async start(): Promise<void> {
    if (this.unsubscribe !== null) {
      return;
    }
    this.unsubscribe = this.hub.on<SalesPipelineChangedPayload>('SalesPipelineChanged', (payload) =>
      this.changes.set(toSalesBoardUpdatedEvent(payload)),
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
