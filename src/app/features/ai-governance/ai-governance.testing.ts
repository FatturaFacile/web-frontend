import { ComponentFixture } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideNzDateFnsAdapter } from 'ng-zorro-antd/core/time';
import { en_US, provideNzI18n } from 'ng-zorro-antd/i18n';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { of } from 'rxjs';
import { icons } from '../../icons-provider';
import {
  AiPolicy,
  AuditLog,
  Budget,
  Envelope,
  FinOpsSummary,
  OptOut,
  PageMeta,
  RedactionPreview,
  RoutingRule,
} from './ai-governance.models';

export const ok = <T>(data: T, meta?: PageMeta) =>
  of<Envelope<T, PageMeta>>({ success: true, message: '', data, meta });

export const q = (fixture: ComponentFixture<unknown>, selector: string): HTMLElement | null =>
  (fixture.nativeElement as HTMLElement).querySelector(selector);
export const all = (fixture: ComponentFixture<unknown>, selector: string): HTMLElement[] =>
  Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>(selector));
export const byId = (fixture: ComponentFixture<unknown>, id: string): HTMLElement | null =>
  q(fixture, `[data-testid="${id}"]`);
/** Modals and drawers render in the overlay container, outside the fixture. */
export const inBody = (id: string): HTMLElement | null =>
  document.body.querySelector<HTMLElement>(`[data-testid="${id}"]`);

export async function settle(fixture: ComponentFixture<unknown>): Promise<void> {
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
}

export function baseProviders(overrides: unknown[] = []): unknown[] {
  return [
    provideRouter([]),
    provideNzIcons(icons),
    provideNzI18n(en_US),
    provideNzDateFnsAdapter(),
    ...overrides,
  ];
}

export const page = (total: number): PageMeta => ({
  current_page: 1,
  per_page: 25,
  total,
  last_page: 1,
});

export function policyFixture(overrides: Partial<AiPolicy> = {}): AiPolicy {
  return {
    id: 'pol-1',
    is_ai_enabled: true,
    default_redaction_mode: 'strict',
    vault_ttl_seconds: 300,
    require_hitl_for_accounting: true,
    require_hitl_for_tax: true,
    require_hitl_for_hr: true,
    zero_data_retention_enforced: false,
    allowed_regions: ['CH', 'EU'],
    pii_entity_rules: {
      IBAN: { enabled: true, patterns: [] },
      PER: { enabled: false, patterns: ['/FF-\\d+/'] },
    },
    updated_at: null,
    ...overrides,
  };
}

export function ruleFixture(overrides: Partial<RoutingRule> = {}): RoutingRule {
  return {
    id: 'rule-1',
    data_sensitivity_class: 'restricted_hr_health_legal',
    feature_module: null,
    primary_provider: 'ollama',
    fallback_provider: null,
    model_name: 'llama3.1:8b',
    endpoint_url: 'http://localhost:11434',
    region_code: 'CH',
    is_sovereign_local: true,
    zero_data_retention: true,
    fallback_model_name: null,
    fallback_endpoint_url: null,
    fallback_region_code: null,
    fallback_zero_data_retention: false,
    has_api_key: false,
    max_tokens_per_request: 4096,
    temperature_cap: 1,
    is_active: true,
    is_sovereign: true,
    ...overrides,
  };
}

export function budgetFixture(overrides: Partial<Budget> = {}): Budget {
  return {
    id: 'bud-1',
    level: 'tenant',
    user_id: null,
    department_id: null,
    feature_code: 'all',
    period_type: 'monthly',
    currency: 'CHF',
    monthly_token_limit: 1000,
    monthly_cost_limit: null,
    alert_threshold_percent: 80,
    hard_cap_enabled: true,
    last_alert_sent_at: null,
    usage: {
      tokens: 850,
      cost: 1.2,
      token_percent: 85,
      cost_percent: null,
      percent: 85,
      state: 'warning',
    },
    ...overrides,
  };
}

