import { VanStockSnapshotLine } from '@core';

export interface VanStockRow extends VanStockSnapshotLine {
  value: number;
  expiring: boolean;
}

export interface VanStockSummary {
  rows: VanStockRow[];
  totalQuantity: number;
  totalValue: number;
  expiringCount: number;
}

/** Days ahead of today from which a lot is flagged as expiring. */
export const VAN_STOCK_EXPIRY_WINDOW_DAYS = 30;

/**
 * On-board stock of a van: the lines with something on board, their value at the list price and the lots that expire inside the window.
 * Rows keep the order of the snapshot; lines with nothing on board are dropped.
 */
export function summariseVanStock(
  lines: readonly VanStockSnapshotLine[] | null | undefined,
  today: Date = new Date(),
): VanStockSummary {
  const limit = new Date(today);
  limit.setDate(limit.getDate() + VAN_STOCK_EXPIRY_WINDOW_DAYS);

  const rows = (lines ?? [])
    .filter((line) => Number(line.quantity_onboard) > 0)
    .map<VanStockRow>((line) => {
      const quantity = Number(line.quantity_onboard);
      const expiry = line.expiry_date ? new Date(line.expiry_date) : null;

      return {
        ...line,
        value: Math.round(quantity * Number(line.unit_price ?? 0) * 100) / 100,
        expiring: expiry !== null && !Number.isNaN(expiry.getTime()) && expiry <= limit,
      };
    });

  return {
    rows,
    totalQuantity: Math.round(rows.reduce((sum, row) => sum + Number(row.quantity_onboard), 0) * 10000) / 10000,
    totalValue: Math.round(rows.reduce((sum, row) => sum + row.value, 0) * 100) / 100,
    expiringCount: rows.filter((row) => row.expiring).length,
  };
}
