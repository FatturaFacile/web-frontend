import {
  computed,
  effect,
  inject,
  InjectionToken,
  Service,
  signal,
  untracked,
} from '@angular/core';
import { environment } from '@env';
import { AuthStore } from '../auth/auth.store';
import { getXsrfCookie } from '../auth/csrf.utils';

/** Names of the events the server pushes through the hub. */
export type RealtimeEventName =
  | 'NotificationsChanged'
  | 'TranslationsUpdated'
  | 'SalesPipelineChanged'
  | 'OcrInboxChanged'
  | 'OmnichannelMessageReceived'
  | 'OmnichannelDeliveryUpdated';

/** Lifecycle of the shared hub connection. */
export type RealtimeState = 'disconnected' | 'connecting' | 'connected' | 'reconnecting';

/** The part of SignalR's `HubConnection` this application uses; a double in the tests. */
export interface RealtimeHub {
  on(event: string, handler: (payload: never) => void): void;
  start(): Promise<void>;
  stop(): Promise<void>;
  onreconnecting(callback: (error?: Error) => void): void;
  onreconnected(callback: (connectionId?: string) => void): void;
  onclose(callback: (error?: Error) => void): void;
}

/** Everything needed to open the hub. */
export interface RealtimeHubOptions {
  /** Absolute or same-origin URL of the hub endpoint. */
  readonly url: string;
  /** Headers sent with the negotiate request (the CSRF token and the tenant of the session). */
  readonly headers: Readonly<Record<string, string>>;
}

/** Builds the (not yet started) hub connection. Replaced by a double in the tests. */
export type RealtimeHubFactory = (options: RealtimeHubOptions) => Promise<RealtimeHub>;

/** Reconnect forever with a capped exponential back-off: 0, 1, 2, 4, 8, 16 and then every 30 seconds. */
export function realtimeRetryDelay(previousRetryCount: number): number {
  return previousRetryCount === 0 ? 0 : Math.min(30_000, 1000 * 2 ** (previousRetryCount - 1));
}

/** Lazily loads `@microsoft/signalr` and builds a cookie-authenticated, auto-reconnecting connection. */
export const defaultRealtimeHubFactory: RealtimeHubFactory = async ({ url, headers }) => {
  const { HubConnectionBuilder, LogLevel } = await import('@microsoft/signalr');
  return new HubConnectionBuilder()
    .withUrl(url, { withCredentials: true, headers: { ...headers } })
    .withAutomaticReconnect({
      nextRetryDelayInMilliseconds: (context) => realtimeRetryDelay(context.previousRetryCount),
    })
    .configureLogging(LogLevel.Warning)
    .build() as unknown as RealtimeHub;
};

export const REALTIME_HUB_FACTORY = new InjectionToken<RealtimeHubFactory>('REALTIME_HUB_FACTORY', {
  providedIn: 'root',
  factory: () => defaultRealtimeHubFactory,
});

/**
 * URL of the SignalR hub: `${apiBaseUrl}/realtime?tenant_id=<id>` (same-origin path, or absolute when the API base URL
 * is). The tenant travels in the query string because the WebSocket upgrade cannot carry the `X-Tenant-Id` header; the
 * server aborts connections without a resolved tenant.
 */
export function realtimeHubUrl(tenantId: string): string {
  return `${environment.apiBaseUrl.replace(/\/+$/, '')}/realtime?tenant_id=${encodeURIComponent(tenantId)}`;
}

function negotiateHeaders(): Record<string, string> {
  const headers: Record<string, string> = {};
  const xsrf = getXsrfCookie();
  if (xsrf) {
    headers['X-XSRF-TOKEN'] = xsrf;
  }
  return headers;
}

/**
 * Owns the single SignalR connection of the application. The session cookie authenticates it, the server puts the
 * connection into the user and tenant groups, and every feature service only subscribes to the events it needs with
 * {@link on}. The connection is opened by the first {@link acquire} and closed when the last lease is released. When
 * it cannot be opened (or while it is reconnecting) `connected` is false and the callers keep their polling fallback.
 */
@Service()
export class RealtimeConnectionService {
  private readonly createHub = inject(REALTIME_HUB_FACTORY);
  private readonly auth = inject(AuthStore);
  private readonly handlers = new Map<string, Set<(payload: never) => void>>();

