import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { createFakeRealtimeHub, provideFakeRealtimeHub } from '../../../../testing/realtime-hub';
import { I18nService } from '../i18n.service';
import type { TranslationsUpdatedEvent } from './customizer.models';
import { TranslationLiveSyncService } from './translation-live-sync.service';

describe('TranslationLiveSyncService', () => {
  const setup = () => {
    const hub = createFakeRealtimeHub();
    const i18n = { applyRemoteUpdate: vi.fn().mockResolvedValue(undefined) };
    TestBed.configureTestingModule({
      providers: [{ provide: I18nService, useValue: i18n }, ...provideFakeRealtimeHub(hub)],
    });
    return { hub, i18n, service: TestBed.inject(TranslationLiveSyncService) };
  };

  it('stays disconnected when the hub cannot be opened', async () => {
    const { hub, service } = setup();
    hub.start.mockRejectedValueOnce(new Error('offline'));

    await service.start();

    expect(service.connected()).toBe(false);
  });

  it('patches the dictionaries on every TranslationsUpdated event and releases the hub on stop', async () => {
    const { hub, i18n, service } = setup();
    await service.start();
    await service.start();
    expect(service.connected()).toBe(true);

    const event: TranslationsUpdatedEvent = {
      localeCodes: ['it-CH'],
      updatedKeys: ['INVOICES.SAVE'],
    };
    hub.emit('TranslationsUpdated', event);
    expect(i18n.applyRemoteUpdate).toHaveBeenCalledWith(event);
    expect(service.lastEvent()).toBe(event);

    service.stop();
    service.stop();
    expect(hub.start).toHaveBeenCalledOnce();
    expect(hub.stop).toHaveBeenCalledOnce();
    expect(service.connected()).toBe(false);
  });
});
