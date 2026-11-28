import { signal } from '@angular/core';
import { vi } from 'vitest';
import {
  EwBag,
  EwBagItem,
  EwBomMatrix,
  EwBomRule,
  EwCatalogModel,
  EwComplianceRecord,
  EwEnvelope,
  EwExplodeResult,
  EwLot,
  EwLotStage,
  EwModel,
  EwOrderPreview,
  EwPageMeta,
  EwPopRule,
  EwReference,
  EwStats,
  EwVariant,
  EwWipRow,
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

export const pageMeta: EwPageMeta = { current_page: 1, per_page: 25, total: 2, last_page: 1 };

export function wrap<T>(data: T, meta?: EwPageMeta): EwEnvelope<T> {
  return { success: true, message: 'ok', data, ...(meta ? { meta } : {}) };
}

export function reference(overrides: Partial<EwReference> = {}): EwReference {
  return {
    regulatory_classes: ['MEDICAL_DEVICE_CLASS_I_MDR', 'PPE_SUNGLASSES_ISO12312'],
    materials: ['CELLULOSE_ACETATE', 'METAL', 'TITANIUM', 'INJECTION'],
    lens_types: [
      { code: 'DEMO_LENS', filter_category: null },
      { code: 'SUN_CAT_3', filter_category: 3 },
    ],
    bom_component_types: ['ACETATE_SHEET', 'HINGE'],
    galvanic_finishes: ['GOLD_24K', 'RUTHENIUM'],
    stages: [
      { code: 'CNC_MILLING', order: 1, expected_scrap_percent: 6, days: 4 },
      { code: 'TUMBLING', order: 2, expected_scrap_percent: 1.5, days: 3 },
    ],
    bag_item_statuses: ['IN_CONSIGNMENT', 'RETURNED_GOOD'],
    pop_display_types: ['COUVETTE', 'WINDOW_DISPLAY', 'BRANDED_CASE'],
    frameworks: ['MDR_2017_745', 'PPE_2016_425'],
    campaigns: ['MIDO', 'SILMO'],
    origins: ['MADE_IN_ITALY', 'SWISS_MADE'],
    filter_categories: { '0': { min: 80, max: 100 } },
    leaflet_locales: ['it', 'en', 'de', 'fr'],
    laser_templates: { left: '{brand} | {model}', right: '{brand}' },
    scrap_variance_alert_points: 1.5,
    ...overrides,
  };
}

export function stats(overrides: Partial<EwStats> = {}): EwStats {
  return {
    models: 4,
    variants: 48,
    ready_variants: 20,
    in_production_variants: 12,
    open_lots: 3,
    pieces_in_progress: 640,
    over_scrap_stages: 1,
    open_bags: 2,
    frames_in_consignment: 90,
    orders: 7,
    compliance_records: 5,
    ...overrides,
  };
}

export function wipRow(id: string, overrides: Partial<EwWipRow> = {}): EwWipRow {
  return {
    subcontractor_id: id,
    subcontractor_name: `Workshop ${id}`,
    pieces: 120,
    stages: [
      {
        lot_id: 'l-1',
        lot_reference: 'LOT-2028-0001',
        stage: 'TUMBLING',
        quantity: 120,
        expected_end: '2028-03-01',
      },
    ],
    ...overrides,
  };
}

export function model(id: string, overrides: Partial<EwModel> = {}): EwModel {
  return {
    id,
    code: 'AUR-01',
    name: 'Aurora',
    brand: 'Demo Eyewear',
    collection: 'FW 2028',
    regulatory_class: 'MEDICAL_DEVICE_CLASS_I_MDR',
    material: 'CELLULOSE_ACETATE',
    basic_udi_di: '8051234AURORA01XX',
    eudamed_reference: null,
    iso_standard: 'ISO 12870',
    country_of_origin: 'MADE_IN_ITALY',
    laser_template_left: null,
    laser_template_right: null,
    product_id: null,
    is_active: true,
    notes: null,
    calibers_count: 1,
    colorways_count: 1,
    variants_count: 1,
    calibers: [
      {
        id: 'k-1',
        model_id: id,
        lens_width: 52,
        bridge: 18,
        temple_length: 145,
        base_curve: null,
        label: '52□18-145',
      },
    ],
    colorways: [
      {
        id: 'c-1',
        model_id: id,
        code: 'C01',
        name: 'Glossy Black',
        front_color: 'Black',
        temple_color: 'Black',
        front_image_url: null,
        three_quarter_image_url: null,
        is_active: true,
      },
    ],
    ...overrides,
  };
}

export function variant(id: string, overrides: Partial<EwVariant> = {}): EwVariant {
  return {
    id,
    model_id: 'm-1',
    colorway_id: 'c-1',
    caliber_id: 'k-1',
    colorway_code: 'C01',
    colorway_name: 'Glossy Black',
    caliber_label: '52□18-145',
    lens_type: 'DEMO_LENS',
    filter_category: null,
    sku: 'AUR-01-C01-52-18-145-DEMO_LENS',
    ean13: '8051234000011',
    udi_di: '08051234000011',
    udi_payload: '(01)08051234000011',
    hangtag_barcode: 'HT00000001',
    laser_left: 'Demo Eyewear | Aurora | Glossy Black | 52□18-145 | CE | UKCA | Made in Italy',
    laser_right: 'Demo Eyewear | Aurora | C01',
    front_image_url: null,
    three_quarter_image_url: null,
    stock_on_hand: 8,
    outlet_stock: 0,
    next_lot_eta: null,
    unit_price: '85.00',
    availability: 'READY_TO_SHIP',
    is_active: true,
    ...overrides,
  };
}

export function bomRule(id: string, overrides: Partial<EwBomRule> = {}): EwBomRule {
  return {
    id,
    model_id: 'm-1',
    colorway_id: 'c-1',
    caliber_id: null,
    component_type: 'ACETATE_SHEET',
    component_code: 'MAZZ-M1001',
    description: null,
    product_id: null,
    thickness_mm: '6.00',
    quantity_per_unit: '0.0200',
    yield_factor: '0.6200',
    unit: 'SHEET',
    galvanic_finish: null,
    surface_treatment_ref: null,
    stock_on_hand: 40,
    ...overrides,
  };
}

export function bomMatrix(): EwBomMatrix {
  return {
    colorways: [{ id: 'c-1', code: 'C01', name: 'Glossy Black' }],
    calibers: [{ id: 'k-1', label: '52□18-145' }],
    cells: [
      {
        colorway_id: 'c-1',
        caliber_id: 'k-1',
        components: [
          {
            rule_id: 'r-1',
            component_type: 'ACETATE_SHEET',
            component_code: 'MAZZ-M1001',
            thickness_mm: '6.00',
            yield_factor: '0.6200',
            galvanic_finish: null,
            mapped: true,
          },
        ],
      },
    ],
  };
}

export function lotStage(id: string, overrides: Partial<EwLotStage> = {}): EwLotStage {
  return {
    id,
    lot_id: 'l-1',
    sequence: 1,
    stage: 'CNC_MILLING',
    status: 'DONE',
    subcontractor_contact_id: 'w-1',
    subcontractor_name: 'Pantografia Rossi',
    quantity_in: 110,
    quantity_out: 100,
    scrap_quantity: 10,
    scrap_percent: '9.09',
    expected_scrap_percent: '6.00',
    scrap_variance: 3.09,
    scrap_alert: true,
    expected_end: '2028-03-01',
    started_at: null,
    completed_at: null,
    ...overrides,
  };
}

export function lot(id: string, overrides: Partial<EwLot> = {}): EwLot {
  return {
    id,
    reference: 'LOT-2028-0001',
    model_id: 'm-1',
    colorway_id: 'c-1',
    caliber_id: 'k-1',
    model_name: 'Aurora',
    colorway_code: 'C01',
    caliber_label: '52□18-145',
    lens_type: 'DEMO_LENS',
    quantity_planned: 100,
    quantity_start: 110,
    quantity_good: 0,
    quantity_scrap: 10,
    status: 'IN_PRODUCTION',
    current_stage: 'TUMBLING',
    planned_start: '2028-02-20',
    eta: '2028-03-15',
    requirements: [],
    shortfalls: [],
    stages: [
      lotStage('s-1'),
      lotStage('s-2', {
        sequence: 2,
        stage: 'TUMBLING',
        status: 'IN_PROGRESS',
        quantity_in: 100,
        quantity_out: 0,
        scrap_quantity: 0,
        scrap_percent: '0.00',
        scrap_alert: false,
        subcontractor_name: 'Burattatura Bianchi',
      }),
      lotStage('s-3', {
        sequence: 3,
        stage: 'CORE_WIRE_INSERTION',
        status: 'PENDING',
        quantity_in: 0,
        quantity_out: 0,
        scrap_quantity: 0,
        scrap_percent: '0.00',
        scrap_alert: false,
      }),
    ],
    transfers: [
      {
        id: 't-1',
        lot_id: id,
        from_stage_id: 's-1',
        to_stage_id: 's-2',
        from_contact_id: 'w-1',
        to_contact_id: 'w-2',
        from_name: 'Pantografia Rossi',
        to_name: 'Burattatura Bianchi',
        quantity: 100,
        scrap_quantity: 10,
        ddt_type: 'TRIANGULATION',
        ddt_number: 'DDT-TR-2028-0001',
        issued_at: null,
        notes: null,
      },
    ],
    ...overrides,
  };
}

export function explosion(overrides: Partial<EwExplodeResult> = {}): EwExplodeResult {
  return {
    lot: null,
    quantity_start: 110,
    requirements: [
      {
        component_type: 'ACETATE_SHEET',
        component_code: 'MAZZ-M1001',
        description: null,
        thickness_mm: 6,
        unit: 'SHEET',
        galvanic_finish: null,
        required: 4,
        available: 2,
        shortfall: 2,
      },
      {
        component_type: 'HINGE',
        component_code: 'HINGE-FLEX',
        description: null,
        thickness_mm: null,
        unit: 'PCS',
        galvanic_finish: null,
        required: 220,
        available: 500,
        shortfall: 0,
      },
    ],
    shortfalls: [
      {
        component_type: 'ACETATE_SHEET',
        component_code: 'MAZZ-M1001',
        description: null,
        thickness_mm: 6,
        unit: 'SHEET',
        galvanic_finish: null,
        required: 4,
        available: 2,
        shortfall: 2,
      },
    ],
    eta: '2028-03-15',
    stages: [],
    ...overrides,
  };
}

export function bagItem(id: string, overrides: Partial<EwBagItem> = {}): EwBagItem {
  return {
    id,
    bag_id: 'b-1',
    variant_id: 'v-1',
    sku: 'AUR-01-C01-52-18-145-DEMO_LENS',
    tray_number: 1,
    barcode: `HT00000001-0${id.slice(-1)}`,
    status: 'IN_CONSIGNMENT',
    unit_price: '85.00',
    resolved_at: null,
    ...overrides,
  };
}

export function bag(id: string, overrides: Partial<EwBag> = {}): EwBag {
  return {
    id,
    reference: 'BAG-2028-0001',
    agent_contact_id: null,
    agent_name: 'Luca Verdi',
    campaign: 'MIDO',
    campaign_year: 2028,
    status: 'OPEN',
    assigned_at: null,
    reconciled_at: null,
    outlet_warehouse_id: null,
    missing_resolution: null,
    invoice_id: null,
    missing_amount: '0.00',
    commission_deduction: '0.00',
    items_count: 3,
    open_items_count: 3,
    items: [
      bagItem('i-1'),
      bagItem('i-2', { tray_number: 2 }),
      bagItem('i-3', { tray_number: 2, status: 'RETURNED_GOOD' }),
    ],
    ...overrides,
  };
}

export function catalog(): EwCatalogModel[] {
  return [
    {
      model_id: 'm-1',
      code: 'AUR-01',
      name: 'Aurora',
      brand: 'Demo Eyewear',
      regulatory_class: 'MEDICAL_DEVICE_CLASS_I_MDR',
      calibers: [
        { id: 'k-1', label: '52□18-145' },
        { id: 'k-2', label: '54□17-145' },
      ],
      colorways: [
        {
          id: 'c-1',
          code: 'C01',
          name: 'Glossy Black',
          front_image_url: 'https://example.com/front.png',
          three_quarter_image_url: 'https://example.com/tq.png',
          variants: [
            {
              id: 'v-1',
              sku: 'A-1',
              caliber_id: 'k-1',
              caliber_label: '52□18-145',
              lens_type: 'DEMO_LENS',
              ean13: null,
              hangtag_barcode: 'HT00000001',
              unit_price: '85.00',
              ready_stock: 8,
              next_lot_eta: null,
              availability: 'READY_TO_SHIP',
            },
            {
              id: 'v-2',
              sku: 'A-2',
              caliber_id: 'k-2',
              caliber_label: '54□17-145',
              lens_type: 'DEMO_LENS',
              ean13: null,
              hangtag_barcode: 'HT00000002',
              unit_price: '85.00',
              ready_stock: 0,
              next_lot_eta: '2028-04-01',
              availability: 'IN_PRODUCTION',
            },
          ],
        },
      ],
    },
  ];
}

export function orderPreview(overrides: Partial<EwOrderPreview> = {}): EwOrderPreview {
  return {
    lines: [
      {
        id: 'v-1',
        sku: 'A-1',
        caliber_id: 'k-1',
        caliber_label: '52□18-145',
        lens_type: 'DEMO_LENS',
        ean13: null,
        hangtag_barcode: 'HT00000001',
        unit_price: '85.00',
        ready_stock: 8,
        next_lot_eta: null,
        availability: 'READY_TO_SHIP',
        quantity: 12,
        ready_quantity: 8,
        production_quantity: 4,
        eta: '2028-04-01',
      },
    ],
    total_quantity: 12,
    total_amount: 1020,
    distinct_models: 1,
    pop: [
      {
        rule_id: 'p-1',
        code: 'COUVETTE_STANDARD',
        display_type: 'COUVETTE',
        free_units: 1,
        earned: true,
        progress: 1,
        missing_quantity: 0,
        missing_amount: 0,
        missing_models: 0,
      },
      {
        rule_id: 'p-2',
        code: 'WINDOW_DISPLAY_STANDARD',
        display_type: 'WINDOW_DISPLAY',
        free_units: 1,
        earned: false,
        progress: 0.33,
        missing_quantity: 24,
        missing_amount: 1980,
        missing_models: 2,
      },
    ],
    ...overrides,
  };
}

export function popRule(id: string, overrides: Partial<EwPopRule> = {}): EwPopRule {
  return {
    id,
    code: 'COUVETTE_STANDARD',
    display_type: 'COUVETTE',
    min_quantity: 12,
    min_amount: null,
    min_distinct_models: null,
    free_units: 1,
    product_id: null,
    is_active: true,
    is_global: true,
    ...overrides,
  };
}

export function record(
  id: string,
  overrides: Partial<EwComplianceRecord> = {},
): EwComplianceRecord {
  return {
    id,
    model_id: 'm-1',
    model_name: 'Aurora',
    framework: 'MDR_2017_745',
    standard: 'ISO 12870',
    filter_category: null,
    declaration_number: 'DOC-MDR-2028-0001',
    issued_on: '2028-02-20',
    declaration: {},
    udi_labels_count: 1,
    leaflet_locales: [],
    udi_labels: [
      {
        sku: 'A-1',
        ean13: '8051234000011',
        gtin14: '08051234000011',
        human_readable: '(01)08051234000011',
        data: '0108051234000011',
        hangtag: 'HT00000001',
        caliber: '52□18-145',
        colorway: 'C01',
        lens: 'DEMO_LENS',
        laser_left: null,
      },
    ],
    leaflet: null,
    ...overrides,
  };
}
