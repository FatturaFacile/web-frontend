import { describe, expect, it } from 'vitest';
import {
  adjustedPrice,
  barWidth,
  branchIssues,
  cantonLanguages,
  cleanBranchPayload,
  isBurReeNumber,
  isQrIban,
  isZefixUid,
  periodOptions,
  sortedTiers,
  splitCodes,
} from './multi-branch.util';

const ch = (over: Record<string, unknown> = {}): Record<string, unknown> => ({
  branch_type: 'RegisteredBranch_SuccursaleZEFIX_UnitaLocaleREA',
  canton_code: 'TI',
  default_language: 'it',
  bur_ree_establishment_id: '12345678',
  zefix_branch_uid: 'CHE-123.456.789',
  qr_iban: '',
  ...over,
});

const it_ = (over: Record<string, unknown> = {}): Record<string, unknown> => ({
  branch_type: 'RegisteredBranch_SuccursaleZEFIX_UnitaLocaleREA',
  rea_office_province: 'MI',
  rea_local_unit_number: '123456',
  ...over,
});

describe('Swiss identifiers', () => {
  it('validates BUR / REE numbers and ZEFIX UIDs', () => {
    expect(isBurReeNumber('12345678')).toBe(true);
    expect(isBurReeNumber('CH-12345678')).toBe(true);
    expect(isBurReeNumber('1234')).toBe(false);
    expect(isZefixUid('CHE-123.456.789')).toBe(true);
    expect(isZefixUid('CHE-123.456.789 MWST')).toBe(true);
    expect(isZefixUid('123.456.789')).toBe(false);
  });

  it('accepts a QR-IBAN and refuses an ordinary IBAN or a wrong check digit', () => {
    expect(isQrIban('CH44 3199 9123 0008 8901 2')).toBe(true);
    expect(isQrIban('CH93 0076 2011 6238 5295 7')).toBe(false);
    expect(isQrIban('CH45 3199 9123 0008 8901 2')).toBe(false);
  });

  it('knows the languages of a canton', () => {
    expect(cantonLanguages('ti')).toEqual(['it']);
    expect(cantonLanguages('BE')).toEqual(['de', 'fr']);
    expect(cantonLanguages('XX')).toEqual([]);
  });
});

describe('branchIssues', () => {
  it('accepts a complete Swiss registered branch', () => {
    expect(branchIssues(ch(), 'CH')).toEqual([]);
  });

  it('flags the Swiss registry errors', () => {
    const issues = branchIssues(
      ch({
        canton_code: 'ZH',
        default_language: 'it',
        bur_ree_establishment_id: '',
        zefix_branch_uid: 'x',
        qr_iban: 'CH93 0076 2011 6238 5295 7',
      }),
      'CH',
    );

    expect(issues).toEqual(
      expect.arrayContaining([
        { field: 'default_language', code: 'language_not_cantonal' },
        { field: 'bur_ree_establishment_id', code: 'bur_ree_required' },
        { field: 'zefix_branch_uid', code: 'zefix_uid_invalid' },
        { field: 'qr_iban', code: 'qr_iban_invalid' },
      ]),
    );
  });

  it('requires the REA data of an Italian registered unit only', () => {
    expect(branchIssues(it_(), 'IT')).toEqual([]);
    expect(
      branchIssues(it_({ rea_office_province: '', rea_local_unit_number: '' }), 'IT').map(
        (issue) => issue.code,
      ),
    ).toEqual(['rea_province_required', 'rea_unit_required']);
    expect(
      branchIssues(
        it_({ branch_type: 'RetailStore', rea_office_province: '', rea_local_unit_number: '' }),
        'IT',
      ),
    ).toEqual([]);
    expect(
      branchIssues(it_({ rea_office_province: 'ZZ', rea_local_unit_number: 'ab' }), 'IT').map(
        (issue) => issue.code,
      ),
    ).toEqual(['rea_province_invalid', 'rea_unit_invalid']);
  });
});

describe('cleanBranchPayload', () => {
  it('drops the registry fields of the other jurisdiction and nulls the empty strings', () => {
    const payload = cleanBranchPayload(
      {
        name: 'Lugano',
        canton_code: 'TI',
        rea_office_province: 'MI',
        address_city: ' ',
        default_language: 'it',
      },
      'CH',
    );

    expect(payload).toEqual({
      name: 'Lugano',
      canton_code: 'TI',
      address_city: null,
      default_language: 'it',
    });
    expect(cleanBranchPayload({ canton_code: 'TI', rea_office_province: 'MI' }, 'IT')).toEqual({
      rea_office_province: 'MI',
    });
  });
});

describe('price list helpers', () => {
  it('splits zone lists and sorts the weight tiers with the open one last', () => {
    expect(splitCodes('ch, li;  de')).toEqual(['ch', 'li', 'de']);
    expect(
      sortedTiers([
        { up_to_kg: null, amount: 30 },
        { up_to_kg: 10, amount: 8 },
        { up_to_kg: 5, amount: 5 },
      ]).map((tier) => tier.up_to_kg),
    ).toEqual([5, 10, null]);
  });

  it('applies the signed markup like the API', () => {
    expect(adjustedPrice(100, 5)).toBe(105);
    expect(adjustedPrice(100, -3.5)).toBe(96.5);
  });
});

describe('dashboard helpers', () => {
  it('offers the periods of the settlement type', () => {
    expect(periodOptions('monthly')).toHaveLength(12);
    expect(periodOptions('quarterly')).toEqual([1, 2, 3, 4]);
  });

  it('scales the bars against the largest absolute value', () => {
    expect(barWidth(50, [100, -50])).toBe(50);
    expect(barWidth(-100, [100, -50])).toBe(100);
    expect(barWidth(10, [0])).toBe(0);
  });
});
