/** Operations side of the observability module (issue #261): golden signals, explorer, alerting, SLO and the public status page. */

export type OpsSeverity = 'info' | 'warning' | 'critical';
export type OpsIncidentStatus = 'open' | 'acknowledged' | 'resolved';
export type OpsComponentKey =
  | 'core_api'
  | 'electronic_invoicing'
  | 'authentication'
  | 'background_workers'
  | 'database';
export type OpsComponentStatus = 'operational' | 'degraded' | 'outage' | 'maintenance';
export type OpsSloStatus = 'meeting' | 'at_risk' | 'breached' | 'no_data';
export type OpsChannelType = 'email' | 'webhook' | 'slack' | 'teams';
export type OpsOperator = '>' | '>=' | '<' | '<=' | '=';

export const OPS_ALERT_METRICS = [
  'http_p95_ms',
  'http_p99_ms',
  'http_error_rate',
  'queue_depth',
  'queue_failure_rate',
  'workers_active',
  'db_slow_queries',
  'db_connection_saturation',
  'connectors_down',
  'health_check_failures',
] as const;
export type OpsAlertMetric = (typeof OPS_ALERT_METRICS)[number];

/** Metrics a rule can limit to one company (computed from the endpoint samples of that company). */
export const OPS_TENANT_SCOPABLE_METRICS: readonly OpsAlertMetric[] = [
  'http_p95_ms',
  'http_p99_ms',
  'http_error_rate',
];

export const OPS_COMPONENTS: readonly OpsComponentKey[] = [
  'core_api',
  'electronic_invoicing',
  'authentication',
  'background_workers',
  'database',
];

export interface OpsGoldenStats {
  requests: number;
  requests_per_second: number;
  errors: number;
  error_rate_percent: number;
  p50_ms: number | null;
  p95_ms: number | null;
  p99_ms: number | null;
  jobs: number;
  jobs_failed: number;
  queue_failure_rate_percent: number;
  slow_queries: number;
  cache_hit_ratio: number | null;
  queue_depth: number;
  workers_active: number;
  db_saturation_percent: number | null;
  health_failures: number;
  connectors_down: number;
  memory_mb: number;
  window_seconds: number;
}

export interface OpsSeriesPoint {
  at: string;
  requests_per_second: number;
  error_rate_percent: number;
  p50_ms: number | null;
  p95_ms: number | null;
  p99_ms: number | null;
  queue_depth: number;
  workers_active: number;
  db_saturation_percent: number | null;
}

export interface OpsGoldenSignals {
  window_minutes: number;
  generated_at: string;
  has_data: boolean;
  current: OpsGoldenStats;
  series: OpsSeriesPoint[];
  open_incidents: Record<OpsSeverity, number>;
  last_snapshot_at: string | null;
}

export interface OpsExplorerRequest {
  id: string;
  tenant_id: string | null;
  method: string;
  route: string;
  status_code: number;
  duration_ms: number;
  db_query_count: number;
  db_time_ms: number;
  trace_id: string | null;
  correlation_id: string | null;
  captured_at: string;
}

export interface OpsExplorerQuery {
  id: string;
  tenant_id: string | null;
  kind: string;
  sql: string;
  duration_ms: number;
  execution_count: number;
  trace_id: string | null;
  origin: string | null;
  captured_at: string;
}

export interface OpsExplorerLog {
  timestamp: string | null;
  level: string;
  message: string;
  correlation_id: string | null;
  trace_id: string | null;
  span_id: string | null;
  tenant_id: string | null;
  user_id: string | null;
  route: string | null;
  duration_ms: number | null;
  memory_mb: number | null;
  context: Record<string, unknown>;
}

export interface OpsExplorerResult {
  requests: OpsExplorerRequest[];
  queries: OpsExplorerQuery[];
  logs: OpsExplorerLog[];
}

export interface OpsExplorerFilters {
  correlation_id?: string;
  trace_id?: string;
  tenant_id?: string;
  status?: string;
  route?: string;
  from?: string;
  to?: string;
  limit?: number;
}

export interface OpsChannel {
  type: OpsChannelType;
  target: string;
}

