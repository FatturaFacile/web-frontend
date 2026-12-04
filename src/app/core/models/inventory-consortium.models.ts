import { IoEnvelope, IoPage } from './inventory-optimization.models';

export const CONSORTIUM_ALLOCATION_METHODS = ['quantity', 'value', 'fixed_share'] as const;
export type ConsortiumAllocationMethod = (typeof CONSORTIUM_ALLOCATION_METHODS)[number];

export type ConsortiumMemberStatus = 'INVITED' | 'ACCEPTED' | 'DECLINED' | 'WITHDRAWN';
export type ConsortiumRunStatus = 'DRAFT' | 'APPROVED' | 'ORDERED' | 'CANCELLED';
export type ConsortiumDecision = 'accept' | 'decline' | 'withdraw';

export interface ConsortiumMember {
  id: string;
  consortium_id: string;
  consortium_code?: string | null;
  consortium_name?: string | null;
  member_tenant_id: string;
  member_name?: string | null;
  status: ConsortiumMemberStatus;
  share_pct: number | null;
  is_coordinator: boolean;
  invited_at: string | null;
  consented_at: string | null;
  withdrawn_at: string | null;
}

export interface ConsortiumPriceBreak {
  id?: string;
  item_sku: string | null;
  min_quantity: number;
  unit_price: number;
}

export interface Consortium {
  id: string;
  code: string;
  name: string;
  supplier_id: string | null;
  currency: string;
  allocation_method: ConsortiumAllocationMethod;
  status: 'ACTIVE' | 'CLOSED';
  notes: string | null;
  members?: ConsortiumMember[];
  price_breaks?: ConsortiumPriceBreak[];
}

export interface ConsortiumPayload {
  code?: string;
  name?: string;
  supplier_id?: string | null;
  currency?: string;
  allocation_method?: ConsortiumAllocationMethod;
  status?: 'ACTIVE' | 'CLOSED';
  notes?: string | null;
}

export interface ConsortiumRunLine {
  id: string;
  item_sku: string;
  item_name: string | null;
  total_quantity: number;
  base_unit_price: number;
  unit_price: number;
  price_break_min_quantity: number | null;
  base_amount: number;
  total_amount: number;
}

export interface ConsortiumRun {
  id: string;
  consortium_id: string;
  run_date: string;
  status: ConsortiumRunStatus;
  allocation_method: ConsortiumAllocationMethod;
  currency: string;
  items_count: number;
  members_count: number;
  total_quantity: number;
  base_amount: number;
  total_amount: number;
  savings_amount: number;
  purchase_requisition_id: string | null;
  purchase_requisition_number: string | null;
  lines?: ConsortiumRunLine[];
}

export interface ConsortiumStatementLine {
  item_sku: string;
  item_name: string | null;
  demand_quantity: number;
  unit_price: number;
  base_amount: number;
  amount: number;
}

export interface ConsortiumStatement {
  member_tenant_id: string;
  member_name: string | null;
  demand_quantity: number;
  base_amount: number;
  amount: number;
  savings_amount: number;
  lines: ConsortiumStatementLine[];
}

export interface ConsortiumOwnStatement {
  run_id: string;
  consortium_code: string;
  consortium_name: string;
  coordinator_name: string | null;
  run_date: string;
  status: ConsortiumRunStatus;
  currency: string;
  demand_quantity: number;
  base_amount: number;
  amount: number;
  savings_amount: number;
}

export interface PurchaseDraftResult {
  requisition_id: string;
  requisition_number: string;
  lines: number;
  quantity: number;
  estimated_amount: number;
}

export interface PurchaseDraftExecution {
  id: string;
  safety_stock_calculation_id: string;
  sku: string | null;
  name: string | null;
  warehouse_name: string | null;
  quantity: number;
  purchase_requisition_number: string | null;
}

export type ConsortiumEnvelope<T> = IoEnvelope<T>;
export type ConsortiumPage<T> = IoPage<T>;
