import { HttpErrorResponse } from '@angular/common/http';
import { GrDashboardAsset, GrPillarState } from '@core';
import { describe, expect, it } from 'vitest';
import {
  attempt,
  attendancePercent,
  blankToNull,
  budgetPercent,
  capOf,
  complianceColor,
  cupRequired,
  currentPeriod,
  enumKey,
  errorKey,
  errorText,
  failureOf,
  GR_OK,
  isOpenAnomaly,
  lightColor,
  lightCounts,
  numberOrNull,
  pillarLight,
  pillarReasonKey,
  progressStatus,
  quotaColor,
  remainingHours,
  timesheetColor,
  toNumber,
  todayIso,
} from './grants.util';

const green: GrPillarState = { light: 'green', reason: 'x' };
const red: GrPillarState = { light: 'red', reason: 'y' };
const amber: GrPillarState = { light: 'amber', reason: 'z' };

function asset(pillars: GrDashboardAsset['pillars']): GrDashboardAsset {
  return {
    dossier_id: 'd1',
    project_id: 'p1',
    project_code: 'T50',
    project_title: 'Line',
    fixed_asset_id: null,
    investment_amount: 1,
    tax_credit_amount: 1,
    status: 'draft',
    pillars,
    overall: 'red',
  };
}

describe('grants util', () => {
  it('turns a refusal of the API into an outcome with the code, the text and the placeholders', () => {
    const error = new HttpErrorResponse({
      status: 422,
      error: {
        code: 'double_dipping_exceeded',
        detail: 'Too many',
        context: { remaining: 4, skip: null },
      },
    });

    expect(failureOf(error)).toEqual({
      ok: false,
      code: 'double_dipping_exceeded',
      message: 'Too many',
      context: { remaining: 4 },
    });
  });

  it('falls back to the first field error when the problem has no text', () => {
    const error = new HttpErrorResponse({
      status: 422,
      error: { errors: { xml: ['XML is required'] } },
    });

    expect(failureOf(error).message).toBe('XML is required');
    expect(failureOf(new Error('boom'))).toEqual({
      ok: false,
      code: null,
      message: null,
      context: {},
    });
  });

  it('runs a write and returns the outcome instead of throwing', async () => {
    expect(await attempt(() => Promise.resolve())).toBe(GR_OK);

    const failed = await attempt(() =>
      Promise.reject(new HttpErrorResponse({ status: 422, error: { code: 'f24_locked' } })),
    );
    expect(failed.ok).toBe(false);
    expect(failed.code).toBe('f24_locked');
  });

  it('prefers the dictionary text of the code, then the API text, then the generic text', () => {
    const translate = (key: string): string => (key === 'GRANTS.ERR.f24_locked' ? 'Locked' : key);

    expect(errorKey('f24_locked')).toBe('GRANTS.ERR.f24_locked');
    expect(errorKey(null)).toBe('GRANTS.FEEDBACK.unknown');
    expect(
      errorText({ ok: false, code: 'f24_locked', message: 'api', context: {} }, translate),
    ).toBe('Locked');
    expect(errorText({ ok: false, code: 'other', message: 'api', context: {} }, translate)).toBe(
      'api',
    );
    expect(errorText({ ok: false, code: null, message: null, context: {} }, translate)).toBe(
      'GRANTS.FEEDBACK.unknown',
    );
  });

  it('parses numbers and blanks', () => {
    expect(toNumber('12.5')).toBe(12.5);
    expect(toNumber(undefined)).toBe(0);
    expect(numberOrNull('')).toBeNull();
    expect(numberOrNull('3')).toBe(3);
    expect(numberOrNull('abc')).toBeNull();
    expect(blankToNull('  ')).toBeNull();
    expect(blankToNull(' CUP ')).toBe('CUP');
    expect(todayIso(new Date('2026-03-05T10:00:00Z'))).toBe('2026-03-05');
    expect(currentPeriod(new Date(2026, 2, 5))).toEqual({ year: 2026, month: 3 });
  });

  it('builds the dictionary keys of the enumerations and the pillar reasons', () => {
    expect(enumKey('PROJECT_TYPE', 'Innosuisse_CH')).toBe('GRANTS.V.PROJECT_TYPE.Innosuisse_CH');
    expect(pillarReasonKey('no_orders')).toBe('GRANTS.PILLAR.REASON.no_orders');
  });

  it('maps the traffic lights, the compliance, quota and timesheet states to tag colours', () => {
    expect(lightColor('green')).toBe('success');
    expect(lightColor('amber')).toBe('warning');
    expect(lightColor('red')).toBe('error');
    expect(complianceColor('compliant')).toBe('success');
    expect(complianceColor('regularized')).toBe('processing');
    expect(complianceColor('missing_both')).toBe('error');
    expect(quotaColor('locked')).toBe('error');
    expect(quotaColor('available')).toBe('success');
    expect(quotaColor('partially_used')).toBe('processing');
    expect(quotaColor('exhausted')).toBe('default');
    expect(timesheetColor('draft')).toBe('default');
    expect(timesheetColor('submitted')).toBe('processing');
    expect(timesheetColor('certified')).toBe('success');
  });

  it('flags only the missing-CUP / missing-clause statuses as blocking anomalies', () => {
    expect(isOpenAnomaly('missing_cup')).toBe(true);
    expect(isOpenAnomaly('missing_clause')).toBe(true);
    expect(isOpenAnomaly('missing_both')).toBe(true);
    expect(isOpenAnomaly('compliant')).toBe(false);
    expect(isOpenAnomaly('regularized')).toBe(false);
  });

  it('counts the pillars per light and reads the light of one pillar', () => {
    const row = asset({
      order: green,
      invoices: red,
      delivery: amber,
      appraisal: red,
      f24_oic16: green,
    });

    expect(lightCounts([row, row])).toEqual({ green: 4, amber: 2, red: 4 });
    expect(pillarLight(row, 'invoices')).toBe('red');
    expect(lightCounts([])).toEqual({ green: 0, amber: 0, red: 0 });
  });

  it('computes the attendance usage that drives the anti double funding bar', () => {
    expect(attendancePercent(80, 160)).toBe(50);
    expect(attendancePercent(170, 160)).toBe(106.25);
    expect(attendancePercent(10, 0)).toBe(0);
    expect(progressStatus(50)).toBe('active');
    expect(progressStatus(100)).toBe('success');
    expect(progressStatus(106.25)).toBe('exception');
    expect(remainingHours(120.5, 160)).toBe(39.5);
    expect(remainingHours(170, 160)).toBe(-10);
  });

  it('reads the CUP rule, the role cap and the budget share from the catalogs', () => {
    const types = [
      {
        code: 'Transition50_IT',
        requires_cup: true,
        swiss: false,
        f24_tax_code: '7072',
        installments: 5,
      },
      {
        code: 'Innosuisse_CH',
        requires_cup: false,
        swiss: true,
        f24_tax_code: null,
        installments: 3,
      },
    ] as const;

    expect(cupRequired(types, 'Transition50_IT')).toBe(true);
    expect(cupRequired(types, 'Innosuisse_CH')).toBe(false);
    expect(cupRequired(types, '')).toBe(false);
    expect(capOf([{ code: 'researcher', value: 110 }], 'researcher')).toBe(110);
    expect(capOf([{ code: 'researcher', value: 110 }], 'other')).toBeNull();
    expect(budgetPercent(25, 100)).toBe(25);
    expect(budgetPercent(250, 100)).toBe(100);
    expect(budgetPercent(5, 0)).toBe(0);
  });
});
