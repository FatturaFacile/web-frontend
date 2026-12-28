/** Kinds of periodic check of the GeBüV rule set (`PeriodicCheckType`). */
export type SwissCheckType = 'availability' | 'readability' | 'integrity';

/** Status of a procedure documentation version (`DossierStatus`). */
export type SwissDossierStatus = 'draft' | 'approved' | 'superseded';

/** One recorded periodic check of a batch (`PreservationPeriodicCheckDto`). */
export interface SwissPeriodicCheck {
  id: string;
  batch_id: string;
  check_type: SwissCheckType;
  passed: boolean;
  files_checked: number;
  files_failed: number;
  details: Record<string, unknown>;
  performed_at: string;
  performed_by: string | null;
}

/**
 * Response of `GET batches/{id}/integrity-audit-report` (`IntegrityAuditReportDto`): what the sealed hashes, the chain and
 * the recorded checks say.
 */
export interface SwissIntegrityReport {
  batch_number: string;
  status: string;
  jurisdiction: string;
  generated_at: string;
  item_count: number;
  merkle_root_sha256: string | null;
  merkle_valid: boolean;
  chain_valid: boolean;
  timestamped: boolean;
  checks_total: number;
  checks_passed: number;
  checks_failed: number;
  last_check_at: string | null;
  last_check_passed: boolean | null;
  accesses: number;
}

/** One version of the procedure documentation (`ProcedureDossierDto`). */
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
