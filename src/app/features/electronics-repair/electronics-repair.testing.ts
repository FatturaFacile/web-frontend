import { signal } from '@angular/core';
import { vi } from 'vitest';
import {
  ER_BOARD_COLUMNS,
  ErBuyback,
  ErDealer,
  ErDealerOrder,
  ErEnvelope,
  ErLabels,
  ErLoaner,
  ErLookup,
  ErPageMeta,
  ErPublicQuote,
  ErPublicTicket,
  ErReference,
  ErRmaClaim,
  ErStats,
  ErTicket,
  ErTicketPart,
  ErTicketStatus,
  ErUnclaimed,
  ErVariant,
} from '@core';

/** Stand-in of the translation service: keys come back unchanged so the specs can assert on them. */
export function translateSpy() {
  return {
    instant: vi.fn((key: string) => key),
    translate: vi.fn((key: string) => key),
    currentLanguage: signal('en'),
    setLanguage: vi.fn(() => Promise.resolve({})),
  };
}

export const pageMeta: ErPageMeta = { current_page: 1, per_page: 25, total: 2, last_page: 1 };

export function wrap<T>(data: T, meta?: ErPageMeta): ErEnvelope<T> {
  return { success: true, message: 'ok', data, ...(meta ? { meta } : {}) };
}

export function ticket(id: string, overrides: Partial<ErTicket> = {}): ErTicket {
  return {
    id,
    ticket_number: `RP-2028-${id.padStart(6, '0')}`,
    tracking_token: `track-${id}`,
    contact_id: null,
    customer_name: 'Marta Rossi',
    customer_phone: '+393331112222',
    customer_email: null,
    customer_locale: 'it',
    notify_channel: 'sms',
    device_type: 'SMARTPHONE',
    device_brand: 'Apple',
    device_model: 'iPhone 13',
    imei_or_serial: '490154203237518',
    imei_valid: true,
    fmi_status: 'OFF',
    damage_type: 'SCREEN',
    problem_description: null,
    liquid_damage_no_warranty: false,
    untestable_on_intake_blank_screen: false,
    credentials_held: true,
    auto_wipe_on_pickup: true,
    passcode_wiped_at: null,
    esd_tray_number: '7',
    loaner_device_id: null,
    loaner_label: null,
    promised_minutes: null,
    estimated_completion_at: null,
    seconds_remaining: null,
    status: 'in_progress',
    quoted_amount: '120.00',
    extra_quote_amount: '0.00',
    total_due: '120.00',
    currency: 'EUR',
    b2b_dealer_account_id: null,
    invoice_id: null,
    intake_at: '2028-02-01T09:00:00+00:00',
    ready_at: null,
    delivered_at: null,
    checklists: [],
    parts: [],
    quote_updates: [],
    ...overrides,
  };
}

export function part(id: string, overrides: Partial<ErTicketPart> = {}): ErTicketPart {
  return {
    id,
    ticket_id: '1',
    variant_id: 'v-1',
    barcode: '8001234567890',
    description: 'Display iPhone 13',
    quality_tier: 'SoftOLED',
    serial_or_batch: 'LOT-9',
    quantity: 1,
    unit_price: '89.00',
    line_total: '89.00',
    is_defective: false,
    defect_note: null,
    stock_deducted: false,
    rma: null,
    ...overrides,
  };
}

export function board(
  overrides: Partial<Record<ErTicketStatus, ErTicket[]>> = {},
): { columns: Record<ErTicketStatus, ErTicket[]> } {
  const columns = {} as Record<ErTicketStatus, ErTicket[]>;
  for (const status of ER_BOARD_COLUMNS) {
    columns[status] = overrides[status] ?? [];
  }
  return { columns };
}

export function stats(overrides: Partial<ErStats> = {}): ErStats {
  return {
    tickets_by_status: {
      intake: 1,
      waiting_parts: 0,
      in_progress: 2,
      in_microsoldering: 0,
      waiting_quote_approval: 1,
      ready_for_pickup: 1,
      delivered: 0,
      abandoned: 0,
    },
    express_overdue: 1,
    pending_quotes: 1,
    low_stock_parts: 2,
    open_rma: 3,
    loaners_available: 2,
    loaners_out: 1,
    unclaimed_devices: 1,
    credentials_held: 4,
    ...overrides,
  };
}

