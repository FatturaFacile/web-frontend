import { ResourcePageQuery } from './resource.model';

/** DTOs of the `WMS_PACKING_SESSIONS_PAGE` screen: responses follow the API contract, requests the fields the API accepts. */

export interface SessionsQuery extends ResourcePageQuery {
  status?: 'open' | 'weighing' | 'closed' | 'cancelled';
  wave_id?: string;
}

export interface PackingSession {
  id?: string;
  picking_wave_id?: string | null;
  sales_order_id?: string | null;
  packing_station_id?: string;
  operator_user_id?: string | null;
  status?: string;
  delivery_note_id?: string | null;
  delivery_note_number?: string | null;
  started_at?: string | null;
  closed_at?: string | null;
  resolved_via?: string | null;
  order?: PackingOrder | null;
  wave_order?: PackingWaveOrder | null;
  lines?: PackingLine[];
  packaging_types?: PackagingType[];
  next_order?: PackingNextOrder | null;
  parcels?: ShipmentParcel[];
}

export interface PackingOrder {
  id: string;
  order_number: string;
  customer: string;
  address_lines: string[];
  shipping_method: string | null;
}

export interface PackingWaveOrder {
  id: string;
  tote_barcode: string;
  cart_slot_code: string | null;
  status: string;
}

export interface PackingLine {
  sales_order_line_id: string;
  product_id: string;
  stock_item_id: string;
  sku: string;
  description: string;
  barcode: string | null;
  ordered: number;
  picked: number;
  packed: number;
  remaining: number;
  unit_weight_kg: number;
}

export interface PackagingType {
  code: string;
  name: string;
  tare_kg: number;
  length_cm: number;
  width_cm: number;
  height_cm: number;
  max_weight_kg: number | null;
  source: string;
}

export interface PackingNextOrder {
  wave_order_id: string;
  sales_order_id: string;
  order_number: string;
  tote_barcode: string;
  cart_slot_code: string | null;
}

export interface ShipmentParcel {
  id?: string;
  packing_session_id?: string;
  sales_order_id?: string;
  delivery_note_id?: string | null;
  parcel_number?: number;
  sscc_code?: string | null;
  tracking_number?: string | null;
  packaging_type_code?: string | null;
  length_cm?: number | null;
  width_cm?: number | null;
  height_cm?: number | null;
  theoretical_weight_kg?: number;
  actual_weight_kg?: number | null;
  weight_source?: string;
  carrier_label_format?: string | null;
  has_label?: boolean;
  status?: string;
  packed_at?: string | null;
  items?: ParcelItem[] | null;
}

export interface ParcelItem {
  id?: string;
  sales_order_line_id?: string | null;
  product_id?: string | null;
  lot_id?: string | null;
  quantity?: number;
}
