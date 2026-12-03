/** Wire models of the omnichannel messaging API (`/api/v1/omnichannel`, Mod 143). */

export type OmnichannelChannelType =
  | 'whatsapp_cloud_api_meta'
  | 'telegram_bot'
  | 'sms_swisscom'
  | 'sms_skebby'
  | 'sms_twilio';

export type OmnichannelChannelFamily = 'whatsapp' | 'telegram' | 'sms';

export type OmnichannelDeliveryStatus =
  | 'queued'
  | 'sent'
  | 'delivered'
  | 'read'
  | 'replied'
  | 'failed'
  | 'fallback_triggered';

export type OmnichannelDirection = 'outbound' | 'inbound';
export type OmnichannelTemplateCategory = 'utility' | 'authentication' | 'marketing';
export type OmnichannelHeaderMediaType = 'none' | 'document_pdf' | 'image';
export type OmnichannelApprovalStatus = 'draft' | 'pending_approval' | 'approved' | 'rejected';
export type OmnichannelEntityType =
  | 'invoice'
  | 'quote'
  | 'appointment'
  | 'support_ticket'
  | 'sales_order'
  | 'contact';
export type OmnichannelThreadStatus = 'open' | 'pending_customer' | 'resolved' | 'archived';
export type OmnichannelLocale = 'it-CH' | 'de-CH' | 'fr-CH' | 'en' | 'it-IT';
export type OmnichannelButtonType = 'quick_reply' | 'url';
export type OmnichannelAssignedFilter = string;
export type OmnichannelJurisdiction = 'CH' | 'IT' | 'INTL';
export type OmnichannelAliasStatus = 'registered' | 'unregistered' | 'not_applicable';

export const OMNICHANNEL_CHANNEL_TYPES: readonly OmnichannelChannelType[] = [
  'whatsapp_cloud_api_meta',
  'telegram_bot',
  'sms_swisscom',
  'sms_skebby',
  'sms_twilio',
];
export const OMNICHANNEL_LOCALES: readonly OmnichannelLocale[] = ['it-CH', 'de-CH', 'fr-CH', 'en', 'it-IT'];
export const OMNICHANNEL_CATEGORIES: readonly OmnichannelTemplateCategory[] = ['utility', 'authentication', 'marketing'];
export const OMNICHANNEL_HEADER_MEDIA_TYPES: readonly OmnichannelHeaderMediaType[] = ['none', 'document_pdf', 'image'];
export const OMNICHANNEL_APPROVAL_STATUSES: readonly OmnichannelApprovalStatus[] = [
  'draft',
  'pending_approval',
  'approved',
  'rejected',
];
export const OMNICHANNEL_THREAD_STATUSES: readonly OmnichannelThreadStatus[] = [
  'open',
  'pending_customer',
  'resolved',
  'archived',
];
export const OMNICHANNEL_BUTTON_IDS: readonly string[] = [
  'CONFIRM_APPOINTMENT',
  'RESCHEDULE_APPOINTMENT',
  'PAY_NOW_TWINT_STRIPE',
  'CONFIRM_ORDER',
];

export interface OmnichannelAccount {
  id: string;
  channel_type: OmnichannelChannelType;
  display_name: string;
  waba_phone_number_id: string | null;
  waba_business_account_id: string | null;
  telegram_bot_username: string | null;
  alphanumeric_sender_id: string | null;
  agcom_alias_registration_code: string | null;
  opt_out_keywords: string[];
  fallback_delay_minutes: number;
  is_active: boolean;
  is_default_for_channel: boolean;
  has_credentials: boolean;
  webhook_url: string | null;
  created_at: string | null;
}

export interface OmnichannelCredentials {
  access_token?: string;
  bot_token?: string;
  api_key?: string;
  api_secret?: string;
  account_sid?: string;
  auth_token?: string;
  username?: string;
  password?: string;
}

export interface OmnichannelAccountPayload {
  channel_type: OmnichannelChannelType;
  display_name: string;
  waba_phone_number_id?: string | null;
  waba_business_account_id?: string | null;
  telegram_bot_username?: string | null;
  alphanumeric_sender_id?: string | null;
  agcom_alias_registration_code?: string | null;
  opt_out_keywords?: string[];
  fallback_delay_minutes?: number;
  is_active?: boolean;
  is_default_for_channel?: boolean;
  credentials?: OmnichannelCredentials;
  webhook_secret?: string;
  verify_token?: string;
}

export interface OmnichannelConnectionTest {
  ok: boolean;
  message: string;
}

export interface OmnichannelPlaceholder {
  index: number;
  key: string;
  label: string;
  source: string;
}

export interface OmnichannelButton {
  id: string;
  type: OmnichannelButtonType;
  label: string;
  url?: string | null;
}

export interface OmnichannelTemplate {
  id: string;
  account_id: string;
  template_code: string;
  external_template_name: string | null;
  category: OmnichannelTemplateCategory;
  locale_code: OmnichannelLocale;
  header_media_type: OmnichannelHeaderMediaType;
  body_text: string;
  body_placeholders_schema: OmnichannelPlaceholder[];
  interactive_buttons: OmnichannelButton[];
  approval_status: OmnichannelApprovalStatus;
  is_active: boolean;
}

export interface OmnichannelTemplatePayload {
  account_id: string;
  template_code: string;
  external_template_name?: string | null;
  category: OmnichannelTemplateCategory;
  locale_code: OmnichannelLocale;
  header_media_type: OmnichannelHeaderMediaType;
  body_text: string;
  body_placeholders_schema: OmnichannelPlaceholder[];
  interactive_buttons: OmnichannelButton[];
  approval_status: OmnichannelApprovalStatus;
  is_active: boolean;
}

