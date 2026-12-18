import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { createFakeRealtimeHub, provideFakeRealtimeHub } from '../../../testing/realtime-hub';
import { OcrInboxRealtimeService, type OcrInboxChangedPayload } from './ocr-inbox-realtime.service';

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

    const payload = {
      jobId: 'j1',
      status: 'ready_for_review',
      documentCategory: 'vendor_invoice',
      confidence: 0.93,
    } satisfies OcrInboxChangedPayload;
    hub.emit('OcrInboxChanged', payload);
    expect(service.event()).toEqual({
      job_id: 'j1',
      status: 'ready_for_review',
      document_category: 'vendor_invoice',
      confidence: 0.93,
    });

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
