import { signal } from '@angular/core';
import { vi } from 'vitest';
import {
  DairyBreeder,
  DairyCareLog,
  DairyDashboard,
  DairyDelivery,
  DairyEnvelope,
  DairyLookups,
  DairyPage,
  DairyQualityTest,
  DairyRack,
  DairySettlement,
  DairySubmission,
  DairyTank,
  DairyTraceNode,
  DairyVatBatch,
  DairyWeightLossCurve,
  DairyWheel,
} from '@core';

/** A successful API envelope around `data`. */
export function wrap<T, M = Record<string, unknown>>(data: T, meta?: M): DairyEnvelope<T, M> {
  return { success: true, message: 'ok', data, ...(meta ? { meta } : {}) };
}

/** A paginated answer: one page holding all the rows. */
export function page<T, M extends object = object>(rows: T[], extra?: M): DairyPage<T, M> {
  return {
    success: true,
    message: 'ok',
    data: rows,
    meta: {
      current_page: 1,
      last_page: 1,
      per_page: 50,
      total: rows.length,
      ...(extra ?? {}),
    } as DairyPage<T, M>['meta'],
  };
}

/** A translation service that answers the key, so the specs read the keys the screens use. */
export function translateSpy() {
  return {
    instant: vi.fn((key: string) => key),
    translate: vi.fn((key: string) => key),
    currentLanguage: signal('en'),
  };
}

export function tank(id: string, overrides: Partial<DairyTank> = {}): DairyTank {
  return {
    id,
    code: `T-${id}`,
    name: `Tank ${id}`,
    capacity_liters: '5000.000',
    current_volume_liters: '2000.000',
    current_weight_kg: '2064.000',
    status: 'active',
    last_cleaned_at: null,
    ...overrides,
  };
}

export function breeder(id: string, overrides: Partial<DairyBreeder> = {}): DairyBreeder {
  return {
    id,
    code: `B-${id}`,
    name: `Farm ${id}`,
    jurisdiction: 'CH',
    contact_id: null,
    farm_code: null,
    tvd_number: null,
    bdm_number: null,
    asl_code: null,
    cuaa: null,
    municipality: null,
    canton_or_province: null,
    is_active: true,
    notes: null,
    ...overrides,
  };
}

export function rack(id: string, overrides: Partial<DairyRack> = {}): DairyRack {
  return {
    id,
    room: 'Cellar 1',
    rack: `R${id}`,
    shelf: 'S1',
    level: 1,
    capacity_wheels: 6,
    occupied_wheels: 2,
    overdue_care_count: 0,
    ...overrides,
  };
}

export const lookups: DairyLookups = {
  enums: {},
  cheese_types: [],
  tanks: [tank('1'), tank('2')],
  breeders: [
    { id: 'b-1', code: 'B-1', name: 'Farm 1' },
    { id: 'b-2', code: 'B-2', name: 'Farm 2' },
  ],
  racks: [rack('r-1')],
  grids: [{ id: 'g-1', name: 'Grid 1' }],
};

export function delivery(id: string, overrides: Partial<DairyDelivery> = {}): DairyDelivery {
  return {
    id,
    breeder_id: 'b-1',
    breeder_name: 'Farm 1',
    tank_id: '1',
    tank_code: 'T-1',
    route_code: null,
    tanker_plate: null,
    collection_date: '2026-11-20',
    session: 'morning',
    liters: '1000.000',
    density: '1.032',
    kg: '1032.000',
    temperature_c: '4.0',
    status: 'registered',
    monthly_settlement_id: null,
    notes: null,
    ...overrides,
  };
}

export function qualityTest(
  id: string,
  overrides: Partial<DairyQualityTest> = {},
): DairyQualityTest {
  return {
    id,
    breeder_id: 'b-1',
    breeder_name: 'Farm 1',
    delivery_id: null,
    sample_date: '2026-11-20',
    period_start: null,
    period_end: null,
    fat_pct: '4.100',
    protein_pct: '3.400',
    casein_pct: '2.600',
    urea_mg_l: '25.000',
    tbc_cfu_ml: '20000',
    scc_cells_ml: '150000',
    freezing_point_c: '-0.520',
    inhibitors: 'negative',
    laboratory: 'Suisselab',
    source_format: 'suisselab',
    flags: [],
    ...overrides,
  };
}

export function settlement(id: string, overrides: Partial<DairySettlement> = {}): DairySettlement {
  return {
    id,
    breeder_id: 'b-1',
    breeder_name: 'Farm 1',
    period: '2026-10',
    grid_id: 'g-1',
    status: 'draft',
    total_kg: '10320.000',
    total_liters: '10000.000',
    avg_fat_pct: '4.100',
    avg_protein_pct: '3.400',
    base_amount: '5000.00',
    quality_adjustment: '120.00',
    supplement_amount: '300.00',
    penalty_amount: '-40.00',
    gross_amount: '5380.00',
    vat_amount: '0.00',
    net_amount: '5380.00',
    currency: 'CHF',
    document_id: null,
    lines: [
      {
        component: 'base',
        label_key: 'DAIRY.SETTLEMENT.LINE.BASE',
        quantity_kg: '10320.000',
        rate: '0.4845',
        amount: '5000.00',
      },
    ],
    ...overrides,
  };
}

