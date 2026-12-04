/** Monthly inventory closing per warehouse (Epic #153). */
export type InventoryClosingStatus = 'closed' | 'reopened';
export type InventoryAccountingStandard = 'kmu' | 'oic' | 'generic';

export interface InventoryPeriodClosingLine {
  stock_item_id: string;
  sku: string | null;
  name: string | null;
  valuation_method: string;
  quantity_on_hand: string;
  unit_cost: string;
  total_valuation: string;
}

export interface InventoryPeriodClosing {
  id: string;
  warehouse_id: string;
  warehouse: { id: string; code: string; name: string } | null;
  period: string;
  period_start: string;
  period_end: string;
  status: InventoryClosingStatus;
  accounting_standard: InventoryAccountingStandard;
  version: number;
  items_count: number;
  total_quantity: string;
  total_valuation: string;
  ledger: {
    inventory_balance: string | null;
    adjustment: string;
    journal_entry_id: string | null;
  };
  closed_by: string | null;
  closed_at: string | null;
  reopened_by: string | null;
  reopened_at: string | null;
  reopen_reason: string | null;
  lines: InventoryPeriodClosingLine[] | null;
}

export interface InventoryPeriodClosingFilterParams {
  page?: number;
  per_page?: number;
  period?: string;
  warehouse_id?: string;
  status?: InventoryClosingStatus;
}

export interface ClosePeriodPayload {
  period: string;
  warehouse_id?: string | null;
}
