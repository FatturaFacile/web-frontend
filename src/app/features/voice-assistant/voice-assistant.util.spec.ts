import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';
import {
  allConfigurableIntents,
  apiErrorText,
  isValidPin,
  minutesUntil,
  newSessionId,
  pickInstruction,
  pinState,
  pkceChallenge,
  statusColor,
  usesOAuthLinking,
  VOICE_CATEGORY_ORDER,
  VOICE_INTENT_CATEGORIES,
} from './voice-assistant.util';
import { VoiceResponse } from './models/voice-assistant.models';

function response(data: Record<string, unknown>): VoiceResponse {
  return { speech: '', ssml: '', end_session: false, reprompt: null, intent: null, success: true, error_code: null, pin_required: false, data, log_id: null };
}

describe('voice-assistant util', () => {
  it('accepts only PINs of 4 to 6 digits', () => {
    expect(isValidPin('1234')).toBe(true);
    expect(isValidPin('123456')).toBe(true);
    expect(isValidPin('123')).toBe(false);
    expect(isValidPin('1234567')).toBe(false);
    expect(isValidPin('12a4')).toBe(false);
  });

  it('derives the PIN state with the lockout first', () => {
    expect(pinState({ has_pin: true, pin_locked: true })).toBe('locked');
    expect(pinState({ has_pin: true, pin_locked: false })).toBe('set');
    expect(pinState({ has_pin: false, pin_locked: false })).toBe('not_set');
  });

  it('counts the minutes left of a lockout', () => {
    const now = new Date('2026-01-01T10:00:00Z');
    expect(minutesUntil(null, now)).toBe(0);
    expect(minutesUntil('2026-01-01T09:00:00Z', now)).toBe(0);
    expect(minutesUntil('2026-01-01T10:10:30Z', now)).toBe(11);
  });

  it('uses OAuth for the smart speakers and the pairing code for the personal surfaces', () => {
    expect(usesOAuthLinking('amazon_alexa_skill')).toBe(true);
    expect(usesOAuthLinking('google_assistant_action')).toBe(true);
    expect(usesOAuthLinking('apple_siri_app_shortcuts')).toBe(false);
    expect(usesOAuthLinking('in_app_voice_webrtc')).toBe(false);
  });

  it('colours the log statuses', () => {
    expect(statusColor('success')).toBe('green');
    expect(statusColor('blocked_pin_required')).toBe('orange');
    expect(statusColor('failed')).toBe('red');
  });

  it('lists every configurable intent once, grouped by category', () => {
    const all = allConfigurableIntents();
    expect(new Set(all).size).toBe(all.length);
    expect(all).toContain('check_cash_liquidity');
    expect(all).not.toContain('verify_spoken_security_pin');
    expect(VOICE_CATEGORY_ORDER.flatMap((category) => VOICE_INTENT_CATEGORIES[category])).toEqual(all);
  });

  it('reads the pick instruction from a response, nested or flat', () => {
    const instruction = { mode: 'warehouse', check_digit: '42', location: 'A-01-42' };
    expect(pickInstruction(response({ next: instruction }))?.check_digit).toBe('42');
    expect(pickInstruction(response(instruction))?.mode).toBe('warehouse');
    expect(pickInstruction(response({ next: null }))).toBeNull();
    expect(pickInstruction(response({ mode: 'other', check_digit: '1' }))).toBeNull();
  });

  it('builds a session id with the console prefix', () => {
    expect(newSessionId()).toMatch(/^console-.+/);
    expect(newSessionId()).not.toBe(newSessionId());
  });

  it('prefers the problem detail, then the message, then the fallback', () => {
    expect(apiErrorText(new HttpErrorResponse({ error: { detail: 'PIN locked', message: 'x' } }), 'fb')).toBe('PIN locked');
    expect(apiErrorText(new HttpErrorResponse({ error: { message: 'Nope' } }), 'fb')).toBe('Nope');
    expect(apiErrorText(new HttpErrorResponse({ error: null }), 'fb')).toBe('fb');
    expect(apiErrorText(new Error('boom'), 'fb')).toBe('fb');
  });

  it('computes the S256 PKCE challenge of the RFC 7636 example', async () => {
    expect(await pkceChallenge('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk')).toBe('E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM');
  });
});