export function reference(): ErReference {
  return {
    ticket_statuses: ['intake', 'in_progress', 'ready_for_pickup'],
    quality_tiers: ['OEM_ServicePack', 'SoftOLED', 'InCell_Aftermarket'],
    checklist_points: [],
    reminder_days: [15, 30, 60, 90, 180],
    express_minutes: { min: 30, max: 60 },
    store_hours: 'Mon-Fri 9-19',
    transitions: {
      intake: ['in_progress', 'waiting_parts', 'abandoned'],
      waiting_parts: ['in_progress'],
      in_progress: ['waiting_parts', 'in_microsoldering'],
      in_microsoldering: ['in_progress'],
      waiting_quote_approval: ['in_progress'],
      ready_for_pickup: ['in_progress', 'abandoned'],
      delivered: [],
      abandoned: [],
    },
  };
}

export function variant(id: string, overrides: Partial<ErVariant> = {}): ErVariant {
  return {
    id,
    product_id: null,
    sku: `SKU-${id}`,
    barcode: '8001234567890',
    part_name: 'Display iPhone 13',
    brand: 'Apple',
    device_model: 'iPhone 13',
    quality_tier: 'SoftOLED',
    drawer_bin: 'A3',
    stock_quantity: 4,
    reorder_level: 2,
    low_stock: false,
    retail_price: '89.00',
    b2b_price: '70.00',
    unit_cost: '50.00',
    supplier_warranty_months: 12,
    supplier_name: 'Parts Srl',
    is_active: true,
    ...overrides,
  };
}

export function claim(id: string, overrides: Partial<ErRmaClaim> = {}): ErRmaClaim {
  return {
    id,
    ticket_part_id: 'p-1',
    rma_number: `RMA-2028-${id.padStart(6, '0')}`,
    supplier_name: 'Parts Srl',
    status: 'OPEN',
    reason: null,
    tracking_code: null,
    credit_note_reference: null,
    credit_amount: null,
    shipped_at: null,
    resolved_at: null,
    ticket_number: 'RP-2028-000001',
    ...overrides,
  };
}

export function loaner(id: string, overrides: Partial<ErLoaner> = {}): ErLoaner {
  return {
    id,
    label: `Loaner ${id}`,
    device_type: 'SMARTPHONE',
    imei_or_serial: `SER-${id}`,
    condition: 'GOOD',
    deposit_amount: '50.00',
    is_active: true,
    current_ticket_id: null,
    assigned_at: null,
    notes: null,
    available: true,
    ...overrides,
  };
}

export function dealer(id: string, overrides: Partial<ErDealer> = {}): ErDealer {
  return {
    id,
    contact_id: null,
    name: `Shop ${id}`,
    vat_number: null,
    email: null,
    phone: null,
    price_tier: 'SILVER',
    discount_percent: '5.00',
    currency: 'EUR',
    is_active: true,
    notes: null,
    orders_count: 1,
    ...overrides,
  };
}

export function order(id: string, overrides: Partial<ErDealerOrder> = {}): ErDealerOrder {
  return {
    id,
    dealer_account_id: 'd-1',
    ticket_id: null,
    order_number: `DO-2028-${id.padStart(6, '0')}`,
    service_type: 'BGA_MICROSOLDERING',
    device_label: 'iPhone 11 logic board',
    serial_or_imei: null,
    fault_description: null,
    list_price: '100.00',
    price: '92.50',
    currency: 'EUR',
    status: 'SUBMITTED',
    billing_month: null,
    billed_at: null,
    dealer_name: 'Shop d-1',
    ...overrides,
  };
}

export function unclaimed(id: string, overrides: Partial<ErUnclaimed> = {}): ErUnclaimed {
  return {
    id,
    ticket_number: `RP-2028-${id.padStart(6, '0')}`,
    customer_name: 'Luca Verdi',
    customer_phone: '+393334445555',
    device: 'Samsung Galaxy S23',
    ready_at: '2027-12-01T10:00:00+00:00',
    days_waiting: 35,
    balance_due: '80.00',
    currency: 'EUR',
    next_step: 60,
    reminders: [{ days_threshold: 30, channel: 'sms', status: 'SENT', sent_at: '2028-01-01T09:00:00+00:00' }],
    ...overrides,
  };
}

