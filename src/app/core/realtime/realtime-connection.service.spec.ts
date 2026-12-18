import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { environment } from '@env';
import { AuthStore } from '../auth/auth.store';
import { TEST_API_BASE_URL } from '../../../testing/api';
import {
  defaultRealtimeHubFactory,
  REALTIME_HUB_FACTORY,
  RealtimeConnectionService,
  type RealtimeHub,
  type RealtimeHubOptions,
  realtimeHubUrl,
  realtimeRetryDelay,
} from './realtime-connection.service';

const signalr = vi.hoisted(() => {
  const state = {
    url: '',
    options: undefined as
      { withCredentials?: boolean; headers?: Record<string, string> } | undefined,
    retry: undefined as
      | { nextRetryDelayInMilliseconds(context: { previousRetryCount: number }): number | null }
      | undefined,
    logLevel: undefined as unknown,
    connection: { marker: 'hub' },
  };
  class HubConnectionBuilder {
    withUrl(url: string, options: typeof state.options): this {
      state.url = url;
      state.options = options;
      return this;
    }
    withAutomaticReconnect(retry: typeof state.retry): this {
      state.retry = retry;
      return this;
    }
    configureLogging(level: unknown): this {
      state.logLevel = level;
      return this;
    }
    build(): unknown {
      return state.connection;
    }
  }
  return { state, HubConnectionBuilder, LogLevel: { Warning: 3 } };
});

vi.mock('@microsoft/signalr', () => ({
  HubConnectionBuilder: signalr.HubConnectionBuilder,
  LogLevel: signalr.LogLevel,
}));

interface FakeHub extends RealtimeHub {
  emit(event: string, payload: unknown): void;
  reconnecting(): void;
  reconnected(): void;
  close(): void;
  start: Mock<RealtimeHub['start']>;
  stop: Mock<RealtimeHub['stop']>;
  on: Mock<RealtimeHub['on']>;
}

function createFakeHub(): FakeHub {
  const listeners = new Map<string, (payload: never) => void>();
  let onReconnecting: () => void = () => undefined;
  let onReconnected: () => void = () => undefined;
  let onClose: () => void = () => undefined;
  return {
    on: vi.fn((event: string, handler: (payload: never) => void) => {
      listeners.set(event, handler);
    }),
    start: vi.fn(async () => undefined),
    stop: vi.fn(async () => undefined),
    onreconnecting: (callback) => {
      onReconnecting = callback;
    },
    onreconnected: (callback) => {
      onReconnected = callback;
    },
    onclose: (callback) => {
      onClose = callback;
    },
    emit: (event, payload) => listeners.get(event)?.(payload as never),
    reconnecting: () => onReconnecting(),
    reconnected: () => onReconnected(),
    close: () => onClose(),
  };
}

