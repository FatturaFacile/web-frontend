import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  ATTENDANCE_ANOMALY_CODES,
  ATTENDANCE_ANOMALY_SEVERITIES,
  ATTENDANCE_CLOCK_CHANNELS,
  ATTENDANCE_CLOCK_STATES,
  ATTENDANCE_COMPLIANCE_STATUSES,
  ATTENDANCE_CORRECTION_REASONS,
  ATTENDANCE_CORRECTION_STATUSES,
  ATTENDANCE_EVENT_TYPES,
  ATTENDANCE_EXPORT_FORMATS,
  ATTENDANCE_JURISDICTIONS,
  ATTENDANCE_OVERTIME_MODES,
  ATTENDANCE_SECO_REGIMES,
  ATTENDANCE_TIME_BANK_BUCKETS,
  ATTENDANCE_TIME_BANK_TRANSACTION_TYPES,
  ATTENDANCE_TIMESHEET_STATUSES,
  ATTENDANCE_WORK_MODES,
} from '@core';
import {
  hasSeededDictionaries,
  SEEDED_LANGUAGES,
  seededDictionaries,
} from '../../../testing/seeded-dictionaries';

const SEEDER = join('database', 'seeders', 'Translations', 'AttendanceFrontendTranslations.php');
const ERRORS_FILE = join('lang', 'en', 'attendance_tracking.php');

/** The refusal codes of the API: the keys of `errors` in `lang/en/attendance_tracking.php`. */
const ERROR_CODES = [
  'employee_not_linked',
  'employee_not_found',
  'event_in_future',
  'remote_not_allowed',
  'daily_entry_not_allowed',
  'punches_not_allowed',
  'already_clocked_in',
  'no_open_shift',
  'event_out_of_order',
  'period_closed',
  'event_immutable',
  'audit_log_immutable',
  'audit_reason_required',
  'retention_lock_active',
  'retention_years_below_minimum',
  'outside_geofence_blocked',
  'gps_consent_required',
  'adjustment_minutes_zero',
  'adjustment_reason_required',
  'ledger_immutable',
  'duration_out_of_range',
  'timestamp_required',
  'timestamp_outside_day',
  'correction_already_pending',
  'correction_not_found',
  'correction_already_reviewed',
  'self_review_forbidden',
  'rejection_reason_required',
  'month_already_closed',
  'month_not_finished',
  'month_has_pending_corrections',
  'month_has_anomalies',
  'nothing_to_close',
  'approved_exceeds_overtime',
  'timesheet_not_found',
  'site_not_found',
  'waiver_requirements_not_met',
  'terminal_unauthorized',
  'badge_unknown',
  'swipe_invalid',
  'swipe_failed',
  'range_invalid',
  'range_too_long',
  'format_invalid',
  'export_failed',
];

/** The `params` each finding carries (`SwissLaborComplianceEvaluator`, `ItalianLaborComplianceEvaluator`, `FrontierTeleworkMonitor`). */
const ANOMALY_PARAMS: Record<string, string[]> = {
  CH_ARG_ART15_BREAK_SHORTFALL: [
    'worked_minutes',
    'required_minutes',
    'recorded_minutes',
    'shortfall_minutes',
    'deducted_minutes',
  ],
  CH_ARG_DAILY_REST_UNDER_11H: ['rest_minutes', 'required_minutes'],
  CH_ARG_WEEKLY_MAX_EXCEEDED: ['week_minutes', 'maximum_minutes'],
  IT_DLGS66_BREAK_6H_MISSING: [
    'worked_minutes',
    'required_minutes',
    'recorded_minutes',
    'shortfall_minutes',
    'deducted_minutes',
  ],
  IT_DLGS66_REST_11H_VIOLATION: ['rest_minutes', 'required_minutes'],
  IT_DLGS66_WEEKLY_48H_AVG_EXCEEDED: ['average_weekly_minutes', 'maximum_minutes', 'period_days'],
  FRONTALIERE_TELEWORK_25PCT_THRESHOLD_WARNING: [
    'percentage',
    'maximum',
    'telework_days',
    'working_days',
  ],
  MISSING_CLOCK_OUT: [],
  OUTSIDE_GEOFENCE: [],
};

/** The context each refusal carries, which fills the `{placeholders}` of its text. */
const ERROR_PLACEHOLDERS: Record<string, string[]> = {
  punches_not_allowed: ['regime'],
  period_closed: ['work_date'],
  retention_lock_active: ['locked_until', 'years'],
  retention_years_below_minimum: ['minimum_years'],
  duration_out_of_range: ['maximum'],
  timestamp_outside_day: ['work_date'],
  month_has_pending_corrections: ['count'],
  month_has_anomalies: ['count'],
  approved_exceeds_overtime: ['approved', 'overtime'],
  waiver_requirements_not_met: ['minimum_salary'],
  range_too_long: ['maximum_days'],
};

