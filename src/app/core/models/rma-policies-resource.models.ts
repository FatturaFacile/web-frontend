/** DTOs of the `RMA_POLICIES_PAGE` screen: responses follow the API contract, requests the fields the API accepts. */

export interface RmaPolicy {
  id: string;
  legal_entity_id: string | null;
  fiscal_country: string;
  return_window_days: number;
  warranty_months: number;
  restocking_fee_percent: number;
  default_carrier_code: string | null;
  require_lot_match: boolean;
  is_active: boolean;
}

export interface UpdatePoliciesRequest {
  legal_entity_id?: string;
  fiscal_country: 'IT' | 'CH';
  return_window_days: number;
  warranty_months: number;
  restocking_fee_percent?: number | string;
  default_carrier_code?: string;
  require_lot_match?: boolean;
  is_active?: boolean;
}
