import { ResourcePageQuery } from './resource.model';

/** DTOs of the `PAYABLES_LEDGER_PAGE` screen: responses follow the API contract, requests the fields the API accepts. */

export interface OpenItemsQuery extends ResourcePageQuery {
  status?: 'open' | 'in_proposal' | 'authorized' | 'paid' | 'disputed' | 'blocked';
  kind?: 'invoice' | 'credit_note';
  due_from?: string;
  due_to?: string;
}

export interface OpenItem {
  id: string;
  supplier_id: string;
  supplier_name: string | null;
  passive_invoice_id: string | null;
  source: string;
  kind: string;
  document_number: string;
  document_date: string;
  due_date: string;
  currency: string;
  original_amount: string;
  paid_amount: string;
  discount_taken_amount: string;
  open_amount: string;
  creditor_iban: string | null;
  status: string;
  hold: OpenItemHold | null;
  payment_block: string | null;
  payment_run_id: string | null;
  days_past_due: number;
  notes: string | null;
  skonto_eligible: boolean;
  skonto_percentage: string | null;
  skonto_deadline_date: string | null;
  skonto_days_remaining: number | null;
  skonto_savings_amount: string;
  net_payable_with_skonto: string;
  standard_amount: string;
  skonto_terms_source: string | null;
  skonto_net_days: number | null;
  created_at: string | null;
  updated_at: string | null;
}

export interface OpenItemHold {
  type: string;
  reason: string | null;
  held_at: string | null;
  held_by: string | null;
}

export interface CreateOpenItemRequest {
  supplier_id: string;
  kind: 'invoice' | 'credit_note';
  document_number: string;
  document_date: string;
  due_date: string;
  currency: string;
  amount: number | string;
  creditor_iban?: string;
  skonto_percentage?: number | string;
  skonto_days?: number;
  notes?: string;
}

export interface OpenItemEvent {
  id: string;
  event: string;
  from_status: string | null;
  to_status: string | null;
  reason: string | null;
  actor_id: string | null;
  context: unknown | null;
  occurred_at: string;
}

export interface UpdateOpenItemSkontoTermsRequest {
  skonto_percentage?: number | string;
  skonto_days?: number;
}

export interface BlockOpenItemRequest {
  reason: string;
}

export interface PaymentRunsQuery extends ResourcePageQuery {
  status?: 'draft' | 'pending_cfo_approval' | 'authorized' | 'rejected' | 'executed' | 'cancelled';
  supplier_id?: string;
}

export interface PaymentRun {
  id: string;
  run_number: string;
  status: string;
  currency: string;
  cutoff_date: string;
  execution_date: string;
  bank_account_id: string | null;
  include_skonto: boolean;
  net_credit_notes: boolean;
  totals: PaymentRunTotals;
  excluded: PaymentRunExcluded[];
  notes: string | null;
  workflow: PaymentRunWorkflow;
  items: PaymentRunItem[] | null;
  transfers: PaymentRunTransfer[] | null;
  offsets: PaymentRunOffset[] | null;
  created_at: string | null;
}

export interface PaymentRunTotals {
  debit_total: string;
  credit_netted_total: string;
  skonto_total: string;
  net_total: string;
  items_count: number;
  transfers_count: number;
}

export interface PaymentRunExcluded {
  open_item_id: string;
  document_number: string;
  supplier_id: string;
  reason: string;
}

export interface PaymentRunWorkflow {
  created_by: string | null;
  submitted_by: string | null;
  submitted_at: string | null;
  approved_by: string | null;
  approved_at: string | null;
  rejected_by: string | null;
  rejected_at: string | null;
  rejection_reason: string | null;
  executed_by: string | null;
  executed_at: string | null;
}

export interface PaymentRunItem {
  id: string;
  open_item_id: string;
  transfer_id: string | null;
  supplier_id: string;
  document_number: string | null;
  item_status: string | null;
  kind: string;
  selection_reason: string;
  open_amount: string;
  skonto_percentage: string | null;
  skonto_deadline: string | null;
  skonto_amount: string;
  credit_applied_amount: string;
  cash_amount: string;
  credit_used_amount: string;
}

