import { of } from 'rxjs';
import { vi } from 'vitest';
import {
  AiConnectivityResult,
  AiConsumption,
  AiProviderCatalogEntry,
  AiRoutingMeta,
  AiRoutingPolicy,
} from '@core';

export const wrap = <T>(data: T, meta?: unknown) =>
  of({ success: true, message: 'ok', data, meta });

export function catalogEntry(
  provider: AiProviderCatalogEntry['provider'],
  local: boolean,
  embeddings = true,
): AiProviderCatalogEntry {
  return {
    provider,
    is_local: local,
    requires_api_key: !local,
    supports_embeddings: embeddings,
    default_base_url: local ? 'http://localhost:11434' : 'https://api.example.com',
    model_presets: [`${provider}-model`],
  };
}

export const META: AiRoutingMeta = {
  capabilities: [
    'ChatCopilot',
    'DocumentVisionOcr',
    'TextEmbeddingsRag',
    'CodeAndFormulaGeneration',
    'AnomalyClassification',
  ],
  missing_capabilities: [],
  providers: [
    catalogEntry('GoogleGemini', false),
    catalogEntry('OpenAi', false),
    catalogEntry('AnthropicClaude', false, false),
    catalogEntry('LocalOllama', true),
    catalogEntry('LocalVllm', true),
  ],
  residency_modes: ['CloudAllowed', 'EuChRegionOnly', 'StrictLocalOnPremiseOnly'],
  currencies: ['CHF', 'EUR', 'USD'],
};

export function policy(changes: Partial<AiRoutingPolicy> = {}): AiRoutingPolicy {
  return {
    id: 'p-1',
    task_capability: 'ChatCopilot',
    primary_provider: 'LocalOllama',
    model_identifier: 'llama3.3:70b',
    endpoint_base_url: 'http://gpu01:11434',
    has_api_key: false,
    api_key_last4: null,
    fallback_provider: null,
    fallback_model_identifier: null,
    fallback_endpoint_base_url: null,
    has_fallback_api_key: false,
    data_residency_mode: 'CloudAllowed',
    enable_pii_scrubbing_before_cloud_call: true,
    monthly_token_budget_cap_amount: '250.00',
    budget_currency: 'CHF',
    degrade_to_local_on_budget_exceeded: true,
    is_active: true,
    updated_at: null,
    ...changes,
  };
}

export function consumption(changes: Partial<AiConsumption> = {}): AiConsumption {
  return {
    period: { from: '2027-02-01', to: '2027-02-10' },
    totals: {
      invocations: 4,
      input_tokens: 4000,
      output_tokens: 1100,
      total_tokens: 5100,
      estimated_cost: '1.130000',
      currency: 'CHF',
      average_latency_ms: 667,
      pii_redacted_count: 5,
      cache_hits: 1,
      cache_hit_rate: 25,
    },
    budget: {
      monthly_cap: '250.00',
      currency: 'CHF',
      month_spend: '1.130000',
      utilization_percent: 0.45,
      exceeded: false,
      degrade_to_local_on_budget_exceeded: true,
      data_residency_mode: 'CloudAllowed',
    },
    by_capability: [
      {
        key: 'ChatCopilot',
        invocations: 3,
        input_tokens: 2000,
        output_tokens: 1000,
        estimated_cost: '1.130000',
        currency: 'CHF',
        pii_redacted_count: 5,
      },
    ],
    by_provider: [],
    by_model: [],
    by_status: [],
    daily: [
      {
        key: '2027-02-10',
        date: '2027-02-10',
        invocations: 4,
        input_tokens: 4000,
        output_tokens: 1100,
        estimated_cost: '1.130000',
        currency: 'CHF',
        pii_redacted_count: 5,
      },
    ],
    ...changes,
  };
}

export const okResult: AiConnectivityResult = {
  ok: true,
  provider: 'LocalOllama',
  model: 'llama3.3:70b',
  reachable: true,
  model_available: true,
  latency_ms: 42,
  error_code: null,
  available_models: ['llama3.3:70b'],
};

/** Stand-in of the translation service: keys come back unchanged so the specs can assert on them. */
export function translateSpy() {
  return {
    instant: vi.fn((key: string) => key),
    translate: vi.fn((key: string) => key),
  };
}
