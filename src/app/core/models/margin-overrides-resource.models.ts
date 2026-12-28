import { ResourcePageQuery } from './resource.model';

/** DTOs of the `MARGIN_OVERRIDES_PAGE` screen: responses follow the API contract, requests the fields the API accepts. */

export interface MarginOverridesQuery extends ResourcePageQuery {
  document_id?: string;
}

export interface MarginOverrideApproval {
  id: string;
  tenant_id: string | null;
  document_type: string;
  document_id: string;
  calculated_margin_percent: number;
  threshold_percent: number;
  approved_by_user_id: string;
  approved_at: string;
  notes: string | null;
  created_at: string | null;
  updated_at: string | null;
  created_by: string | null;
  updated_by: string | null;
  deleted_by: string | null;
}