export interface OpsAlertRule {
  id: string;
  tenant_id: string | null;
  runbook_id: string | null;
  name: string;
  metric: OpsAlertMetric;
  component: OpsComponentKey | null;
  operator: OpsOperator;
  threshold: number;
  window_minutes: number;
  severity: OpsSeverity;
  cooldown_minutes: number;
  consecutive_breaches: number;
  channels: OpsChannel[];
  enabled: boolean;
  open_incidents: number;
  last_evaluated_at: string | null;
  last_triggered_at: string | null;
}

export type OpsAlertRuleInput = Omit<
  OpsAlertRule,
  'id' | 'open_incidents' | 'last_evaluated_at' | 'last_triggered_at'
>;

export interface OpsIncident {
  id: string;
  tenant_id: string | null;
  rule_id: string | null;
  runbook_id: string | null;
  title: string;
  metric: string | null;
  severity: OpsSeverity;
  status: OpsIncidentStatus;
  component: OpsComponentKey | null;
  observed_value: number | null;
  threshold: number | null;
  occurrences: number;
  is_public: boolean;
  public_title: string | null;
  public_message: string | null;
  acknowledged_by: string | null;
  opened_at: string;
  acknowledged_at: string | null;
  resolved_at: string | null;
}

export interface OpsPublication {
  public: boolean;
  title?: string;
  message?: string;
}

export interface OpsRunbookStep {
  title: string;
  detail?: string | null;
}

export interface OpsRunbookDiagnostic {
  label: string;
  command?: string | null;
}

export interface OpsRunbookEscalation {
  level: number;
  contact: string;
  after_minutes: number;
}

export interface OpsOncall {
  rotation?: string | null;
  timezone?: string | null;
  handoff?: string | null;
  members?: { name: string; contact?: string | null }[];
}

export interface OpsRunbook {
  id: string;
  tenant_id: string | null;
  title: string;
  summary: string | null;
  steps: OpsRunbookStep[];
  diagnostics: OpsRunbookDiagnostic[];
  escalation: OpsRunbookEscalation[];
  oncall: OpsOncall | unknown[];
  rule_count: number;
}

export interface OpsRunbookInput {
  title: string;
  summary?: string | null;
  steps: OpsRunbookStep[];
  diagnostics?: OpsRunbookDiagnostic[];
  escalation?: OpsRunbookEscalation[];
  oncall?: OpsOncall;
}

export interface OpsMaintenanceWindow {
  id: string;
  title: string;
  message: string | null;
  components: OpsComponentKey[];
  starts_at: string;
  ends_at: string;
}

export type OpsMaintenanceInput = Omit<OpsMaintenanceWindow, 'id'>;

export interface OpsSloObjective {
  component: OpsComponentKey;
  availability_target: number;
  latency_target_ms: number;
  latency_compliance_target: number;
  window_days: number;
}

export interface OpsSloReport {
  component: OpsComponentKey;
  objective: OpsSloObjective;
  availability_percent: number | null;
  latency_compliance_percent: number | null;
  latency_met: boolean | null;
  error_budget: {
    allowed_percent: number;
    consumed_percent: number;
    remaining_percent: number;
    remaining_minutes: number;
    total_minutes: number;
  };
  status: OpsSloStatus;
}

export type OpsSloInput = Omit<OpsSloObjective, 'component'>;

export interface OpsStatusComponent {
  key: OpsComponentKey;
  status: OpsComponentStatus;
  uptime_percent: number | null;
  slo_target_percent: number;
  slo_status: OpsSloStatus;
  error_budget_remaining_percent: number;
  history: { day: string; availability_percent: number | null }[];
}

export interface OpsPublicIncident {
  id: string;
  title: string;
  message: string | null;
  severity: OpsSeverity;
  status: OpsIncidentStatus;
  component: OpsComponentKey | null;
  opened_at: string;
  resolved_at: string | null;
}

export interface OpsPublicMaintenance {
  id: string;
  title: string;
  message: string | null;
  components: OpsComponentKey[];
  starts_at: string;
  ends_at: string;
}

export interface OpsStatusPage {
  overall_status: OpsComponentStatus;
  components: OpsStatusComponent[];
  incidents: { active: OpsPublicIncident[]; recent: OpsPublicIncident[] };
  maintenance: { active: OpsPublicMaintenance[]; upcoming: OpsPublicMaintenance[] };
  generated_at: string;
}
