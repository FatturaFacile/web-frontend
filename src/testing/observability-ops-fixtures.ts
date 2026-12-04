import {
  OpsAlertRule,
  OpsExplorerResult,
  OpsGoldenSignals,
  OpsIncident,
  OpsMaintenanceWindow,
  OpsRunbook,
  OpsSloReport,
  OpsStatusComponent,
  OpsStatusPage,
} from '../app/core/models/observability-ops.model';

export const opsGolden = (overrides: Partial<OpsGoldenSignals> = {}): OpsGoldenSignals => ({
  window_minutes: 60,
  generated_at: '2027-07-10T10:00:00Z',
  has_data: true,
  current: {
    requests: 1000,
    requests_per_second: 0.28,
    errors: 20,
    error_rate_percent: 2,
    p50_ms: 80,
    p95_ms: 420,
    p99_ms: 900,
    jobs: 50,
    jobs_failed: 1,
    queue_failure_rate_percent: 2,
    slow_queries: 3,
    cache_hit_ratio: 0.9,
    queue_depth: 4,
    workers_active: 2,
    db_saturation_percent: 35,
    health_failures: 0,
    connectors_down: 0,
    memory_mb: 128,
    window_seconds: 3600,
  },
  series: [
    { at: '2027-07-10T09:30:00Z', requests_per_second: 0.2, error_rate_percent: 1, p50_ms: 70, p95_ms: 400, p99_ms: 800, queue_depth: 2, workers_active: 2, db_saturation_percent: 30 },
    { at: '2027-07-10T10:00:00Z', requests_per_second: 0.3, error_rate_percent: 2, p50_ms: 80, p95_ms: 420, p99_ms: 900, queue_depth: 4, workers_active: 2, db_saturation_percent: 35 },
  ],
  open_incidents: { info: 0, warning: 1, critical: 2 },
  last_snapshot_at: '2027-07-10T09:59:00Z',
  ...overrides,
});

export const opsSlo = (overrides: Partial<OpsSloReport> = {}): OpsSloReport => ({
  component: 'core_api',
  objective: { component: 'core_api', availability_target: 99.9, latency_target_ms: 500, latency_compliance_target: 95, window_days: 30 },
  availability_percent: 99.95,
  latency_compliance_percent: 97,
  latency_met: true,
  error_budget: { allowed_percent: 0.1, consumed_percent: 0.05, remaining_percent: 50, remaining_minutes: 21.6, total_minutes: 43.2 },
  status: 'meeting',
  ...overrides,
});

export const opsRule = (overrides: Partial<OpsAlertRule> = {}): OpsAlertRule => ({
  id: 'rule-1',
  tenant_id: null,
  runbook_id: null,
  name: 'Latency p95',
  metric: 'http_p95_ms',
  component: null,
  operator: '>',
  threshold: 800,
  window_minutes: 5,
  severity: 'warning',
  cooldown_minutes: 10,
  consecutive_breaches: 1,
  channels: [{ type: 'email', target: 'oncall@example.com' }],
  enabled: true,
  open_incidents: 0,
  last_evaluated_at: null,
  last_triggered_at: null,
  ...overrides,
});

export const opsIncident = (overrides: Partial<OpsIncident> = {}): OpsIncident => ({
  id: 'incident-1',
  tenant_id: null,
  rule_id: 'rule-1',
  runbook_id: null,
  title: 'API errors',
  metric: 'http_error_rate',
  severity: 'critical',
  status: 'open',
  component: 'core_api',
  observed_value: 12,
  threshold: 5,
  occurrences: 1,
  is_public: false,
  public_title: null,
  public_message: null,
  acknowledged_by: null,
  opened_at: '2027-07-10T09:50:00Z',
  acknowledged_at: null,
  resolved_at: null,
  ...overrides,
});

export const opsRunbook = (overrides: Partial<OpsRunbook> = {}): OpsRunbook => ({
  id: 'runbook-1',
  tenant_id: null,
  title: 'API error spike',
  summary: 'What to do when 5xx rises.',
  steps: [{ title: 'Check the deploy', detail: 'Was something released?' }, { title: 'Roll back', detail: null }],
  diagnostics: [{ label: 'Tail the log', command: 'php artisan pail' }],
  escalation: [{ level: 1, contact: 'oncall@example.com', after_minutes: 0 }],
  oncall: { rotation: 'weekly', timezone: 'Europe/Rome', handoff: 'Monday 09:00', members: [{ name: 'Anna', contact: 'anna@example.com' }] },
  rule_count: 1,
  ...overrides,
});

export const opsMaintenance = (overrides: Partial<OpsMaintenanceWindow> = {}): OpsMaintenanceWindow => ({
  id: 'maintenance-1',
  title: 'Database upgrade',
  message: 'Short break',
  components: ['database'],
  starts_at: '2027-07-11T01:00:00Z',
  ends_at: '2027-07-11T02:00:00Z',
  ...overrides,
});

export const opsExplorer = (overrides: Partial<OpsExplorerResult> = {}): OpsExplorerResult => ({
  requests: [
    { id: 'r1', tenant_id: null, method: 'GET', route: '/api/v1/invoices', status_code: 500, duration_ms: 1200, db_query_count: 12, db_time_ms: 300, trace_id: 'a'.repeat(32), correlation_id: 'corr-id-0000001', captured_at: '2027-07-10T09:59:00Z' },
    { id: 'r2', tenant_id: null, method: 'GET', route: '/api/v1/customers', status_code: 200, duration_ms: 90, db_query_count: 2, db_time_ms: 10, trace_id: null, correlation_id: null, captured_at: '2027-07-10T09:58:00Z' },
  ],
  queries: [{ id: 'q1', tenant_id: null, kind: 'slow', sql: 'select * from invoices where tenant_id = ?', duration_ms: 400, execution_count: 1, trace_id: 'a'.repeat(32), origin: 'GET /api/v1/invoices', captured_at: '2027-07-10T09:59:00Z' }],
  logs: [{ timestamp: '2027-07-10T09:59:01Z', level: 'error', message: 'Invoice failed', correlation_id: 'corr-id-0000001', trace_id: 'a'.repeat(32), span_id: null, tenant_id: null, user_id: null, route: '/api/v1/invoices', duration_ms: 1200, memory_mb: 64, context: {} }],
  ...overrides,
});

export const opsStatusComponent = (overrides: Partial<OpsStatusComponent> = {}): OpsStatusComponent => ({
  key: 'core_api',
  status: 'operational',
  uptime_percent: 99.98,
  slo_target_percent: 99.9,
  slo_status: 'meeting',
  error_budget_remaining_percent: 80,
  history: Array.from({ length: 90 }, (_, index) => ({ day: `2027-04-${String((index % 28) + 1).padStart(2, '0')}`, availability_percent: index % 10 === 0 ? null : 100 })),
  ...overrides,
});

export const opsStatusPage = (overrides: Partial<OpsStatusPage> = {}): OpsStatusPage => ({
  overall_status: 'operational',
  components: [opsStatusComponent(), opsStatusComponent({ key: 'database', status: 'degraded' })],
  incidents: { active: [], recent: [] },
  maintenance: { active: [], upcoming: [] },
  generated_at: '2027-07-10T10:00:00Z',
  ...overrides,
});

