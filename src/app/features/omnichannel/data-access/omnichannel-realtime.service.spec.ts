import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { createFakeRealtimeHub, provideFakeRealtimeHub } from '../../../../testing/realtime-hub';
import type {
  OmnichannelDeliveryUpdatedEvent,
  OmnichannelMessageReceivedEvent,
} from '../models/omnichannel.models';
import { OmnichannelRealtimeService } from './omnichannel-realtime.service';

describe('OmnichannelRealtimeService', () => {
  const setup = () => {
    const hub = createFakeRealtimeHub();
    TestBed.configureTestingModule({ providers: provideFakeRealtimeHub(hub) });
    return { hub, service: TestBed.inject(OmnichannelRealtimeService) };
  };

  const message = (direction: 'inbound' | 'outbound') =>
    ({ message: { direction } }) as unknown as OmnichannelMessageReceivedEvent;

  it('publishes messages and delivery receipts and counts the unread inbound ones', async () => {
    const { hub, service } = setup();
    await service.start();
    await service.start();
    expect(service.connected()).toBe(true);

    const inbound = message('inbound');
    hub.emit('OmnichannelMessageReceived', inbound);
    hub.emit('OmnichannelMessageReceived', message('outbound'));
    expect(service.lastMessage()).not.toBe(inbound);
    expect(service.unreadDelta()).toBe(1);

    const receipt = { status: 'read' } as unknown as OmnichannelDeliveryUpdatedEvent;
    hub.emit('OmnichannelDeliveryUpdated', receipt);
    expect(service.lastDeliveryUpdate()).toBe(receipt);

    service.resetUnreadDelta();
    expect(service.unreadDelta()).toBe(0);

    service.stop();
    service.stop();
    expect(hub.start).toHaveBeenCalledOnce();
    expect(hub.stop).toHaveBeenCalledOnce();
  });

  it('stays disconnected (manual refresh) when the hub cannot be opened', async () => {
    const { hub, service } = setup();
    hub.start.mockRejectedValueOnce(new Error('offline'));

    await service.start();

    expect(service.connected()).toBe(false);
  });
});