export interface PaymentRunTransfer {
  id: string;
  supplier_id: string;
  creditor_iban: string | null;
  currency: string;
  gross_amount: string;
  skonto_amount: string;
  credit_netted_amount: string;
  amount: string;
  items_count: number;
  reference: string | null;
  status: string;
}

export interface PaymentRunOffset {
  debit_item_id: string;
  credit_item_id: string;
  amount: string;
}

export interface CreatePaymentRunRequest {
  currency: string;
  cutoff_date: string;
  execution_date: string;
  bank_account_id?: string;
  include_skonto?: boolean;
  net_credit_notes?: boolean;
  supplier_ids?: string[];
  notes?: string;
}

export interface CancelPaymentRunRequest {
  reason?: string;
}

export interface PaymentRunPlan {
  items: PaymentRunPlanItem[];
  offsets: PaymentRunOffset[];
  transfers: PaymentRunPlanTransfer[];
  excluded: PaymentRunExcluded[];
  totals: PaymentRunTotals;
}

export interface PaymentRunPlanItem {
  open_item_id: string;
  supplier_id: string;
  kind: string;
  document_number: string;
  due_date: string;
  selection_reason: string;
  open_amount: string;
  skonto_percentage: string | null;
  skonto_deadline: string | null;
  skonto_amount: string;
  credit_applied_amount: string;
  cash_amount: string;
  credit_used_amount: string;
  creditor_iban: string | null;
}

export interface PaymentRunPlanTransfer {
  supplier_id: string;
  creditor_iban: string | null;
  currency: string;
  gross_amount: string;
  skonto_amount: string;
  credit_netted_amount: string;
  amount: string;
  items_count: number;
  item_ids: string[];
  document_numbers: string[];
}

export interface AgingQuery {
  as_of?: string;
  supplier_id?: string;
  currency?: string;
}

export interface LedgerAging {
  as_of: string;
  currency: string;
  available_currencies: string[];
  buckets: PayablesAgingBucket[];
  summary: LedgerAgingSummary;
  suppliers: LedgerAgingSupplier[];
}

export interface PayablesAgingBucket {
  key: string;
  from: number;
  to: number | null;
}

export interface LedgerAgingSummary {
  buckets: Record<string, string>;
  total_open: string;
  total_overdue: string;
  credit_notes: string;
  held_total: string;
  items_count: number;
  net_total: string;
  over_90: string;
  suppliers_count: number;
}

export interface LedgerAgingSupplier {
  supplier_id: string;
  supplier_name: string | null;
  tax_id: string | null;
  buckets: Record<string, string>;
  total_open: string;
  total_overdue: string;
  credit_notes: string;
  held_total: string;
  items_count: number;
  items: LedgerAgingLine[];
  net_total: string;
  over_90: string;
}

export interface LedgerAgingLine {
  open_item_id: string;
  document_number: string;
  kind: string;
  document_date: string;
  due_date: string;
  days_past_due: number;
  bucket: string;
  amount: string;
  status: string;
  on_hold: boolean;
}

export interface SupplierTerm {
  id: string;
  supplier_id: string;
  skonto_percentage: string;
  skonto_days: number;
  net_days: number | null;
  clause: string | null;
  reference: string | null;
  valid_from: string | null;
  valid_to: string | null;
  is_active: boolean;
  notes: string | null;
}

export interface CreateSupplierTermRequest {
  supplier_id: string;
  clause?: string;
  skonto_percentage?: number | string;
  skonto_days?: number;
  net_days?: number;
  reference?: string;
  valid_from?: string;
  valid_to?: string;
  is_active?: boolean;
  notes?: string;
}

export interface ParseSupplierTermsRequest {
  clause: string;
}

export interface SupplierTermClause {
  skonto_percentage: string;
  skonto_days: number;
  net_days: number | null;
}
