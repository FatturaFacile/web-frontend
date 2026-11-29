import { signal } from '@angular/core';
import { vi } from 'vitest';
import {
  CutDemandItem,
  CutDictionary,
  CutEnvelope,
  CutJob,
  CutJobParameters,
  CutLabel,
  CutPageMeta,
  CutPattern,
  CutPlacement,
  CutRemnantLot,
  CutStockProfile,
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

export const pageMeta: CutPageMeta = { current_page: 1, per_page: 25, total: 2, last_page: 1 };

export function wrap<T>(data: T, meta?: CutPageMeta): CutEnvelope<T> {
  return { success: true, message: 'ok', data, ...(meta ? { meta } : {}) };
}

export function parameters(overrides: Partial<CutJobParameters> = {}): CutJobParameters {
  return {
    blade_kerf_mm: 3,
    head_trim_mm: 5,
    tail_trim_mm: 5,
    clamp_grip_mm: 0,
    part_spacing_mm: 0,
    min_reusable_remnant_length_mm: 800,
    min_reusable_remnant_width_mm: 400,
    min_reusable_remnant_height_mm: 0,
    remnant_priority_enabled: true,
    allow_90_deg_rotation: true,
    enforce_grain_direction: false,
    ...overrides,
  };
}

export function demandItem(id: string, overrides: Partial<CutDemandItem> = {}): CutDemandItem {
  return {
    id,
    job_id: 'j-1',
    source_type: 'Standalone',
    source_id: null,
    source_reference: null,
    label: `Piece ${id}`,
    quantity: 2,
    allocated_quantity: 2,
    length_mm: 1000,
    width_mm: 40,
    thickness_mm: 3,
    contour_json: null,
    left_angle_deg: 90,
    right_angle_deg: 90,
    grain_direction: 'None',
    assembly_position: 'A1',
    customer_reference: 'Rossi',
    ...overrides,
  };
}

export function placement(id: string, overrides: Partial<CutPlacement> = {}): CutPlacement {
  return {
    id,
    demand_item_id: 'i-1',
    piece_index: 0,
    x_mm: 5,
    y_mm: 0,
    width_mm: 40,
    height_mm: 3,
    length_mm: 1000,
    rotation_deg: 0,
    left_angle_deg: 90,
    right_angle_deg: 90,
    step_sequence: 1,
    guillotine_stage: 1,
    outline: null,
    cut_confirmed: false,
    label_ready_at: null,
    label_printed_at: null,
    label: 'Frame sill',
    assembly_position: 'A1',
    customer_reference: 'Rossi',
    source_reference: 'PO-1',
    ...overrides,
  };
}

/** A 6 m bar with two pieces, a reusable remnant (green) and no scrap. */
export function barPattern(id = 'p-1', overrides: Partial<CutPattern> = {}): CutPattern {
  return {
    id,
    job_id: 'j-1',
    sequence: 1,
    stock_source: 'PROFILE',
    stock_profile_id: 'sp-1',
    remnant_lot_id: null,
    stock: { length_mm: 6000, width_mm: 40, thickness_mm: 3, unit_cost: 60 },
    cut_sequence: [
      { sequence: 1, stage: 1, orientation: 'V', position: 1005, from: 0, to: 40 },
      { sequence: 2, stage: 1, orientation: 'V', position: 2008, from: 0, to: 40 },
    ],
    leftover_zones: [
      { x: 2011, y: 0, length: 3984, width: 40, reusable: true, defects: [] },
      { x: 5995, y: 0, length: 5, width: 40, reusable: false, defects: [] },
    ],
    created_remnant_specs: [
      {
        barcode: 'RM-270118-ABC123',
        kind: 'LINEAR',
        length_mm: 3984,
        width_mm: 40,
        thickness_mm: 3,
        x_mm: 2011,
        y_mm: 0,
        unit_cost: 39.84,
        defect_zones: [],
      },
    ],
    defect_zones: [],
    yield_percent: 33.3,
    scrap_percent: 0.1,
    reusable_remnant_percent: 66.4,
    execution_status: 'Pending',
    executed_at: null,
    placements: [
      placement('pl-1', { piece_index: 0, x_mm: 5, step_sequence: 1 }),
      placement('pl-2', { piece_index: 1, x_mm: 1008, step_sequence: 2, label: 'Frame jamb' }),
    ],
    ...overrides,
  };
}

/** A 2800 x 2070 sheet with two guillotine parts, a defect zone, a green and a red leftover. */
export function sheetPattern(id = 'p-2'): CutPattern {
  return barPattern(id, {
    sequence: 2,
    stock: { length_mm: 2800, width_mm: 2070, thickness_mm: 18, unit_cost: 90 },
    cut_sequence: [
      { sequence: 1, stage: 1, orientation: 'H', position: 605, from: 0, to: 2800 },
      { sequence: 2, stage: 2, orientation: 'V', position: 805, from: 5, to: 605 },
      { sequence: 3, stage: 3, orientation: 'H', position: 505, from: 810, to: 1310 },
    ],
    defect_zones: [{ x: 1800, y: 900, width: 200, height: 100, type: 'crack' }],
    leftover_zones: [
      { x: 5, y: 610, length: 2790, width: 1455, reusable: true, defects: [] },
      { x: 1310, y: 5, length: 1485, width: 600, reusable: false, defects: [] },
    ],
    created_remnant_specs: [
      {
        barcode: 'RM-270118-SHEET1',
        kind: 'SHEET',
        length_mm: 2790,
        width_mm: 1455,
        thickness_mm: 18,
        x_mm: 5,
        y_mm: 610,
        unit_cost: 60,
        defect_zones: [],
      },
    ],
    placements: [
      placement('pl-3', {
        x_mm: 5,
        y_mm: 5,
        width_mm: 800,
        height_mm: 600,
        step_sequence: 2,
        guillotine_stage: 2,
      }),
      placement('pl-4', {
        piece_index: 1,
        x_mm: 810,
        y_mm: 5,
        width_mm: 500,
        height_mm: 500,
        step_sequence: 3,
        guillotine_stage: 3,
        outline: [
          [810, 5],
          [1310, 5],
          [1310, 505],
          [1060, 505],
          [810, 255],
        ],
      }),
    ],
  });
}

export function job(id = 'j-1', overrides: Partial<CutJob> = {}): CutJob {
  return {
    id,
    job_code: 'CUT-20270118-0001',
    name: 'Window frames',
    optimization_type: '1D_Linear',
    source_type: 'Standalone',
    source_references: [],
    simulation: false,
    material: 'Aluminium',
    alloy: '6060',
    thickness_mm: 3,
    finish: null,
    color: null,
    parameters: parameters(),
    status: 'Solved',
    metrics: {
      total_stock_used: 1,
      existing_remnants_used: 1,
      yield_percent: 71.4,
      scrap_percent: 3.1,
      reusable_remnant_percent: 25.5,
      estimated_material_cost: 58.2,
      baseline_material_cost: 240,
      unplaced_pieces: 0,
    },
    solved_at: '2027-01-18T09:00:00+00:00',
    executed_at: null,
    notes: null,
    demand_items: [demandItem('i-1'), demandItem('i-2', { length_mm: 2400 })],
    patterns: [barPattern('p-1'), barPattern('p-3', { sequence: 3, stock_source: 'REMNANT' })],
    created_at: '2027-01-18T08:00:00+00:00',
    ...overrides,
  };
}

export function draftJob(id = 'j-2'): CutJob {
  return job(id, {
    status: 'Draft',
    patterns: [],
    metrics: {
      total_stock_used: 0,
      existing_remnants_used: 0,
      yield_percent: 0,
      scrap_percent: 0,
      reusable_remnant_percent: 0,
      estimated_material_cost: 0,
      baseline_material_cost: 0,
      unplaced_pieces: 0,
    },
  });
}

export function remnantLot(id: string, overrides: Partial<CutRemnantLot> = {}): CutRemnantLot {
  return {
    id,
    barcode: `RM-${id}`,
    kind: 'LINEAR',
    stock_profile_id: null,
    sku: null,
    material: 'Aluminium',
    alloy: '6060',
    length_mm: 2500,
    width_mm: 40,
    thickness_mm: 3,
    finish: null,
    color: null,
    defect_zones: [],
    location: 'RACK-A1',
    warehouse_id: null,
    unit_cost: 25,
    status: 'Available',
    parent_pattern_id: null,
    reserved_job_id: null,
    ...overrides,
  };
}

export function slab(id = 'slab-1'): CutRemnantLot {
  return remnantLot(id, {
    kind: 'SHEET',
    material: 'Marble',
    alloy: null,
    length_mm: 2000,
    width_mm: 1000,
    thickness_mm: 20,
    location: 'RACK-C3',
    defect_zones: [{ x: 100, y: 50, width: 200, height: 80, type: 'vein' }],
  });
}

export function profile(id: string, overrides: Partial<CutStockProfile> = {}): CutStockProfile {
  return {
    id,
    code: `ALU-${id}`,
    name: 'Aluminium 6 m',
    kind: 'LINEAR',
    material: 'Aluminium',
    alloy: '6060',
    thickness_mm: 3,
    finish: null,
    color: null,
    length_mm: 6000,
    width_mm: 40,
    unit_cost: 60,
    available_quantity: null,
    product_id: null,
    is_active: true,
    ...overrides,
  };
}

export function label(id = 'pl-1'): CutLabel {
  return {
    placement_id: id,
    job_code: 'CUT-20270118-0001',
    pattern_sequence: 1,
    step_sequence: 1,
    piece_index: 1,
    label: 'Frame sill',
    customer: 'Rossi',
    reference: 'PO-1',
    assembly_position: 'A1',
    length_mm: 1000,
    width_mm: 40,
    thickness_mm: 3,
    left_angle_deg: 90,
    right_angle_deg: 90,
    rotation_deg: 0,
    barcode: { type: 'code128', value: 'CF-CUT-20270118-0001-P1-1' },
    qr: { type: 'qrcode', value: 'CF-CUT-20270118-0001-P1-1|A1|1000x40' },
  };
}

export function dictionary(): CutDictionary {
  return {
    locale: 'en',
    texts: {},
    catalogs: {
      optimization_types: ['1D_Linear', '2D_Guillotine', '2D_TrueShapeDxf'],
      job_statuses: ['Draft', 'Solved', 'PartiallyExecuted', 'Executed', 'Cancelled'],
      source_types: ['Standalone', 'ProductionOrder', 'Quote'],
      grain_directions: ['None', 'Horizontal', 'Vertical'],
      remnant_statuses: ['Available', 'Reserved', 'Consumed', 'Scrapped'],
      execution_statuses: ['Pending', 'InProgress', 'Executed'],
      stock_kinds: ['LINEAR', 'SHEET'],
    },
  };
}
