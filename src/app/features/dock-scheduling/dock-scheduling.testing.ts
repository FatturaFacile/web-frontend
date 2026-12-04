import { signal } from '@angular/core';
import { vi } from 'vitest';
import {
  DockAccessPass,
  DockAppointment,
  DockCertificate,
  DockDwellRecord,
  DockEnvelope,
  DockKioskAppointment,
  DockLookups,
  DockPageMeta,
  DockPortalBooking,
  DockSettings,
  DockYardBoard,
  DockYardCard,
  LoadingDock,
} from '@core';
import { defaultWeeklyHours, DEFAULT_SLOT_RULES } from './dock-scheduling.util';

/** Stand-in of the translation service: keys come back unchanged so the specs can assert on them. */
export function translateSpy() {
  return {
    instant: vi.fn((key: string) => key),
    translate: vi.fn((key: string) => key),
    currentLanguage: signal('en'),
    setLanguage: vi.fn(() => Promise.resolve({})),
  };
}

export const pageMeta: DockPageMeta = { page: 1, per_page: 25, total: 2 };

export function wrap<T>(data: T, meta?: DockPageMeta): DockEnvelope<T> {
  return { success: true, message: 'ok', data, ...(meta ? { meta } : {}) };
}

export function lookups(overrides: Partial<DockLookups> = {}): DockLookups {
  return {
    dock_types: ['hydraulic_ramp', 'van_bay', 'cold_storage', 'side_forklift'],
    equipment: ['forklift', 'pallet_jack', 'dock_leveler', 'cold_seal'],
    directions: ['inbound', 'outbound'],
    statuses: ['pending_carrier', 'confirmed', 'checked_in'],
    reference_types: ['purchase_order', 'shipment', 'ddt', 'manual'],
    languages: ['it', 'de', 'fr', 'en', 'pl', 'ro'],
    liabilities: [
      'within_grace_period',
      'carrier_late_arrival_excluded',
      'facility_delay_demurrage_risk',
      'force_majeure',
    ],
    milestones: [
      'ARRIVED_AT_GATE',
      'CALLED_TO_DOCK',
      'OPERATIONS_STARTED',
      'OPERATIONS_COMPLETED',
      'EXITED_GATE',
    ],
    warehouses: [{ id: 'w1', name: 'Milano' }],
    grace_period_minutes: 90,
    thresholds: { warning: 60, critical: 85 },
    ...overrides,
  };
}

export function dock(id: string, overrides: Partial<LoadingDock> = {}): LoadingDock {
  return {
    id,
    warehouse_id: 'w1',
    warehouse_name: 'Milano',
    code: `D-${id}`,
    name: `Dock ${id}`,
    dock_type: 'hydraulic_ramp',
    hourly_capacity_pallets: 30,
    max_vehicle_length_m: 16.5,
    required_equipment: ['forklift'],
    operating_hours: { weekly: defaultWeeklyHours(), buffer_minutes: 10 },
    slot_calculation_rules: { ...DEFAULT_SLOT_RULES },
    is_active: true,
    ...overrides,
  };
}

export function appointment(id: string, overrides: Partial<DockAppointment> = {}): DockAppointment {
  return {
    id,
    booking_reference: `BK-${id}`,
    loading_dock_id: '1',
    dock: { id: '1', code: 'D-1', name: 'Dock 1' },
    warehouse_id: 'w1',
    direction: 'inbound',
    appointment_date: '2026-06-10',
    scheduled_start_at: '2026-06-10T09:00:00+02:00',
    scheduled_end_at: '2026-06-10T10:00:00+02:00',
    calculated_duration_minutes: 60,
    reference_type: 'purchase_order',
    reference_id: null,
    reference_number: 'PO-1',
    pallet_count: 20,
    parcel_count: 0,
    cargo_notes: null,
    requires_cold_chain: false,
    special_equipment_needed: [],
    carrier_company_name: 'Trans Alp',
    tractor_plate: 'AB123CD',
    trailer_plate: null,
    driver_name: 'Luca',
    driver_phone: '+39 333 1234567',
    driver_email: null,
    driver_language: 'it',
    status: 'confirmed',
    token_expires_at: null,
    qr_access_code: 'QR-1',
    yard: null,
    ...overrides,
  };
}