describe('RealtimeConnectionService', () => {
  const originalApiBaseUrl = environment.apiBaseUrl;
  let hub: FakeHub;
  let factory: ReturnType<typeof vi.fn<(options: RealtimeHubOptions) => Promise<RealtimeHub>>>;
  let service: RealtimeConnectionService;
  let tenant: ReturnType<typeof signal<string>>;

  beforeEach(() => {
    environment.apiBaseUrl = TEST_API_BASE_URL;
    hub = createFakeHub();
    factory = vi.fn(async () => hub);
    tenant = signal('tenant-1');
    TestBed.configureTestingModule({
      providers: [
        { provide: REALTIME_HUB_FACTORY, useValue: factory },
        { provide: AuthStore, useValue: { activeTenantId: tenant } },
      ],
    });
    service = TestBed.inject(RealtimeConnectionService);
  });

  afterEach(() => {
    environment.apiBaseUrl = originalApiBaseUrl;
    document.cookie = 'XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/';
  });

  it('builds the hub URL from the API base URL', () => {
    expect(realtimeHubUrl('tenant-1')).toBe(`${TEST_API_BASE_URL}/realtime?tenant_id=tenant-1`);
    environment.apiBaseUrl = '/api/v1/';
    expect(realtimeHubUrl('a b/c')).toBe('/api/v1/realtime?tenant_id=a%20b%2Fc');
  });

  it('computes a capped exponential retry delay', () => {
    expect([0, 1, 2, 3, 6, 7, 20].map(realtimeRetryDelay)).toEqual([
      0, 1000, 2000, 4000, 30000, 30000, 30000,
    ]);
  });

  it('opens the hub with the tenant in the URL and the CSRF token header and reports connected', async () => {
    document.cookie = 'XSRF-TOKEN=csrf-value; path=/';

    await service.acquire();

    expect(factory).toHaveBeenCalledWith({
      url: `${TEST_API_BASE_URL}/realtime?tenant_id=tenant-1`,
      headers: { 'X-XSRF-TOKEN': 'csrf-value' },
    });
    expect(hub.start).toHaveBeenCalledOnce();
    expect(service.state()).toBe('connected');
    expect(service.connected()).toBe(true);
  });

  it('sends no headers when there is no CSRF cookie', async () => {
    await service.acquire();
    expect(factory).toHaveBeenCalledWith({
      url: `${TEST_API_BASE_URL}/realtime?tenant_id=tenant-1`,
      headers: {},
    });
  });

  it('does not open a connection without an active tenant', async () => {
    tenant.set('');
    await service.acquire();

    expect(factory).not.toHaveBeenCalled();
    expect(service.state()).toBe('disconnected');
  });

  describe('tenant switch', () => {
    it('rebuilds an established connection for the new tenant', async () => {
      const second = createFakeHub();
      factory.mockResolvedValueOnce(hub).mockResolvedValueOnce(second);
      const handler = vi.fn();
      service.on<string>('SalesPipelineChanged', handler);
      TestBed.tick();
      await service.acquire();

      tenant.set('tenant-2');
      TestBed.tick();
      await vi.waitFor(() => expect(second.start).toHaveBeenCalled());

      expect(hub.stop).toHaveBeenCalledOnce();
      expect(factory).toHaveBeenLastCalledWith({
        url: `${TEST_API_BASE_URL}/realtime?tenant_id=tenant-2`,
        headers: {},
      });
      second.emit('SalesPipelineChanged', 'x');
      expect(handler).toHaveBeenCalledWith('x');
      expect(service.connected()).toBe(true);
    });

    it('ignores a tenant change while nobody listens', async () => {
      TestBed.tick();
      tenant.set('tenant-2');
      TestBed.tick();

      expect(factory).not.toHaveBeenCalled();
    });

    it('retries for the new tenant after a failed attempt', async () => {
      hub.start.mockRejectedValueOnce(new Error('offline'));
      TestBed.tick();
      await service.acquire();
      expect(service.connected()).toBe(false);

      const second = createFakeHub();
      factory.mockResolvedValueOnce(second);
      tenant.set('tenant-2');
      TestBed.tick();

      await vi.waitFor(() => expect(service.connected()).toBe(true));
      expect(second.start).toHaveBeenCalled();
    });

    it('discards a hub that was built for the previous tenant', async () => {
      const second = createFakeHub();
      let release: (value: RealtimeHub) => void = () => undefined;
      factory.mockImplementationOnce(
        () => new Promise<RealtimeHub>((resolve) => (release = resolve)),
      );
      factory.mockResolvedValueOnce(second);
      TestBed.tick();

      const opening = service.acquire();
      tenant.set('tenant-2');
      TestBed.tick();
      release(hub);
      await opening;

      expect(hub.start).not.toHaveBeenCalled();
      expect(second.start).toHaveBeenCalled();
      expect(service.connected()).toBe(true);
    });

    it('rebuilds a hub that was switched to another tenant while it was starting', async () => {
      const second = createFakeHub();
      factory.mockResolvedValueOnce(hub).mockResolvedValueOnce(second);
      let finishStart: () => void = () => undefined;
      hub.start.mockImplementationOnce(
        () => new Promise<void>((resolve) => (finishStart = resolve)),
      );
      TestBed.tick();

      const opening = service.acquire();
      await vi.waitFor(() => expect(hub.start).toHaveBeenCalled());
      tenant.set('tenant-2');
      TestBed.tick();
      finishStart();
      await opening;

      expect(hub.stop).toHaveBeenCalled();
      expect(second.start).toHaveBeenCalled();
      expect(service.connected()).toBe(true);
    });
  });

  it('shares one connection between leases and closes it with the last release', async () => {
    await service.acquire();
    await service.acquire();
    expect(factory).toHaveBeenCalledOnce();

    service.release();
    expect(hub.stop).not.toHaveBeenCalled();
    expect(service.connected()).toBe(true);

    service.release();
    expect(hub.stop).toHaveBeenCalledOnce();
    expect(service.state()).toBe('disconnected');
  });

  it('opens only once while the connection is being established', async () => {
    await Promise.all([service.acquire(), service.acquire()]);
    expect(factory).toHaveBeenCalledOnce();
  });

  it('ignores a release without a lease', () => {
    expect(() => service.release()).not.toThrow();
    expect(service.state()).toBe('disconnected');
  });

  it('delivers events to handlers subscribed before and after the connection exists', async () => {
    const early = vi.fn();
    const late = vi.fn();
    const unsubscribeEarly = service.on<string>('NotificationsChanged', early);
    await service.acquire();
    service.on<string>('NotificationsChanged', late);
    service.on<string>('OcrInboxChanged', late);

    hub.emit('NotificationsChanged', 'one');
    hub.emit('OcrInboxChanged', 'two');
    unsubscribeEarly();
    hub.emit('NotificationsChanged', 'three');

    expect(early).toHaveBeenCalledTimes(1);
    expect(early).toHaveBeenCalledWith('one');
    expect(late.mock.calls).toEqual([['one'], ['two'], ['three']]);
    expect(hub.on).toHaveBeenCalledTimes(2);
  });

  it('follows the reconnect lifecycle of the hub', async () => {
    await service.acquire();

    hub.reconnecting();
    expect(service.state()).toBe('reconnecting');
    expect(service.connected()).toBe(false);

    hub.reconnected();
    expect(service.state()).toBe('connected');

    hub.close();
    expect(service.state()).toBe('disconnected');
  });

  it('opens a new connection after the previous one was closed by the server', async () => {
    const handler = vi.fn();
    service.on<string>('TranslationsUpdated', handler);
    await service.acquire();
    hub.close();

    const second = createFakeHub();
    factory.mockResolvedValueOnce(second);
    await service.acquire();

    expect(factory).toHaveBeenCalledTimes(2);
    second.emit('TranslationsUpdated', 'x');
    expect(handler).toHaveBeenCalledWith('x');
  });

  it('stays disconnected when the connection cannot be started (polling fallback)', async () => {
    hub.start.mockRejectedValueOnce(new Error('negotiate failed'));

    await expect(service.acquire()).resolves.toBeUndefined();

    expect(service.state()).toBe('disconnected');
    expect(service.connected()).toBe(false);
  });

  it('stays disconnected when the hub cannot be built', async () => {
    factory.mockRejectedValueOnce(new Error('chunk load failed'));

    await expect(service.acquire()).resolves.toBeUndefined();

    expect(service.state()).toBe('disconnected');
  });

  it('retries opening on the next acquire after a failure', async () => {
    hub.start.mockRejectedValueOnce(new Error('offline'));
    await service.acquire();
    await service.acquire();

    expect(factory).toHaveBeenCalledTimes(2);
    expect(service.connected()).toBe(true);
  });

  it('does not start a hub that was released while it was being built', async () => {
    const opening = service.acquire();
    service.release();
    await opening;

    expect(hub.start).not.toHaveBeenCalled();
    expect(service.state()).toBe('disconnected');
  });

  it('stops a hub that was released while it was starting', async () => {
    let finishStart: () => void = () => undefined;
    hub.start.mockImplementationOnce(() => new Promise<void>((resolve) => (finishStart = resolve)));

    const opening = service.acquire();
    await vi.waitFor(() => expect(hub.start).toHaveBeenCalled());
    service.release();
    finishStart();
    await opening;

    expect(hub.stop).toHaveBeenCalled();
    expect(service.state()).toBe('disconnected');
  });

  it('opens a fresh hub when it is leased again while the released one was still starting', async () => {
    const second = createFakeHub();
    factory.mockResolvedValueOnce(hub).mockResolvedValueOnce(second);
    let finishStart: () => void = () => undefined;
    hub.start.mockImplementationOnce(() => new Promise<void>((resolve) => (finishStart = resolve)));

    const first = service.acquire();
    await vi.waitFor(() => expect(hub.start).toHaveBeenCalled());
    service.release();
    void service.acquire();
    finishStart();
    await first;

    expect(factory).toHaveBeenCalledTimes(2);
    expect(second.start).toHaveBeenCalled();
    expect(service.connected()).toBe(true);
  });

  it('keeps the connection when it is leased again while it is being built', async () => {
    const opening = service.acquire();
    service.release();
    const again = service.acquire();
    await Promise.all([opening, again]);

    expect(factory).toHaveBeenCalledOnce();
    expect(service.connected()).toBe(true);
  });

  it('swallows a failing stop', async () => {
    hub.stop.mockRejectedValueOnce(new Error('already closed'));
    await service.acquire();

    expect(() => service.release()).not.toThrow();
    await Promise.resolve();
    expect(service.state()).toBe('disconnected');
  });

  describe('defaultRealtimeHubFactory', () => {
    it('builds a cookie-authenticated, endlessly reconnecting connection', async () => {
      const connection = await defaultRealtimeHubFactory({
        url: '/api/v1/realtime',
        headers: { 'X-XSRF-TOKEN': 't' },
      });

      expect(connection).toBe(signalr.state.connection);
      expect(signalr.state.url).toBe('/api/v1/realtime');
      expect(signalr.state.options).toEqual({
        withCredentials: true,
        headers: { 'X-XSRF-TOKEN': 't' },
      });
      expect(signalr.state.logLevel).toBe(3);
      expect(signalr.state.retry?.nextRetryDelayInMilliseconds({ previousRetryCount: 50 })).toBe(
        30000,
      );
    });
  });
});
