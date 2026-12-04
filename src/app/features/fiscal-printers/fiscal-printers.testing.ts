import { signal } from '@angular/core';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { FpClosure, FpDevice, FpReceipt, FpReceiptPreview, FpTerminalTransaction } from '@core';

/** Stand-in of the translation service: keys come back unchanged so the specs can assert on them. */
export function translateSpy() {
  return {
    instant: vi.fn((key: string) => key),
    translate: vi.fn((key: string) => key),
    currentLanguage: signal('en'),
    setLanguage: vi.fn(() => Promise.resolve({})),
  };
}

export const wrap = <T>(data: T) => of({ success: true, message: 'ok', data });

export const paged = <T>(data: T[], meta: Record<string, unknown> = {}) =>
  of({
    success: true,
    message: 'ok',
    data,
    meta: { total: data.length, current_page: 1, per_page: 25, last_page: 1, ...meta },
  });

export function italianDevice(overrides: Partial<FpDevice> = {}): FpDevice {
  return {
    id: 'device-it',
    name: 'Cassa Lugano',
    country_code: 'IT',
    driver_protocol: 'EpsonFiscalXml',
    store_warehouse_id: null,
    pos_terminal_id: null,
    matricola_rt: '99IEC000123',
    ip_address_or_serial_port: '192.168.1.50',
    port: 80,
    timeout_ms: 5000,
    uid_mwst: null,
    vat_department_mapping: {
      '22': 1,
      '10': 2,
      '5': 3,
      '4': 4,
      N1: 5,
      N2: 6,
      N3: 7,
      N4: 8,
      N5: 9,
      N6: 10,
    },
    payment_terminal_config: null,
    has_driver_config: false,
    status: 'Online',
    last_ping_at: null,
    last_z_closure_at: null,
    created_at: '2027-01-01T08:00:00Z',
    updated_at: '2027-01-01T08:00:00Z',
    ...overrides,
  };
}

export function swissDevice(overrides: Partial<FpDevice> = {}): FpDevice {
  return italianDevice({
    id: 'device-ch',
    name: 'Kasse Zürich',
    country_code: 'CH',
    driver_protocol: 'SwissEscPos',
    matricola_rt: null,
    uid_mwst: 'CHE-116.268.023 MWST',
    vat_department_mapping: {},
    payment_terminal_config: {
      provider: 'TwintQr',
      terminal_id: null,
      host: null,
      port: null,
      merchant_id: 'M-1',
    },
    ...overrides,
  });
}

export function receipt(overrides: Partial<FpReceipt> = {}): FpReceipt {
  return {
    id: 'receipt-1',
    pos_order_id: 'sale-1',
    fiscal_device_id: 'device-it',
    device: {
      id: 'device-it',
      name: 'Cassa Lugano',
      country_code: 'IT',
      driver_protocol: 'EpsonFiscalXml',
    },
    document_type: 'SaleReceipt',
    z_closure_number: 12,
    receipt_progressive_number: 34,
    lottery_code: null,
    customer_tax_id_for_invoice: null,
    original_emission_id: null,
    original_matricola_rt: null,
    original_emission_date: null,
    original_z_closure_number: null,
    original_receipt_number: null,
    cash_amount: '10.00',
    electronic_amount: '12.20',
    cash_rounding_delta: '0.00',
    total_amount: '22.20',
    vat_breakdown: [
      { rate: '22.00', nature: null, department: 1, net: '18.20', vat: '4.00', gross: '22.20' },
    ],
    transmission_status: 'Simulated',
    emitted_at: '2027-01-18T09:00:00Z',
    voided: false,
    ...overrides,
  };
}

export function closure(overrides: Partial<FpClosure> = {}): FpClosure {
  return {
    id: 'closure-1',
    fiscal_device_id: 'device-it',
    device: { id: 'device-it', name: 'Cassa Lugano' },
    closure_date: '2027-01-18',
    z_report_number: 12,
    receipts_count: 5,
    voids_count: 1,
    returns_count: 0,
    total_cash: '100.00',
    total_electronic_payment: '50.00',
    total_amount: '150.00',
    total_vat_breakdown: [
      { rate: '22.00', nature: null, department: 1, net: '122.95', vat: '27.05', gross: '150.00' },
    ],
    ade_transmission_id: null,
    transmission_status: 'Pending',
    rejection_reason: null,
    corrispettivi_register_entry_id: 'register-1',
    journal_entry_id: 'journal-1',
    closed_by_user_id: 'user-1',
    closed_at: '2027-01-18T20:00:00Z',
    ...overrides,
  };
}

export function preview(overrides: Partial<FpReceiptPreview> = {}): FpReceiptPreview {
  return {
    document_type: 'SaleReceipt',
    total_amount: '22.20',
    cash_amount: '10.00',
    electronic_amount: '12.20',
    cash_rounding_delta: '0.00',
    vat_breakdown: [
      { rate: '22.00', nature: null, department: 1, net: '18.20', vat: '4.00', gross: '22.20' },
    ],
    payload: '<printerFiscalReceipt/>',
    payload_format: 'xml',
    uid_mwst: null,
    lottery_barcode: null,
    warnings: [],
    ...overrides,
  };
}

export function transaction(overrides: Partial<FpTerminalTransaction> = {}): FpTerminalTransaction {
  return {
    id: 'tx-1',
    pos_order_id: 'sale-1',
    fiscal_device_id: 'device-ch',
    provider: 'TwintQr',
    amount: '12.20',
    currency: 'CHF',
    status: 'AwaitingCustomer',
    terminal_reference_id: 'ref-1',
    authorization_code: null,
    masked_pan: null,
    card_brand: null,
    qr_payload: 'twint://pay?ref=1',
    completed_at: null,
    is_final: false,
    created_at: '2027-01-18T09:00:00Z',
    ...overrides,
  };
}
