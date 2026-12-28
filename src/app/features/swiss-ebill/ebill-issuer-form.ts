import {
  EBILL_PAYLOAD_VERSIONS,
  EBILL_PROTOCOLS,
  EBILL_PROVIDERS,
  EBILL_WEBHOOK_AUTH_MODES,
} from '@core';
import { req, ResourceField, rf } from '@shared';

/** Edit form of an issuer. The secrets are never returned by the API: left empty, the stored ones are kept. */
export const EBILL_ISSUER_FIELDS: readonly ResourceField[] = [
  req(rf.text('issuer_name', { maxLength: 120 })),
  rf.text('biller_id', { maxLength: 30 }),
  rf.bool('ebill_enabled'),
  req(rf.select('provider', EBILL_PROVIDERS)),
  req(rf.select('channel_protocol', EBILL_PROTOCOLS)),
  rf.text('api_base_url', { maxLength: 255 }),
  rf.text('client_id', { maxLength: 190 }),
  rf.text('client_secret', { maxLength: 2000, secret: true }),
  rf.textarea('signing_certificate_pem', { maxLength: 20_000 }),
  rf.textarea('private_key_pem', { maxLength: 20_000, secret: true }),
  req(rf.select('webhook_auth_mode', EBILL_WEBHOOK_AUTH_MODES)),
  rf.text('webhook_secret', { maxLength: 200, secret: true }),
  rf.text('webhook_mtls_fingerprint', { maxLength: 128 }),
  rf.bool('auto_send_on_invoice_issue'),
  rf.bool('attach_courtesy_pdf'),
  req(rf.select('default_ebinterface_version', EBILL_PAYLOAD_VERSIONS)),
];