export function summaryFixture(): FinOpsSummary {
  return {
    billing_period: '2026-12',
    currency: 'CHF',
    totals: { tokens: 12345, input_tokens: 10000, output_tokens: 2345, cost: 12.5, requests: 40 },
    pii_entities_redacted: 77,
    traffic: {
      routed_requests: 40,
      sovereign_requests: 30,
      cloud_requests: 10,
      sovereign_percent: 75,
      cloud_percent: 25,
    },
    blocked_requests: 3,
    pending_hitl: 2,
    by_feature: [{ key: 'copilot', tokens: 9000, cost: 8, requests: 30 }],
    by_department: [{ key: null, tokens: 12345, cost: 12.5, requests: 40 }],
    by_user: [{ key: 'u1', user_name: 'Anna Verdi', tokens: 5000, cost: 4, requests: 10 }],
    by_model: [{ key: 'llama3.1:8b', tokens: 12345, cost: 0, requests: 40 }],
    budgets: [
      {
        id: 'bud-1',
        level: 'tenant',
        user_id: null,
        department_id: null,
        feature_code: 'all',
        currency: 'CHF',
        monthly_token_limit: 1000,
        monthly_cost_limit: null,
        alert_threshold_percent: 80,
        hard_cap_enabled: true,
        usage: {
          tokens: 850,
          cost: 1,
          token_percent: 85,
          cost_percent: null,
          percent: 85,
          state: 'warning',
        },
      },
      {
        id: 'bud-2',
        level: 'feature',
        user_id: null,
        department_id: null,
        feature_code: 'ocr',
        currency: 'CHF',
        monthly_token_limit: 100,
        monthly_cost_limit: null,
        alert_threshold_percent: 80,
        hard_cap_enabled: true,
        usage: {
          tokens: 100,
          cost: 0,
          token_percent: 100,
          cost_percent: null,
          percent: 100,
          state: 'exceeded',
        },
      },
    ],
  };
}

export function logFixture(overrides: Partial<AuditLog> = {}): AuditLog {
  return {
    id: 'log-1',
    chain_sequence: 1,
    previous_hash: '0'.repeat(64),
    payload_hash: 'a'.repeat(64),
    user_id: 'u1',
    correlation_id: 'corr-1',
    feature_code: 'accounting_assistant',
    data_sensitivity_class: 'confidential',
    action_category: 'accounting',
    provider_used: 'ollama',
    model_used: 'llama3.1:8b',
    region_code: 'CH',
    is_sovereign_route: true,
    pii_entities_detected_count: 3,
    pii_entity_types_summary: { IBAN: 2, PER: 1 },
    prompt_sanitized_preview: 'Pay [IBAN_1] to [PER_1]',
    response_sanitized_preview: 'Done [IBAN_1]',
    status: 'pending_hitl_approval',
    requires_hitl: true,
    hitl_status: 'pending',
    hitl_reviewed_by: null,
    hitl_reviewed_at: null,
    hitl_notes: null,
    latency_ms: 120,
    created_at: '2026-12-03T10:00:00Z',
    content_intact: true,
    ...overrides,
  };
}

export function optOutFixture(overrides: Partial<OptOut> = {}): OptOut {
  return {
    id: 'oo-1',
    subject_type: 'customer',
    subject_id: 'c-1',
    reason: 'Written objection',
    opted_out_by: 'u1',
    opted_out_at: '2026-12-01T09:00:00Z',
    revoked_at: null,
    is_active: true,
    ...overrides,
  };
}

export function previewFixture(overrides: Partial<RedactionPreview> = {}): RedactionPreview {
  return {
    original: 'IBAN CH93 0076 2011 6238 5295 7 Mario Rossi',
    redacted: 'IBAN [IBAN_1] [PER_1]',
    redaction_mode: 'strict',
    entities: [
      { token: '[IBAN_1]', type: 'IBAN', occurrences: 1 },
      { token: '[PER_1]', type: 'PER', occurrences: 1 },
    ],
    counts: { IBAN: 1, PER: 1 },
    entity_count: 2,
    routing: {
      allowed: true,
      reason: null,
      route: {
        provider: 'ollama',
        model: 'llama3.1:8b',
        region_code: 'CH',
        is_sovereign_local: true,
        zero_data_retention: true,
        is_sovereign: true,
      },
    },
    requires_hitl: false,
    action_category: 'none',
    ...overrides,
  };
}
