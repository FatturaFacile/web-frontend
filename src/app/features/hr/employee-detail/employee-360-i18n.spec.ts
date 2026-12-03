import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { hasSeededDictionaries, SEEDED_LANGUAGES, seededDictionaries } from '../../../../testing/seeded-dictionaries';
import { CERTIFICATE_KEYS, FITNESS_KEYS } from '../../hse/hse.utils';
import { approverKey, decisionKey, leaveStatusKey } from '../../leave-management/leave-approval.util';
import { noticeBasisKey, noticeUnitKey } from './employee-contract-summary.component';
import { RESIDENCE_PERMIT_TYPES, TimeBankEntryType, WORK_LOCATIONS } from './employee-360.models';
import { expiryLabel, ibanWarningKey, periodStatusKey, permitTypeKey, safetyRoleKey, timeBankEntryKey, workLocationKey } from './employee-360.utils';

const FEATURES = join(__dirname, '..', '..');

/** The sources (templates and code, not the specs and the spec helpers) that carry the texts of the Employee 360 file. */
function sourceFiles(): string[] {
  const files: string[] = [];
  const add = (dir: string, accept: (name: string) => boolean): void => {
    for (const name of readdirSync(dir)) {
      if (name.endsWith('.spec.ts') || name.endsWith('.testing.ts') || !(name.endsWith('.ts') || name.endsWith('.html')) || !accept(name)) {
        continue;
      }

      files.push(join(dir, name));
    }
  };

  add(__dirname, () => true);
  add(join(FEATURES, 'hr', 'time'), (name) => name === 'time.component.ts' || name === 'time-report.component.ts');
  add(join(FEATURES, 'leave-management'), (name) => name.startsWith('leave-approval') || name === 'leave-requests.component.ts');

  return files;
}

/** Keys written in full in the sources: the ones of this feature and the existing ones it reuses. */
function literalKeys(prefix: RegExp): string[] {
  const keys = new Set<string>();

  for (const file of sourceFiles()) {
    for (const match of readFileSync(file, 'utf8').matchAll(new RegExp(`'(${prefix.source}\\.[A-Za-z0-9_.]+)'`, 'g'))) {
      keys.add(match[1]);
    }
    for (const match of readFileSync(file, 'utf8').matchAll(new RegExp(`(${prefix.source}\\.[A-Z0-9_]+)`, 'g'))) {
      keys.add(match[1]);
    }
  }

  // `HCM360.UNIT_` and `HCM_MD.PERMIT_` style prefixes are completed in code; derivedKeys() checks the full keys.
  return [...keys].filter((key) => !key.endsWith('_') && !key.endsWith('.'));
}

/** Keys the code builds from a value (enums, codes) or reads from a table. */
function derivedKeys(): string[] {
  const entryTypes: TimeBankEntryType[] = ['opening', 'overtime_credit', 'time_off_debit', 'adjustment', 'expiry'];

  return [
    ...WORK_LOCATIONS.map((location) => workLocationKey(location)),
    workLocationKey(null),
    ...RESIDENCE_PERMIT_TYPES.map((type) => permitTypeKey(type)),
    ...['rspp', 'rls', 'fire_safety_officer', 'first_aid_officer', 'preposto', 'safety_officer_ch', 'asa_mssl_contact', 'suva_contact'].map((role) => safetyRoleKey(role)),
    ...entryTypes.map((type) => timeBankEntryKey(type)),
    ibanWarningKey('iban_checksum_invalid'),
    ibanWarningKey('other'),
    periodStatusKey('suspended') as string,
    periodStatusKey('parental_leave') as string,
    expiryLabel({ level: 'none', days: null }).key,
    expiryLabel({ level: 'expired', days: -1 }).key,
    expiryLabel({ level: 'critical', days: 0 }).key,
    expiryLabel({ level: 'ok', days: 90 }).key,
    ...(['months', 'weeks', 'days'] as const).map((unit) => noticeUnitKey(unit)),
    ...(['co_335c', 'ccnl', 'contract', 'other'] as const).map((basis) => noticeBasisKey(basis)),
    ...(['pending', 'approved', 'rejected', 'skipped'] as const).map((decision) => decisionKey(decision)),
    ...(['line_manager', 'role', 'user'] as const).map((kind) =>
      approverKey({ approver_kind: kind } as Parameters<typeof approverKey>[0]),
    ),
    leaveStatusKey('in_approval'),
    // Texts of the HSE module the safety tab shows for certificates and fitness judgments.
    ...Object.values(CERTIFICATE_KEYS),
    ...Object.values(FITNESS_KEYS),
    'HSE.NAV_PPE',
  ];
}

