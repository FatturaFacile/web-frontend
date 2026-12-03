import { signal } from '@angular/core';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { PlgCatalogPlugin, PlgConfigSchema, PlgExecution, PlgInstalledPlugin } from '@core';

/** Stand-in of the translation service: keys come back unchanged so the specs can assert on them. */
export function translateSpy(texts: Record<string, string> = {}) {
  const translate = (key: string) => texts[key] ?? key;

  return {
    instant: vi.fn(translate),
    translate: vi.fn(translate),
    currentLanguage: signal('en'),
    setLanguage: vi.fn(() => Promise.resolve({})),
  };
}

export const wrap = <T>(data: T) => of({ success: true, message: 'ok', data });

export const paged = <T>(data: T[], total = data.length, page = 1, perPage = 9) =>
  of({
    success: true,
    message: 'ok',
    data,
    meta: {
      current_page: page,
      per_page: perPage,
      total,
      last_page: Math.max(1, Math.ceil(total / perPage)),
    },
  });

export const PLUGIN_PREFIX = 'PLG.com_example_invoice-notes.';

/** The configuration schema of the test plugin: a secret, a select, an integer, a switch, an e-mail and an HTTPS address. */
export function schemaFixture(): PlgConfigSchema {
  return {
    type: 'object',
    required: ['token', 'account'],
    properties: {
      token: { type: 'string', title: 'field_token', minLength: 8, 'x-secret': true },
      account: {
        type: 'string',
        title: 'field_account',
        description: 'field_account_help',
        pattern: '^[0-9]{4}$',
      },
      mode: { type: 'string', title: 'field_mode', enum: ['basic', 'advanced'], default: 'basic' },
      retries: { type: 'integer', title: 'field_retries', minimum: 1, maximum: 5, default: 3 },
      notify: { type: 'boolean', title: 'field_notify', default: true },
      mail: { type: 'string', title: 'field_mail', format: 'email' },
      endpoint: { type: 'string', title: 'field_endpoint', format: 'uri' },
    },
  };
}

export function catalogPlugin(changes: Partial<PlgCatalogPlugin> = {}): PlgCatalogPlugin {
  return {
    plugin_id: 'com.example.invoice-notes',
    name: 'Invoice Notes',
    description: 'Adds notes to issued invoices.',
    version: '1.2.0',
    author: 'Example Developer',
    license: 'MIT',
    category: 'productivity',
    min_core_version: '1.0.0',
    max_core_version: null,
    is_verified: true,
    package_sha256: 'a'.repeat(64),
    signing_key_fingerprint: 'abcdef0123456789',
    i18n_prefix: PLUGIN_PREFIX,
    required_permissions: [
      { scope: 'ReadInvoices', risk: 'low' },
      { scope: 'ReadBankTransactions', risk: 'medium' },
      { scope: 'WriteGlEntries', risk: 'high' },
      { scope: 'OutboundHttpDomains', risk: 'medium' },
    ],
    allowed_outbound_domains: ['api.example.com', 'cdn.example.com'],
    extension_points: ['dashboard_widget'],
    hooks: ['invoice.issued'],
    ui_slots: ['dashboard.widgets'],
    has_migrations: true,
    locales: ['en', 'it-CH'],
    config_schema: null,
    readme: 'README of Invoice Notes',
    installed: null,
    update_available: false,
    ...changes,
  };
}

export function installedPlugin(changes: Partial<PlgInstalledPlugin> = {}): PlgInstalledPlugin {
  return {
    id: 'i-1',
    plugin_id: 'com.example.invoice-notes',
    name: 'Invoice Notes',
    category: 'productivity',
    is_verified: true,
    i18n_prefix: PLUGIN_PREFIX,
    installed_version: '1.0.0',
    catalog_version: '1.0.0',
    update_available: false,
    is_enabled: true,
    circuit_breaker_state: 'CLOSED',
    health: 'healthy',
    consecutive_failures: 0,
    circuit_opened_at: null,
    installed_at: '2027-03-01T09:00:00+00:00',
    granted_permissions: ['ReadInvoices'],
    allowed_outbound_domains: ['api.example.com'],
    config_schema: null,
    settings: {},
    ...changes,
  };
}

export function execution(changes: Partial<PlgExecution> = {}): PlgExecution {
  return {
    id: 'e-1',
    plugin_id: 'com.example.invoice-notes',
    hook_event_name: 'invoice.issued',
    extension_point: null,
    duration_ms: 12,
    success: true,
    error_log: null,
    executed_at: '2027-03-01T09:00:00+00:00',
    ...changes,
  };
}
