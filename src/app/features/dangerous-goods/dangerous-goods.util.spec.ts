import { HttpErrorResponse } from '@angular/common/http';
import { AdrEvaluation, AdrProfile, AdrSdsRevision } from '@core';
import { describe, expect, it } from 'vitest';
import {
  activeByLanguage,
  blankProfileForm,
  canPublish,
  classText,
  formatUfiInput,
  gaugeOf,
  isUfiValid,
  mostRestrictiveTunnel,
  normalizeUfi,
  numberText,
  problemOf,
  profileFormOf,
  profilePayloadOf,
  profileProblem,
  shortHash,
  splitList,
  tunnelColor,
  usedCategories,
  viewOf,
} from './dangerous-goods.util';

const evaluation = (overrides: Partial<AdrEvaluation> = {}): AdrEvaluation => ({
  language: 'it',
  points: {
    total_points: 640,
    threshold: 1000,
    requires_full_adr: false,
    is_1000_points_exempt: true,
    has_category_zero: false,
    category_breakdown: [],
    restrictive_tunnel_code: null,
    limited_quantity_gross_kg: 0,
    limited_quantity_limit_exceeded: false,
  },
  mixed_loading: { has_prohibited: false, has_conditional: false, violations: [] },
  driver: { checked: false, valid: null },
  vehicle: { checked: false, valid: null },
  lines: [],
  statements: [],
  requirements: [],
  warnings: [],
  blocked: false,
  has_dangerous_goods: true,
  ...overrides,
});

describe('gaugeOf (the 1,000 point rule)', () => {
  it('is green below 80% of the threshold', () => {
    expect(gaugeOf(500)).toMatchObject({
      status: 'normal',
      color: 'green',
      percent: 50,
      overThreshold: false,
    });
  });

  it('turns amber from 80% up to the threshold, which is still exempt', () => {
    expect(gaugeOf(800)).toMatchObject({ status: 'active', color: 'orange' });
    expect(gaugeOf(1000)).toMatchObject({ status: 'active', percent: 100, overThreshold: false });
  });

  it('turns red above the threshold and caps the bar at 100', () => {
    expect(gaugeOf(1001)).toMatchObject({
      status: 'exception',
      color: 'red',
      percent: 100,
      overThreshold: true,
    });
    expect(gaugeOf(5000).percent).toBe(100);
  });

  it('is red whenever the full ADR is required, for instance with a category 0 line', () => {
    expect(gaugeOf(0, 1000, true)).toMatchObject({
      status: 'exception',
      overThreshold: true,
      percent: 0,
    });
  });

  it('falls back to 1,000 for an invalid threshold and ignores negative points', () => {
    expect(gaugeOf(250, 0).percent).toBe(25);
    expect(gaugeOf(-10).percent).toBe(0);
  });
});

describe('category breakdown and tunnel codes', () => {
  it('keeps the used categories in order', () => {
    const rows = [
      { category: 3, multiplier: 1, net_quantity: 10, points: 10, lines: 1 },
      { category: 1, multiplier: 50, net_quantity: 0, points: 0, lines: 0 },
      { category: 2, multiplier: 3, net_quantity: 5, points: 15, lines: 2 },
    ];
    expect(usedCategories(rows).map((row) => row.category)).toEqual([2, 3]);
  });

  it('ranks the tunnel codes from the most restrictive (B) to none', () => {
    expect(mostRestrictiveTunnel(['E', 'D/E', 'C'])).toBe('C');
    expect(mostRestrictiveTunnel(['(E)', null, '-'])).toBe('E');
    expect(mostRestrictiveTunnel([null, 'X'])).toBeNull();
  });

  it('colours the restricted codes red, D orange and E green', () => {
    expect(tunnelColor('B/D')).toBe('red');
    expect(tunnelColor('D')).toBe('orange');
    expect(tunnelColor('E')).toBe('green');
    expect(tunnelColor(null)).toBe('default');
  });

  it('prints numbers with at most three decimals', () => {
    expect(numberText(640)).toBe('640');
    expect(numberText(12.3456)).toBe('12.346');
  });
});