export interface OmnichannelTemplateFilter {
  account_id?: string;
  locale_code?: OmnichannelLocale;
  category?: OmnichannelTemplateCategory;
  approval_status?: OmnichannelApprovalStatus;
  page?: number;
  per_page?: number;
}

export interface OmnichannelPreviewRequest {
  template_id?: string;
  body_text?: string;
  interactive_buttons?: OmnichannelButton[];
  variables: Record<string, string>;
}

export interface OmnichannelPreviewButton {
  id: string;
  type: OmnichannelButtonType;
  label: string;
  url: string | null;
}

export interface OmnichannelPreview {
  rendered_body: string;
  buttons: OmnichannelPreviewButton[];
}

export interface OmnichannelThread {
  id: string;
  contact_id: string | null;
  contact_name: string | null;
  recipient_phone_e164: string | null;
  recipient_telegram_chat_id: string | null;
  linked_entity_type: OmnichannelEntityType | null;
  linked_entity_id: string | null;
  linked_entity_label: string | null;
  preferred_channel: OmnichannelChannelType | null;
  assigned_user_id: string | null;
  assigned_user_name: string | null;
  status: OmnichannelThreadStatus;
  unread_count: number;
  last_message_at: string | null;
  last_message_preview: string | null;
  last_message_status: OmnichannelDeliveryStatus | null;
  created_at: string | null;
}

export interface OmnichannelMessage {
  id: string;
  thread_id: string;
  account_id: string | null;
  template_id: string | null;
  channel_type: OmnichannelChannelType;
  direction: OmnichannelDirection;
  external_message_id: string | null;
  sender_identifier: string | null;
  recipient_identifier: string | null;
  message_body: string;
  attachment_document_type: string | null;
  has_attachment: boolean;
  interactive_payload: Record<string, unknown> | null;
  delivery_status: OmnichannelDeliveryStatus;
  failure_reason: string | null;
  is_fallback_attempt: boolean;
  is_system: boolean;
  parent_message_id: string | null;
  cost_credits_used: string | number | null;
  queued_at: string | null;
  sent_at: string | null;
  delivered_at: string | null;
  read_at: string | null;
  replied_at: string | null;
  created_at: string | null;
}

export interface OmnichannelThreadFilter {
  status?: OmnichannelThreadStatus;
  channel_type?: OmnichannelChannelType;
  assigned?: OmnichannelAssignedFilter;
  linked_entity_type?: OmnichannelEntityType;
  linked_entity_id?: string;
  search?: string;
  page?: number;
  per_page?: number;
}

export interface OmnichannelAssignee {
  id: string;
  name: string;
}

export interface OmnichannelConsent {
  id: string;
  contact_id: string | null;
  phone_e164: string;
  channel_type: OmnichannelChannelType;
  utility_opt_in: boolean;
  marketing_opt_in: boolean;
  opted_out_at: string | null;
  opt_out_reason: string | null;
  consent_source: string;
  recorded_at: string | null;
}

export interface OmnichannelConsentPayload {
  contact_id?: string | null;
  phone_e164: string;
  channel_type: OmnichannelChannelType;
  utility_opt_in: boolean;
  marketing_opt_in: boolean;
  consent_source: string;
}

export interface OmnichannelCompliance {
  jurisdiction: OmnichannelJurisdiction;
  strategy: 'ch_ufcom_lcsl' | 'it_agcom' | 'generic';
  utility_allowed: boolean;
  marketing_allowed: boolean;
  opted_out: boolean;
  alias_status: OmnichannelAliasStatus;
  warnings: string[];
  consents: OmnichannelConsent[];
}

export interface OmnichannelDispatchRequest {
  template_id: string;
  entity_type: OmnichannelEntityType;
  entity_id: string;
  recipient_phone?: string | null;
  account_id?: string | null;
  variables?: Record<string, string>;
  attach_pdf?: boolean;
  include_payment_link?: boolean;
}

export interface OmnichannelEntityContext {
  thread: OmnichannelThread | null;
  messages: OmnichannelMessage[];
  recipient_phone: string | null;
  contact_name: string | null;
  document_available: boolean;
  payment_link_available: boolean;
  variables: Record<string, string>;
  templates: OmnichannelTemplate[];
}

export interface OmnichannelChannelStats {
  channel_type: OmnichannelChannelType;
  sent: number;
  delivered: number;
  read: number;
  failed: number;
}

export interface OmnichannelAnalytics {
  totals: {
    sent: number;
    delivered: number;
    read: number;
    failed: number;
    replied: number;
    inbound: number;
    fallbacks: number;
    credits: number;
  };
  by_channel: OmnichannelChannelStats[];
  delivery_rate: number;
  read_rate: number;
  open_threads: number;
  unread_threads: number;
}

/** Payload of the `.omnichannel.message.received` realtime event. */
export interface OmnichannelMessageReceivedEvent {
  thread_id: string;
  message: OmnichannelMessage;
}

/** Payload of the `.omnichannel.delivery.updated` realtime event. */
export interface OmnichannelDeliveryUpdatedEvent {
  thread_id: string;
  message_id: string;
  delivery_status: OmnichannelDeliveryStatus;
  delivered_at: string | null;
  read_at: string | null;
  failure_reason: string | null;
}
