import { TestBed } from '@angular/core/testing';
import { PermissionsService, TranslateService } from '@core';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { OcrInboxApiService } from './ocr-inbox-api.service';
import { OcrConfiguration, OcrConfigurationPayload, OcrProviderCode } from './ocr-inbox.models';
import { OcrSettingsComponent } from './ocr-settings.component';

interface Settings {
  primary: { set(code: OcrProviderCode): void };
  fallback: { set(code: OcrProviderCode | null): void };
  engines(): Record<OcrProviderCode, { apiKey: string; apiKeySet: boolean }>;
  patch(code: OcrProviderCode, change: object): void;
  save(): void;
  failed(): boolean;
}

const configuration: OcrConfiguration = {
  primary_provider: 'native',
  fallback_provider: null,
  provider_settings: {
    google_document_ai: {
      endpoint: 'https://ocr.example.test',
      model: null,
      languages: null,
      api_key_set: true,
    },
  },
  auto_confirm_confidence_threshold: '95.00',
  auto_confirm_enabled: false,
  inbound_email_address: 'inbox@example.test',
};

describe('OcrSettingsComponent', () => {
  const api = {
    configuration: vi.fn(),
    saveConfiguration: vi.fn<(payload: OcrConfigurationPayload) => unknown>(),
  };

  function setup(): Settings {
    TestBed.overrideComponent(OcrSettingsComponent, { set: { template: '', imports: [] } });
    TestBed.configureTestingModule({
      providers: [
        { provide: OcrInboxApiService, useValue: api },
        { provide: NzMessageService, useValue: { success: vi.fn() } },
        { provide: TranslateService, useValue: { instant: (key: string) => key } },
        { provide: PermissionsService, useValue: { canWrite: () => true } },
      ],
    });
    const fixture = TestBed.createComponent(OcrSettingsComponent);
    fixture.detectChanges();
    return fixture.componentInstance as unknown as Settings;
  }

  beforeEach(() => {
    vi.clearAllMocks();
    TestBed.resetTestingModule();
    api.configuration.mockReturnValue(of({ success: true, message: '', data: configuration }));
    api.saveConfiguration.mockReturnValue(of({ success: true, message: '', data: configuration }));
  });

  it('sends every configured engine back and leaves out a key that was not typed', () => {
    const page = setup();
    page.patch('azure_document_intelligence', { model: 'prebuilt-invoice', apiKey: 'test-value' });
    page.save();

    expect(api.saveConfiguration).toHaveBeenCalledWith({
      primary_provider: 'native',
      fallback_provider: null,
      provider_settings: {
        azure_document_intelligence: {
          endpoint: null,
          model: 'prebuilt-invoice',
          languages: null,
          api_key: 'test-value',
        },
        google_document_ai: { endpoint: 'https://ocr.example.test', model: null, languages: null },
      },
      auto_confirm_confidence_threshold: 95,
      auto_confirm_enabled: false,
    });
    // The typed key does not stay in the page once it is saved.
    expect(page.engines().azure_document_intelligence.apiKey).toBe('');
    expect(page.engines().google_document_ai.apiKeySet).toBe(true);
  });

  it('does not save a fallback equal to the primary engine and tells a failure', () => {
    const page = setup();
    page.fallback.set('native');
    page.save();
    expect(api.saveConfiguration).not.toHaveBeenCalled();

    page.fallback.set('tesseract');
    api.saveConfiguration.mockReturnValue(throwError(() => new Error('refused')));
    page.save();
    expect(page.failed()).toBe(true);
  });
});
