import { DestroyRef, inject, Injectable, signal } from '@angular/core';
import { RealtimeConnectionService } from '../../core/realtime/realtime-connection.service';
import { ReadyEvent } from './ocr-inbox.models';

/**
 * Real-time notice that a document of the tenant is ready for review (or failed), received as the `OcrInboxChanged`
 * hub event. When the hub cannot be reached, `connected` stays false and the page falls back to polling.
 */
@Injectable()
export class OcrInboxRealtimeService {
  private readonly hub = inject(RealtimeConnectionService);
  private unsubscribe: (() => void) | null = null;

  /** True while the hub connection delivers events. */
  readonly connected = this.hub.connected;
  /** Latest event received; null until the first one. */
  readonly event = signal<ReadyEvent | null>(null);

  constructor() {
    inject(DestroyRef).onDestroy(() => this.stop());
  }

  async start(): Promise<void> {
    if (this.unsubscribe !== null) {
      return;
    }
    this.unsubscribe = this.hub.on<ReadyEvent>('OcrInboxChanged', (event) => this.event.set(event));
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