describe('viewOf', () => {
  it('is neutral without an evaluation', () => {
    expect(viewOf(null)).toMatchObject({ blocked: false, errors: 0, warnings: 0 });
  });

  it('counts errors and warnings and flags a failed driver or vehicle check', () => {
    const view = viewOf(
      evaluation({
        blocked: true,
        driver: { checked: true, valid: false },
        vehicle: { checked: true, valid: true },
        warnings: [
          { code: 'MIXED_LOADING_SEGREGATION', severity: 'error', text: 'x', context: {} },
          { code: 'ADR_KIT_MISSING', severity: 'warning', text: 'y', context: {} },
        ],
      }),
    );
    expect(view).toMatchObject({
      blocked: true,
      errors: 1,
      warnings: 1,
      driverProblem: true,
      vehicleProblem: false,
    });
  });
});

describe('UFI mask and validation', () => {
  it('groups the characters by four, upper cases them and drops the noise', () => {
    expect(formatUfiInput('ab12 cd34-ef56_gh78 zz')).toBe('AB12-CD34-EF56-GH78');
    expect(formatUfiInput('abc')).toBe('ABC');
  });

  it('accepts the 16 characters in any grouping and returns the canonical form', () => {
    expect(normalizeUfi('ab12cd34ef56gh78')).toBe('AB12-CD34-EF56-GH78');
    expect(normalizeUfi('AB12-CD34-EF56-GH78')).toBe('AB12-CD34-EF56-GH78');
  });

  it('rejects a short, long or non alphanumeric code, and accepts an empty one', () => {
    expect(normalizeUfi('AB12-CD34')).toBeNull();
    expect(normalizeUfi('AB12-CD34-EF56-GH78-1')).toBeNull();
    expect(normalizeUfi('AB12-CD34-EF56-GH7!')).toBeNull();
    expect(isUfiValid('')).toBe(true);
    expect(isUfiValid(null)).toBe(true);
    expect(isUfiValid('AB12-CD34')).toBe(false);
    expect(isUfiValid('AB12-CD34-EF56-GH78')).toBe(true);
  });
});

describe('product profile form', () => {
  const profile: AdrProfile = {
    id: 'p1',
    product_id: 'prod1',
    is_dangerous_good: true,
    adr_un_catalog_id: 'un1',
    catalog_entry: null,
    custom_technical_name_it: 'Miscela',
    custom_technical_name_de: null,
    custom_technical_name_fr: null,
    custom_technical_name_en: null,
    net_explosive_mass_kg: null,
    density_kg_l: 0.8,
    content_per_unit: 5,
    content_unit: 'l',
    is_limited_quantity: true,
    is_excepted_quantity: false,
    ghs_pictograms: ['GHS02'],
    signal_word: 'danger',
    hazard_statements: ['H225'],
    precautionary_statements: ['P210'],
    ufi_code: 'AB12-CD34-EF56-GH78',
    swiss_rpc_szid: 'SZID-1',
    cas_numbers: ['67-64-1', '64-17-5'],
    ec_numbers: [],
    storage_class_trgs510: '3',
    suva_vkf_notes: null,
  };

  it('starts blank and not dangerous', () => {
    expect(profileFormOf(null)).toEqual(blankProfileForm());
    expect(blankProfileForm().is_dangerous_good).toBe(false);
  });

  it('round-trips a profile through the form and the save payload', () => {
    const payload = profilePayloadOf(profileFormOf(profile));
    expect(payload).toMatchObject({
      is_dangerous_good: true,
      adr_un_catalog_id: 'un1',
      custom_technical_name_it: 'Miscela',
      custom_technical_name_de: null,
      content_unit: 'l',
      ghs_pictograms: ['GHS02'],
      signal_word: 'danger',
      ufi_code: 'AB12-CD34-EF56-GH78',
      cas_numbers: ['67-64-1', '64-17-5'],
      ec_numbers: [],
      suva_vkf_notes: null,
    });
  });

  it('drops the UN entry and the quantity flags of a product that is not dangerous', () => {
    const form = { ...profileFormOf(profile), is_dangerous_good: false };
    expect(profilePayloadOf(form)).toMatchObject({
      adr_un_catalog_id: null,
      is_limited_quantity: false,
      is_excepted_quantity: false,
    });
  });

  it('sends the UFI in canonical form and a blank one as null', () => {
    expect(profilePayloadOf({ ...blankProfileForm(), ufi_code: 'ab12cd34ef56gh78' }).ufi_code).toBe(
      'AB12-CD34-EF56-GH78',
    );
    expect(profilePayloadOf(blankProfileForm()).ufi_code).toBeNull();
  });

  it('splits the CAS and EC lists on commas, semicolons and spaces', () => {
    expect(splitList('67-64-1, 64-17-5;71-43-2  ')).toEqual(['67-64-1', '64-17-5', '71-43-2']);
    expect(splitList('')).toEqual([]);
  });

  it('reports the first problem that blocks the save', () => {
    expect(profileProblem({ ...blankProfileForm(), ufi_code: 'bad' }, null)).toBe('ufi_invalid');
    expect(profileProblem({ ...blankProfileForm(), is_dangerous_good: true }, null)).toBe(
      'un_entry_required',
    );
    const form = { ...profileFormOf(profile), is_limited_quantity: true };
    const noLq = { lq_max_quantity: null } as never;
    expect(profileProblem(form, noLq)).toBe('lq_not_allowed');
    expect(profileProblem(form, { lq_max_quantity: 5 } as never)).toBeNull();
    expect(profileProblem(blankProfileForm(), null)).toBeNull();
  });
});

