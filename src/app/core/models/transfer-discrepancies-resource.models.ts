import { ResourcePageQuery } from './resource.model';

/** DTOs of the `TRANSFER_DISCREPANCIES_PAGE` screen: responses follow the API contract, requests the fields the API accepts. */

export interface TransferDiscrepanciesQuery extends ResourcePageQuery {
  status?: 'pending_approval' | 'approved_write_off' | 'carrier_claim' | 'returned_to_origin';
}

export interface TransferDiscrepancy {
  id: string;
  transfer_order_id: string;
  stock_transfer_order_id: string;
  transfer_order_line_id: string;
  stock_transfer_order_line_id: string;
  stock_item_id: string;
  discrepancy_qty: string;
  shortage_qty: string;
  damage_qty: string;
  discrepancy_reason: string | null;
  status: string;
  resolved_by: string | null;
  resolved_at: string | null;
}

export interface ResolveTransferDiscrepancyRequest {
  resolution: 'approved_write_off' | 'carrier_claim' | 'returned_to_origin';
}

export interface InTransitQuery extends ResourcePageQuery {
  destination_warehouse_id?: string;
}

export interface InTransitLine {
  transfer_order_id: string;
  transfer_number: string;
  status: string;
  source_warehouse_id: string;
  destination_warehouse_id: string;
  transit_bin_id: string | null;
  line_id: string;
  stock_item_id: string;
  sku: string | null;
  lot_id: string | null;
  shipped_qty: number;
  received_qty: number;
  damaged_qty: number;
  outstanding_qty: number;
  shipped_at: string | null;
}
