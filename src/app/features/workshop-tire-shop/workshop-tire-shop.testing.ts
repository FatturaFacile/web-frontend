import { signal } from '@angular/core';
import { of } from 'rxjs';
import { vi } from 'vitest';
import {
  WtsBay,
  WtsCampaignDispatch,
  WtsCampaignRun,
  WtsCampaignRunResult,
  WtsCampaignSettings,
  WtsChDisposalTariff,
  WtsCheckInResult,
  WtsDashboard,
  WtsDeposit,
  WtsDictionary,
  WtsEnvelope,
  WtsInspection,
  WtsInvoiceResult,
  WtsLabel,
  WtsLookupResult,
  WtsPageMeta,
  WtsPfuBracket,
  WtsPickingRow,
  WtsPlanner,
  WtsPlannerBooking,
  WtsServiceEntry,
  WtsSlots,
  WtsStorageTariff,
  WtsTireReadiness,
  WtsVehicle,
  WtsVehicleOverview,
  WtsWarehouseMap,
  WtsWorkOrder,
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

export const pageMeta: WtsPageMeta = { current_page: 1, per_page: 25, total: 2, last_page: 1 };

export function wrap<T>(data: T, meta?: WtsPageMeta): WtsEnvelope<T> {
  return { success: true, message: 'ok', data, ...(meta ? { meta } : {}) };
}

export function vehicle(id: string, overrides: Partial<WtsVehicle> = {}): WtsVehicle {
  return {
    id,
    customer_id: 'c-1',
    customer_name: 'Marta Rossi',
    license_plate: `ZH${id}00`,
    vin_number: 'WVWZZZ1KZ6W000001',
    swiss_type_approval_code: '1234',
    country_code: 'CH',
    vehicle_class: 'passenger',
    make: 'VW',
    model: 'Golf',
    version: null,
    engine_code: null,
    fuel_type: 'petrol',
    kw_power: 85,
    first_registration_date: '2020-03-01',
    current_mileage_km: 54000,
    next_inspection_due_date: '2026-12-20',
    next_inspection_rule: 'ch_mfk_5_3_2',
    approved_tire_sizes: ['205/55 R16'],
    digital_service_book_notes: null,
    created_at: null,
    ...overrides,
  };
}

export function inspection(overrides: Partial<WtsInspection> = {}): WtsInspection {
  return {
    due_date: '2026-12-20',
    days_left: 12,
    status: 'critical',
    country_code: 'CH',
    rule_code: 'ch_mfk_5_3_2',
    rule_label_key: 'workshopTireShop.rule.ch_mfk_5_3_2',
    first_years: 5,
    then_years: [3, 2],
    ...overrides,
  };
}

export function deposit(id: string, overrides: Partial<WtsDeposit> = {}): WtsDeposit {
  return {
    id,
    deposit_code: `HG-2026-${id.padStart(5, '0')}`,
    vehicle_id: 'v-1',
    license_plate: 'ZH10000',
    customer_id: 'c-1',
    customer_name: 'Marta Rossi',
    season_type: 'winter',
    tire_brand: 'Michelin',
    tire_model: 'Alpin',
    tire_size: '205/55 R16',
    dot_code: '2321',
    tread_depth_fl_mm: 6,
    tread_depth_fr_mm: 5.5,
    tread_depth_rl_mm: 3.5,
    tread_depth_rr_mm: 1.2,
    with_rims: true,
    rim_type: 'alloy',
    rim_condition_notes: null,
    warehouse_location_bin_id: 'b-1',
    bin_barcode: 'TIRE-A-01-1-1',
    storage_fee_tariff_id: null,
    status: 'checked_in',
    allowed_transitions: ['picking_requested', 'disposed'],
    checked_in_at: '2026-10-01T09:00:00+00:00',
    picking_requested_at: null,
    picking_due_at: null,
    picking_work_order_id: null,
    prepared_at: null,
    checked_out_at: null,
    warnings: [],
    notes: null,
    ...overrides,
  };
}

export function label(code: 'AS' | 'AD' | 'PS' | 'PD'): WtsLabel {
  return {
    position: code,
    position_code: code,
    zpl: `^XA^FO20,20^FDZH10000^FS^FO20,60^FD${code}^FS^FO20,100^FDHG-2026-00001^FS^XZ`,
  };
}

export function checkInResult(): WtsCheckInResult {
  return {
    deposit: deposit('1'),
    warnings: [
      {
        code: 'tread.below_legal_minimum',
        severity: 'danger',
        position_code: 'PD',
        depth_mm: 1.2,
        threshold_mm: 1.6,
        message: 'Wheel PD: tread depth 1.2 mm is below the legal minimum of 1.6 mm.',
      },
    ],
    labels: [label('AS'), label('AD'), label('PS'), label('PD')],
    receipt_html: '<html><body><h1>Receipt</h1></body></html>',
  };
}

export function warehouseMap(): WtsWarehouseMap {
  const row = {
    id: 'd-1',
    deposit_code: 'HG-2026-00001',
    license_plate: 'ZH10000',
    customer_id: 'c-1',
    customer_name: 'Marta Rossi',
    season_type: 'winter' as const,
    tire_size: '205/55 R16',
    status: 'checked_in' as const,
    checked_in_at: '2026-10-01T09:00:00+00:00',
    matches: true,
  };
  const bin = (id: string, shelf: string, occupied: number, capacity: number, locked = false) => ({
    id,
    code: `A-${id}`,
    barcode: `TIRE-A-${id}`,
    zone_code: 'TIRE',
    aisle_code: 'A',
    rack_code: '01',
    shelf_code: shelf,
    capacity_sets: capacity,
    is_locked: locked,
    x: null,
    y: null,
    occupied,
    free: Math.max(0, capacity - occupied),
    matches: occupied > 0,
    deposits: occupied > 0 ? [row] : [],
  });
  return {
    zones: [
      {
        code: 'TIRE',
        aisles: [
          {
            code: 'A',
            racks: [
              {
                code: '01',
                bins: [
                  bin('1', '1', 0, 2),
                  bin('2', '1', 1, 2),
                  bin('3', '2', 2, 2),
                  bin('4', '2', 0, 2, true),
                ],
              },
            ],
          },
        ],
      },
    ],
    totals: {
      bins: 4,
      capacity_sets: 8,
      occupied_sets: 3,
      free_sets: 5,
      utilisation_pct: 37.5,
      unassigned_sets: 1,
    },
    unassigned_deposits: [{ ...row, id: 'd-9', deposit_code: 'HG-2026-00009', matches: false }],
    matched_deposit_ids: ['d-1'],
  };
}

export function pickingRow(id: string, overrides: Partial<WtsPickingRow> = {}): WtsPickingRow {
  return {
    deposit_id: id,
    deposit_code: `HG-2026-${id.padStart(5, '0')}`,
    status: 'picking_requested',
    season_type: 'summer',
    tire_size: '205/55 R16',
    bin: 'TIRE-A-01-1-1',
    license_plate: 'ZH10000',
    customer_name: 'Marta Rossi',
    picking_requested_at: '2026-03-01T08:00:00+00:00',
    prepared_at: null,
    appointment_at: '2026-03-02T09:00:00+00:00',
    minutes_until_appointment: 45,
    work_order: {
      id: 'w-1',
      order_number: 'WO-1',
      status: 'booked',
      bay_id: 'bay-1',
      bay_code: 'TIRE',
    },
    ...overrides,
  };
}

export function readiness(overrides: Partial<WtsTireReadiness> = {}): WtsTireReadiness {
  return {
    has_deposit: true,
    deposit_id: 'd-1',
    deposit_code: 'HG-2026-00001',
    season_type: 'summer',
    status: 'prepared_for_bay',
    ready: true,
    picking_requested: true,
    picking_triggered: false,
    bin: 'TIRE-A-01-1-1',
    picking_due_at: null,
    ...overrides,
  };
}

export function bay(id: string, overrides: Partial<WtsBay> = {}): WtsBay {
  return {
    id,
    code: id.toUpperCase(),
    name: `Bay ${id}`,
    is_active: true,
    bay_type: 'tire_change',
    capacity: 1,
    color: '#1677ff',
    sort_order: 0,
    ...overrides,
  };
}

export function plannerBooking(
  id: string,
  overrides: Partial<WtsPlannerBooking> = {},
): WtsPlannerBooking {
  return {
    id,
    order_number: `WO-${id}`,
    status: 'booked',
    service_kind: 'tire_change',
    scheduled_start: '2026-03-02T09:00:00+00:00',
    scheduled_end: '2026-03-02T10:00:00+00:00',
    license_plate: 'ZH10000',
    vehicle_label: 'VW Golf',
    customer_name: 'Marta Rossi',
    courtesy_car_vehicle_id: null,
    tire_readiness: readiness(),
    ...overrides,
  };
}

export function planner(): WtsPlanner {
  return {
    from: '2026-03-02T00:00:00+00:00',
    to: '2026-03-03T00:00:00+00:00',
    bays: [
      {
        ...bay('tire'),
        bookings: [
          plannerBooking('1'),
          plannerBooking('2', {
            tire_readiness: readiness({ ready: false, status: 'picking_requested' }),
            scheduled_start: '2026-03-02T11:00:00+00:00',
            scheduled_end: '2026-03-02T12:00:00+00:00',
          }),
        ],
      },
      { ...bay('mech', { bay_type: 'mechanic', color: '#fa8c16' }), bookings: [] },
    ],
    unscheduled: [
      plannerBooking('3', { scheduled_start: null, scheduled_end: null, tire_readiness: null }),
    ],
  };
}

export function slots(overrides: Partial<WtsSlots> = {}): WtsSlots {
  return {
    date: '2026-03-02',
    bay_type: 'tire_change',
    duration_minutes: 45,
    slots: [
      {
        start: '2026-03-02T09:00:00+00:00',
        end: '2026-03-02T09:45:00+00:00',
        bays: [{ id: 'bay-1', code: 'TIRE', name: 'Tire bay' }],
      },
      {
        start: '2026-03-02T09:30:00+00:00',
        end: '2026-03-02T10:15:00+00:00',
        bays: [{ id: 'bay-1', code: 'TIRE', name: 'Tire bay' }],
      },
    ],
    tire_readiness: readiness(),
    ...overrides,
  };
}

export function workOrder(id: string, overrides: Partial<WtsWorkOrder> = {}): WtsWorkOrder {
  return {
    id,
    order_number: `WO-${id}`,
    vehicle_id: 'v-1',
    license_plate: 'ZH10000',
    customer_id: 'c-1',
    customer_name: 'Marta Rossi',
    bay_id: 'bay-1',
    service_kind: 'tire_change',
    scheduled_start: '2026-03-02T09:00:00+00:00',
    scheduled_end: '2026-03-02T10:00:00+00:00',
    intake_mileage_km: 54000,
    fuel_level_percentage: 40,
    walkaround_damage: [{ zone: 'front', x: 50, y: 10, type: 'scratch', photo_urls: [] }],
    courtesy_car_vehicle_id: null,
    technician_time_logs: [],
    linked_tire_deposit_id: 'd-1',
    status: 'booked',
    allowed_transitions: ['checked_in', 'draft', 'cancelled'],
    country_code: 'CH',
    currency: 'CHF',
    invoice_id: null,
    invoice_number: null,
    invoiced_at: null,
    notes: null,
    labor_lines: [
      {
        labor_guide_code: 'T-01',
        description: 'Wheel change',
        hours: 1,
        hourly_rate: 120,
        vat_rate: 8.1,
        technician_user_id: null,
      },
    ],
    part_lines: [
      {
        product_id: null,
        sku: 'TYRE-205',
        description: 'Winter tire',
        quantity: 4,
        unit_price: 100,
        vat_rate: 8.1,
        is_tire: true,
        is_new_tire: true,
        tire_weight_kg: 9,
        tire_category: 'passenger',
        batch_lot: null,
        stock_reserved: true,
        stock_issued: false,
      },
    ],
    ...overrides,
  };
}

export function invoiceResult(overrides: Partial<WtsInvoiceResult> = {}): WtsInvoiceResult {
  return {
    preview: true,
    already_invoiced: false,
    order: workOrder('1', { status: 'completed', allowed_transitions: ['invoiced'] }),
    invoice: null,
    currency: 'CHF',
    jurisdiction: 'CH',
    lines: [
      {
        kind: 'labor',
        code: 'T-01',
        description: 'Wheel change',
        quantity: '1.00',
        unit_price: '120.00',
        vat_rate: '8.10',
        net: '120.00',
        vat: '9.72',
        gross: '129.72',
      },
      {
        kind: 'part',
        code: 'TYRE-205',
        description: 'Winter tire',
        quantity: '4.00',
        unit_price: '100.00',
        vat_rate: '8.10',
        net: '400.00',
        vat: '32.40',
        gross: '432.40',
      },
      {
        kind: 'regulatory',
        code: 'VRG',
        description: 'Disposal fee',
        quantity: '4.00',
        unit_price: '3.00',
        vat_rate: '8.10',
        net: '12.00',
        vat: '0.97',
        gross: '12.97',
      },
    ],
    totals: { net: '532.00', vat: '43.09', gross: '575.09' },
    ...overrides,
  };
}

export function serviceEntry(
  id: string,
  overrides: Partial<WtsServiceEntry> = {},
): WtsServiceEntry {
  return {
    id,
    vehicle_id: 'v-1',
    entry_date: '2026-02-01',
    mileage_km: 50000,
    entry_type: 'service',
    work_order_id: null,
    parts: [{ description: 'Oil filter', sku: 'OF-1', quantity: 1 }],
    batch_lots: [{ description: 'Engine oil 5W30', batch_lot: 'L-778' }],
    technician_notes: 'All good',
    next_deadlines: [{ label: 'Brake fluid', due_date: '2028-02-01', due_mileage_km: null }],
    created_at: null,
    ...overrides,
  };
}

export function overview(overrides: Partial<WtsVehicleOverview> = {}): WtsVehicleOverview {
  return {
    vehicle: vehicle('1'),
    inspection: inspection(),
    active_deposits: [deposit('1')],
    open_work_orders: [workOrder('1')],
    service_history: [serviceEntry('e-1'), serviceEntry('e-2', { entry_type: 'recall' })],
    ...overrides,
  };
}

export function lookupResult(overrides: Partial<WtsLookupResult> = {}): WtsLookupResult {
  return {
    found: true,
    key: { type: 'plate', value: 'ZH123456' },
    from_cache: true,
    source: 'local_mock',
    vehicle: {
      license_plate: 'ZH123456',
      vin_number: 'WVWZZZ1KZ6W000001',
      swiss_type_approval_code: '1234',
      country_code: 'CH',
      vehicle_class: 'passenger',
      make: 'VW',
      model: 'Golf',
      version: null,
      engine_code: null,
      fuel_type: 'petrol',
      kw_power: 85,
      first_registration_date: '2020-03-01',
      approved_tire_sizes: ['205/55 R16'],
      source: 'local_mock',
      is_mock: true,
    },
    existing_vehicle_id: null,
    type_approval: { valid: false, kind: null, issues: ['too_short'] },
    ...overrides,
  };
}

export function dashboard(overrides: Partial<WtsDashboard> = {}): WtsDashboard {
  return {
    vehicles: 12,
    inspections_due_30_days: 3,
    inspections_overdue: 1,
    deposits_in_warehouse: 8,
    picking_queue: 2,
    open_work_orders: 5,
    appointments_today: 4,
    to_invoice: 1,
    last_campaign_run: { id: 'r-1', run_date: '2026-03-01', dispatched: 7, failed: 1 },
    ...overrides,
  };
}

export function dictionary(): WtsDictionary {
  return {
    locale: 'en',
    texts: {},
    catalogs: {
      tread: { legal_minimum_mm: 1.6, winter_recommended_mm: 4 },
      booking: {
        slot_minutes: 30,
        day_start: '08:00',
        day_end: '18:00',
        default_duration_minutes: { mechanic: 120, alignment: 60, tire_change: 45 },
      },
      vat: {
        CH: { standard: 8.1, reduced: 2.6, exempt: 0 },
        IT: { standard: 22, reduced: 10, exempt: 0 },
      },
    },
  };
}

export function storageTariff(
  id: string,
  overrides: Partial<WtsStorageTariff> = {},
): WtsStorageTariff {
  return {
    id,
    code: `ST-${id}`,
    is_global: false,
    season: 'winter',
    fee_amount: 80,
    currency: 'CHF',
    per_months: 6,
    vat_rate_key: 'standard',
    is_active: true,
    ...overrides,
  };
}

export function pfu(id: string): WtsPfuBracket {
  return {
    id,
    code: `PFU-${id}`,
    is_global: true,
    min_weight_kg: 0,
    max_weight_kg: 5,
    contribution_amount: 1.2,
    currency: 'EUR',
    valid_from: '2026-01-01',
    valid_to: null,
    vat_regime: 'standard',
    is_indicative: true,
    reference_note: 'Reference note of the source',
  };
}

export function disposal(id: string): WtsChDisposalTariff {
  return {
    id,
    code: `VRG-${id}`,
    is_global: true,
    tire_category: 'passenger',
    amount_per_unit: 3,
    currency: 'CHF',
    valid_from: '2026-01-01',
    valid_to: null,
    vat_regime: 'standard',
    is_indicative: true,
    reference_note: 'vRG reference',
  };
}

export function campaignSettings(
  overrides: Partial<WtsCampaignSettings> = {},
): WtsCampaignSettings {
  return {
    enabled: true,
    inspection_windows: [60, 30, 15],
    season_windows: [30, 15, 0],
    season_switch: { summer_from: '03-15', winter_from: '10-01' },
    channels: ['email', 'sms'],
    template_codes: { inspection: 'wts_inspection', season: 'wts_season' },
    booking_base_url: 'https://app.example.test',
    ...overrides,
  };
}

export function campaignRun(id: string): WtsCampaignRun {
  return {
    id,
    run_date: '2026-03-01',
    trigger: 'manual',
    dry_run: false,
    candidates_count: 8,
    dispatched_count: 7,
    skipped_count: 0,
    failed_count: 1,
    started_at: '2026-03-01T06:00:00+00:00',
    finished_at: '2026-03-01T06:01:00+00:00',
  };
}

export function campaignRunResult(): WtsCampaignRunResult {
  return {
    run: null,
    candidates: [
      {
        kind: 'season',
        window_days: 30,
        period: '2026-03-15',
        vehicle_id: 'v-1',
        license_plate: 'ZH10000',
        customer_id: 'c-1',
        deposit_id: 'd-1',
        status: 'would_send',
      },
    ],
    counts: { candidates: 1, dispatched: 0, skipped: 0, failed: 0 },
  };
}

export function dispatchRow(id: string): WtsCampaignDispatch {
  return {
    id,
    campaign_run_id: 'r-1',
    vehicle_id: 'v-1',
    deposit_id: 'd-1',
    customer_id: 'c-1',
    kind: 'season',
    window_days: 30,
    period: '2026-03-15',
    channel: 'email',
    status: 'sent',
    sent_at: '2026-03-01T06:00:30+00:00',
    booking_link: 'https://app.example.test/workshop-tire-shop/booking?plate=ZH10000&token=abc',
    error: null,
  };
}

/** The workshop API with a happy answer for every call; a spec overrides the calls it cares about. */
export function apiMock(): Record<string, ReturnType<typeof vi.fn>> {
  return {
    getDictionary: vi.fn(() => of(wrap(dictionary()))),
    getDashboard: vi.fn(() => of(wrap(dashboard()))),
    provision: vi.fn(() => of(wrap({ bays_created: 3, bins_created: 4 }))),
    regulatoryPreview: vi.fn(() =>
      of(
        wrap({
          country_code: 'CH',
          rule_code: 'ch_mfk_5_3_2',
          rule_label_key: 'workshopTireShop.rule.ch_mfk_5_3_2',
          next_inspection_due_date: '2025-03-01',
          type_approval: null,
        }),
      ),
    ),
    listVehicles: vi.fn(() =>
      of(wrap([vehicle('1'), vehicle('2', { next_inspection_due_date: null })], pageMeta)),
    ),
    createVehicle: vi.fn(() => of(wrap(vehicle('3')))),
    lookupVehicle: vi.fn(() => of(wrap(lookupResult()))),
    getVehicle: vi.fn((id: string) => of(wrap(vehicle(id)))),
    getVehicleOverview: vi.fn(() => of(wrap(overview()))),
    addServiceEntry: vi.fn(() => of(wrap(serviceEntry('e-3')))),
    listDeposits: vi.fn(() =>
      of(
        wrap(
          [
            deposit('1'),
            deposit('2', {
              status: 'picking_requested',
              allowed_transitions: ['prepared_for_bay', 'checked_in'],
            }),
          ],
          pageMeta,
        ),
      ),
    ),
    checkIn: vi.fn(() => of(wrap(checkInResult()))),
    getPickingQueue: vi.fn(() =>
      of(
        wrap([
          pickingRow('1'),
          pickingRow('2', { status: 'prepared_for_bay', minutes_until_appointment: -15 }),
        ]),
      ),
    ),
    getWarehouseMap: vi.fn(() => of(wrap(warehouseMap()))),
    getLabels: vi.fn(() =>
      of(wrap({ labels: [label('AS'), label('AD'), label('PS'), label('PD')] })),
    ),
    getReceipt: vi.fn(() => of(wrap({ receipt_html: '<p>Receipt</p>' }))),
    requestPicking: vi.fn(() => of(wrap(deposit('1', { status: 'picking_requested' })))),
    prepareDeposit: vi.fn(() => of(wrap(deposit('1', { status: 'prepared_for_bay' })))),
    checkOut: vi.fn(() => of(wrap(deposit('1', { status: 'checked_out' })))),
    returnToRack: vi.fn(() => of(wrap(deposit('1')))),
    disposeDeposit: vi.fn(() => of(wrap(deposit('1', { status: 'disposed' })))),
    listStorageTariffs: vi.fn(() =>
      of(wrap([storageTariff('1'), storageTariff('2', { is_global: true })])),
    ),
    createStorageTariff: vi.fn(() => of(wrap(storageTariff('3')))),
    updateStorageTariff: vi.fn(() => of(wrap(storageTariff('1')))),
    listPfuTariffs: vi.fn(() => of(wrap([pfu('1')]))),
    listChDisposalTariffs: vi.fn(() => of(wrap([disposal('1')]))),
    listWorkOrders: vi.fn(() =>
      of(
        wrap(
          [
            workOrder('1'),
            workOrder('2', { status: 'completed', allowed_transitions: ['invoiced'] }),
          ],
          pageMeta,
        ),
      ),
    ),
    createWorkOrder: vi.fn(() =>
      of(
        wrap({
          order: workOrder('9'),
          tire_readiness: readiness({ picking_triggered: true }),
          warnings: [],
        }),
      ),
    ),
    getWorkOrder: vi.fn((id: string) => of(wrap(workOrder(id)))),
    updateWorkOrder: vi.fn((id: string) =>
      of(wrap({ order: workOrder(id), warnings: [{ code: 'tire_readiness.not_prepared' }] })),
    ),
    transitionWorkOrder: vi.fn(() =>
      of(
        wrap({
          order: workOrder('1', {
            status: 'checked_in',
            allowed_transitions: ['in_progress', 'cancelled'],
          }),
          warnings: [],
        }),
      ),
    ),
    previewInvoice: vi.fn(() => of(wrap(invoiceResult()))),
    createInvoice: vi.fn(() =>
      of(wrap(invoiceResult({ preview: false, invoice: { id: 'inv-1', number: 'INV-1' } }))),
    ),
    getPlanner: vi.fn(() => of(wrap(planner()))),
    listBays: vi.fn(() => of(wrap([bay('tire'), bay('mech', { bay_type: 'mechanic' })]))),
    createBay: vi.fn(() => of(wrap(bay('new')))),
    updateBay: vi.fn(() => of(wrap(bay('tire')))),
    getSlots: vi.fn(() => of(wrap(slots()))),
    book: vi.fn(() =>
      of(wrap({ order: workOrder('7'), tire_readiness: readiness(), warnings: [] })),
    ),
    getCampaignSettings: vi.fn(() => of(wrap(campaignSettings()))),
    saveCampaignSettings: vi.fn(() => of(wrap(campaignSettings({ enabled: false })))),
    listCampaignRuns: vi.fn(() => of(wrap([campaignRun('r-1')]))),
    runCampaign: vi.fn(() => of(wrap(campaignRunResult()))),
    listCampaignDispatches: vi.fn(() => of(wrap([dispatchRow('x-1')]))),
  };
}
