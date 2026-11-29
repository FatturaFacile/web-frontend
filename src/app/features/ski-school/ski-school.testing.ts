import { signal } from '@angular/core';
import { vi } from 'vitest';
import {
  SsBoard,
  SsBoardInstructor,
  SsBoardLesson,
  SsCourse,
  SsEnrollment,
  SsEnvelope,
  SsInstructor,
  SsLesson,
  SsLevel,
  SsPageMeta,
  SsPayoutStatement,
  SsPayoutSummaryRow,
  SsReference,
  SsRotationRow,
  SsStats,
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

export const pageMeta: SsPageMeta = { current_page: 1, per_page: 25, total: 2, last_page: 1 };

export function wrap<T>(data: T, meta?: SsPageMeta): SsEnvelope<T> {
  return { success: true, message: 'ok', data, ...(meta ? { meta } : {}) };
}

export function level(id: string, overrides: Partial<SsLevel> = {}): SsLevel {
  return {
    id,
    system: 'SNOW_LEAGUE',
    code: 'BLUE_PRINCE',
    label_key: 'skiSchool.level.SNOW_LEAGUE.BLUE_PRINCE',
    sort_order: 2,
    color: '#1e88e5',
    is_active: true,
    ...overrides,
  };
}

export function instructor(id: string, overrides: Partial<SsInstructor> = {}): SsInstructor {
  return {
    id,
    contact_id: null,
    first_name: 'Anna',
    last_name: `Rossi ${id}`,
    full_name: `Anna Rossi ${id}`,
    email: null,
    phone: null,
    license_type: 'AMSI_FISI',
    license_number: null,
    license_valid_until: null,
    hourly_rate: '40.00',
    retention_mode: 'PERCENT',
    retention_value: '10.0000',
    collaboration_regime: 'FREELANCE',
    withholding_percent: '0.00',
    max_weekly_hours: null,
    is_active: true,
    notes: null,
    languages: [{ code: 'IT', proficiency: 'NATIVE' }],
    disciplines: ['alpine_ski'],
    availabilities: [],
    ...overrides,
  };
}

export function boardLesson(id: string, overrides: Partial<SsBoardLesson> = {}): SsBoardLesson {
  return {
    id,
    reference: `SKL-${id}`,
    instructor_id: 'i-1',
    requested_instructor_id: null,
    is_nominated: false,
    assignment_method: 'FAIR_ROTATION',
    discipline: 'alpine_ski',
    language_code: 'IT',
    start_time: '09:00',
    end_time: '09:55',
    slot_minutes: 55,
    duration_minutes: 55,
    participants: 1,
    customer_name: 'Hans',
    status: 'CONFIRMED',
    invoiced: false,
    ...overrides,
  };
}

export function boardInstructor(
  id: string,
  overrides: Partial<SsBoardInstructor> = {},
): SsBoardInstructor {
  return {
    id,
    name: `Anna Rossi ${id}`,
    languages: ['IT', 'EN'],
    disciplines: ['alpine_ski', 'snowboard'],
    hours_in_week: 4,
    max_weekly_hours: null,
    busy_reason: null,
    free_slots: ['08:00', '08:30', '09:00'],
    lessons: [],
    courses: [],
    blackouts: [],
    ...overrides,
  };
}

export function board(
  instructors: SsBoardInstructor[] = [boardInstructor('i-1')],
  overrides: Partial<SsBoard> = {},
): SsBoard {
  return {
    date: '2028-02-01',
    slot_minutes: 30,
    day_start: '08:00',
    day_end: '17:30',
    slots: [
      { start: '08:00', end: '08:30' },
      { start: '08:30', end: '09:00' },
      { start: '09:00', end: '09:30' },
    ],
    instructors,
    unassigned: [],
    totals: { lessons: 0, unassigned: 0, instructors: instructors.length },
    ...overrides,
  };
}

export function rotationRow(id: string, overrides: Partial<SsRotationRow> = {}): SsRotationRow {
  return {
    instructor_id: id,
    name: `Anna Rossi ${id}`,
    rank: 1,
    eligible: true,
    is_requested: false,
    hours_in_period: 2,
    reasons: [],
    ...overrides,
  };
}

export function lesson(id: string, overrides: Partial<SsLesson> = {}): SsLesson {
  return {
    id,
    reference: `SKL-${id}`,
    instructor_id: null,
    instructor_name: null,
    requested_instructor_id: null,
    is_nominated: false,
    assignment_method: 'PENDING',
    discipline: 'alpine_ski',
    language_code: 'IT',
    level_id: null,
    lesson_date: '2028-02-01',
    start_time: '09:00',
    end_time: '09:55',
    slot_minutes: 55,
    slot_count: 1,
    duration_minutes: 55,
    participants: 1,
    customer_contact_id: null,
    customer_name: 'Hans',
    customer_email: null,
    customer_phone: null,
    meeting_point: null,
    price_net: '82.50',
    vat_regime: 'IT_EXEMPT_ART10_N20',
    vat_legal_reference: 'Art. 10 n. 20 DPR 633/72',
    status: 'REQUESTED',
    source: 'BACK_OFFICE',
    invoice_id: null,
    addons_invoice_id: null,
    completed_at: null,
    notes: null,
    package_items: [],
    ...overrides,
  };
}

export function enrollment(id: string, overrides: Partial<SsEnrollment> = {}): SsEnrollment {
  return {
    id,
    class_id: 'c-1',
    initial_class_id: 'c-1',
    contact_id: null,
    student_name: `Student ${id}`,
    birth_date: null,
    guardian_name: null,
    guardian_email: null,
    emergency_contact_name: 'Mum',
    emergency_contact_phone: '+41790000000',
    bib_number: 1,
    price_net: '360.00',
    status: 'ENROLLED',
    source: 'BACK_OFFICE',
    booking_reference: `GCE-${id}`,
    invoice_id: null,
    addons_invoice_id: null,
    notes: null,
    package_items: [],
    attendance: [],
    transfers: [],
    ...overrides,
  };
}

export function course(id: string, overrides: Partial<SsCourse> = {}): SsCourse {
  const students = overrides.enrollments ?? [enrollment(`${id}-s1`, { class_id: id })];
  return {
    id,
    code: `GC-${id}`,
    discipline: 'alpine_ski',
    level_id: 'l-1',
    level: level('l-1'),
    instructor_id: 'i-1',
    instructor_name: 'Anna Rossi',
    language_code: 'IT',
    week_start: '2028-02-05',
    end_date: '2028-02-10',
    daily_start_time: '10:00',
    duration_minutes: 120,
    capacity: 8,
    min_participants: 3,
    enrolled: students.length,
    meeting_point: 'Base station',
    price_net: '360.00',
    vat_regime: 'IT_EXEMPT_ART10_N20',
    status: 'OPEN',
    notes: null,
    ...overrides,
    enrollments: students,
  };
}

export function summaryRow(
  id: string,
  overrides: Partial<SsPayoutSummaryRow> = {},
): SsPayoutSummaryRow {
  return {
    instructor_id: id,
    instructor_name: `Anna Rossi ${id}`,
    regime: 'FREELANCE',
    lines: 3,
    hours_total: 10,
    private_hours: 6,
    group_hours: 4,
    gross_total: 400,
    retention_total: 40,
    withholding_percent: 0,
    withholding_amount: 0,
    net_payable: 360,
    statement_id: null,
    statement_status: null,
    ...overrides,
  };
}

export function statement(
  id: string,
  overrides: Partial<SsPayoutStatement> = {},
): SsPayoutStatement {
  return {
    id,
    instructor_id: 'i-1',
    instructor_name: 'Anna Rossi',
    period_month: '2028-02',
    reference: 'EC-202802-001',
    hours_total: '10.00',
    private_hours: '6.00',
    group_hours: '4.00',
    gross_total: '400.00',
    retention_total: '40.00',
    withholding_percent: '0.00',
    withholding_amount: '0.00',
    net_payable: '360.00',
    regime: 'FREELANCE',
    status: 'DRAFT',
    issued_at: null,
    commissions: [],
    ...overrides,
  };
}

export function stats(overrides: Partial<SsStats> = {}): SsStats {
  return {
    lessons_today: 5,
    unassigned_lessons: 2,
    lessons_week: 20,
    lessons_to_invoice: 3,
    active_instructors: 8,
    running_courses: 4,
    enrolled_students: 30,
    enrollments_to_invoice: 6,
    expiring_licenses: 1,
    month: '2028-02',
    month_net_payable: 1234.5,
    draft_statements: 2,
    ...overrides,
  };
}

export function reference(overrides: Partial<SsReference> = {}): SsReference {
  return {
    disciplines: ['alpine_ski', 'snowboard'],
    languages: ['IT', 'DE', 'FR', 'EN'],
    license_types: ['SWISS_SNOWSPORTS', 'AMSI_FISI'],
    retention_modes: ['PERCENT', 'FIXED_HOURLY', 'NONE'],
    collaboration_regimes: ['FREELANCE'],
    lesson_statuses: ['REQUESTED', 'CONFIRMED'],
    course_statuses: ['OPEN'],
    slot_minutes: [30, 55],
    max_slots_per_lesson: 8,
    board: { day_start: '08:00', day_end: '17:30' },
    levels: [
      level('l-1'),
      level('l-2', { code: 'RED_PRINCE', label_key: 'skiSchool.level.SNOW_LEAGUE.RED_PRINCE' }),
    ],
    package_item_types: [
      { code: 'RENTAL_SKI_KIT', category: 'rental', default_vat_rate: 22 },
      { code: 'SKIPASS', category: 'skipass', default_vat_rate: 10 },
    ],
    vat_regimes: [
      {
        code: 'IT_EXEMPT_ART10_N20',
        jurisdiction: 'IT',
        exempt: true,
        legal_reference: 'Art. 10 n. 20 DPR 633/72',
        sdi_nature: 'N4',
      },
      {
        code: 'CH_EXEMPT_ART21_N11',
        jurisdiction: 'CH',
        exempt: true,
        legal_reference: 'Art. 21 cpv. 2 n. 11 LIVA',
        sdi_nature: null,
      },
      {
        code: 'TAXABLE',
        jurisdiction: 'IT',
        exempt: false,
        legal_reference: null,
        sdi_nature: null,
      },
    ],
    settings: {
      public_slug: 'school-abc',
      booking_enabled: true,
      jurisdiction: 'IT',
      default_retention_mode: 'PERCENT',
      default_retention_value: '10.0000',
      meeting_point: null,
      default_vat_regime: 'IT_EXEMPT_ART10_N20',
    },
    ...overrides,
  };
}