export function buyback(id: string, overrides: Partial<ErBuyback> = {}): ErBuyback {
  return {
    id,
    deed_number: `BB-2028-${id.padStart(6, '0')}`,
    seller_name: 'Anna Neri',
    device_brand: 'Apple',
    device_model: 'iPhone 12',
    imei_or_serial: '490154203237518',
    imei_valid: true,
    condition: 'BROKEN',
    fmi_status: 'OFF',
    purchase_price: '90.00',
    expected_resale_price: null,
    currency: 'EUR',
    purpose: 'REFURBISH',
    vat_regime: 'MARGIN_ART_36',
    purchased_at: '2028-02-01T09:00:00+00:00',
    ...overrides,
  };
}

export function lookup(overrides: Partial<ErLookup> = {}): ErLookup {
  return {
    value: '490154203237518',
    is_imei: true,
    valid: true,
    tac: '49015420',
    brand: 'Apple',
    model: 'iPhone 13',
    device_type: 'SMARTPHONE',
    tiers: [
      {
        variant_id: 'v-1',
        sku: 'OEM-1',
        barcode: '111',
        part_name: 'Display OEM',
        quality_tier: 'OEM_ServicePack',
        drawer_bin: 'A1',
        stock_quantity: 2,
        retail_price: '149.00',
        b2b_price: '120.00',
        supplier_warranty_months: 24,
      },
      {
        variant_id: 'v-2',
        sku: 'OLED-1',
        barcode: '222',
        part_name: 'Display Soft OLED',
        quality_tier: 'SoftOLED',
        drawer_bin: 'A2',
        stock_quantity: 5,
        retail_price: '89.00',
        b2b_price: '70.00',
        supplier_warranty_months: 12,
      },
      {
        variant_id: 'v-3',
        sku: 'INC-1',
        barcode: '333',
        part_name: 'Display In-Cell',
        quality_tier: 'InCell_Aftermarket',
        drawer_bin: 'A3',
        stock_quantity: 0,
        retail_price: '59.00',
        b2b_price: '45.00',
        supplier_warranty_months: 6,
      },
    ],
    ...overrides,
  };
}

export function labels(): ErLabels {
  return {
    esd_tray: {
      width_mm: 62,
      height_mm: 29,
      tray: '7',
      ticket_number: 'RP-2028-000001',
      barcode: 'RP-2028-000001',
      lines: ['Apple iPhone 13', '490154203237518'],
      flags: ['LIQUID'],
    },
    receipt: {
      width_mm: 62,
      height_mm: 100,
      ticket_number: 'RP-2028-000001',
      customer_name: 'Marta Rossi',
      device: 'Apple iPhone 13',
      imei_or_serial: '490154203237518',
      quoted_amount: '89.00',
      currency: 'EUR',
      estimated_completion_at: null,
      qr_url: 'https://app.example/repair/track/abc',
      waiver_liquid: false,
      waiver_untested: false,
      auto_wipe: true,
    },
  };
}

export function publicQuote(overrides: Partial<ErPublicQuote> = {}): ErPublicQuote {
  return {
    ticket_number: 'RP-2028-000001',
    device: 'Apple iPhone 13',
    finding: 'Torn display flex cable',
    quote_delta: '35.00',
    currency: 'EUR',
    status: 'pending',
    expired: false,
    expires_at: '2028-02-08T09:00:00+00:00',
    responded_at: null,
    token: 'quote-token',
    ...overrides,
  };
}

export function publicTicket(overrides: Partial<ErPublicTicket> = {}): ErPublicTicket {
  return {
    ticket_number: 'RP-2028-000001',
    status: 'in_progress',
    device: 'Apple iPhone 13',
    intake_at: '2028-02-01T09:00:00+00:00',
    estimated_completion_at: null,
    seconds_remaining: 1200,
    ready_at: null,
    balance_due: null,
    currency: 'EUR',
    store_hours: 'Mon-Fri 9-19',
    credentials_wiped: false,
    pending_quote: null,
    ...overrides,
  };
}