/** Existing dictionary keys the feature builds from a value (leave types and statuses, event types, contract data). */
function existingDerivedKeys(): string[] {
  return [
    ...['full_time', 'part_time', 'contractor', 'apprentice', 'seasonal'].map((type) => `hrmEmp.employmentType.${type}`),
    ...['monthly', 'annual'].map((frequency) => `hrmEmp.frequencyValue.${frequency}`),
    ...['In', 'Out', 'BreakStart', 'BreakEnd'].map((type) => `hrmTime.eventTypeValue.${type}`),
    ...[
      'AnnualVacation_Ferie_Ferien',
      'IT_PermessiROL',
      'IT_ExFestivita',
      'SickLeave_Malattia',
      'Accident_Infortunio_SUVA_INAIL',
      'MaternityPaternity_Congedo',
      'IT_Legge104_Permessi',
      'CH_MilitaryCivilService_EO_APG',
      'PaidSpecialLeave_MarriageBereavement',
      'UnpaidLeave',
    ].map((type) => `leaveMgmt.type.${type}`),
    ...['draft', 'pending_approval', 'approved', 'rejected', 'cancelled'].map((status) => `leaveMgmt.status.${status}`),
  ];
}

const ownKeys = (): string[] => [...new Set([...literalKeys(/HCM360/), ...literalKeys(/HCM_MD/), ...derivedKeys()])];
const existingKeys = (): string[] =>
  [...new Set([...literalKeys(/hrm[A-Za-z]+/), ...literalKeys(/leaveMgmt/), ...literalKeys(/HSE/), ...existingDerivedKeys()])].filter((key) => !ownKeys().includes(key));

describe('Employee 360 translations', () => {
  it('finds the keys of the feature and of the master data it reuses', () => {
    const keys = ownKeys();

    expect(keys).toContain('HCM360.TAB_PROFILE');
    expect(keys).toContain('HCM360.TB_ADJUST');
    expect(keys).toContain('HCM_MD.WORK_LOCATION_REMOTE');
    expect(keys).toContain('HCM_MD.PERMIT_EU_BLUE_CARD');
    expect(keys.filter((key) => key.startsWith('HCM360.')).length).toBeGreaterThan(100);
  });

  it.skipIf(!hasSeededDictionaries)('has every key of the feature in it, en, de and fr with a non-empty text', () => {
    const keys = ownKeys();

    for (const language of SEEDED_LANGUAGES) {
      const dictionary = seededDictionaries[language] ?? {};
      const missing = keys.filter((key) => (dictionary[key] ?? '').trim() === '');

      expect(missing, `${language} is missing: ${missing.join(', ')}`).toEqual([]);
    }
  });

  it.skipIf(!hasSeededDictionaries)('has every existing key it reuses in all four languages', () => {
    const keys = existingKeys();

    for (const language of SEEDED_LANGUAGES) {
      const dictionary = seededDictionaries[language] ?? {};
      const missing = keys.filter((key) => (dictionary[key] ?? '').trim() === '');

      expect(missing, `${language} is missing: ${missing.join(', ')}`).toEqual([]);
    }
  });

  it.skipIf(!hasSeededDictionaries)('uses the same placeholders in every language', () => {
    const placeholders = (text: string): string =>
      [...text.matchAll(/\{(\w+)\}/g)]
        .map((match) => match[1])
        .sort()
        .join(',');

    for (const key of ownKeys()) {
      const variants = new Set(SEEDED_LANGUAGES.map((language) => placeholders(seededDictionaries[language]?.[key] ?? '')));

      expect(variants.size, `${key} has different placeholders per language`).toBe(1);
    }
  });

  it.skipIf(!hasSeededDictionaries)('keeps the texts the code parameterises parameterised', () => {
    const en = seededDictionaries['en'] ?? {};

    expect(en['HCM360.DAYS_LEFT']).toContain('{days}');
    expect(en['HCM360.EXPIRED_DAYS_AGO']).toContain('{days}');
    expect(en['HCM360.PERIOD_UNTIL']).toContain('{date}');
    expect(en['HCM360.DURATION_HM']).toContain('{sign}');
    expect(en['HCM360.DURATION_HM']).toContain('{hours}');
    expect(en['HCM360.DURATION_HM']).toContain('{minutes}');
    expect(en['HCM360.TB_CONVERT_DONE']).toContain('{credited}');
    expect(en['HCM360.TB_CONVERT_DONE']).toContain('{capped}');
    expect(en['HCM_MD.APPROVAL_STEP']).toContain('{n}');
    expect(en['HCM_MD.VERSION_N']).toContain('{n}');
  });
});
