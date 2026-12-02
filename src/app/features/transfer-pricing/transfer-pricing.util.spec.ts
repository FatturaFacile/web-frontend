import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';
import { TpCorridor } from '@core';
import {
  agreementStatusColor,
  canApproveRuns,
  canExportDossier,
  classificationColor,
  corridorGeometry,
  corridorStatusColor,
  customKeySum,
  formatIndicator,
  isCustomKeyComplete,
  isOutOfRange,
  periodBounds,
  runStatusColor,
  sumAmounts,
  tpErrorKey,
  tpFailureOf,
} from './transfer-pricing.util';

const corridor: TpCorridor = {
  id: 'c1',
  study_reference: 'Study 2028',
  sample_size: 12,
  min_value: '0.00',
  q1_value: '4.00',
  median_value: '5.00',
  q3_value: '6.00',
  max_value: '10.00',
};

describe('transfer pricing util', () => {
  it('builds the error key and the outcome of a failed call', async () => {
    expect(tpErrorKey('custom_key_not_100')).toBe('tp.error.custom_key_not_100');
    expect(tpErrorKey(undefined)).toBe('tp.error.generic');

    const outcome = await tpFailureOf(
      new HttpErrorResponse({
        status: 422,
        error: { code: 'party_link_missing', context: { contract: 'IC-1' } },
      }),
    );
    expect(outcome.ok).toBe(false);
    expect(outcome.errorKey).toBe('tp.error.party_link_missing');
    expect(outcome.context).toEqual({ contract: 'IC-1' });
  });

  it('reads the problem of a failed download (a Blob that holds the JSON)', async () => {
    const blob = new Blob([JSON.stringify({ code: 'forbidden' })], { type: 'application/json' });
    const outcome = await tpFailureOf(new HttpErrorResponse({ status: 403, error: blob }));
    expect(outcome.errorKey).toBe('tp.error.forbidden');
  });

  it('lets owners, admins and granted members approve runs', () => {
    expect(canApproveRuns(['owner'], [])).toBe(true);
    expect(canApproveRuns(['admin'], [])).toBe(true);
    expect(canApproveRuns(['accountant'], [])).toBe(false);
    expect(canApproveRuns(['accountant'], ['tp_runs.approve'])).toBe(true);
    expect(canApproveRuns(['accountant'], ['transfer_pricing.*'])).toBe(true);
    expect(canApproveRuns(['accountant'], ['tp_runs.execute'])).toBe(false);
  });

  it('lets writers and exporters export the dossier', () => {
    expect(canExportDossier(true, [])).toBe(true);
    expect(canExportDossier(false, ['tp_country_file.export'])).toBe(true);
    expect(canExportDossier(false, ['tp_runs.execute'])).toBe(false);
  });

  it('computes the bounds of a period', () => {
    expect(periodBounds('MONTHLY', new Date(2028, 1, 10))).toEqual({
      start: '2028-02-01',
      end: '2028-02-29',
    });
    expect(periodBounds('QUARTERLY', new Date(2028, 4, 10))).toEqual({
      start: '2028-04-01',
      end: '2028-06-30',
    });
    expect(periodBounds('ANNUAL', new Date(2028, 4, 10))).toEqual({
      start: '2028-01-01',
      end: '2028-12-31',
    });
    expect(periodBounds('YEAR_END', new Date(2028, 11, 31))).toEqual({
      start: '2028-01-01',
      end: '2028-12-31',
    });
  });

  it('sums decimal strings without float noise', () => {
    expect(sumAmounts(['0.10', '0.20', 0.3, null])).toBe('0.60');
  });

  it('checks that a custom key adds up to 100%', () => {
    const sum = customKeySum([{ value: 40, certified_by: null, certified_at: null }, 35.5, '24.5']);
    expect(sum).toBe(100);
    expect(isCustomKeyComplete(sum)).toBe(true);
    expect(isCustomKeyComplete(customKeySum([60, 39.9]))).toBe(false);
    expect(isCustomKeyComplete(customKeySum([]))).toBe(false);
  });

  it('formats the indicators: percentages and the Berry ratio', () => {
    expect(formatIndicator('NET_COST_PLUS', 5)).toBe('5.00 %');
    expect(formatIndicator('BERRY_RATIO', '1.1')).toBe('1.10');
    expect(formatIndicator('ROS', null)).toBe('—');
  });

  it('places the markers inside the corridor bar and flags a value outside the study', () => {
    const inside = corridorGeometry(corridor, [5, null]);
    expect(inside.boxLeft).toBe(40);
    expect(inside.boxWidth).toBe(20);
    expect(inside.medianLeft).toBe(50);
    expect(inside.markers).toEqual([50, null]);
    expect(inside.outOfScale).toBe(false);

    const outside = corridorGeometry(corridor, [-5, 12]);
    expect(outside.outOfScale).toBe(true);
    expect(outside.markers[0]).toBe(0);
    expect(outside.markers[1]).toBe(100);
    expect(outside.boxLeft).toBeGreaterThan(0);
  });

  it('classifies the statuses and picks the colours', () => {
    expect(isOutOfRange('OUT_OF_RANGE_BELOW_Q1')).toBe(true);
    expect(isOutOfRange('OUT_OF_RANGE_ABOVE_Q3')).toBe(true);
    expect(isOutOfRange('WARNING_NEAR_BOUNDARY')).toBe(false);
    expect(corridorStatusColor('WITHIN_IQR')).toBe('green');
    expect(corridorStatusColor('WARNING_NEAR_BOUNDARY')).toBe('gold');
    expect(corridorStatusColor('OUT_OF_RANGE_ABOVE_Q3')).toBe('red');
    expect(corridorStatusColor('NO_DATA')).toBe('default');
    expect(runStatusColor('INVOICED')).toBe('green');
    expect(runStatusColor('REVERSED')).toBe('red');
    expect(agreementStatusColor('SUSPENDED')).toBe('orange');
    expect(classificationColor('SHAREHOLDER_COST_EXCLUDED')).toBe('red');
    expect(classificationColor('PASS_THROUGH_NO_MARKUP')).toBe('gold');
    expect(classificationColor('ELIGIBLE_DIRECT')).toBe('green');
  });
});
