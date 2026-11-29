import { signal } from '@angular/core';
import { vi } from 'vitest';
import {
  SvyCatalog,
  SvyCheckSeverity,
  SvyDashboard,
  SvyDrilldown,
  SvyEnvelope,
  SvyField,
  SvyMapping,
  SvyObligation,
  SvyPageMeta,
  SvyPlausibilityResult,
  SvyRun,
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

export const pageMeta: SvyPageMeta = { current_page: 1, per_page: 25, total: 2, last_page: 1 };

export function wrap<T>(data: T, meta?: SvyPageMeta): SvyEnvelope<T> {
  return { success: true, message: 'ok', data, ...(meta ? { meta } : {}) };
}

/** A page of a list as the API service hands it out (envelope already unwrapped). */
export function pageOf<T>(items: T[], meta: SvyPageMeta | null = pageMeta) {
  return { items, meta };
}

export function catalog(): SvyCatalog {
  return {
    authorities: ['UST_BFS_CH', 'ISTAT_IT'],
    surveys: [
      {
        survey_code: 'BESTA',
        authority: 'UST_BFS_CH',
        periodicity: 'ANNUAL',
        export_formats: ['UST_ESURVEY_XML', 'UST_CSV'],
        sections: ['revenue', 'personnel'],
      },
      {
        survey_code: 'WS',
        authority: 'UST_BFS_CH',
        periodicity: 'QUARTERLY',
        export_formats: ['SWISSDEC_ELM_XML'],
        sections: ['wages'],
      },
      {
        survey_code: 'ISTAT_SCI_PMI',
        authority: 'ISTAT_IT',
        periodicity: 'ANNUAL',
        export_formats: ['ISTAT_INDATA_XML', 'ISTAT_CSV'],
        sections: ['revenue'],
      },
    ],
  };
}

export function dashboard(overrides: Partial<SvyDashboard> = {}): SvyDashboard {
  return {
    active: 6,
    upcoming_30_days: 2,
    sanctionable_alerts: 1,
    submitted: 3,
    overdue: 1,
    ...overrides,
  };
}

export function obligation(id: string, overrides: Partial<SvyObligation> = {}): SvyObligation {
  return {
    id,
    legal_entity_id: null,
    authority: 'UST_BFS_CH',
    survey_code: 'BESTA',
    periodicity: 'ANNUAL',
    reference_year: 2026,
    reference_period: '2026',
    mandatory_deadline: '2027-03-31',
    is_sanctionable: true,
    status: 'DRAFT_COMPILED',
    notes: null,
    days_to_deadline: 20,
    is_overdue: false,
    latest_run: {
      id: `r-${id}`,
      run_number: 1,
      plausibility_status: 'PASSED',
      export_format: 'UST_ESURVEY_XML',
      has_file: true,
      submitted_at: null,
      protocol_receipt_number: null,
    },
    created_at: '2026-01-01T08:00:00Z',
    ...overrides,
  };
}

export function mapping(id: string, overrides: Partial<SvyMapping> = {}): SvyMapping {
  return {
    id,
    authority: 'UST_BFS_CH',
    survey_code: 'BESTA',
    section_code: 'revenue',
    field_code: 'REVENUE',
    source_domain: 'ACCOUNTING_GL',
    source_filter_criteria: { account_prefix: '3' },
    aggregation_method: 'NET_BALANCE',
    rounding_rule: 'THOUSANDS_CHF',
    sign_multiplier: -1,
    is_system_default: false,
    created_at: '2026-01-01T08:00:00Z',
    ...overrides,
  };
}

export function field(id: string, code: string, overrides: Partial<SvyField> = {}): SvyField {
  return {
    id,
    section_code: 'revenue',
    field_code: code,
    field_label_key: `STATSURVEY.FIELD.${code}`,
    unit: 'CHF',
    computed_raw_value: 1234567.89,
    rounded_official_value: 1235,
    manual_override_value: null,
    effective_value: 1235,
    override_reason: null,
    is_overridden: false,
    has_plausibility_flag: false,
    has_drilldown: true,
    mapping: mapping(`m-${id}`),
    ...overrides,
  };
}

export function plausibilityResult(
  code: string,
  severity: SvyCheckSeverity,
  overrides: Partial<SvyPlausibilityResult> = {},
): SvyPlausibilityResult {
  return {
    code,
    severity,
    message_key: `STATSURVEY.PLAUS.${code}`,
    message: `Message ${code}`,
    expected: null,
    actual: null,
    field_codes: [],
    hint_key: null,
    ...overrides,
  };
}

/** A run with two sections: REVENUE (CHF) and WAGES (CHF, overridable). */
export function run(id: string, overrides: Partial<SvyRun> = {}): SvyRun {
  return {
    id,
    obligation_id: 'o-1',
    run_number: 1,
    compiled_at: '2027-01-15T09:00:00Z',
    compiled_by_user_id: 'u-1',
    export_format: 'UST_ESURVEY_XML',
    plausibility_status: 'WARNINGS',
    plausibility_results: [
      plausibilityResult('WAGES_RATIO', 'WARNING', {
        field_codes: ['WAGES'],
        hint_key: 'STATSURVEY.PLAUS.HINT.WAGES_RATIO',
        expected: 30,
        actual: 55,
      }),
      plausibilityResult('REVENUE_POSITIVE', 'OK'),
    ],
    export_blocked: false,
    has_file: true,
    generated_file_checksum: 'abc123',
    submitted_at: null,
    protocol_receipt_number: null,
    has_receipt_attachment: false,
    obligation: obligation('o-1'),
    sections: [
      {
        section_code: 'revenue',
        label_key: 'STATSURVEY.SECTION.revenue',
        fields: [field('f-revenue', 'REVENUE')],
      },
      {
        section_code: 'personnel',
        label_key: 'STATSURVEY.SECTION.personnel',
        fields: [
          field('f-wages', 'WAGES', {
            section_code: 'personnel',
            has_plausibility_flag: true,
            manual_override_value: null,
          }),
        ],
      },
    ],
    ...overrides,
  };
}

export function drilldown(fieldOverrides: Partial<SvyField> = {}): SvyDrilldown {
  const current = field('f-revenue', 'REVENUE', fieldOverrides);
  return {
    field: current,
    mapping: current.mapping,
    lineage_kind: 'GL_LINES',
    lineage_summary: { lines_count: 2, accounts: ['3000', '3200'] },
    formula_key: 'STATSURVEY.FORMULA.NET_BALANCE',
    columns: [
      { key: 'entry_date', label_key: 'STATSURVEY.COLUMN.entry_date', type: 'date' },
      { key: 'account', label_key: 'STATSURVEY.COLUMN.account', type: 'text' },
      { key: 'amount', label_key: 'STATSURVEY.COLUMN.amount', type: 'money' },
    ],
    rows: [
      { entry_date: '2026-02-01', account: '3000', amount: 1000 },
      { entry_date: '2026-03-01', account: '3200', amount: 234.56 },
    ],
  };
}