describe('safety data sheet revisions', () => {
  const revision = (
    id: string,
    status: AdrSdsRevision['status'],
    language: AdrSdsRevision['language'],
  ): AdrSdsRevision => ({
    id,
    product_id: 'prod1',
    version_number: '1',
    revision_date: '2026-01-01',
    effective_date: null,
    language,
    file_name: 'sheet.pdf',
    file_hash_sha256: 'a'.repeat(64),
    reach_compliant: true,
    opchim_compliant: false,
    is_extended_sds: false,
    change_summary: null,
    status,
    published_by_user_id: null,
    published_at: null,
  });

  it('publishes drafts only', () => {
    expect(canPublish(revision('1', 'draft', 'it'))).toBe(true);
    expect(canPublish(revision('2', 'active', 'it'))).toBe(false);
    expect(canPublish(revision('3', 'superseded', 'it'))).toBe(false);
  });

  it('keeps the active revision of each language', () => {
    const active = activeByLanguage([
      revision('1', 'active', 'it'),
      revision('2', 'draft', 'de'),
      revision('3', 'active', 'fr'),
    ]);
    expect(Object.keys(active).sort()).toEqual(['fr', 'it']);
    expect(active['it']?.id).toBe('1');
  });

  it('shortens a fingerprint for the table', () => {
    expect(shortHash('a'.repeat(64))).toBe(`${'a'.repeat(12)}…`);
    expect(shortHash('abc')).toBe('abc');
  });
});

describe('catalogue and problems', () => {
  it('writes the class with its subsidiary labels', () => {
    expect(classText({ hazard_class: '8', labels: ['8', '6.1'] })).toBe('8 (6.1)');
    expect(classText({ hazard_class: '3', labels: ['3'] })).toBe('3');
  });

  it('reads the code, the localised detail and the offending fields of an RFC 7807 refusal', () => {
    const error = new HttpErrorResponse({
      status: 422,
      error: {
        code: 'SDS_VERSION_EXISTS',
        detail: 'Version already exists',
        errors: { version_number: ['taken'] },
      },
    });
    expect(problemOf(error)).toMatchObject({
      code: 'SDS_VERSION_EXISTS',
      detail: 'Version already exists',
      fields: ['version_number'],
    });
  });

  it('falls back to the first field error and to an empty problem', () => {
    const error = new HttpErrorResponse({
      status: 422,
      error: { errors: { language: ['required'] } },
    });
    expect(problemOf(error).detail).toBe('required');
    expect(problemOf(new Error('x'))).toMatchObject({ code: null, detail: null, fields: [] });
  });
});
