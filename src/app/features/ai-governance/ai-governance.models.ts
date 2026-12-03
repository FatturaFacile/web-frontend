/** Contracts of `/api/v1/ai-governance` (Mod 208: AI governance, reversible PII pseudonymisation proxy, sovereign LLM router, token budgets). */

export interface Envelope<T, M = Record<string, unknown>> {
  success: boolean;
  message: string;
  data: T;
  meta?: M;
}

export interface PageMeta {
  current_page: number;
  per_page: number;
  total: number;
  last_page: number;
}

export type DataSensitivityClass =
  'public' | 'internal' | 'confidential' | 'restricted_hr_health_legal';
export type FeatureCode = 'ocr' | 'copilot' | 'email_drafting' | 'rag' | 'accounting_assistant';
export type BudgetFeatureCode = FeatureCode | 'all';
export type ActionCategory = 'none' | 'accounting' | 'tax' | 'hr';
export type RedactionMode = 'strict' | 'balanced' | 'audit_only';
export type RegionCode = 'CH' | 'EU' | 'US';
export type PolicyRegion = 'CH' | 'EU' | 'GLOBAL';
export type LlmProvider =
  'ollama' | 'vllm' | 'azure_openai_ch_north' | 'vertex_ai_eu' | 'anthropic_eu' | 'openai_zdr';
export type AuditStatus =
  | 'completed'
  | 'blocked_budget'
  | 'blocked_opt_out'
  | 'blocked_sovereignty_policy'
  | 'pending_hitl_approval'
  | 'hitl_approved'
  | 'hitl_rejected'
  | 'error';
export type HitlStatus = 'not_required' | 'pending' | 'approved' | 'rejected';
export type OptOutSubjectType = 'user' | 'customer' | 'supplier' | 'employee';
export type BudgetLevel = 'user' | 'department' | 'feature' | 'tenant';
export type PiiEntityType =
  | 'IBAN'
  | 'AVS'
  | 'UID'
  | 'CF'
  | 'PIVA'
  | 'EMAIL'
  | 'PHONE'
  | 'CARD'
  | 'DOB'
  | 'IP'
  | 'ADDR'
  | 'PER'
  | 'ORG';

export interface PiiEntityRule {
  enabled: boolean;
  patterns: string[];
}

export interface AiPolicy {
  id: string;
  is_ai_enabled: boolean;
  default_redaction_mode: RedactionMode;
  vault_ttl_seconds: number;
  require_hitl_for_accounting: boolean;
  require_hitl_for_tax: boolean;
  require_hitl_for_hr: boolean;
  zero_data_retention_enforced: boolean;
  allowed_regions: PolicyRegion[];
  pii_entity_rules: Record<string, PiiEntityRule>;
  updated_at: string | null;
}

export type AiPolicyUpdate = Partial<Omit<AiPolicy, 'id' | 'updated_at'>>;

export interface RoutingRule {
  id: string;
  data_sensitivity_class: DataSensitivityClass;
  feature_module: FeatureCode | null;
  primary_provider: LlmProvider;
  fallback_provider: LlmProvider | null;
  model_name: string;
  endpoint_url: string | null;
  region_code: RegionCode;
  is_sovereign_local: boolean;
  zero_data_retention: boolean;
  fallback_model_name: string | null;
  fallback_endpoint_url: string | null;
  fallback_region_code: RegionCode | null;
  fallback_zero_data_retention: boolean;
  has_api_key: boolean;
  max_tokens_per_request: number;
  temperature_cap: number;
  is_active: boolean;
  is_sovereign: boolean;
}

/** Write payload of a rule; `api_key` is write only and an empty one keeps the stored key. */
export interface RoutingRuleInput {
  data_sensitivity_class: DataSensitivityClass;
  feature_module?: FeatureCode | null;
  primary_provider: LlmProvider;
  fallback_provider?: LlmProvider | null;
  model_name: string;
  endpoint_url?: string | null;
  region_code?: RegionCode | null;
  is_sovereign_local?: boolean;
  zero_data_retention?: boolean;
  fallback_model_name?: string | null;
  fallback_endpoint_url?: string | null;
  fallback_region_code?: RegionCode | null;
  fallback_zero_data_retention?: boolean;
  api_key?: string | null;
  max_tokens_per_request?: number;
  temperature_cap?: number;
  is_active?: boolean;
}

export interface ConnectionProbe {
  which: 'primary' | 'fallback';
  ok: boolean;
  provider: LlmProvider;
  model: string;
  latency_ms: number | null;
  error: string | null;
}

export interface ConnectionTest {
  ok: boolean;
  results: ConnectionProbe[];
}

