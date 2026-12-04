import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';
import {
  activeFilters,
  adjustmentValid,
  amountsLabel,
  billingStatusColor,
  blockedStatusOf,
  firstOfPreviousMonth,
  freePeriodState,
  isComplianceBlock,
  isoDate,
  lastOfPreviousMonth,
  movementItems,
  parseAllergens,
  parseCodes,
  pickupStatusColor,
  problemOf,
  quantityLabel,
  round2,
  unitStatusColor,
} from './rti.util';

describe('problemOf', () => {
  it('reads the code, the detail and the structured context of a problem+json body', () => {
    const error = new HttpErrorResponse({
      status: 422,
      error: {
        code: 'BLOCKED_INSPECTION_EXPIRED',
        detail: 'Dispatch blocked',
        context: {
          serial_number: 'IBC-1',
          status: 'inspection_expired',
          reason: 'inspection_overdue',
        },
      },
    });

    const problem = problemOf(error);

    expect(problem.code).toBe('BLOCKED_INSPECTION_EXPIRED');
    expect(problem.detail).toBe('Dispatch blocked');
    expect(problem.context['serial_number']).toBe('IBC-1');
    expect(isComplianceBlock(problem)).toBe(true);
    expect(blockedStatusOf(problem)).toBe('inspection_expired');
  });

  it('falls back to the first validation error and tolerates a non HTTP error', () => {
    const validation = new HttpErrorResponse({
      status: 422,
      error: { errors: { count: ['Too many'] } },
    });

    expect(problemOf(validation)).toMatchObject({
      detail: 'Too many',
      fields: ['count'],
      context: {},
    });
    expect(problemOf(new Error('boom'))).toEqual({
      code: null,
      detail: null,
      fields: [],
      context: {},
    });
    expect(isComplianceBlock(null)).toBe(false);
    expect(blockedStatusOf(null)).toBeNull();
  });

  it('does not treat a business error as a compliance block', () => {
    expect(
      isComplianceBlock({ code: 'UNIT_ALREADY_OUT', detail: null, fields: [], context: {} }),
    ).toBe(false);
  });
});

describe('dates', () => {
  it('writes a local date as YYYY-MM-DD', () => {
    expect(isoDate(new Date(2026, 0, 5))).toBe('2026-01-05');
  });

  it('gives the first and the last day of the previous month, across the year end', () => {
    expect(isoDate(firstOfPreviousMonth(new Date(2026, 0, 15)))).toBe('2025-12-01');
    expect(isoDate(lastOfPreviousMonth(new Date(2026, 0, 15)))).toBe('2025-12-31');
    expect(isoDate(lastOfPreviousMonth(new Date(2026, 2, 1)))).toBe('2026-02-28');
  });
});

describe('activeFilters', () => {
  it('drops empty, null and undefined values but keeps false and zero', () => {
    expect(activeFilters({ a: 'x', b: '', c: null, d: undefined, e: false, f: 0 })).toEqual({
      a: 'x',
      e: false,
      f: 0,
    });
  });
});

describe('status colours', () => {
  it('flags the blocked unit states as errors and the usable ones as success', () => {
    expect(unitStatusColor('available_clean')).toBe('success');
    expect(unitStatusColor('inspection_expired')).toBe('error');
    expect(unitStatusColor('quarantined_incompatible')).toBe('error');
    expect(unitStatusColor('returned_pending_sanitation')).toBe('warning');
    expect(unitStatusColor('at_customer')).toBe('processing');
    expect(unitStatusColor('scrapped')).toBe('default');
  });

  it('colours billings and pickups by their state', () => {
    expect(billingStatusColor('draft')).toBe('default');
    expect(billingStatusColor('invoiced')).toBe('success');
    expect(billingStatusColor('cancelled')).toBe('error');
    expect(pickupStatusColor('pending')).toBe('warning');
    expect(pickupStatusColor('completed')).toBe('success');
  });
});

describe('codes and allergens', () => {
  it('splits scanned codes by line, comma and semicolon and removes duplicates', () => {
    expect(parseCodes('IBC-1\nIBC-2, IBC-1;IBC-3\n\n')).toEqual(['IBC-1', 'IBC-2', 'IBC-3']);
    expect(parseCodes('   ')).toEqual([]);
  });

  it('upper cases the allergens and removes duplicates', () => {
    expect(parseAllergens('milk, Soy ,MILK;')).toEqual(['MILK', 'SOY']);
  });
});

describe('movementItems', () => {
  it('builds one item per serialized code and per pool line with a positive quantity', () => {
    expect(
      movementItems(
        ['IBC-1'],
        [
          { container_type_id: 'klt', quantity: 40 },
          { container_type_id: null, quantity: 5 },
          { container_type_id: 'gitter', quantity: 0 },
        ],
      ),
    ).toEqual([{ unit: 'IBC-1' }, { container_type_id: 'klt', quantity: 40 }]);
  });
});

describe('adjustmentValid', () => {
  const base = {
    counterparty_type: 'customer' as const,
    counterparty_id: 'c1',
    container_type_id: 't1',
    delta: -3,
    notes: 'recount',
  };

  it('needs a counterparty, a type, a non zero delta and a reason', () => {
    expect(adjustmentValid(base)).toBe(true);
    expect(adjustmentValid({ ...base, delta: 0 })).toBe(false);
    expect(adjustmentValid({ ...base, notes: '  ' })).toBe(false);
    expect(adjustmentValid({ ...base, container_type_id: undefined })).toBe(false);
  });
});

describe('freePeriodState', () => {
  it('is within, ending (7 days or less) or overdue', () => {
    expect(freePeriodState({ days_remaining: 20, is_overdue: false })).toBe('within');
    expect(freePeriodState({ days_remaining: 7, is_overdue: false })).toBe('ending');
    expect(freePeriodState({ days_remaining: 0, is_overdue: false })).toBe('ending');
    expect(freePeriodState({ days_remaining: -1, is_overdue: true })).toBe('overdue');
    expect(freePeriodState({ days_remaining: 3, is_overdue: true })).toBe('overdue');
  });
});

describe('number formatting', () => {
  it('rounds money to two decimals', () => {
    expect(round2(1.005)).toBe(1.01);
    expect(round2(2.5)).toBe(2.5);
  });

  it('joins the amounts per currency', () => {
    expect(amountsLabel({ EUR: 120, CHF: 30.5 })).toBe('120.00 EUR · 30.50 CHF');
    expect(amountsLabel(undefined)).toBe('');
  });

  it('shows a quantity without trailing zeros', () => {
    expect(quantityLabel(40)).toBe('40');
    expect(quantityLabel(2.5)).toBe('2.5');
    expect(quantityLabel(1.1234)).toBe('1.123');
  });
});
