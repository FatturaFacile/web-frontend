import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { createFakeRealtimeHub, provideFakeRealtimeHub } from '../../../testing/realtime-hub';
import { OcrInboxRealtimeService } from './ocr-inbox-realtime.service';
import type { ReadyEvent } from './ocr-inbox.models';

describe('OcrInboxRealtimeService', () => {
  const setup = () => {
    const hub = createFakeRealtimeHub();
    TestBed.configureTestingModule({
      providers: [OcrInboxRealtimeService, ...provideFakeRealtimeHub(hub)],
    });
    return { hub, service: TestBed.inject(OcrInboxRealtimeService) };
  };

  it('publishes the OcrInboxChanged events once connected', async () => {
    const { hub, service } = setup();

    await service.start();
    await service.start();
    expect(service.connected()).toBe(true);
    expect(service.event()).toBeNull();

    const event = { document_id: 'd1' } as unknown as ReadyEvent;
    hub.emit('OcrInboxChanged', event);
    expect(service.event()).toBe(event);

    service.stop();
    service.stop();
    expect(hub.start).toHaveBeenCalledOnce();
    expect(hub.stop).toHaveBeenCalledOnce();
  });

  it('stays disconnected (polling fallback) when the hub cannot be opened', async () => {
    const { hub, service } = setup();
    hub.start.mockRejectedValueOnce(new Error('offline'));

    await service.start();

    expect(service.connected()).toBe(false);
  });
});
