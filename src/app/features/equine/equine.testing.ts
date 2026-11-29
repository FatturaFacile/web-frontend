import { signal } from '@angular/core';
import { vi } from 'vitest';
import {
  EqBox,
  EqCompliance,
  EqCryoMap,
  EqCycle,
  EqDictionary,
  EqDossier,
  EqDossierDetail,
  EqEnvelope,
  EqFarrierScheduleRow,
  EqFeedingSheetRow,
  EqLot,
  EqMedication,
  EqMedicationPreview,
  EqPageMeta,
  EqShare,
  EqSyndicatePreview,
  EqVisit,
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

export const pageMeta: EqPageMeta = { current_page: 1, per_page: 25, total: 2, last_page: 1 };

export function wrap<T>(data: T, meta?: EqPageMeta): EqEnvelope<T> {
  return { success: true, message: 'ok', data, ...(meta ? { meta } : {}) };
}

export function dictionary(): EqDictionary {
  return {
    locale: 'en',
    texts: {},
    catalogs: {
      substances: [
        {
          code: 'PHENYLBUTAZONE',
          category: 'NSAID',
          detection_hours: 96,
          ia_detection_hours: null,
          withdrawal_hours: 168,
          banned_for_dpa: true,
          essential_substance: false,
        },
      ],
      ppe_stages: [
        { key: 'stage_1_rest', order: 1 },
        { key: 'stage_5_radiography', order: 5, projections: [{ code: 'DP_FRONT_HOOF' }] },
      ],
      radiographic_projections: [
        { code: 'DP_FRONT_HOOF', region: 'HOOF' },
        { code: 'LM_FRONT_HOOF', region: 'HOOF' },
      ],
      flexion_tests: [{ code: 'DISTAL_LIMB' }, { code: 'PROXIMAL_LIMB' }],
      lameness_grades: [0, 1, 2, 3, 4, 5],
      uterine_edema_grades: [0, 1, 2, 3, 4, 5],
      laryngeal_grades: ['I', 'II', 'III', 'IV'],
      shoeing_types: [
        { code: 'TRIMMING', default_interval_weeks: 6 },
        { code: 'FULL_4_SHOEING', default_interval_weeks: 5 },
      ],
      pregnancy_check_days: [14, 28, 45],
    },
  };
}

export function share(id: string, percentage: string, overrides: Partial<EqShare> = {}): EqShare {
  return {
    id,
    owner_customer_id: `c-${id}`,
    owner_name: `Owner ${id}`,
    ownership_percentage: percentage,
    is_syndicate_manager: false,
    valid_from: '2028-01-01',
    valid_to: null,
    ...overrides,
  };
}

export function dossier(id: string, overrides: Partial<EqDossier> = {}): EqDossier {
  return {
    id,
    name: `Luna ${id}`,
    sex: 'MARE',
    birth_date: '2018-04-02',
    breed: 'KWPN',
    coat_color: 'bay',
    jurisdiction: 'IT',
    ueln_code: '380123ABC456DEF',
    microchip_code: '380260000123456',
    passport_number: 'IT-123',
    passport_authority: 'FISE',
    food_chain_status: 'DPA',
    food_chain_locked: false,
    fei_silhouette_markings: null,
    last_fei_flu_vaccination_date: null,
    next_fei_flu_due_date: '2028-06-01',
    last_ehv_vaccination_date: null,
    next_ehv_due_date: null,
    last_coggins_test_date: null,
    next_coggins_due_date: null,
    next_deworming_due_date: null,
    next_dentistry_due_date: null,
    next_farrier_due_date: null,
    stall_box_id: null,
    paddock_id: null,
    feeding_plan: null,
    passport_endorsements: [],
    antidoping_clearance_at: null,
    shares: [share('1', '60.0000'), share('2', '40.0000')],
    compliance: [
      { key: 'FEI_FLU', due_date: '2028-06-01', status: 'DUE_SOON', days_left: 12 },
      { key: 'COGGINS', due_date: null, status: 'MISSING', days_left: null },
    ],
    created_at: '2028-01-01T08:00:00Z',
    ...overrides,
  };
}

export function visit(id: string, overrides: Partial<EqVisit> = {}): EqVisit {
  return {
    id,
    dossier_id: 'd-1',
    visit_type: 'AMBULATORY_VISIT',
    visited_at: '2028-03-01T09:00:00Z',
    veterinarian_name: 'Dr. Bianchi',
    clinical_notes: null,
    lameness: null,
    hospitalization_status: 'NONE',
    admitted_at: null,
    discharged_at: null,
    discharge_summary: null,
    fee_net: '120.00',
    ppe_exam_id: null,
    ...overrides,
  };
}

export function medication(id: string, overrides: Partial<EqMedication> = {}): EqMedication {
  return {
    id,
    dossier_id: 'd-1',
    visit_id: null,
    substance_code: 'PHENYLBUTAZONE',
    route: 'INTRAVENOUS',
    dose_ml: '10.00',
    lot_id: 'l-1',
    lot_code: 'LOT-1',
    administered_at: '2028-03-01T09:30:00Z',
    detection_time_hours: 96,
    withdrawal_time_hours: 168,
    fei_antidoping_clearance_at: '2028-03-05T09:30:00Z',
    passport_endorsed: true,
    rev_channel: 'REV',
    rev_status: 'PENDING',
    rev_protocol_number: null,
    ...overrides,
  };
}

export function lot(id: string, overrides: Partial<EqLot> = {}): EqLot {
  return {
    id,
    location_type: 'CLINIC',
    location_label: 'Main clinic',
    product_name: 'Bute',
    substance_code: 'PHENYLBUTAZONE',
    lot_code: `LOT-${id}`,
    expires_on: '2099-01-01',
    ml_remaining: '80.00',
    ml_total: '100.00',
    ...overrides,
  };
}

export function preview(overrides: Partial<EqMedicationPreview> = {}): EqMedicationPreview {
  return {
    allowed: true,
    blocked_reason_code: null,
    withdrawal_hours: 168,
    detection_hours: 96,
    fei_antidoping_clearance_at: '2028-03-05T09:30:00Z',
    requires_passport_endorsement: true,
    essential_withdrawal_days: null,
    rev_channel: 'REV',
    warnings: [],
    ...overrides,
  };
}

export function detail(id: string, overrides: Partial<EqDossierDetail> = {}): EqDossierDetail {
  return {
    ...dossier(id),
    visits: [visit('v-1')],
    medications: [medication('m-1')],
    farrier_logs: [
      {
        id: 'f-1',
        dossier_id: id,
        performed_on: '2028-02-01',
        service_type: 'TRIMMING',
        interval_weeks: 6,
        next_due_date: '2028-03-14',
        farrier_name: 'Rossi',
        notes: null,
        fee_net: null,
      },
    ],
    reproduction_cycles: [],
    unbilled_total_net: '250.00',
    ...overrides,
  };
}

export function compliance(): EqCompliance {
  return {
    counts: { OK: 5, DUE_SOON: 2, OVERDUE: 1, MISSING: 3 },
    antidoping_blocked: [{ dossier_id: 'd-1', name: 'Luna', clearance_at: '2099-01-01T00:00:00Z' }],
    items: [
      {
        dossier_id: 'd-1',
        dossier_name: 'Luna',
        key: 'FEI_FLU',
        due_date: '2028-06-01',
        status: 'DUE_SOON',
        days_left: 12,
      },
      {
        dossier_id: 'd-2',
        dossier_name: 'Zeus',
        key: 'COGGINS',
        due_date: null,
        status: 'MISSING',
        days_left: null,
      },
    ],
  };
}

export function cycle(id: string, overrides: Partial<EqCycle> = {}): EqCycle {
  return {
    id,
    mare_dossier_id: 'd-1',
    mare_name: 'Luna',
    stallion_dossier_id: null,
    stallion_name: 'Zeus',
    stallion_ueln: null,
    contract_type: 'LIVE_FOAL_GUARANTEE_LFG_48H',
    lfg_status: 'PENDING',
    lfg_deadline_at: '2099-01-01T00:00:00Z',
    insemination_at: null,
    ai_type: null,
    pregnancy_checks: [
      {
        day: 14,
        due_on: '2028-04-01',
        performed_on: '2028-04-01',
        positive: true,
        twins: true,
        twin_reduction: false,
      },
    ],
    foaled_at: null,
    exams: [
      {
        id: 'e-1',
        examined_on: '2028-03-20',
        left_ovary_follicle_mm: 30,
        right_ovary_follicle_mm: 15,
        uterine_edema_grade: 3,
        ovulation_induction_drug: null,
        ovulation_induction_at: null,
        inseminated: false,
        ai_type: null,
        straw_id: null,
        insemination_at: null,
        notes: null,
      },
    ],
    season_year: 2028,
    ...overrides,
  };
}

export function cryoMap(): EqCryoMap {
  return {
    tanks: [
      {
        tank_code: 'T1',
        canisters: [
          {
            canister_number: 1,
            goblets: [
              {
                goblet_color_code: 'RED',
                straws: [
                  {
                    id: 's-1',
                    stallion_name: 'Zeus',
                    stallion_ueln: null,
                    batch_code: 'B1',
                    straws_available: 10,
                    straws_reserved: 2,
                  },
                ],
              },
            ],
          },
        ],
      },
    ],
  };
}

export function box(id: string, overrides: Partial<EqBox> = {}): EqBox {
  return {
    id,
    box_code: `A${id}`,
    zone: 'MAIN_BARN',
    status: 'OCCUPIED',
    dossier_id: 'd-1',
    dossier_name: 'Luna',
    capacity_note: null,
    feeding_plan: null,
    ...overrides,
  };
}

export function feedingRow(
  code: string,
  overrides: Partial<EqFeedingSheetRow> = {},
): EqFeedingSheetRow {
  return {
    box_code: code,
    zone: 'MAIN_BARN',
    dossier_id: 'd-1',
    dossier_name: 'Luna',
    food_chain_status: 'DPA',
    feeding_plan: {
      hay_kg: 8,
      oats_kg: 2,
      supplements: [{ name: 'Biotin', quantity: 1, unit: 'scoop' }],
      electrolytes: null,
      schedule: { morning: [{ feed: 'oats', quantity: 1 }], noon: [], evening: [] },
    },
    ...overrides,
  };
}

export function scheduleRow(
  id: string,
  overrides: Partial<EqFarrierScheduleRow> = {},
): EqFarrierScheduleRow {
  return {
    dossier_id: id,
    dossier_name: `Luna ${id}`,
    next_farrier_due_date: '2028-03-14',
    last_service_date: '2028-02-01',
    last_service_type: 'TRIMMING',
    interval_weeks: 6,
    status: 'DUE_SOON',
    ...overrides,
  };
}

export function syndicatePreview(overrides: Partial<EqSyndicatePreview> = {}): EqSyndicatePreview {
  return {
    dossier_id: 'd-1',
    dossier_name: 'Luna',
    jurisdiction: 'IT',
    period: { from: '2028-01-01', to: '2028-01-31' },
    shares: [
      { owner_customer_id: 'c-1', owner_name: 'Anna', ownership_percentage: '50.0000' },
      { owner_customer_id: 'c-2', owner_name: 'Bruno', ownership_percentage: '30.0000' },
      { owner_customer_id: 'c-3', owner_name: 'Carla', ownership_percentage: '20.0000' },
    ],
    expenses: [
      {
        id: 'x-1',
        source: 'BOARDING',
        description: 'Boarding January',
        expense_date: '2028-01-31',
        amount_net: '1000.00',
        vat_rate: '22.00',
        split: [
          { owner_customer_id: 'c-1', amount_net: '500.00', amount_vat: '110.00' },
          { owner_customer_id: 'c-2', amount_net: '300.00', amount_vat: '66.00' },
          { owner_customer_id: 'c-3', amount_net: '200.00', amount_vat: '44.00' },
        ],
      },
    ],
    totals: {
      net: '1000.00',
      vat: '220.00',
      gross: '1220.00',
      per_owner: [
        {
          owner_customer_id: 'c-1',
          owner_name: 'Anna',
          net: '500.00',
          vat: '110.00',
          gross: '610.00',
        },
        {
          owner_customer_id: 'c-2',
          owner_name: 'Bruno',
          net: '300.00',
          vat: '66.00',
          gross: '366.00',
        },
        {
          owner_customer_id: 'c-3',
          owner_name: 'Carla',
          net: '200.00',
          vat: '44.00',
          gross: '244.00',
        },
      ],
    },
    ...overrides,
  };
}
