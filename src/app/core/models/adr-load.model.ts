/** ADR assessment of a load (Mod 236): the 1,000 point rule (ADR 1.1.3.6) and the mixed loading check (ADR 7.5.2). */
export interface AdrLoadViolation {
  un_number_a: string;
  un_number_b: string;
  class_a: string;
  class_b: string;
  rule: 'prohibited' | 'conditional_segregation';
  reason_code: string;
  reason: string;
}

export interface AdrLoadWarning {
  code: string;
  severity: string;
  text: string;
}

export interface AdrLoadAssessment {
  has_dangerous_goods: boolean;
  total_points: number;
  threshold: number;
  requires_full_adr: boolean;
  blocked: boolean;
  violations: AdrLoadViolation[];
  warnings: AdrLoadWarning[];
  checked_at?: string | null;
}

export interface AdrLoadItem {
  product_id: string;
  quantity: number | string;
}

export type CrossDockStatus = 'planned' | 'received' | 'shipped' | 'cancelled';

/** Cross-dock order of the WMS with the ADR check of the goods consolidated for the outbound door. */
export interface CrossDockOrder {
  id: string;
  warehouse_id: string;
  number: string;
  inbound_reference: string;
  outbound_reference: string;
  status: CrossDockStatus;
  match_status: string;
  warehouse?: { id: string; code: string; name: string } | null;
  adr: AdrLoadAssessment;
}
