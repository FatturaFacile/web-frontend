import { signal, type WritableSignal } from '@angular/core';
import { vi } from 'vitest';
import { AuthStore } from '../app/core/auth/auth.store';
import {
  REALTIME_HUB_FACTORY,
  type RealtimeHub,
} from '../app/core/realtime/realtime-connection.service';

/** SignalR hub double: records the registered handlers and lets a test push events or fail the start. */
export interface FakeRealtimeHub extends RealtimeHub {
  emit(event: string, payload: unknown): void;
  start: ReturnType<typeof vi.fn<() => Promise<void>>>;
  stop: ReturnType<typeof vi.fn<() => Promise<void>>>;
}

export function createFakeRealtimeHub(): FakeRealtimeHub {
  const listeners = new Map<string, (payload: never) => void>();
  return {
    on: (event, handler) => {
      listeners.set(event, handler);
    },
    start: vi.fn(async () => undefined),
    stop: vi.fn(async () => undefined),
    onreconnecting: () => undefined,
    onreconnected: () => undefined,
    onclose: () => undefined,
    emit: (event, payload) => listeners.get(event)?.(payload as never),
  };
}

/** Providers that make the shared realtime connection use the given hub double. */
export function provideFakeRealtimeHub(
  hub: RealtimeHub,
  activeTenantId: WritableSignal<string> = signal('tenant-1'),
) {
  return [
    { provide: REALTIME_HUB_FACTORY, useValue: vi.fn(async () => hub) },
    { provide: AuthStore, useValue: { activeTenantId } },
  ];
}
