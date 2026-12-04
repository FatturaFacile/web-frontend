import { computed, inject, Service, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { RetailApiService, RetailCatalogItem, RetailOfflineSale, RetailSyncResult } from '@core';
import { CartLine, offlineReceiptNumber } from './pos-math';
import { createPosStore, PosKeyValueStore } from './pos-local-store';

const QUEUE_KEY = 'offline-queue';
const SEQUENCE_KEY = 'offline-sequence';
const CATALOG_KEY = 'catalog';
const CART_KEY = 'active-cart';
const BATCH_SIZE = 100;
const AUTO_SYNC_MS = 30_000;

export interface SavedCart {
  lines: CartLine[];
  contactId: string | null;
  savedAt: string;
}

export interface SyncSummary {
  created: number;
  duplicate: number;
  conflict: number;
}

/**
 * Offline-first queue of the till. A sale made without a connection is kept (with the `client_uuid` the till gave it) and
 * sent in batches as soon as the connection is back; the server takes a sale only once, so sending it again after a
 * timeout is safe. The queue, the catalogue cache and the active cart live in IndexedDB, so a reload loses nothing.
 */
@Service()
export class OfflineSaleQueueService {
  private readonly api = inject(RetailApiService);
  private store: PosKeyValueStore = createPosStore();
  private timer: ReturnType<typeof setInterval> | null = null;
  private loaded: Promise<void> | null = null;

  readonly online = signal(typeof navigator === 'undefined' ? true : navigator.onLine);
  readonly queue = signal<RetailOfflineSale[]>([]);
  readonly syncing = signal(false);
  readonly lastSummary = signal<SyncSummary | null>(null);
  readonly lastError = signal<string | null>(null);

  readonly pendingCount = computed(() => this.queue().length);
  /** online (no pending), syncing, pending (queued sales) or offline: what the status badge shows. */
  readonly status = computed<'online' | 'syncing' | 'pending' | 'offline'>(() => {
    if (!this.online()) {
      return 'offline';
    }

    if (this.syncing()) {
      return 'syncing';
    }

    return this.queue().length > 0 ? 'pending' : 'online';
  });

  constructor() {
    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => this.setOnline(true));
      window.addEventListener('offline', () => this.setOnline(false));
    }
  }

  /** Replaces the storage (tests, or a different backing store). */
  useStore(store: PosKeyValueStore): void {
    this.store = store;
    this.loaded = null;
  }

  async init(): Promise<void> {
    this.loaded ??= this.store.get<RetailOfflineSale[]>(QUEUE_KEY).then((saved) => {
      this.queue.set(saved ?? []);
    });

    await this.loaded;
  }

  /** Starts the background sync: on every return of the connection and every 30 seconds while sales are waiting. */
  startAutoSync(terminalId: () => string | null): () => void {
    this.stopAutoSync();
    this.timer = setInterval(() => {
      if (this.online() && this.queue().length > 0) {
        void this.sync(terminalId());
      }
    }, AUTO_SYNC_MS);

    return () => this.stopAutoSync();
  }

  stopAutoSync(): void {
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  setOnline(online: boolean): void {
    this.online.set(online);
  }

  /** Number for the receipt of the next offline sale; it only grows, also across reloads. */
  async nextReceiptNumber(prefix: string | null): Promise<string> {
    const next = ((await this.store.get<number>(SEQUENCE_KEY)) ?? 0) + 1;
    await this.store.set(SEQUENCE_KEY, next);

    return offlineReceiptNumber(prefix, next);
  }

  async enqueue(sale: RetailOfflineSale): Promise<void> {
    await this.init();
    const next = [...this.queue().filter((queued) => queued.client_uuid !== sale.client_uuid), sale];

    this.queue.set(next);
    await this.store.set(QUEUE_KEY, next);
  }

  /**
   * Sends the queued sales, oldest first, in batches. A sale leaves the queue once the server answered for it (created,
   * duplicate or conflict: a conflict waits for a manager on the server). A network error keeps everything queued.
   */
  async sync(terminalId: string | null): Promise<SyncSummary> {
    await this.init();
    const summary: SyncSummary = { created: 0, duplicate: 0, conflict: 0 };

    if (this.syncing() || !this.online() || this.queue().length === 0) {
      return summary;
    }

    this.syncing.set(true);
    this.lastError.set(null);

    try {
      const ordered = [...this.queue()].sort((a, b) => a.offline_created_at.localeCompare(b.offline_created_at));

      for (let offset = 0; offset < ordered.length; offset += BATCH_SIZE) {
        const batch = ordered.slice(offset, offset + BATCH_SIZE);
        const response = await firstValueFrom(this.api.syncSales(batch, terminalId));

        await this.drop(response.data);
        summary.created += response.meta.created;
        summary.duplicate += response.meta.duplicate;
        summary.conflict += response.meta.conflict;
      }
    } catch (error) {
      this.lastError.set(error instanceof Error ? error.message : 'sync_failed');
    } finally {
      this.syncing.set(false);
      this.lastSummary.set(summary);
    }

    return summary;
  }

  async cacheCatalog(items: RetailCatalogItem[]): Promise<void> {
    await this.store.set(CATALOG_KEY, { items, cachedAt: new Date().toISOString() });
  }

  async cachedCatalog(): Promise<{ items: RetailCatalogItem[]; cachedAt: string } | undefined> {
    return this.store.get<{ items: RetailCatalogItem[]; cachedAt: string }>(CATALOG_KEY);
  }

  async saveCart(cart: SavedCart | null): Promise<void> {
    if (cart === null || cart.lines.length === 0) {
      await this.store.delete(CART_KEY);

      return;
    }

    await this.store.set(CART_KEY, cart);
  }

  async loadCart(): Promise<SavedCart | undefined> {
    return this.store.get<SavedCart>(CART_KEY);
  }

  private async drop(results: RetailSyncResult[]): Promise<void> {
    const answered = new Set(results.map((result) => result.client_uuid));
    const remaining = this.queue().filter((sale) => !answered.has(sale.client_uuid));

    this.queue.set(remaining);
    await this.store.set(QUEUE_KEY, remaining);
  }
}
