/** Kinds of periodic check of the GeBüV rule set (`PeriodicCheckType`). */
export const SWISS_CHECK_TYPES = ['availability', 'readability', 'integrity'] as const;
export type SwissCheckType = (typeof SWISS_CHECK_TYPES)[number];

/** Status of a procedure documentation version (`DossierStatus`). */
export type SwissDossierStatus = 'draft' | 'approved' | 'superseded';

/** One recorded periodic check of a batch (`PeriodicCheckResource`). */
export interface SwissPeriodicCheck {
  id: string;
  preservation_batch_id: string;
  check_type: SwissCheckType;
  passed: boolean;
  files_checked: number;
  files_failed: number;
  details: Record<string, unknown>;
  performed_at: string;
  performed_by: string | null;
}

/** Last run of one periodic check type inside the audit report. */
export interface SwissCheckSummary {
  last_performed_at: string | null;
  last_passed: boolean | null;
  due: boolean;
}

export interface SwissVerificationFailure {
  type: string;
  reference: string;
  expected: string | null;
  actual: string | null;
}

/** Live verification of the batch (`PreservationIntegrityVerifier::verifyBatch`). */
export interface SwissVerification {
  ok: boolean;
  checked_files: number;
  failures: SwissVerificationFailure[];
  chain: { ok: boolean };
  timestamp: { valid: boolean | null };
  audit_chain: { ok: boolean };
  verified_at: string;
}

/** Response of `GET batches/{id}/integrity-audit-report` (`SwissIntegrityAuditHandler::report`). */
export interface SwissIntegrityReport {
  batch_number: string;
  jurisdiction: string;
  compliant: boolean;
  retention: { ok: boolean; retention_until: string | null; minimum_until: string; years: number };
  procedure_documentation: { ok: boolean; version: number | null; content_sha256: string | null };
  periodic_checks: { ok: boolean; interval_days: number } & Record<SwissCheckType, SwissCheckSummary>;
  verification: SwissVerification;
  manifest_sha256: string;
  generated_at: string;
}

/** One version of the procedure documentation (`ProcedureDossierResource`). */
export interface SwissProcedureDossier {
  id: string;
  version: number;
  title: string;
  organisation_description: string;
  responsibilities: string;
  process_description: string;
  technical_description: string;
  security_measures: string;
  periodic_check_policy: string;
  valid_from: string;
  status: SwissDossierStatus;
  content_sha256: string | null;
  approved_by: string | null;
  approved_at: string | null;
}

/** Response of `GET gebuev/dossiers`: the version in force and the whole history, newest first. */
export interface SwissDossierList {
  active: SwissProcedureDossier | null;
  versions: SwissProcedureDossier[];
}
