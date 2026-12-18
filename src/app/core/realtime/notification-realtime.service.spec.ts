import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { createFakeRealtimeHub, provideFakeRealtimeHub } from '../../../testing/realtime-hub';
import type { NotificationsChangedPayload } from './realtime-events';
import { NotificationRealtimeService } from './notification-realtime.service';
import { RealtimeConnectionService } from './realtime-connection.service';

describe('NotificationRealtimeService', () => {
  const setup = () => {
    const hub = createFakeRealtimeHub();
    TestBed.configureTestingModule({ providers: provideFakeRealtimeHub(hub) });
    return {
      hub,
      connection: TestBed.inject(RealtimeConnectionService),
      service: TestBed.inject(NotificationRealtimeService),
    };
  };

  it('publishes the NotificationsChanged events once connected', async () => {
    const { hub, service } = setup();
    expect(service.connected()).toBe(false);

    await service.start();
    expect(service.connected()).toBe(true);
    expect(service.changes()).toBeNull();

    hub.emit('NotificationsChanged', {
      unreadCount: 3,
      notification: null,
    } satisfies NotificationsChangedPayload);
    expect(service.changes()).toEqual({ unread_count: 3, notification: null });

    hub.emit('NotificationsChanged', {
      unreadCount: 4,
      notification: {
        id: 'n1',
        type: 'invoice.paid',
        data: { title: 'Paid' },
        readAt: null,
        createdAt: '2026-01-02T03:04:05Z',
      },
    } satisfies NotificationsChangedPayload);
    expect(service.changes()).toEqual({
      unread_count: 4,
      notification: {
        id: 'n1',
        type: 'invoice.paid',
        data: { title: 'Paid' },
        read_at: null,
        created_at: '2026-01-02T03:04:05Z',
      },
    });
  });

  it('starts only once and releases the connection on stop', async () => {
    const { hub, service } = setup();
    await service.start();
    await service.start();
    expect(hub.start).toHaveBeenCalledOnce();

    service.stop();
    expect(hub.stop).toHaveBeenCalledOnce();
    expect(service.connected()).toBe(false);
    service.stop();
    expect(hub.stop).toHaveBeenCalledOnce();
  });

  it('stays disconnected (polling fallback) when the hub cannot be opened', async () => {
    const { hub, service } = setup();
    hub.start.mockRejectedValueOnce(new Error('offline'));

    await expect(service.start()).resolves.toBeUndefined();

    expect(service.connected()).toBe(false);
    expect(service.changes()).toBeNull();
  });
});
