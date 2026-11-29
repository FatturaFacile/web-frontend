import { signal } from '@angular/core';
import { vi } from 'vitest';
import {
  OmByproduct,
  OmCycle,
  OmDelivery,
  OmEnvelope,
  OmPageMeta,
  OmSettlementPreview,
  OmSianMovement,
  OmStats,
  OmTank,
} from '@core';

/** Stand-in of the translation service: keys come back unchanged so the specs can assert on them. */
export function translateSpy() {
  return {
    instant: vi.fn((key: string) => key),
    translate: vi.fn((key: string) => key),
    currentLanguage: signal('en'),
  };
}

export const pageMeta: OmPageMeta = { current_page: 1, per_page: 25, total: 2, last_page: 1 };

export function wrap<T>(data: T, meta?: OmPageMeta): OmEnvelope<T> {
  return { success: true, message: 'ok', data, ...(meta ? { meta } : {}) };
}

export function delivery(id: string, overrides: Partial<OmDelivery> = {}): OmDelivery {
  return {
    id,
    campaign_year: 2027,
    lot_code: `2027-OL-${id}`,
    delivered_at: '2027-11-02T09:00:00+01:00',
    processing_mode: 'CONTO_TERZI',
    commodity: 'OLIVE',
    grain_type: null,
    farmer_contact_id: 'f-1',
    cultivar: 'Coratina',
    origin_municipality: null,
    cadastral_reference: null,
    sian_origin_code: null,
    certification: 'EVO',
    gross_weight_kg: '1200.000',
    tare_kg: '400.000',
    crate_count: 10,
    crate_unit_tare_kg: '2.000',
    net_weight_kg: '780.000',
    weighbridge_ticket: 'T-1',
    scale_payload: null,
    scale_read_at: null,
    scheduled_at: '2027-11-02T10:00:00+01:00',
    estimated_duration_minutes: 60,
    hopper_line: 'L1',
    status: 'WEIGHED',
    sms_reminder_sent_at: null,
    sms_recipient_phone: '+393331112222',
    sms_status: null,
    notes: null,
    farmer_name: 'Azienda Rossi',
    cycle: null,
    settlement_id: null,
    ...overrides,
  };
}

export function cycle(id: string, overrides: Partial<OmCycle> = {}): OmCycle {
  return {
    id,
    delivery_id: 'd-1',
    line_code: 'L1',
    status: 'IN_PROGRESS',
    started_at: '2027-11-02T10:00:00+01:00',
    ended_at: null,
    malaxation_temperature_c: '24.00',
    water_added_l: '0.00',
    input_net_kg: '1000.000',
    output_kg: '0.000',
    output_liters: '0.000',
    density_kg_per_l: '0.9160',
    yield_percent: '0.00',
    cold_extraction: false,
    acidity_pct: null,
    peroxides: null,
    polyphenols_mg_kg: null,
    panel_notes: null,
    quality_class: null,
    quality_warnings: null,
    sansa_kg: '0.000',
    nocciolino_kg: '0.000',
    vegetation_water_l: '0.000',
    bran_kg: '0.000',
    pickup_kg: '0.000',
    molenda_kg: '0.000',
    mill_stock_kg: '0.000',
    target_tank_id: null,
    completed_at: null,
    lot_code: '2027-OL-00001',
    commodity: 'OLIVE',
    processing_mode: 'CONTO_TERZI',
    certification: 'EVO',
    farmer_name: 'Azienda Rossi',
    settlement_id: null,
    ...overrides,
  };
}

export function tank(id: string, overrides: Partial<OmTank> = {}): OmTank {
  return {
    id,
    code: `T-${id}`,
    description: null,
    material: 'INOX_AISI_304',
    capacity_kg: '1000.000',
    capacity_l: '1091.703',
    stock_kg: '500.000',
    stock_l: '545.852',
    category: 'EVO',
    origin_designation: 'ITALIA',
    lot_composition: { '2027-OL-00001': 500 },
    temperature_c: null,
    is_active: true,
    grid_row: 1,
    grid_col: 1,
    zone_label: null,
    fill_percent: 50,
    free_kg: 500,
    ...overrides,
  };
}

