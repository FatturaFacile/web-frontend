/** Voice surfaces that can be linked to a user (Mod 121). */
export type VoicePlatform = 'amazon_alexa_skill' | 'google_assistant_action' | 'apple_siri_app_shortcuts' | 'in_app_voice_webrtc';

export const VOICE_PLATFORMS: readonly VoicePlatform[] = [
  'amazon_alexa_skill',
  'google_assistant_action',
  'apple_siri_app_shortcuts',
  'in_app_voice_webrtc',
];

export type VoiceLocale = 'it-IT' | 'it-CH' | 'de-CH' | 'fr-CH' | 'en-US';

export const VOICE_LOCALES: readonly VoiceLocale[] = ['it-IT', 'it-CH', 'de-CH', 'fr-CH', 'en-US'];

export type VoiceIntentName =
  | 'executive_morning_briefing'
  | 'check_cash_liquidity'
  | 'check_monthly_revenue'
  | 'check_overdue_invoices'
  | 'clock_in_out_attendance'
  | 'start_job_order_timer'
  | 'stop_job_order_timer'
  | 'log_job_order_hours'
  | 'create_crm_visit_note'
  | 'create_field_service_report_note'
  | 'check_item_stock_availability'
  | 'get_next_pick_by_voice_task'
  | 'confirm_pick_by_voice_task'
  | 'verify_spoken_security_pin';

/** The four groups of the intent permission matrix. */
export type VoiceIntentCategory = 'executive_finance' | 'time_attendance' | 'crm_service' | 'warehouse_pick';

export type VoiceLogStatus = 'success' | 'blocked_pin_required' | 'failed';

export interface VoiceLinking {
  id: string;
  user_id: string;
  user?: { id: string; name: string; email: string };
  voice_platform: VoicePlatform;
  display_name: string | null;
  locale: VoiceLocale;
  oauth_client_id: string | null;
  is_active: boolean;
  has_pin: boolean;
  pin_set_at: string | null;
  pin_failed_attempts: number;
  pin_locked: boolean;
  pin_locked_until: string | null;
  pin_elevated_until: string | null;
  allowed_voice_intents: VoiceIntentName[];
  last_used_at: string | null;
  revoked_at: string | null;
  created_at: string | null;
}

export interface VoiceLinkingPayload {
  voice_platform: VoicePlatform;
  locale: VoiceLocale;
  display_name?: string | null;
  device_fingerprint?: string | null;
  allowed_voice_intents?: VoiceIntentName[] | null;
}

export interface VoiceLinkingUpdatePayload {
  locale?: VoiceLocale;
  display_name?: string | null;
  allowed_voice_intents?: VoiceIntentName[];
}

export interface VoiceLinkingFilter {
  platform?: VoicePlatform;
  locale?: VoiceLocale;
  is_active?: boolean;
  user_id?: string;
  per_page?: number;
  page?: number;
}

export interface VoicePinPayload {
  pin: string;
  pin_confirmation: string;
}

export interface VoicePairingCode {
  code: string;
  deep_link: string;
  expires_at: string;
}

export interface VoiceOAuthPlatformSetup {
  platform: VoicePlatform;
  client_id: string;
  redirect_uris: string[];
  authorization_url: string;
  token_url: string;
  scopes: string[];
  pkce: string;
}

export interface VoiceOAuthSetup {
  platforms: VoiceOAuthPlatformSetup[];
  webhooks: {
    alexa: string;
    google_assistant: string;
    intents_execute: string;
    audio_transcribe: string;
    manifests: string;
  };
}

export interface VoiceOAuthAuthorizeRequest {
  response_type: 'code';
  client_id: string;
  redirect_uri: string;
  state?: string;
  code_challenge?: string;
  code_challenge_method?: 'S256';
  locale?: VoiceLocale;
}

export interface VoiceOAuthAuthorizeResult {
  redirect_to: string;
  code: string;
  expires_in: number;
}

export interface VoiceExecutionLog {
  id: string;
  created_at: string | null;
  user_id: string | null;
  user?: { id: string; name: string } | null;
  voice_assistant_account_linking_id: string | null;
  voice_platform: VoicePlatform;
  session_id: string | null;
  correlation_id: string | null;
  transcribed_utterance: string | null;
  resolved_intent_name: string | null;
  slot_parameters_json: Record<string, unknown>;
  executed_command_or_query: string | null;
  spoken_response_text: string | null;
  requires_pin_verification: boolean;
  pin_verified: boolean;
  success: boolean;
  error_code: string | null;
  status: VoiceLogStatus;
  execution_duration_ms: number;
}

export interface VoiceLogFilter {
  platform?: VoicePlatform;
  intent?: string;
  user_id?: string;
  status?: VoiceLogStatus;
  date_from?: string;
  date_to?: string;
  search?: string;
  per_page?: number;
  page?: number;
}

/** The answer of the voice pipeline: plain text for the screen and the browser synthesis, SSML for the speakers, and the structured data. */
export interface VoiceResponse {
  speech: string;
  ssml: string;
  end_session: boolean;
  reprompt: string | null;
  intent: VoiceIntentName | null;
  success: boolean;
  error_code: string | null;
  pin_required: boolean;
  data: Record<string, unknown>;
  log_id: string | null;
  transcript?: string;
}

export interface VoiceExecuteRequest {
  voice_platform?: VoicePlatform;
  intent?: string;
  utterance?: string;
  slots?: Record<string, string | number | boolean | null>;
  session_id?: string;
  locale?: VoiceLocale;
  device_id?: string;
}

export interface VoiceIntentSlotDefinition {
  name: string;
  type: string;
  required: boolean;
}

export interface VoiceIntentCatalogEntry {
  name: VoiceIntentName;
  alexa_name: string;
  category: VoiceIntentCategory | 'security';
  is_write: boolean;
  requires_pin: 'always' | 'shared_devices' | 'never';
  required_permission: string | null;
  slots: VoiceIntentSlotDefinition[];
  titles: Partial<Record<VoiceLocale, string>>;
  descriptions: Partial<Record<VoiceLocale, string>>;
  sample_utterances: Partial<Record<VoiceLocale, string[]>>;
}

/** The pick or operation that the pick-by-voice loop reads out (data of the voice response). */
export interface VoicePickInstruction {
  mode: 'warehouse' | 'production';
  location?: string;
  order_number?: string;
  operation?: string;
  check_digit: string;
  quantity: string;
  item?: string;
  item_suffix?: string;
  line_id?: string;
  operation_id?: string;
}
