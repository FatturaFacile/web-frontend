import {
  PosCartLine,
  PosCatalogSnapshot,
  PosCustomer,
  PosLocalOrder,
  PosOrderInput,
  PosProduct,
  PosSession,
  PosTerminal,
} from './pos-terminal.models';

/** Builders shared by the specs of the POS terminal. */

export function makeTerminal(overrides: Partial<PosTerminal> = {}): PosTerminal {
  return {
    id: 'term-1',
    terminal_code: 'POS-01',
    name: 'Front desk',
    warehouse_id: 'wh-1',
    legal_entity_id: null,
    default_price_list_id: null,
    fiscal_device_id: null,
    allow_offline_mode: true,
    jurisdiction: 'IT',
    settings: null,
    is_active: true,
    open_session_id: null,
    ...overrides,
  };
}

export function makeProduct(overrides: Partial<PosProduct> = {}): PosProduct {
  return {
    id: 'prod-1',
    sku: 'SKU-1',
    name: 'Espresso beans',
    barcode: '8000000000011',
    barcodes: ['8000000000011', '8000000000028'],
    category_id: 'cat-1',
    unit_price_net: '10.00',
    vat_rate: '22',
    vat_rate_id: 'vat-22',
    track_inventory: true,
    tracking_type: 'none',
    stock_quantity: '25',
    uom: 'pc',
    image_url: null,
    ...overrides,
  };
}

export function makeCustomer(overrides: Partial<PosCustomer> = {}): PosCustomer {
  return {
    id: 'cust-1',
    display_name: 'Rossi Srl',
    vat_number: 'IT01234567890',
    fiscal_code: null,
    sdi_code: 'ABCDEFG',
    pec: null,
    uid_number: null,
    country: 'IT',
    email: 'info@rossi.example',
    price_list_id: null,
    ...overrides,
  };
}

export function makeSnapshot(overrides: Partial<PosCatalogSnapshot> = {}): PosCatalogSnapshot {
  return {
    generated_at: '2026-01-01T10:00:00Z',
    terminal: makeTerminal(),
    warehouse: { id: 'wh-1', code: 'MAIN', name: 'Main warehouse' },
    categories: [
      { id: 'cat-1', name: 'Coffee', parent_id: null },
      { id: 'cat-2', name: 'Tea', parent_id: null },
    ],
    products: [
      makeProduct(),
      makeProduct({
        id: 'prod-2',
        sku: 'SKU-2',
        name: 'Green tea',
        barcode: '8000000000035',
        barcodes: ['8000000000035'],
        category_id: 'cat-2',
        unit_price_net: '4.50',
        vat_rate: '10',
        vat_rate_id: 'vat-10',
      }),
    ],
    price_lists: [
      {
        id: 'pl-1',
        name: 'Retail',
        currency: 'EUR',
        is_default: true,
        items: [
          { product_id: 'prod-1', price: '9.00', min_quantity: '1' },
          { product_id: 'prod-1', price: '8.00', min_quantity: '10' },
        ],
      },
    ],
    vat_rules: [{ id: 'vat-22', code: 'IVA22', rate: '22', country: 'IT', nature: null }],
    customers: [makeCustomer()],
    lots: [],
    serials: [],
    loyalty: { point_value: '0.0100' },
    ...overrides,
  };
}

export function makeSession(overrides: Partial<PosSession> = {}): PosSession {
  return {
    id: 'sess-1',
    pos_terminal_id: 'term-1',
    cashier_user_id: 'user-1',
    opened_at: '2026-01-01T08:00:00Z',
    closed_at: null,
    opening_cash_float: '100.00',
    status: 'open',
    notes: null,
    orders_count: 0,
    total_sales: '0.00',
    ...overrides,
  };
}

export function makeLine(overrides: Partial<PosCartLine> = {}): PosCartLine {
  return {
    key: 'line-1',
    product_id: 'prod-1',
    sku: 'SKU-1',
    name: 'Espresso beans',
    barcode_scanned: null,
    quantity: '1',
    unit_price_net: '10.00',
    price_overridden: false,
    discount_percent: '0',
    vat_rate: '22',
    vat_rate_id: 'vat-22',
    tracking_type: 'none',
    lot_or_serial_id: null,
    lot_label: null,
    uom: 'pc',
    ...overrides,
  };
}

export function makeOrderInput(
  uuid: string,
  overrides: Partial<PosOrderInput> = {},
): PosOrderInput {
  return {
    client_offline_uuid: uuid,
    pos_session_id: 'sess-1',
    document_type: 'receipt',
    issued_at: '2026-01-01T09:00:00Z',
    lines: [{ product_id: 'prod-1', quantity: '1', unit_price_net: '10.00' }],
    payments: [{ tender_type: 'cash', amount: '12.20', cash_tendered: '20.00' }],
    ...overrides,
  };
}

export function makeLocalOrder(
  uuid: string,
  overrides: Partial<PosLocalOrder> = {},
): PosLocalOrder {
  return {
    client_offline_uuid: uuid,
    pos_session_id: 'sess-1',
    order_number: null,
    issued_at: '2026-01-01T09:00:00Z',
    document_type: 'receipt',
    subtotal_net_cents: 1000,
    total_vat_cents: 220,
    total_gross_cents: 1220,
    rounding_cents: 0,
    payable_cents: 1220,
    change_cents: 780,
    by_tender: [{ tender_type: 'cash', amount_cents: 1220 }],
    vat_breakdown: [{ rate: '22.00', net_cents: 1000, vat_cents: 220 }],
    status: 'queued',
    ...overrides,
  };
}