  private hub: RealtimeHub | null = null;
  private registered = new Set<string>();
  private opening: Promise<void> | null = null;
  private leases = 0;
  private lastTenantId: string | null = null;

  /** Current state of the connection. */
  readonly state = signal<RealtimeState>('disconnected');
  /** True while events are being delivered. */
  readonly connected = computed(() => this.state() === 'connected');

  constructor() {
    // The hub belongs to one tenant: rebuild the connection when the active tenant changes.
    effect(() => {
      const tenantId = this.auth.activeTenantId();
      untracked(() => this.onTenantChanged(tenantId));
    });
  }

  /** Subscribes to a hub event, also before the connection exists. Returns the function that unsubscribes. */
  on<T>(event: RealtimeEventName, handler: (payload: T) => void): () => void {
    const callback = handler as (payload: never) => void;
    let set = this.handlers.get(event);
    if (!set) {
      set = new Set();
      this.handlers.set(event, set);
    }
    set.add(callback);
    this.register(event);
    return () => {
      set.delete(callback);
    };
  }

  /** Takes a lease on the connection and opens it when needed. Never rejects: a failure leaves `connected` false. */
  acquire(): Promise<void> {
    this.leases++;
    if (this.hub !== null) {
      return Promise.resolve();
    }
    return this.ensureOpen();
  }

  /** Gives a lease back; the connection is closed when nobody needs it any more. */
  release(): void {
    if (this.leases === 0) {
      return;
    }
    this.leases--;
    if (this.leases === 0) {
      void this.close();
    }
  }

  private ensureOpen(): Promise<void> {
    this.opening ??= this.open().finally(() => {
      this.opening = null;
    });
    return this.opening;
  }

  private onTenantChanged(tenantId: string): void {
    const previous = this.lastTenantId;
    this.lastTenantId = tenantId;
    if (previous === null || previous === tenantId) {
      return;
    }
    if (this.hub === null && this.opening === null) {
      // Not connected (never opened, or the last attempt failed): retry for the new tenant when somebody listens.
      if (this.leases > 0) {
        void this.ensureOpen();
      }
      return;
    }
    const wasOpening = this.opening !== null;
    // An opening hub notices the change itself (see open); an established one is closed and rebuilt.
    void this.close().then(() => {
      if (!wasOpening && this.leases > 0) {
        void this.ensureOpen();
      }
    });
  }

  private async open(): Promise<void> {
    const tenantId = this.auth.activeTenantId();
    if (!tenantId) {
      this.state.set('disconnected');
      return;
    }
    this.state.set('connecting');
    let hub: RealtimeHub | null = null;
    try {
      hub = await this.createHub({ url: realtimeHubUrl(tenantId), headers: negotiateHeaders() });
      if (this.leases === 0) {
        // Released while the hub was being built: nothing was started, so there is nothing to stop.
        this.state.set('disconnected');
        return;
      }
      if (tenantId !== this.auth.activeTenantId()) {
        // The tenant changed while the hub was being built: it was built for the wrong one.
        await this.open();
        return;
      }
      hub.onreconnecting(() => this.state.set('reconnecting'));
      hub.onreconnected(() => this.state.set('connected'));
      hub.onclose(() => {
        if (this.hub === hub) {
          this.hub = null;
          this.registered = new Set();
          this.state.set('disconnected');
        }
      });
      this.hub = hub;
      this.registered = new Set();
      for (const event of this.handlers.keys()) {
        this.register(event);
      }
      await hub.start();
    } catch {
      // Realtime is an enhancement: any failure leaves the polling fallback of the callers in charge.
      if (this.hub === hub) {
        this.hub = null;
      }
      this.state.set('disconnected');
      return;
    }
    if (this.hub !== hub) {
      // Released or switched to another tenant while opening: close() already stopped it. Leased: open a fresh one.
      if (this.leases > 0) {
        await this.open();
      }
      return;
    }
    this.state.set('connected');
  }

  private async close(): Promise<void> {
    const hub = this.hub;
    this.hub = null;
    this.registered = new Set();
    this.state.set('disconnected');
    try {
      await hub?.stop();
    } catch {
      // Already closed.
    }
  }

  private register(event: string): void {
    if (this.hub === null || this.registered.has(event)) {
      return;
    }
    this.registered.add(event);
    this.hub.on(event, (payload) => {
      for (const handler of [...(this.handlers.get(event) ?? [])]) {
        handler(payload);
      }
    });
  }
}
