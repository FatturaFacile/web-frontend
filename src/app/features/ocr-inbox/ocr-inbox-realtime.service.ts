import { DestroyRef, inject, Injectable, signal } from '@angular/core';
import { RealtimeConnectionService } from '../../core/realtime/realtime-connection.service';
import { DocumentCategory, ExtractionStatus, ReadyEvent } from './ocr-inbox.models';

/** `OcrInboxChanged` hub payload (camelCase, group `tenant:{tenantId}`). */
export interface OcrInboxChangedPayload {
  readonly jobId: string;
  readonly status: ExtractionStatus;
  readonly documentCategory: DocumentCategory;
  readonly confidence: number;
}

/** Maps the hub payload to the internal model the page uses. */
export function toReadyEvent(payload: OcrInboxChangedPayload): ReadyEvent {
  return {
    job_id: payload.jobId,
    status: payload.status,
    document_category: payload.documentCategory,
    confidence: payload.confidence,
  };
}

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
    this.unsubscribe = this.hub.on<OcrInboxChangedPayload>('OcrInboxChanged', (payload) =>
      this.event.set(toReadyEvent(payload)),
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
