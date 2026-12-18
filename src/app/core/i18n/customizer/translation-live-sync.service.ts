import { DestroyRef, inject, Service, signal } from '@angular/core';
import { RealtimeConnectionService } from '../../realtime/realtime-connection.service';
import { I18nService } from '../i18n.service';
import type { TranslationsUpdatedEvent } from './customizer.models';

/**
 * Live translations: subscribes to the `TranslationsUpdated` hub event of the tenant and, whenever an administrator
 * saves or resets a text (in this or in any other browser tab, WPF or mobile session), patches the dictionaries in
 * memory so the open pages re-render without a reload. When the hub cannot be reached, `connected` stays false and the
 * next page load revalidates the bundle by ETag as always.
 */
@Service()
export class TranslationLiveSyncService {
  private readonly hub = inject(RealtimeConnectionService);
  private readonly i18n = inject(I18nService);
  private unsubscribe: (() => void) | null = null;

  /** True while the hub connection delivers events. */
  readonly connected = this.hub.connected;
  /** The latest event received from the server; null until the first one. */
  readonly lastEvent = signal<TranslationsUpdatedEvent | null>(null);

  constructor() {
    inject(DestroyRef).onDestroy(() => this.stop());
  }

  async start(): Promise<void> {
    if (this.unsubscribe !== null) {
      return;
    }
    this.unsubscribe = this.hub.on<TranslationsUpdatedEvent>('TranslationsUpdated', (event) =>
      this.handle(event),
    );
    await this.hub.acquire();
  }

  /** An event of the hub: the dictionaries of the changed locales are patched in memory. */
  handle(event: TranslationsUpdatedEvent): void {
    this.lastEvent.set(event);
    void this.i18n.applyRemoteUpdate(event);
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
