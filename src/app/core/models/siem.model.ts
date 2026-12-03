/** Wire contracts of the SIEM module (Mod 113, issue #359): access audit log, active sessions, technical errors, personal data journal, compliance packages. */

export interface SiemEnvelope<T> {
  success: boolean;
  message: string;
  data: T;
  meta?: SiemPageMeta;
}

export interface SiemPageMeta {
  current_page: number;
  per_page: number;
  total: number;
  last_page: number;
}

export const SIEM_MODULE = 'siem';

export const SIEM_PLATFORMS = ['Web', 'WpfDesktop', 'FlutterMobile', 'PublicApi'] as const;
export type SiemPlatform = (typeof SIEM_PLATFORMS)[number];

export const SIEM_EVENT_TYPES = [
  'LoginSuccess',
  'LoginFailed',
  'MfaChallengeFailed',
  'TokenRefreshed',
  'Logout',
  'SessionRevoked',
  'ImpossibleTravelAlert',
] as const;
export type SiemEventType = (typeof SIEM_EVENT_TYPES)[number];

export const SIEM_ANOMALIES = ['BruteForce', 'ImpossibleTravel'] as const;
export type SiemAnomaly = (typeof SIEM_ANOMALIES)[number];

export const SIEM_COMPONENTS = [
  'CoreApiLaravel',
  'DotNetMicroservice',
  'AngularWeb',
  'WpfClient',
  'FlutterMobile',
  'QueueWorker',
] as const;
export type SiemComponent = (typeof SIEM_COMPONENTS)[number];

export const SIEM_SEVERITIES = ['Warning', 'Error', 'Critical'] as const;
export type SiemSeverity = (typeof SIEM_SEVERITIES)[number];

export const SIEM_JURISDICTIONS = ['IT', 'CH'] as const;
export type SiemJurisdiction = (typeof SIEM_JURISDICTIONS)[number];

export type SiemSessionStatus = 'active' | 'revoked' | 'expired';

export interface SiemUserRef {
  id: string;
  name: string | null;
  email: string | null;
}

export interface SiemSession {
  id: string;
  user: SiemUserRef | null;
  user_id: string;
  client_platform: SiemPlatform;
  ip_address: string | null;
  geo_country_code: string | null;
  geo_city: string | null;
  user_agent: string | null;
  device_fingerprint: string | null;
  started_at: string;
  last_activity_at: string;
  expires_at: string | null;
  revoked_at: string | null;
  revoked_by_user_id: string | null;
  revocation_reason: string | null;
  is_current: boolean;
  status: SiemSessionStatus;
}

export interface SiemSessionFilters {
  user_id?: string;
  client_platform?: SiemPlatform;
  ip_address?: string;
  status?: 'active' | 'revoked' | 'all';
  page?: number;
  per_page?: number;
}

export interface SiemAccessLog {
  id: string;
  chain_sequence: number;
  event_type: SiemEventType;
  anomaly: SiemAnomaly | null;
  user: SiemUserRef | null;
  user_id: string | null;
  email_attempted: string | null;
  ip_address: string | null;
  geo_country_code: string | null;
  geo_city: string | null;
  geo_latitude: number | null;
  geo_longitude: number | null;
  user_agent: string | null;
  client_platform: SiemPlatform;
  device_fingerprint: string | null;
  is_sysadmin_action: boolean;
  metadata: Record<string, unknown>;
  occurred_at: string;
  previous_hash: string;
  immutable_hash: string;
  hash_verified: boolean;
}

export interface SiemAccessLogFilters {
  from?: string;
  to?: string;
  event_type?: SiemEventType;
  user_id?: string;
  ip_address?: string;
  country_code?: string;
  client_platform?: SiemPlatform;
  sysadmin_only?: boolean;
  anomaly?: SiemAnomaly;
  anomalies_only?: boolean;
  page?: number;
  per_page?: number;
}

export interface SiemKpis {
  active_sessions: number;
  failed_logins_24h: number;
  security_alerts_24h: number;
  brute_force_24h: number;
  impossible_travel_24h: number;
  http_4xx_24h: number;
  http_5xx_24h: number;
  errors_per_hour: number;
  dead_letter_jobs_24h: number;
}

export interface SiemOrigin {
  country_code: string | null;
  city: string | null;
  latitude: number | null;
  longitude: number | null;
  logins: number;
  anomalous: boolean;
}

export interface SiemDashboard {
  kpis: SiemKpis;
  origins: SiemOrigin[];
}

export interface SiemTechnicalError {
  id: string;
  trace_id: string | null;
  span_id: string | null;
  service_component: SiemComponent;
  severity: SiemSeverity;
  exception_class: string | null;
  message: string;
  stack_trace_sanitized: string | null;
  request_route: string | null;
  http_status_code: number | null;
  context_sanitized: Record<string, unknown>;
  occurred_at: string;
}

export interface SiemSeriesPoint {
  bucket: string;
  http_4xx: number;
  http_5xx: number;
  slow_queries: number;
  failed_jobs: number;
}

export interface SiemTechnicalErrors {
  errors: SiemTechnicalError[];
  series: SiemSeriesPoint[];
}

export interface SiemTechnicalErrorFilters {
  trace_id?: string;
  service_component?: SiemComponent;
  severity?: SiemSeverity;
  from?: string;
  to?: string;
  bucket?: 'hour' | 'day';
  page?: number;
  per_page?: number;
}

export interface SiemTrace {
  trace_id: string;
  components: SiemComponent[];
  timeline: SiemTechnicalError[];
}

export interface SiemChainVerification {
  status: 'valid' | 'broken' | 'empty';
  checked: number;
  head_hash: string | null;
  broken_at_sequence: number | null;
  reason: string | null;
  verified_at: string;
}

export interface SiemChainReport {
  access_log: SiemChainVerification;
  personal_data_journal: SiemChainVerification;
}

export interface SiemJournalEntry {
  id: string;
  chain_sequence: number;
  actor_user_id: string | null;
  actor: SiemUserRef | null;
  subject_entity_type: string;
  subject_entity_id: string | null;
  action: 'Read' | 'Update' | 'Delete' | 'Export';
  trace_id: string | null;
  ip_address: string | null;
  occurred_at: string;
  immutable_hash: string;
  hash_verified: boolean;
}

export interface SiemExportPayload {
  jurisdiction: SiemJurisdiction;
  from?: string;
  to?: string;
  administrator_access_only?: boolean;
}

export interface SiemExportPackage {
  filename: string;
  jurisdiction: SiemJurisdiction;
  regulation: string;
  manifest: Record<string, unknown>;
  files: Record<string, string>;
}
