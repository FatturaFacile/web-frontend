import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { I18nService } from '../i18n.service';
import type { TranslationsUpdatedEvent } from './customizer.models';
import {
  TRANSLATION_ECHO_FACTORY,
  TranslationEchoLike,
  TranslationLiveSyncService,
} from './translation-live-sync.service';

describe('TranslationLiveSyncService', () => {
  const setup = () => {
    let listener: ((event: TranslationsUpdatedEvent) => void) | null = null;
    const echo: TranslationEchoLike = {
      private: vi.fn(() => ({
        listen: (_event: string, callback: (event: TranslationsUpdatedEvent) => void) => {
          listener = callback;
        },
      })),
      leave: vi.fn(),
      disconnect: vi.fn(),
    };
    const i18n = { applyRemoteUpdate: vi.fn().mockResolvedValue(undefined) };
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: I18nService, useValue: i18n },
        { provide: TRANSLATION_ECHO_FACTORY, useValue: vi.fn().mockResolvedValue(echo) },
      ],
    });
    return {
      echo,
      i18n,
      http: TestBed.inject(HttpTestingController),
      service: TestBed.inject(TranslationLiveSyncService),
      emit: (event: TranslationsUpdatedEvent) => listener?.(event),
    };
  };

  it('stays disconnected when broadcasting is not configured', async () => {
    const { service, http } = setup();
    const started = service.start();
    http
      .expectOne((req) => req.url.endsWith('/i18n/realtime'))
      .flush({ data: { enabled: false, key: null, host: null } });
    await started;
    expect(service.connected()).toBe(false);
  });

  it('joins the tenant channel and patches the dictionaries on every event', async () => {
    const { service, http, echo, i18n, emit } = setup();
    const started = service.start();
    http
      .expectOne((req) => req.url.endsWith('/i18n/realtime'))
      .flush({
        data: {
          enabled: true,
          key: 'k',
          host: 'ws.test',
          port: 443,
          scheme: 'https',
          channel: 'tenant.t1.translations',
          event: 'translations.updated',
          auth_endpoint: '/broadcasting/auth',
        },
      });
    await started;
    expect(service.connected()).toBe(true);
    expect(echo.private).toHaveBeenCalledWith('tenant.t1.translations');

    const event: TranslationsUpdatedEvent = {
      localeCodes: ['it-CH'],
      updatedKeys: ['INVOICES.SAVE'],
    };
    emit(event);
    expect(i18n.applyRemoteUpdate).toHaveBeenCalledWith(event);
    expect(service.lastEvent()).toBe(event);

    service.stop();
    expect(echo.leave).toHaveBeenCalledWith('tenant.t1.translations');
    expect(service.connected()).toBe(false);
  });
});
