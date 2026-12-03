import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { VoiceAssistantApiService } from './voice-assistant-api.service';

describe('VoiceAssistantApiService', () => {
  let service: VoiceAssistantApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [VoiceAssistantApiService, provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(VoiceAssistantApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists the linkings', () => {
    service.getLinkings().subscribe();
    const req = http.expectOne((r) => r.url.endsWith('/voice/linkings'));
    expect(req.request.method).toBe('GET');
    req.flush({ success: true, message: '', data: [], meta: { current_page: 1, last_page: 1, per_page: 25, total: 0 } });
  });

  it('creates, updates and revokes a linking', () => {
    service.createLinking({ voice_platform: 'apple_siri_app_shortcuts', locale: 'it-CH' }).subscribe();
    const create = http.expectOne((r) => r.url.endsWith('/voice/linkings') && r.method === 'POST');
    expect(create.request.body).toMatchObject({ voice_platform: 'apple_siri_app_shortcuts', locale: 'it-CH' });
    create.flush({ success: true, message: '', data: {} });

    service.updateLinking('l1', { allowed_voice_intents: ['check_cash_liquidity'] }).subscribe();
    const update = http.expectOne((r) => r.url.endsWith('/voice/linkings/l1'));
    expect(update.request.method).toBe('PATCH');
    update.flush({ success: true, message: '', data: {} });

    service.revokeLinking('l1').subscribe();
    const revoke = http.expectOne((r) => r.url.endsWith('/voice/linkings/l1'));
    expect(revoke.request.method).toBe('DELETE');
    revoke.flush({ success: true, message: '', data: null });
  });

  it('sets and resets the PIN', () => {
    service.setPin('l1', { pin: '1234', pin_confirmation: '1234' }).subscribe();
    const set = http.expectOne((r) => r.url.endsWith('/voice/linkings/l1/pin') && r.method === 'PUT');
    expect(set.request.body).toEqual({ pin: '1234', pin_confirmation: '1234' });
    set.flush({ success: true, message: '', data: {} });

    service.resetPin('l1').subscribe();
    const reset = http.expectOne((r) => r.url.endsWith('/voice/linkings/l1/pin') && r.method === 'DELETE');
    reset.flush({ success: true, message: '', data: {} });
  });

  it('asks for a pairing code and the OAuth setup, and authorizes a linking', () => {
    service.createPairingCode('apple_siri_app_shortcuts', 'de-CH').subscribe();
    const pairing = http.expectOne((r) => r.url.endsWith('/voice/linkings/pairing-code'));
    expect(pairing.request.body).toEqual({ voice_platform: 'apple_siri_app_shortcuts', locale: 'de-CH' });
    pairing.flush({ success: true, message: '', data: {} });

    service.getOAuthSetup().subscribe();
    http.expectOne((r) => r.url.endsWith('/voice/oauth/setup')).flush({ success: true, message: '', data: {} });

    service.authorizeOAuth({ response_type: 'code', client_id: 'c', redirect_uri: 'https://x/cb' }).subscribe();
    const authorize = http.expectOne((r) => r.url.endsWith('/voice/oauth/authorize'));
    expect(authorize.request.method).toBe('POST');
    authorize.flush({ success: true, message: '', data: {} });
  });

  it('reads the logs with filters and one log', () => {
    service.getLogs({ platform: 'amazon_alexa_skill', status: 'success' }).subscribe();
    const logs = http.expectOne((r) => r.url.endsWith('/voice/logs'));
    expect(logs.request.params.get('platform')).toBe('amazon_alexa_skill');
    expect(logs.request.params.get('status')).toBe('success');
    logs.flush({ success: true, message: '', data: [], meta: { current_page: 1, last_page: 1, per_page: 25, total: 0 } });

    service.getLog('g1').subscribe();
    http.expectOne((r) => r.url.endsWith('/voice/logs/g1')).flush({ success: true, message: '', data: {} });
  });

  it('executes a command and uploads audio as multipart', () => {
    service.execute({ utterance: 'aiuto', session_id: 's1' }).subscribe();
    const execute = http.expectOne((r) => r.url.endsWith('/voice/intents/execute'));
    expect(execute.request.body).toMatchObject({ utterance: 'aiuto' });
    execute.flush({ success: true, message: '', data: {} });

    service.transcribeAndExecute(new Blob(['x'], { type: 'audio/webm' }), { locale: 'en-US', sessionId: 's1' }).subscribe();
    const audio = http.expectOne((r) => r.url.endsWith('/voice/audio/transcribe-and-execute'));
    expect(audio.request.body instanceof FormData).toBe(true);
    expect((audio.request.body as FormData).get('locale')).toBe('en-US');
    audio.flush({ success: true, message: '', data: {} });
  });
});