export function card(id: string, overrides: Partial<DockYardCard> = {}): DockYardCard {
  return {
    appointment_id: id,
    booking_reference: `BK-${id}`,
    tractor_plate: 'AB123CD',
    trailer_plate: null,
    carrier_company_name: 'Trans Alp',
    driver_name: 'Luca',
    driver_phone: null,
    status: 'in_yard_queue',
    waiting_bay: 'W-3',
    dock: null,
    pallet_count: 20,
    scheduled_start_at: '2026-06-10T09:00:00+02:00',
    scheduled_end_at: '2026-06-10T10:00:00+02:00',
    gate_check_in_at: '2026-06-10T08:55:00+02:00',
    called_to_dock_at: null,
    operations_started_at: null,
    elapsed_minutes: 20,
    remaining_grace_minutes: 70,
    severity: 'ok',
    is_carrier_out_of_window: false,
    carrier_delay_minutes: 0,
    liability_classification: 'within_grace_period',
    ...overrides,
  };
}

export function board(overrides: Partial<DockYardBoard> = {}): DockYardBoard {
  return {
    grace_period_minutes: 90,
    thresholds: { warning: 60, critical: 85 },
    server_time: '2026-06-10T09:30:00+02:00',
    kpis: {
      waiting_count: 1,
      at_dock_count: 1,
      expected_today: 2,
      late_arrivals: 0,
      over_grace_count: 0,
    },
    waiting: [card('a1')],
    at_dock: [
      card('a2', { status: 'called_to_dock', dock: { id: '1', code: 'D-1', name: 'Dock 1' } }),
    ],
    expected: [card('a3', { status: 'confirmed' })],
    late: [],
    ...overrides,
  };
}

export function dwellRecord(id: string, overrides: Partial<DockDwellRecord> = {}): DockDwellRecord {
  return {
    appointment_id: id,
    booking_reference: `BK-${id}`,
    carrier_company_name: 'Trans Alp',
    tractor_plate: 'AB123CD',
    scheduled_window_start: '2026-06-10T09:00:00+02:00',
    scheduled_window_end: '2026-06-10T10:00:00+02:00',
    actual_arrival_at: '2026-06-10T08:55:00+02:00',
    carrier_delay_minutes: 0,
    is_carrier_out_of_window: false,
    total_yard_dwell_minutes: 75,
    waiting_before_dock_minutes: 30,
    active_operation_minutes: 45,
    grace_period_minutes: 90,
    excess_dwell_minutes: 0,
    liability_classification: 'within_grace_period',
    milestones: {
      ARRIVED_AT_GATE: '2026-06-10T08:55:00+02:00',
      CALLED_TO_DOCK: '2026-06-10T09:25:00+02:00',
      OPERATIONS_STARTED: '2026-06-10T09:30:00+02:00',
      OPERATIONS_COMPLETED: '2026-06-10T10:15:00+02:00',
      EXITED_GATE: '2026-06-10T10:10:00+02:00',
    },
    chain_valid: true,
    ...overrides,
  };
}

