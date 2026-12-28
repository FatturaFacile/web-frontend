import { ResourcePageQuery } from './resource.model';

/** DTOs of the `PRESERVATION_EVIDENCE_PAGE` screen: responses follow the API contract, requests the fields the API accepts. */

export interface PreservationBatch {
  id?: string;
  package_id?: string;
  batch_number?: string;
  jurisdiction?: string;
  status?: string;
  document_category?: string;
  period_from?: string;
  period_to?: string;
  item_count?: number;
  total_size_bytes?: number;
  pdv_sha256?: string | null;
  pda_sha256?: string | null;
  merkle_root_sha256?: string | null;
  previous_batch_sha256?: string | null;
  rfc3161_gen_time?: string | null;
  external_conservator_id?: string | null;
  retention_until?: string | null;
  sealed_at?: string | null;
  dispatched_at?: string | null;
  created_at?: string | null;
  has_timestamp?: boolean;
  has_rdv?: boolean;
  items?: PreservationItem[] | null;
}

export interface PreservationItem {
  id?: string;
  package_id?: string;
  package_status?: string | null;
  sequence?: number;
  document_class?: string;
  file_name?: string;
  mime_type?: string | null;
  size?: number;
  sha256?: string;
  document_type?: string | null;
  document_date?: string | null;
  document_number?: string | null;
  counterpart_name?: string | null;
  counterpart_vat_number?: string | null;
  own_vat_number?: string | null;
  source_type?: string;
  source_id?: string;
}

export interface GebuevManifest {
  batch_number: string;
  regulation: string;
  status: string;
  document_category: string;
  period_from: string;
  period_to: string;
  item_count: number;
  total_size_bytes: number;
  sealed_at: string | null;
  retention_until: string | null;
  pdv_sha256: string | null;
  pda_sha256: string | null;
  merkle_root_sha256: string | null;
  previous_batch_sha256: string | null;
  timestamp_provider: string | null;
  timestamped_at: string | null;
  timestamp_qualified: boolean;
  external_conservator_id: string | null;
  periodic_checks: number;
  periodic_checks_passed: number;
  last_check_at: string | null;
  documents: GebuevDocument[];
}

export interface GebuevDocument {
  sequence: number;
  file_name: string;
  mime_type: string | null;
  size_bytes: number;
  sha256: string;
  document_date: string | null;
  document_number: string | null;
  counterpart_name: string | null;
}

export interface ItemsQuery extends ResourcePageQuery {
  search?: string;
}

export interface PreservationBatchItem {
  id?: string;
  batch_id?: string | null;
  batch_number?: string | null;
  batch_status?: string | null;
  sequence?: number;
  document_class?: string;
  file_name?: string;
  mime_type?: string | null;
  size?: number;
  sha256?: string;
  document_type?: string | null;
  document_date?: string | null;
  document_number?: string | null;
  counterpart_name?: string | null;
  source_type?: string;
  source_id?: string;
}

export interface PreservationMerkleProof {
  item_id: string;
  batch_id: string;
  batch_number: string;
  sha256: string;
  leaf_index: number;
  leaf_count: number;
  merkle_root: string | null;
  proof: PreservationMerkleStep[];
  valid: boolean;
}

export interface PreservationMerkleStep {
  hash: string;
  position: string;
}

export interface ProcedureDossier {
  id?: string;
  version?: number;
  title?: string;
  organisation_description?: string;
  responsibilities?: string;
  process_description?: string;
  technical_description?: string;
  security_measures?: string;
  periodic_check_policy?: string;
  valid_from?: string;
  status?: string;
  content_sha256?: string;
  approved_by?: string | null;
  approved_at?: string | null;
}

export interface CreateGebuevDossierRequest {
  title: string;
  organisation_description: string;
  responsibilities: string;
  process_description: string;
  technical_description: string;
  security_measures: string;
  periodic_check_policy: string;
  valid_from: string;
}
