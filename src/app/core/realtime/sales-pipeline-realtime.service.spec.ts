import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { createFakeRealtimeHub, provideFakeRealtimeHub } from '../../../testing/realtime-hub';
import type { SalesPipelineChangedPayload } from './realtime-events';
import { SalesPipelineRealtimeService } from './sales-pipeline-realtime.service';

describe('SalesPipelineRealtimeService', () => {
  const setup = () => {
    const hub = createFakeRealtimeHub();
    TestBed.configureTestingModule({ providers: provideFakeRealtimeHub(hub) });
    return { hub, service: TestBed.inject(SalesPipelineRealtimeService) };
  };

  it('publishes the SalesPipelineChanged events once connected', async () => {
    const { hub, service } = setup();

    await service.start();
    expect(service.connected()).toBe(true);
    expect(service.changes()).toBeNull();

    hub.emit('SalesPipelineChanged', {
      opportunityId: 'o1',
      change: 'moved',
      pipelineId: 'p1',
      stageId: 's2',
      actorUserId: null,
    } satisfies SalesPipelineChangedPayload);
    expect(service.changes()).toEqual({
      opportunity_id: 'o1',
      change: 'moved',
      pipeline_id: 'p1',
      stage_id: 's2',
      actor_user_id: null,
    });
  });

  it('stays disconnected, so the board keeps polling, when the hub cannot be opened', async () => {
    const { hub, service } = setup();
    hub.start.mockRejectedValueOnce(new Error('offline'));

    await expect(service.start()).resolves.toBeUndefined();

    expect(service.connected()).toBe(false);
    expect(service.changes()).toBeNull();
  });

  it('starts only once; stop is safe when nothing was started', async () => {
    const { hub, service } = setup();
    expect(() => service.stop()).not.toThrow();

    await service.start();
    await service.start();
    service.stop();

    expect(hub.start).toHaveBeenCalledOnce();
    expect(hub.stop).toHaveBeenCalledOnce();
    expect(service.connected()).toBe(false);
  });
});
