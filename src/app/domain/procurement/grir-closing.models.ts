/** Mod 048: month-end GR/IR (fatture da ricevere) closing: accrual of the goods received not invoiced and its reversal. */

export const GRIR_CLOSING_STATUSES = ['posted', 'reversed', 'no_accrual'] as const;
export type GrIrClosingStatus = (typeof GRIR_CLOSING_STATUSES)[number];

export const GRIR_REVERSAL_STATUSES = ['pending', 'posted', 'not_required'] as const;
export type GrIrReversalStatus = (typeof GRIR_REVERSAL_STATUSES)[number];

/** Accounting standard of the company: Swiss OR / Swiss GAAP FER or Italian OIC. */
export const GRIR_ACCOUNTING_STANDARDS = ['swiss_or', 'oic'] as const;
export type GrIrAccountingStandard = (typeof GRIR_ACCOUNTING_STANDARDS)[number];

export interface GrIrClosingLine {
  id?: string;
  purchase_order_id: string;
  purchase_order_line_id: string;
  supplier_id: string | null;
  currency: string | null;
  exchange_rate: string;
  ordered_quantity: string;
  received_quantity: string;
  returned_quantity: string;
  invoiced_quantity: string;
  open_quantity: string;
  over_invoiced_quantity: string;
  unit_price: string;
  /** In the currency of the order. */
  amount: string;
  /** In the accounting currency of the company. */
  amount_base: string;
}

export interface GrIrAccountSet {
  accounting_standard: GrIrAccountingStandard;
  clearing_account_code: string;
  clearing_account_name: string;
  accrued_account_code: string;
  accrued_account_name: string;
  source: 'tenant' | 'default' | 'config';
}

export interface GrIrClosingRun {
  id: string;
  period_key: string;
  period_end: string;
  status: GrIrClosingStatus;
  reversal_status: GrIrReversalStatus;
  reversal_date: string;
  accounting_standard: GrIrAccountingStandard;
  clearing_account_code: string;
  accrued_account_code: string;
  currency: string;
  total_amount: string;
  line_count: number;
  journal_entry_id: string | null;
  reversal_journal_entry_id: string | null;
  posted_at: string | null;
  reversed_at: string | null;
  reversal_reason: string | null;
  lines?: GrIrClosingLine[];
}

export interface GrIrClosingPreview {
  period_key: string;
  period_end: string;
  reversal_date: string;
  accounts: GrIrAccountSet;
  currency: string;
  total_amount: string;
  line_count: number;
  lines: GrIrClosingLine[];
  existing_run: GrIrClosingRun | null;
}

export interface ReverseGrIrClosingPayload {
  reason?: string | null;
  reversal_date?: string | null;
}

/** Whether a closing still waits for its reversal entry. */
export function isReversalPending(run: Pick<GrIrClosingRun, 'reversal_status'>): boolean {
  return run.reversal_status === 'pending';
}

/** `YYYY-MM` of a date, the period key the API expects. */
export function toPeriodKey(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${date.getFullYear()}-${month}`;
}