export function vatBatch(id: string, overrides: Partial<DairyVatBatch> = {}): DairyVatBatch {
  return {
    id,
    code: `LC-${id}`,
    cheese_type: 'gruyere_aop',
    status: 'open',
    production_date: '2026-11-20',
    vat_number: 'V1',
    milk_kg: '1032.000',
    starter_culture: null,
    starter_amount: null,
    rennet_type: null,
    rennet_ml: null,
    ph_log: [],
    curd_yield_kg: null,
    fresh_yield_24h_kg: null,
    fresh_yield_24h_pct: null,
    final_aged_yield_kg: null,
    final_aged_yield_pct: null,
    plaque_prefix: null,
    plaque_from: null,
    plaque_to: null,
    wheels_count: 0,
    tank_usages: [{ tank_id: '1', tank_code: 'T-1', liters: '1000.000', kg: '1032.000' }],
    composition: [{ breeder_id: 'b-1', breeder_name: 'Farm 1', kg: '1032.000', pct: '100.000' }],
    ...overrides,
  };
}

export function wheel(id: string, overrides: Partial<DairyWheel> = {}): DairyWheel {
  return {
    id,
    serial: `GR${id.padStart(6, '0')}`,
    vat_batch_id: 'vb-1',
    vat_batch_code: 'LC-1',
    cheese_type: 'gruyere_aop',
    rack_id: 'r-1',
    room: 'Cellar 1',
    rack: 'R1',
    shelf: 'S1',
    position: '3',
    status: 'aging',
    grade: 'ungraded',
    branded: false,
    branded_at: null,
    production_date: '2026-01-10',
    age_months: 10,
    initial_weight_kg: '35.000',
    current_weight_kg: '33.600',
    theoretical_weight_kg: '33.700',
    weight_loss_pct: '4.000',
    theoretical_weight_loss_pct: '3.700',
    sold_at: null,
    sold_weight_kg: null,
    sale_variance_kg: null,
    customer_name: null,
    customer_id: null,
    invoice_ref: null,
    ...overrides,
  };
}

export function curve(
  id: string,
  overrides: Partial<DairyWeightLossCurve> = {},
): DairyWeightLossCurve {
  return {
    id,
    cheese_type: 'gruyere_aop',
    name: 'Gruyere AOP',
    points: [
      { age_months: 0, loss_pct: '0.000' },
      { age_months: 12, loss_pct: '6.000' },
      { age_months: 24, loss_pct: '9.000' },
    ],
    ...overrides,
  };
}

export function careLog(id: string, overrides: Partial<DairyCareLog> = {}): DairyCareLog {
  return {
    id,
    care_type: 'turning',
    status: 'scheduled',
    scope: 'rack',
    target_id: 'r-1',
    scheduled_for: '2026-11-25',
    executed_at: null,
    wheels_affected: 0,
    performed_by: null,
    notes: null,
    is_overdue: false,
    ...overrides,
  };
}

export function submission(id: string, overrides: Partial<DairySubmission> = {}): DairySubmission {
  return {
    id,
    authority: 'dbmilch',
    period: '2026-10',
    status: 'generated',
    format: 'xml',
    record_count: 12,
    checksum: 'abc',
    generated_at: '2026-11-02T10:00:00Z',
    submitted_at: null,
    file_name: 'dbmilch-2026-10.xml',
    validation_errors: [],
    ...overrides,
  };
}

export function traceNode(
  type: DairyTraceNode['type'],
  id: string,
  children: DairyTraceNode[] = [],
): DairyTraceNode {
  return { type, id, label: `${type}-${id}`, meta: {}, children };
}

export const dashboard: DairyDashboard = {
  kpis: {
    milk_today_liters: '12000.000',
    milk_today_kg: '12384.000',
    deliveries_today: 14,
    avg_fat_pct: '4.050',
    avg_protein_pct: '3.350',
    avg_scc: '180000',
    active_vat_batches: 2,
    cellar_wheels: 320,
    cellar_current_kg: '10800.000',
    cellar_capacity_wheels: 400,
    occupancy_pct: '80.000',
    positive_inhibitor_alerts: 1,
  },
  trends: [
    {
      date: '2026-11-26',
      liters: '11000.000',
      fat_pct: '4.000',
      protein_pct: '3.300',
      scc: '170000',
    },
    {
      date: '2026-11-27',
      liters: '12000.000',
      fat_pct: '4.100',
      protein_pct: '3.400',
      scc: '190000',
    },
  ],
  upcoming_care: [careLog('c-1', { is_overdue: true })],
  overdue_care_count: 1,
  filing_deadlines: [
    {
      authority: 'dbmilch',
      period: '2026-10',
      due_date: '2026-12-05',
      status: 'pending',
      days_left: 7,
    },
  ],
};
