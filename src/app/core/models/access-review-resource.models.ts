import { ResourcePageQuery } from './resource.model';

/** DTOs of the `ACCESS_REVIEW_PAGE` screen: responses follow the API contract, requests the fields the API accepts. */

export interface AccessReviewRow {
  user_id: string;
  name: string;
  email: string;
  role: string;
  assigned_roles: string[];
  last_login_at: string | null;
  inactive: boolean;
}

export interface AuditLogsArchiveQuery extends ResourcePageQuery {
  restore_id?: string;
  limit?: number;
  cursor?: number;
}

export interface AuditRestore {
  restore_id: string;
  archived_at: string | null;
  entries: number;
}

export interface AuditEntry {
  id: string;
  sequence: number;
  occurred_at: string;
  tenant_id: string;
  company_id: string;
  category: string;
  module: string;
  action: string;
  resource_type: string;
  resource_id: string;
  actor_type: string;
  actor_ref: string | null;
  display_actor: string | null;
  impersonator_ref: string | null;
  display_impersonator: string | null;
  changes: Record<string, unknown>;
  context: Record<string, unknown>;
  previous_hash: string;
  hash: string;
  key_version: number | null;
  hash_version: number;
}
