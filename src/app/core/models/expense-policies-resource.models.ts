/** DTOs of the `EXPENSE_POLICIES_PAGE` screen: responses follow the API contract, requests the fields the API accepts. */

export interface ExpensePolicy {
  id: string;
  code: string;
  name: string;
  jurisdiction: string;
  is_active: boolean;
  duplicate_detection: boolean;
  block_non_traceable: boolean;
  receipt_threshold: number;
  mileage_rate_per_km: number | null;
  per_diem_daily_limit: number | null;
  rules: ExpensePolicyRule[];
}

export interface ExpensePolicyRule {
  id: string;
  category_code: string | null;
  rule_type: string;
  limit_amount: number;
  severity: string;
}