export function movement(id: string, overrides: Partial<OmSianMovement> = {}): OmSianMovement {
  return {
    id,
    progressive: 1,
    operation_date: '2027-11-02',
    transmission_deadline: '2027-11-08',
    causal: 'C02',
    from_tank_id: null,
    to_tank_id: 't-1',
    counterparty_contact_id: 'f-1',
    counterparty_name: 'Azienda Rossi',
    counterparty_cuaa: 'RSSMRA85T10A562S',
    quantity_kg: '180.000',
    quantity_l: '196.507',
    category: 'EVO',
    origin_designation: 'ITALIA',
    lot_code: '2027-OL-00001',
    bottle_format: null,
    bottle_count: null,
    package_lot: null,
    best_before: null,
    status: 'DRAFT',
    sian_protocol: null,
    transmitted_at: null,
    source_type: null,
    source_id: null,
    error_message: null,
    notes: null,
    from_tank_code: null,
    to_tank_code: 'T-1',
    days_left: 4,
    alert_level: 'ok',
    ...overrides,
  };
}

export function byproduct(id: string, overrides: Partial<OmByproduct> = {}): OmByproduct {
  return {
    id,
    byproduct_type: 'SANSA_VERGINE',
    movement_date: '2027-11-03',
    quantity: '800.000',
    unit: 'kg',
    delivery_id: null,
    cycle_id: null,
    counterparty_contact_id: null,
    counterparty_name: 'Sansificio Sud',
    destination_type: 'SANSIFICIO',
    transport_document: 'DDT-10',
    cadastral_parcel: null,
    parcel_area_ha: null,
    m3_per_ha: null,
    notes: null,
    ...overrides,
  };
}

export function stats(overrides: Partial<OmStats> = {}): OmStats {
  return {
    campaign_year: 2027,
    olives_milled_kg: 12000,
    olives_milled_quintals: 120,
    oil_produced_kg: 1800,
    average_yield_percent: 15,
    grain_milled_kg: 500,
    flour_produced_kg: 400,
    average_flour_yield_percent: 80,
    cold_extraction_cycles: 3,
    deliveries_by_status: { BOOKED: 1, MILLED: 2 },
    oil_stock_by_category: [{ category: 'EVO', stock_kg: 900, capacity_kg: 2000, tanks: 2 }],
    quality_breakdown: { EVO: 1800 },
    molenda_retained_kg: 120,
    sian: { overdue: 1, due_soon: 2, alerts: [] },
    yield_trend: [{ date: '2027-11-02', yield_percent: 15, cycles: 2 }],
    hoppers: [
      {
        line: 'L1',
        cycle_id: 'c-1',
        lot_code: '2027-OL-00001',
        started_at: '2027-11-02T10:00:00+01:00',
        input_net_kg: '1000.000',
      },
    ],
    byproducts_produced: {
      sansa_kg: 6000,
      nocciolino_kg: 900,
      vegetation_water_l: 4000,
      bran_kg: 0,
    },
    byproducts_moved_count: 2,
    ...overrides,
  };
}

export const settlementPreview: OmSettlementPreview = {
  cycle_id: 'c-1',
  lot_code: '2027-OL-00001',
  olive_net_kg: '1000.000',
  output_kg: '180.000',
  available_kg: '60.000',
  calculation: {
    service_net: '100.00',
    service_vat_rate: '22.00',
    service_vat: '22.00',
    service_total: '122.00',
    retained_kg: '20.000',
    retained_percent: '11.11',
    oil_price_per_kg: '7.0000',
    retained_value_net: '140.00',
    purchase_vat_rate: '4.00',
    purchase_vat: '5.60',
    purchase_total: '145.60',
    cash_balance: '-23.60',
    compensation: '122.00',
    cash_direction: 'mill_pays',
    farmer_pickup_kg: '40.000',
  },
  documents: {
    service_invoice: { net: '100.00', vat: '22.00', total: '122.00' },
    purchase_document: { net: '140.00', vat: '5.60', total: '145.60' },
  },
  requires_tank: true,
};