export function certificate(overrides: Partial<DockCertificate> = {}): DockCertificate {
  return {
    certificate_number: 'DWL-2026-0001',
    issued_at: '2026-06-10T11:00:00+02:00',
    legal_basis: 'D.Lgs. 286/2005',
    grace_period_minutes: 90,
    liability_classification: 'within_grace_period',
    appointment: {
      booking_reference: 'BK-1',
      reference_type: 'purchase_order',
      reference_number: 'PO-1',
      pallet_count: 20,
    },
    carrier: {
      company: 'Trans Alp',
      tractor_plate: 'AB123CD',
      trailer_plate: null,
      driver_name: 'Luca',
    },
    milestones: [
      { milestone: 'ARRIVED_AT_GATE', occurred_at: '2026-06-10T08:55:00+02:00', hash: 'abc123' },
    ],
    metrics: { total_yard_dwell_minutes: 75, excess_dwell_minutes: 0, carrier_delay_minutes: 0 },
    chain_valid: true,
    integrity_hash: 'deadbeef',
    ...overrides,
  };
}

export function portalBooking(overrides: Partial<DockPortalBooking> = {}): DockPortalBooking {
  return {
    appointment: {
      booking_reference: 'BK-1',
      status: 'pending_carrier',
      reference_type: 'purchase_order',
      reference_number: 'PO-1',
      pallet_count: 12,
      parcel_count: 0,
      requires_cold_chain: false,
      calculated_duration_minutes: 45,
      carrier_company_name: 'Trans Alp',
      tractor_plate: null,
      trailer_plate: null,
      driver_name: null,
      driver_phone: null,
      driver_email: null,
      driver_language: null,
      scheduled_start_at: null,
      scheduled_end_at: null,
      loading_dock_id: null,
    },
    warehouse: { name: 'Milano', address: 'Via Roma 1' },
    date: '2026-06-10',
    slots: [
      {
        dock_id: '1',
        dock_code: 'D-1',
        start: '2026-06-10T08:00:00+02:00',
        end: '2026-06-10T08:45:00+02:00',
      },
      {
        dock_id: '1',
        dock_code: 'D-1',
        start: '2026-06-10T09:00:00+02:00',
        end: '2026-06-10T09:45:00+02:00',
      },
      {
        dock_id: '2',
        dock_code: 'D-2',
        start: '2026-06-10T08:00:00+02:00',
        end: '2026-06-10T08:45:00+02:00',
      },
    ],
    expires_at: null,
    confirmed: false,
    languages: ['it', 'en'],
    ...overrides,
  };
}

export function accessPass(overrides: Partial<DockAccessPass> = {}): DockAccessPass {
  return {
    booking_reference: 'BK-1',
    qr_access_code: 'QR-ABC',
    qr_svg: null,
    qr_data_uri: 'data:image/png;base64,AAAA',
    warehouse: { name: 'Milano', address: 'Via Roma 1' },
    dock: { code: 'D-1', name: 'Dock 1' },
    scheduled_start_at: '2026-06-10T08:00:00+02:00',
    scheduled_end_at: '2026-06-10T08:45:00+02:00',
    tractor_plate: 'AB123CD',
    trailer_plate: null,
    driver_name: 'Luca',
    carrier_company_name: 'Trans Alp',
    status: 'confirmed',
    instructions: ['Show the QR code at the gate'],
    ...overrides,
  };
}

export function kioskAppointment(
  overrides: Partial<DockKioskAppointment> = {},
): DockKioskAppointment {
  return {
    booking_reference: 'BK-1',
    tractor_plate: 'AB123CD',
    trailer_plate: null,
    carrier_company_name: 'Trans Alp',
    driver_name: 'Luca',
    scheduled_start_at: '2026-06-10T08:00:00+02:00',
    scheduled_end_at: '2026-06-10T08:45:00+02:00',
    dock: { code: 'D-1', name: 'Dock 1' },
    status: 'confirmed',
    can_check_in: true,
    already_checked_in: false,
    is_early: false,
    is_late: false,
    delay_minutes: 0,
    driver_language: 'it',
    ...overrides,
  };
}

export function settings(overrides: Partial<DockSettings> = {}): DockSettings {
  return {
    grace_period_minutes: 90,
    late_arrival_tolerance_minutes: 15,
    booking_link_ttl_hours: 72,
    ...overrides,
  };
}
