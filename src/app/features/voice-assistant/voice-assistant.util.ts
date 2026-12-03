import { HttpErrorResponse } from '@angular/common/http';
import {
  VoiceIntentCategory,
  VoiceIntentName,
  VoiceLinking,
  VoiceLogStatus,
  VoicePlatform,
  VoicePickInstruction,
  VoiceResponse,
} from './models/voice-assistant.models';

export const VOICE_ASSISTANT_MODULE = 'voice_assistant';
export const VOICE_ASSISTANT_ADMIN_MODULE = 'voice_assistant_admin';
export const VOICE_PIN_MIN_LENGTH = 4;
export const VOICE_PIN_MAX_LENGTH = 6;

/** The intents of each group of the permission matrix, in the order they are shown. */
export const VOICE_INTENT_CATEGORIES: Readonly<Record<VoiceIntentCategory, readonly VoiceIntentName[]>> = {
  executive_finance: ['executive_morning_briefing', 'check_cash_liquidity', 'check_monthly_revenue', 'check_overdue_invoices'],
  time_attendance: ['clock_in_out_attendance', 'start_job_order_timer', 'stop_job_order_timer', 'log_job_order_hours'],
  crm_service: ['create_crm_visit_note', 'create_field_service_report_note', 'check_item_stock_availability'],
  warehouse_pick: ['get_next_pick_by_voice_task', 'confirm_pick_by_voice_task'],
};

export const VOICE_CATEGORY_ORDER: readonly VoiceIntentCategory[] = ['executive_finance', 'time_attendance', 'crm_service', 'warehouse_pick'];

export function allConfigurableIntents(): VoiceIntentName[] {
  return VOICE_CATEGORY_ORDER.flatMap((category) => [...VOICE_INTENT_CATEGORIES[category]]);
}

/** Font Awesome class of the logo of a platform. */
export function platformIcon(platform: VoicePlatform): string {
  switch (platform) {
    case 'amazon_alexa_skill':
      return 'fa-brands fa-amazon';
    case 'google_assistant_action':
      return 'fa-brands fa-google';
    case 'apple_siri_app_shortcuts':
      return 'fa-brands fa-apple';
    default:
      return 'fa-solid fa-microphone-lines';
  }
}

/** Colour of the tag that names the platform. */
export function platformColor(platform: VoicePlatform): string {
  switch (platform) {
    case 'amazon_alexa_skill':
      return 'cyan';
    case 'google_assistant_action':
      return 'blue';
    case 'apple_siri_app_shortcuts':
      return 'geekblue';
    default:
      return 'purple';
  }
}

/** Smart speakers are shared ambient devices: the OAuth account linking applies to them, the pairing code to the personal surfaces. */
export function usesOAuthLinking(platform: VoicePlatform): boolean {
  return platform === 'amazon_alexa_skill' || platform === 'google_assistant_action';
}

export function statusColor(status: VoiceLogStatus): string {
  switch (status) {
    case 'success':
      return 'green';
    case 'blocked_pin_required':
      return 'orange';
    default:
      return 'red';
  }
}

export type PinState = 'locked' | 'set' | 'not_set';

export function pinState(linking: Pick<VoiceLinking, 'has_pin' | 'pin_locked'>): PinState {
  if (linking.pin_locked) {
    return 'locked';
  }
  return linking.has_pin ? 'set' : 'not_set';
}

export function isValidPin(pin: string): boolean {
  return new RegExp(`^\\d{${VOICE_PIN_MIN_LENGTH},${VOICE_PIN_MAX_LENGTH}}$`).test(pin);
}

/** Whole minutes left until an ISO instant (0 when it has passed), for the lockout indicator. */
export function minutesUntil(iso: string | null, now: Date = new Date()): number {
  if (iso === null) {
    return 0;
  }
  const remaining = new Date(iso).getTime() - now.getTime();
  return remaining > 0 ? Math.ceil(remaining / 60000) : 0;
}

/** The pick instruction a voice response carries, when it is one. */
export function pickInstruction(response: VoiceResponse): VoicePickInstruction | null {
  const data = response.data;
  const next = (data['next'] as Record<string, unknown> | null | undefined) ?? data;
  if (next !== null && typeof next === 'object' && (next['mode'] === 'warehouse' || next['mode'] === 'production') && typeof next['check_digit'] === 'string') {
    return next as unknown as VoicePickInstruction;
  }
  return null;
}

export function newSessionId(): string {
  const random = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : Math.random().toString(36).slice(2);
  return `console-${random}`;
}

export function apiErrorText(error: unknown, fallback: string): string {
  if (error instanceof HttpErrorResponse) {
    const body = error.error as { message?: unknown; detail?: unknown } | null;
    if (body !== null && typeof body?.detail === 'string' && body.detail !== '') {
      return body.detail;
    }
    if (body !== null && typeof body?.message === 'string' && body.message !== '') {
      return body.message;
    }
  }
  return fallback;
}

/** The PKCE challenge of a verifier (S256): base64url of its SHA-256. */
export async function pkceChallenge(verifier: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  const bytes = Array.from(new Uint8Array(digest));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
