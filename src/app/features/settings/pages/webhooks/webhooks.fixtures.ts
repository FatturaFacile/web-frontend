import type { ExtraRecord } from '@core';
import type { WebhookCatalog } from './webhooks.types';

export const meta = { current_page: 1, from: 1, last_page: 1, per_page: 20, to: 1, total: 1 };

export const endpointRecord = (patch: Record<string, unknown> = {}): ExtraRecord => ({
  id: 'e-1',
  name: 'Data warehouse',
  url: 'https://hooks.example.com/ff',
  description: null,
  status: 'active',
  events: ['invoicing.invoice.posted'],
  payload_version: 'v1',
  secret_hint: 'ab12',
  secret: null,
  consecutive_failures: 0,
  disabled_reason: null,
  last_success_at: null,
  last_failure_at: null,
  ...patch,
});

export const deliveryRecord = (patch: Record<string, unknown> = {}): ExtraRecord => ({
  id: 'd-1',
  webhook_endpoint_id: 'e-1',
  event_name: 'invoicing.invoice.posted',
  status: 'dead',
  attempts: 8,
  is_test: false,
  last_response_code: 500,
  last_error: null,
  last_duration_ms: 120,
  delivered_at: null,
  created_at: '2026-12-04T10:00:00+00:00',
  ...patch,
});

export const deliveryDetail = (): ExtraRecord =>
  deliveryRecord({
    payload: { id: 'evt_1', type: 'invoicing.invoice.posted', data: { invoice_number: 'FT-1' } },
    attempt_log: [
      { attempt_number: 1, succeeded: false, response_code: 500, duration_ms: 120, error: null, response_excerpt: '{"error":"boom"}', created_at: null },
    ],
  });

export const catalog = (): WebhookCatalog => ({
  events: [
    { name: 'invoicing.invoice.posted', label: 'Invoice posted', module: 'invoicing', description: 'An invoice was issued', data_fields: {} },
    { name: 'invoicing.credit_note.posted', label: 'Credit note posted', module: 'invoicing', description: 'A credit note was issued', data_fields: {} },
    { name: 'treasury.collection.received', label: 'Collection received', module: 'treasury', description: 'A payment arrived', data_fields: {} },
  ],
  signature: { header: 'X-FF-Webhook-Signature', format: 't=..,v1=..', plain_signature: { header: 'X-Webhook-Signature', format: 'sha256=..' } },
});
