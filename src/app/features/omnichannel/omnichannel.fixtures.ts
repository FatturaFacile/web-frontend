import { signal } from '@angular/core';
import {
  OmnichannelCompliance,
  OmnichannelDeliveryUpdatedEvent,
  OmnichannelEntityContext,
  OmnichannelMessage,
  OmnichannelMessageReceivedEvent,
  OmnichannelTemplate,
  OmnichannelThread,
} from './models/omnichannel.models';

/** Fixtures shared by the specs of the omnichannel feature. */
export function message(overrides: Partial<OmnichannelMessage> = {}): OmnichannelMessage {
  return {
    id: 'm-1',
    thread_id: 't-1',
    account_id: 'acc-1',
    template_id: null,
    channel_type: 'whatsapp_cloud_api_meta',
    direction: 'outbound',
    external_message_id: null,
    sender_identifier: 'ACME',
    recipient_identifier: '+41791234567',
    message_body: 'Your invoice FA-1 is ready',
    attachment_document_type: null,
    has_attachment: false,
    interactive_payload: null,
    delivery_status: 'sent',
    failure_reason: null,
    is_fallback_attempt: false,
    is_system: false,
    parent_message_id: null,
    cost_credits_used: null,
    queued_at: '2026-12-01T10:00:00Z',
    sent_at: '2026-12-01T10:00:01Z',
    delivered_at: null,
    read_at: null,
    replied_at: null,
    created_at: '2026-12-01T10:00:00Z',
    ...overrides,
  };
}

export function template(overrides: Partial<OmnichannelTemplate> = {}): OmnichannelTemplate {
  return {
    id: 'tpl-1',
    account_id: 'acc-1',
    template_code: 'invoice_qr_bill',
    external_template_name: 'invoice_qr_bill_it',
    category: 'utility',
    locale_code: 'it-CH',
    header_media_type: 'document_pdf',
    body_text: 'Fattura {{1}} di {{2}} CHF',
    body_placeholders_schema: [
      { index: 1, key: 'number', label: 'Numero', source: 'invoice.number' },
      { index: 2, key: 'total', label: 'Totale', source: 'invoice.total' },
    ],
    interactive_buttons: [{ id: 'PAY_NOW_TWINT_STRIPE', type: 'quick_reply', label: 'Paga ora' }],
    approval_status: 'approved',
    is_active: true,
    ...overrides,
  };
}

export function thread(overrides: Partial<OmnichannelThread> = {}): OmnichannelThread {
  return {
    id: 't-1',
    contact_id: 'c-1',
    contact_name: 'Anna Rossi',
    recipient_phone_e164: '+41791234567',
    recipient_telegram_chat_id: null,
    linked_entity_type: 'invoice',
    linked_entity_id: 'inv-1',
    linked_entity_label: 'FA-1',
    preferred_channel: 'whatsapp_cloud_api_meta',
    assigned_user_id: null,
    assigned_user_name: null,
    status: 'open',
    unread_count: 2,
    last_message_at: '2026-12-01T10:00:00Z',
    last_message_preview: 'Thanks',
    last_message_status: 'delivered',
    created_at: '2026-12-01T09:00:00Z',
    ...overrides,
  };
}

export function context(overrides: Partial<OmnichannelEntityContext> = {}): OmnichannelEntityContext {
  return {
    thread: thread(),
    messages: [message()],
    recipient_phone: '+41791234567',
    contact_name: 'Anna Rossi',
    document_available: true,
    payment_link_available: true,
    variables: { '1': 'FA-1', '2': '120.00' },
    templates: [template()],
    ...overrides,
  };
}

export function compliance(overrides: Partial<OmnichannelCompliance> = {}): OmnichannelCompliance {
  return {
    jurisdiction: 'CH',
    strategy: 'ch_ufcom_lcsl',
    utility_allowed: true,
    marketing_allowed: false,
    opted_out: false,
    alias_status: 'not_applicable',
    warnings: ['omnichannel.compliance.marketing_opt_in_required'],
    consents: [],
    ...overrides,
  };
}

/** Stand-in of OmnichannelRealtimeService with writable signals. */
export function realtimeStub() {
  return {
    connected: signal(false),
    lastMessage: signal<OmnichannelMessageReceivedEvent | null>(null),
    lastDeliveryUpdate: signal<OmnichannelDeliveryUpdatedEvent | null>(null),
    unreadDelta: signal(0),
    start: () => Promise.resolve(),
    stop: () => undefined,
    resetUnreadDelta: () => undefined,
  };
}