/** The sources of the feature (the specs and the fixtures carry no dictionary keys of their own). */
function sources(): { file: string; text: string }[] {
  return readdirSync(__dirname)
    .filter(
      (file) => file.endsWith('.ts') && !file.endsWith('.spec.ts') && !file.endsWith('.testing.ts'),
    )
    .map((file) => ({ file, text: readFileSync(join(__dirname, file), 'utf8') }));
}

/** Keys written in full in the sources, the menu and the routes; the families the code completes at runtime are left out. */
function literalKeys(): string[] {
  const keys = new Set<string>();
  const outside = [
    readFileSync(resolve(__dirname, '../../layout/sidebar/menu-sections.ts'), 'utf8'),
    readFileSync(resolve(__dirname, '../../app.routes.ts'), 'utf8'),
  ];

  for (const text of [...sources().map((source) => source.text), ...outside]) {
    for (const match of text.matchAll(/ATTENDANCE(?:\.[A-Za-z0-9_]+)+/g)) {
      const key = match[0];
      const family = key.endsWith('_') || /^ATTENDANCE\.(ENUM|ERR)(\.[A-Z_]+)?$/.test(key);
      if (!family) {
        keys.add(key);
      }
    }
    for (const match of text.matchAll(/(?:NAV|PAGE_TITLE)\.ATTENDANCE[A-Z_]*/g)) {
      keys.add(match[0]);
    }
  }

  return [...keys];
}

/** The labels of every backed enum, the descriptions of the findings, the refusals and the keys built from a value. */
function derivedKeys(): string[] {
  const enums: Record<string, readonly string[]> = {
    WORK_MODE: ATTENDANCE_WORK_MODES,
    EVENT_TYPE: ATTENDANCE_EVENT_TYPES,
    CLOCK_CHANNEL: ATTENDANCE_CLOCK_CHANNELS,
    COMPLIANCE_STATUS: ATTENDANCE_COMPLIANCE_STATUSES,
    ANOMALY_SEVERITY: ATTENDANCE_ANOMALY_SEVERITIES,
    ANOMALY_CODE: ATTENDANCE_ANOMALY_CODES,
    CORRECTION_REASON: ATTENDANCE_CORRECTION_REASONS,
    CORRECTION_STATUS: ATTENDANCE_CORRECTION_STATUSES,
    JURISDICTION: ATTENDANCE_JURISDICTIONS,
    OVERTIME_MODE: ATTENDANCE_OVERTIME_MODES,
    SECO_REGIME: ATTENDANCE_SECO_REGIMES,
    TIME_BANK_BUCKET: ATTENDANCE_TIME_BANK_BUCKETS,
    TIME_BANK_TXN_TYPE: ATTENDANCE_TIME_BANK_TRANSACTION_TYPES,
    TIMESHEET_STATUS: ATTENDANCE_TIMESHEET_STATUSES,
    CLOCK_STATE: ATTENDANCE_CLOCK_STATES,
    EXPORT_FORMAT: ATTENDANCE_EXPORT_FORMATS,
    GEOFENCE_BADGE: ['inside', 'wifi', 'outside', 'unknown'],
  };

  return [
    ...Object.entries(enums).flatMap(([name, values]) =>
      values.map((value) => `ATTENDANCE.ENUM.${name}.${value}`),
    ),
    ...ATTENDANCE_ANOMALY_CODES.map((code) => `ATTENDANCE.ANOMALY_${code}`),
    ...['generic', ...ERROR_CODES].map((code) => `ATTENDANCE.ERR.${code}`),
    ...ATTENDANCE_JURISDICTIONS.flatMap((jurisdiction) => [
      `ATTENDANCE.KPI_FLEXTIME_${jurisdiction}`,
      `ATTENDANCE.AUDIT_KIND_${jurisdiction}`,
      `ATTENDANCE.AUDIT_LEGAL_${jurisdiction}`,
    ]),
  ];
}

function interfaceKeys(): string[] {
  return [...new Set([...literalKeys(), ...derivedKeys()])];
}

/** The `{name}` placeholders of a text, sorted. */
function placeholders(text: string): string[] {
  return [...new Set([...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]))].sort();
}

/** The entries `'KEY' => ['it', 'en', 'de', 'fr'],` of the seeder file. */
function seederEntries(seederPath: string): Map<string, string[]> {
  const entries = new Map<string, string[]>();
  for (const line of readFileSync(seederPath, 'utf8').split(/\r?\n/)) {
    const match = /^\s*'([A-Za-z0-9_.]+)' => \[(.*)\],\s*$/.exec(line);
    if (match) {
      entries.set(
        match[1],
        match[2].split(/',\s*'/).map((text) => text.replace(/^'|'$/g, '')),
      );
    }
  }
  return entries;
}

