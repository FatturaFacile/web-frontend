import {
  SiemAccessLog,
  SiemChainReport,
  SiemChainVerification,
  SiemDashboard,
  SiemEnvelope,
  SiemExportPackage,
  SiemSession,
  SiemTechnicalError,
  SiemTrace,
} from '../app/core/models/siem.model';

export const siemEnvelope = <T>(data: T, meta?: SiemEnvelope<T>['meta']): SiemEnvelope<T> => ({
  success: true,
  message: 'ok',
  data,
  meta,
});

export const siemMeta = (total = 1, perPage = 25, page = 1) => ({
  current_page: page,
  per_page: perPage,
  total,
  last_page: Math.max(1, Math.ceil(total / perPage)),
});

export const siemSession = (overrides: Partial<SiemSession> = {}): SiemSession => ({
  id: '019a0000-0000-7000-8000-000000000001',
  user: { id: 'user-1', name: 'Anna Keller', email: 'anna@example.ch' },
  user_id: 'user-1',
  client_platform: 'Web',
  ip_address: '203.0.113.10',
  geo_country_code: 'CH',
  geo_city: 'Zurich',
  user_agent: 'Mozilla/5.0 (Windows NT 10.0) Chrome/130.0 Safari/537.36',
  device_fingerprint: 'a'.repeat(64),
  started_at: '2027-07-10T08:00:00Z',
  last_activity_at: '2027-07-10T09:55:00Z',
  expires_at: '2027-07-11T08:00:00Z',
  revoked_at: null,
  revoked_by_user_id: null,
  revocation_reason: null,
  is_current: false,
  status: 'active',
  ...overrides,
});

export const siemAccessLog = (overrides: Partial<SiemAccessLog> = {}): SiemAccessLog => ({
  id: '019a0000-0000-7000-8000-0000000000a1',
  chain_sequence: 1,
  event_type: 'LoginSuccess',
  anomaly: null,
  user: { id: 'user-1', name: 'Anna Keller', email: 'anna@example.ch' },
  user_id: 'user-1',
  email_attempted: null,
  ip_address: '203.0.113.10',
  geo_country_code: 'CH',
  geo_city: 'Zurich',
  geo_latitude: 47.3769,
  geo_longitude: 8.5417,
  user_agent: 'Mozilla/5.0 (Windows NT 10.0) Chrome/130.0 Safari/537.36',
  client_platform: 'Web',
  device_fingerprint: null,
  is_sysadmin_action: false,
  metadata: {},
  occurred_at: '2027-07-10T09:00:00Z',
  previous_hash: '0'.repeat(64),
  immutable_hash: 'b'.repeat(64),
  hash_verified: true,
  ...overrides,
});

export const siemDashboard = (overrides: Partial<SiemDashboard> = {}): SiemDashboard => ({
  kpis: {
    active_sessions: 7,
    failed_logins_24h: 12,
    security_alerts_24h: 3,
    brute_force_24h: 2,
    impossible_travel_24h: 1,
    http_4xx_24h: 40,
    http_5xx_24h: 5,
    errors_per_hour: 1.88,
    dead_letter_jobs_24h: 4,
  },
  origins: [
    {
      country_code: 'CH',
      city: 'Zurich',
      latitude: 47.3769,
      longitude: 8.5417,
      logins: 20,
      anomalous: false,
    },
    {
      country_code: 'JP',
      city: 'Tokyo',
      latitude: 35.6762,
      longitude: 139.6503,
      logins: 1,
      anomalous: true,
    },
  ],
  ...overrides,
});

export const siemError = (overrides: Partial<SiemTechnicalError> = {}): SiemTechnicalError => ({
  id: '019a0000-0000-7000-8000-0000000000e1',
  trace_id: 'abcdef0123456789abcdef0123456789',
  span_id: '0123456789abcdef',
  service_component: 'CoreApiLaravel',
  severity: 'Error',
  exception_class: 'RuntimeException',
  message: 'db down',
  stack_trace_sanitized: '#0 app.php(1): boom()',
  request_route: 'POST api/v1/invoices',
  http_status_code: 500,
  context_sanitized: {},
  occurred_at: '2027-07-10T09:30:00Z',
  ...overrides,
});

export const siemTrace = (overrides: Partial<SiemTrace> = {}): SiemTrace => ({
  trace_id: 'abcdef0123456789abcdef0123456789',
  components: ['AngularWeb', 'CoreApiLaravel', 'QueueWorker'],
  timeline: [
    siemError({
      id: 'e1',
      service_component: 'AngularWeb',
      severity: 'Warning',
      http_status_code: null,
    }),
    siemError({ id: 'e2' }),
    siemError({
      id: 'e3',
      service_component: 'QueueWorker',
      severity: 'Critical',
      http_status_code: null,
    }),
  ],
  ...overrides,
});

export const siemChain = (
  overrides: Partial<SiemChainVerification> = {},
): SiemChainVerification => ({
  status: 'valid',
  checked: 10,
  head_hash: 'c'.repeat(64),
  broken_at_sequence: null,
  reason: null,
  verified_at: '2027-07-10T10:00:00Z',
  ...overrides,
});

export const siemChainReport = (overrides: Partial<SiemChainReport> = {}): SiemChainReport => ({
  access_log: siemChain(),
  personal_data_journal: siemChain({ checked: 3 }),
  ...overrides,
});

export const siemPackage = (overrides: Partial<SiemExportPackage> = {}): SiemExportPackage => ({
  filename: 'siem-it-access-log-20270710-100000.json',
  jurisdiction: 'IT',
  regulation: 'Garante Privacy - Provvedimento 27/11/2008; GDPR Art. 32',
  manifest: {
    generator: 'FatturaFacile SIEM',
    signature: { algorithm: 'HMAC-SHA256', value: 'd'.repeat(64) },
  },
  files: { 'access-log.json': '[]', 'report.html': '<html></html>' },
  ...overrides,
});