export interface BudgetUsage {
  tokens: number;
  cost: number;
  token_percent: number | null;
  cost_percent: number | null;
  percent: number;
  state: 'ok' | 'warning' | 'exceeded';
}

export interface Budget {
  id: string;
  level: BudgetLevel;
  user_id: string | null;
  department_id: string | null;
  feature_code: BudgetFeatureCode;
  period_type: string;
  currency: 'CHF' | 'EUR';
  monthly_token_limit: number | null;
  monthly_cost_limit: string | null;
  alert_threshold_percent: number;
  hard_cap_enabled: boolean;
  last_alert_sent_at: string | null;
  usage: BudgetUsage;
}

export interface BudgetInput {
  user_id?: string | null;
  department_id?: string | null;
  feature_code?: BudgetFeatureCode;
  currency: 'CHF' | 'EUR';
  monthly_token_limit?: number | null;
  monthly_cost_limit?: number | null;
  alert_threshold_percent?: number;
  hard_cap_enabled?: boolean;
}

export interface BreakdownRow {
  key: string | null;
  tokens: number;
  cost: number;
  requests: number;
  user_name?: string | null;
}

export interface FinOpsSummary {
  billing_period: string;
  currency: 'CHF' | 'EUR';
  totals: {
    tokens: number;
    input_tokens: number;
    output_tokens: number;
    cost: number;
    requests: number;
  };
  pii_entities_redacted: number;
  traffic: {
    routed_requests: number;
    sovereign_requests: number;
    cloud_requests: number;
    sovereign_percent: number;
    cloud_percent: number;
  };
  blocked_requests: number;
  pending_hitl: number;
  by_feature: BreakdownRow[];
  by_department: BreakdownRow[];
  by_user: BreakdownRow[];
  by_model: BreakdownRow[];
  budgets: Omit<Budget, 'period_type' | 'last_alert_sent_at'>[];
}

export interface AuditLog {
  id: string;
  chain_sequence: number;
  previous_hash: string;
  payload_hash: string;
  user_id: string | null;
  correlation_id: string;
  feature_code: FeatureCode;
  data_sensitivity_class: DataSensitivityClass;
  action_category: ActionCategory;
  provider_used: string | null;
  model_used: string | null;
  region_code: string | null;
  is_sovereign_route: boolean;
  pii_entities_detected_count: number;
  pii_entity_types_summary: Record<string, number>;
  prompt_sanitized_preview: string | null;
  response_sanitized_preview: string | null;
  status: AuditStatus;
  requires_hitl: boolean;
  hitl_status: HitlStatus;
  hitl_reviewed_by: string | null;
  hitl_reviewed_at: string | null;
  hitl_notes: string | null;
  latency_ms: number;
  created_at: string | null;
  content_intact: boolean;
}

export interface AuditFilters {
  status?: AuditStatus | null;
  hitl_status?: HitlStatus | null;
  feature_code?: FeatureCode | null;
  q?: string | null;
  page?: number;
  per_page?: number;
}

export interface ChainVerification {
  valid: boolean;
  checked: number;
  broken_at: number | null;
}

export interface OptOut {
  id: string;
  subject_type: OptOutSubjectType;
  subject_id: string;
  reason: string | null;
  opted_out_by: string | null;
  opted_out_at: string;
  revoked_at: string | null;
  is_active: boolean;
}

export interface OptOutStatus {
  opted_out: boolean;
  opt_out: OptOut | null;
}

export interface RedactionEntity {
  token: string;
  type: PiiEntityType;
  occurrences: number;
}

export interface RedactionPreview {
  original: string;
  redacted: string;
  redaction_mode: RedactionMode;
  entities: RedactionEntity[];
  counts: Record<string, number>;
  entity_count: number;
  routing: {
    allowed: boolean;
    reason: string | null;
    route: {
      provider: LlmProvider;
      model: string;
      region_code: RegionCode;
      is_sovereign_local: boolean;
      zero_data_retention: boolean;
      is_sovereign: boolean;
    } | null;
  };
  requires_hitl: boolean;
  action_category: ActionCategory;
}

export interface RedactionRequest {
  text: string;
  data_sensitivity_class?: DataSensitivityClass | null;
  feature_code?: FeatureCode | null;
  redaction_mode?: RedactionMode | null;
  action_category?: ActionCategory | null;
}

export interface GovernanceOptions {
  sensitivity_classes: DataSensitivityClass[];
  features: FeatureCode[];
  budget_features: BudgetFeatureCode[];
  action_categories: ActionCategory[];
  redaction_modes: RedactionMode[];
  regions: RegionCode[];
  pii_entity_types: PiiEntityType[];
  providers: { value: LlmProvider; is_local: boolean; default_region: RegionCode }[];
}
