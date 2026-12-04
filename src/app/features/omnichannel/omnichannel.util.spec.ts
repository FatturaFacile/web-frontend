import { describe, expect, it } from 'vitest';
import { OmnichannelMessage } from './models/omnichannel.models';
import { applyDeliveryUpdate, channelFamily, channelIcon, entityRoute, placeholderIndexes, renderBody, statusColor, tickKind } from './omnichannel.util';

const message: OmnichannelMessage = {
  id: 'm1',
  thread_id: 't1',
  account_id: 'a1',
  template_id: null,
  channel_type: 'whatsapp_cloud_api_meta',
  direction: 'outbound',
  external_message_id: null,
  sender_identifier: 'ACME',
  recipient_identifier: '+41791234567',
  message_body: 'Hi',
  attachment_document_type: null,
  has_attachment: false,
  interactive_payload: null,
  delivery_status: 'sent',
  failure_reason: null,
  is_fallback_attempt: false,
  is_system: false,
  parent_message_id: null,
  cost_credits_used: null,
  queued_at: null,
  sent_at: '2026-12-01T10:00:00Z',
  delivered_at: null,
  read_at: null,
  replied_at: null,
  created_at: '2026-12-01T10:00:00Z',
};

describe('omnichannel util', () => {
  it('maps the delivery status to the WhatsApp style ticks', () => {
    expect(tickKind('queued')).toBe('pending');
    expect(tickKind('sent')).toBe('single');
    expect(tickKind('delivered')).toBe('double');
    expect(tickKind('read')).toBe('double-read');
    expect(tickKind('replied')).toBe('double-read');
    expect(tickKind('failed')).toBe('failed');
    expect(tickKind('fallback_triggered')).toBe('none');
  });

  it('resolves the channel family and icon', () => {
    expect(channelFamily('whatsapp_cloud_api_meta')).toBe('whatsapp');
    expect(channelFamily('telegram_bot')).toBe('telegram');
    expect(channelFamily('sms_skebby')).toBe('sms');
    expect(channelIcon('telegram_bot')).toContain('telegram');
  });

  it('colours the statuses', () => {
    expect(statusColor('read')).toBe('blue');
    expect(statusColor('failed')).toBe('red');
    expect(statusColor('queued')).toBe('gold');
  });

  it('renders placeholders and keeps the unknown ones visible', () => {
    expect(renderBody('Invoice {{1}} due {{2}}', { '1': 'FA-1' })).toBe('Invoice FA-1 due {{2}}');
    expect(placeholderIndexes('{{2}} and {{1}} and {{2}}')).toEqual([1, 2]);
  });

  it('merges a delivery receipt into a message without losing earlier timestamps', () => {
    const updated = applyDeliveryUpdate(message, {
      delivery_status: 'delivered',
      delivered_at: '2026-12-01T10:01:00Z',
      read_at: null,
      failure_reason: null,
    });

    expect(updated.delivery_status).toBe('delivered');
    expect(updated.delivered_at).toBe('2026-12-01T10:01:00Z');
    expect(updated.sent_at).toBe(message.sent_at);
  });

  it('links entities to their list page', () => {
    expect(entityRoute('invoice', 'x')).toEqual(['/sales/invoices']);
    expect(entityRoute('appointment', 'x')).toEqual(['/appointments']);
    expect(entityRoute('support_ticket', 'x')).toBeNull();
    expect(entityRoute(null, null)).toBeNull();
  });
});