describe('attendance translations', () => {
  it('finds the keys of the feature', () => {
    const keys = interfaceKeys();

    expect(keys.length).toBeGreaterThan(250);
    expect(keys).toContain('NAV.ATTENDANCE_CLOCK');
    expect(keys).toContain('PAGE_TITLE.ATTENDANCE_AUDIT');
    expect(keys).toContain('ATTENDANCE.CLOSE_MONTH');
    expect(keys).toContain('ATTENDANCE.ENUM.WORK_MODE.on_site_office');
    expect(keys).toContain('ATTENDANCE.ANOMALY_OUTSIDE_GEOFENCE');
    expect(keys).toContain('ATTENDANCE.ERR.waiver_requirements_not_met');
    expect(new Set(derivedKeys()).size).toBe(derivedKeys().length);
  });

  it('adds no string to the frontend: the sources of the feature carry no dictionary', () => {
    for (const { file, text } of sources()) {
      expect(text, file).not.toMatch(/translations?\s*[:=]\s*\{\s*['"]?(it|en|de|fr)['"]?\s*:/);
    }
  });

  it('uses the refusal codes of the API only through the dictionary', () => {
    const used = new Set<string>();
    for (const { text } of sources()) {
      for (const match of text.matchAll(/ATTENDANCE\.ERR\.([a-z_0-9]+)/g)) {
        used.add(match[1]);
      }
    }

    expect([...used].filter((code) => code !== 'generic' && !ERROR_CODES.includes(code))).toEqual(
      [],
    );
  });

  for (const language of SEEDED_LANGUAGES) {
    it.skipIf(!hasSeededDictionaries)(`has every key in the seeded ${language} dictionary`, () => {
      const dictionary = seededDictionaries[language] ?? {};
      const missing = interfaceKeys().filter(
        (key) => !(key in dictionary) || dictionary[key].trim() === '',
      );

      expect(missing).toEqual([]);
    });
  }

  const apiRoot = process.env['API_ROOT'] ?? resolve(process.cwd(), '..', 'web-api');
  const seederPath = resolve(apiRoot, SEEDER);
  const errorsPath = resolve(apiRoot, ERRORS_FILE);

  it.skipIf(!existsSync(seederPath))(
    'has all four locales for every key in the seeder file',
    () => {
      const entries = seederEntries(seederPath);
      const incomplete = [...entries]
        .filter(([, texts]) => texts.length !== 4 || texts.some((text) => text.trim() === ''))
        .map(([key]) => key);
      const missing = interfaceKeys().filter((key) => !entries.has(key));

      expect(incomplete).toEqual([]);
      expect(missing).toEqual([]);
    },
  );

  it.skipIf(!existsSync(seederPath))('keeps the same placeholders in the four languages', () => {
    const broken = [...seederEntries(seederPath)]
      .filter(([, texts]) => new Set(texts.map((text) => placeholders(text).join())).size > 1)
      .map(([key]) => key);

    expect(broken).toEqual([]);
  });

  it.skipIf(!existsSync(seederPath))(
    'fills the descriptions of the findings only with parameters the API sends',
    () => {
      const entries = seederEntries(seederPath);
      const wrong = ATTENDANCE_ANOMALY_CODES.filter((code) => {
        const english = entries.get(`ATTENDANCE.ANOMALY_${code}`)?.[1] ?? '';
        return placeholders(english).some((name) => !ANOMALY_PARAMS[code].includes(name));
      });

      expect(Object.keys(ANOMALY_PARAMS).sort()).toEqual([...ATTENDANCE_ANOMALY_CODES].sort());
      expect(wrong).toEqual([]);
    },
  );

  it.skipIf(!existsSync(seederPath))(
    'fills the refusals only with the context the API sends',
    () => {
      const entries = seederEntries(seederPath);
      const wrong = ERROR_CODES.filter((code) => {
        const english = entries.get(`ATTENDANCE.ERR.${code}`)?.[1] ?? '';
        return (
          placeholders(english).join() !== (ERROR_PLACEHOLDERS[code] ?? []).slice().sort().join()
        );
      });

      expect(wrong).toEqual([]);
    },
  );

  it.skipIf(!existsSync(seederPath))('writes Swiss German with ss, never with the eszett', () => {
    const withEszett = [...seederEntries(seederPath)]
      .filter(([, texts]) => (texts[2] ?? '').includes('ß'))
      .map(([key]) => key);

    expect(withEszett).toEqual([]);
  });

  it.skipIf(!existsSync(errorsPath))(
    'covers every refusal code of lang/en/attendance_tracking.php',
    () => {
      const text = readFileSync(errorsPath, 'utf8');
      const block = /'errors' => \[([\s\S]*?)\n    \],/.exec(text)?.[1] ?? '';
      const codes = [...block.matchAll(/^\s*'([a-z_0-9]+)' =>/gm)].map((match) => match[1]);

      expect(codes.length).toBeGreaterThan(0);
      expect(codes.filter((code) => !ERROR_CODES.includes(code))).toEqual([]);
      expect(ERROR_CODES.filter((code) => !codes.includes(code))).toEqual([]);
    },
  );
});
