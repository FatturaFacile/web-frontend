/** Multi-AI and LLM orchestrator (Mod 119): the routing policies, the connectivity test and the consumption telemetry of `/ai-orchestrator/*`. */

export const AI_CAPABILITIES = [
  'ChatCopilot',
  'DocumentVisionOcr',
  'TextEmbeddingsRag',
  'CodeAndFormulaGeneration',
  'AnomalyClassification',
] as const;
export type AiCapability = (typeof AI_CAPABILITIES)[number];

export const AI_PROVIDERS = [
  'GoogleGemini',
  'OpenAi',
  'GitHubCopilotModels',
  'AnthropicClaude',
  'LocalOllama',
  'LocalVllm',
] as const;
export type AiProviderId = (typeof AI_PROVIDERS)[number];

export const AI_RESIDENCY_MODES = [
  'CloudAllowed',
  'EuChRegionOnly',
  'StrictLocalOnPremiseOnly',
] as const;
export type AiResidencyMode = (typeof AI_RESIDENCY_MODES)[number];

export const AI_CURRENCIES = ['CHF', 'EUR', 'USD'] as const;
export type AiCurrency = (typeof AI_CURRENCIES)[number];

export type AiInvocationStatus =
  'Success' | 'DegradedLocal' | 'FallbackSuccess' | 'BlockedBudget' | 'BlockedResidency' | 'Failed';

export interface AiEnvelope<T, M = Record<string, unknown>> {
  success?: boolean;
  message?: string;
  data: T;
  meta?: M;
}

/** A routing policy as the API returns it: the keys are never part of it, only whether one is stored. */
export interface AiRoutingPolicy {
  id: string;
  task_capability: AiCapability;
  primary_provider: AiProviderId;
  model_identifier: string;
  endpoint_base_url: string | null;
  has_api_key: boolean;
  api_key_last4: string | null;
  fallback_provider: AiProviderId | null;
  fallback_model_identifier: string | null;
  fallback_endpoint_base_url: string | null;
  has_fallback_api_key: boolean;
  data_residency_mode: AiResidencyMode;
  enable_pii_scrubbing_before_cloud_call: boolean;
  monthly_token_budget_cap_amount: string | null;
  budget_currency: AiCurrency;
  degrade_to_local_on_budget_exceeded: boolean;
  is_active: boolean;
  updated_at: string | null;
}

/** What the console knows about a provider: its needs and the models it suggests. */
export interface AiProviderCatalogEntry {
  provider: AiProviderId;
  is_local: boolean;
  requires_api_key: boolean;
  supports_embeddings: boolean;
  default_base_url: string;
  model_presets: string[];
}

export interface AiRoutingMeta {
  capabilities: AiCapability[];
  missing_capabilities: AiCapability[];
  providers: AiProviderCatalogEntry[];
  residency_modes: AiResidencyMode[];
  currencies: AiCurrency[];
}

export interface AiPolicyPayload {
  primary_provider: AiProviderId;
  model_identifier: string;
  fallback_provider?: AiProviderId | null;
  fallback_model_identifier?: string | null;
  endpoint_base_url?: string | null;
  api_key?: string | null;
  remove_api_key?: boolean;
  fallback_endpoint_base_url?: string | null;
  fallback_api_key?: string | null;
  remove_fallback_api_key?: boolean;
  data_residency_mode: AiResidencyMode;
  enable_pii_scrubbing_before_cloud_call: boolean;
  is_active: boolean;
}

export interface AiConnectivityPayload {
  task_capability: AiCapability;
  target?: 'primary' | 'fallback';
  provider?: AiProviderId | null;
  model?: string | null;
  endpoint_base_url?: string | null;
  api_key?: string | null;
}

export interface AiConnectivityResult {
  ok: boolean;
  provider: AiProviderId;
  model: string;
  reachable: boolean;
  model_available: boolean;
  latency_ms: number;
  error_code: string | null;
  available_models: string[];
}

export interface AiBudgetPayload {
  monthly_token_budget_cap_amount: number | null;
  budget_currency: AiCurrency;
  degrade_to_local_on_budget_exceeded: boolean;
}

export interface AiConsumptionTotals {
  invocations: number;
  input_tokens: number;
  output_tokens: number;
  total_tokens: number;
  estimated_cost: string;
  currency: AiCurrency;
  average_latency_ms: number;
  pii_redacted_count: number;
  cache_hits: number;
  cache_hit_rate: number;
}

export interface AiConsumptionBudget {
  monthly_cap: string | null;
  currency: AiCurrency;
  month_spend: string;
  utilization_percent: number | null;
  exceeded: boolean;
  degrade_to_local_on_budget_exceeded: boolean;
  data_residency_mode: AiResidencyMode;
}

export interface AiConsumptionRow {
  key?: string;
  date?: string;
  invocations: number;
  input_tokens: number;
  output_tokens: number;
  estimated_cost: string;
  currency: AiCurrency;
  pii_redacted_count: number;
}

export interface AiConsumption {
  period: { from: string; to: string };
  totals: AiConsumptionTotals;
  budget: AiConsumptionBudget;
  by_capability: AiConsumptionRow[];
  by_provider: AiConsumptionRow[];
  by_model: AiConsumptionRow[];
  by_status: AiConsumptionRow[];
  daily: AiConsumptionRow[];
}

export interface AiDispatchPayload {
  task_capability: AiCapability;
  prompt?: string | null;
  system?: string | null;
  texts?: string[];
  temperature?: number | null;
  max_output_tokens?: number | null;
  entities?: { type: 'PERSON' | 'COMPANY' | 'ADDRESS'; value: string }[];
}

export interface AiDispatchResult {
  content: string;
  provider: AiProviderId;
  model: string;
  input_tokens: number;
  output_tokens: number;
  cost: string;
  currency: AiCurrency;
  latency_ms: number;
  pii_redacted_count: number;
  cache_hit: boolean;
  status: AiInvocationStatus;
  fallback_used: boolean;
}

export interface AiRagHit {
  id: string;
  source_entity_type: string;
  source_entity_id: string;
  chunk_index: number;
  chunk_text: string;
  metadata: Record<string, unknown> | null;
  required_rbac_permission: string | null;
  score: number;
}
