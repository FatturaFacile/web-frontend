import { describe, expect, it } from 'vitest';
import {
  computeTolerance,
  GrToleranceInput,
  isToleranceBlocked,
  toleranceSeverity,
} from './goods-receiving-tolerance';

const base: GrToleranceInput = {
  orderedQuantity: 100,
  previouslyReceivedQuantity: 0,
  receivedQuantity: 100,
  rejectedQuantity: 0,
  isFinalDelivery: false,
  overPct: 5,
  underPct: 10,
  mode: 'block_require_buyer_approval',
};

describe('computeTolerance', () => {
  it('is within tolerance when the delivery matches the order', () => {
    const result = computeTolerance(base);
    expect(result).toEqual({ status: 'within_tolerance', cumulativeQuantity: 100, variancePct: 0, allowedPct: null });
  });

  it('accepts an over-delivery exactly on the limit', () => {
    expect(computeTolerance({ ...base, receivedQuantity: 105 }).status).toBe('within_tolerance');
  });

  it('counts the previous receipts and the rejected quantity in the cumulative quantity', () => {
    const result = computeTolerance({ ...base, previouslyReceivedQuantity: 60, receivedQuantity: 50, rejectedQuantity: 10 });
    expect(result.cumulativeQuantity).toBe(100);
    expect(result.variancePct).toBe(0);
  });

  it('blocks an over-delivery beyond the limit in block mode', () => {
    const result = computeTolerance({ ...base, receivedQuantity: 110 });
    expect(result.status).toBe('over_tolerance_blocked');
    expect(result.variancePct).toBe(10);
    expect(result.allowedPct).toBe(5);
  });

  it('only warns about an over-delivery in warn mode', () => {
    expect(computeTolerance({ ...base, receivedQuantity: 110, mode: 'warn' }).status).toBe('over_tolerance_warning');
  });

  it('ignores an under-delivery unless it is the final delivery', () => {
    expect(computeTolerance({ ...base, receivedQuantity: 50 }).status).toBe('within_tolerance');
  });

  it('blocks a final delivery that falls short beyond the limit', () => {
    const result = computeTolerance({ ...base, receivedQuantity: 80, isFinalDelivery: true });
    expect(result.status).toBe('under_tolerance_blocked');
    expect(result.variancePct).toBe(-20);
    expect(result.allowedPct).toBe(10);
  });

  it('accepts a final delivery that is short exactly on the limit', () => {
    expect(computeTolerance({ ...base, receivedQuantity: 90, isFinalDelivery: true }).status).toBe('within_tolerance');
  });

  it('warns about a short final delivery in warn mode', () => {
    expect(computeTolerance({ ...base, receivedQuantity: 80, isFinalDelivery: true, mode: 'warn' }).status).toBe('under_tolerance_warning');
  });

  it('is not pushed over the limit by floating point rounding', () => {
    const result = computeTolerance({ ...base, orderedQuantity: 3, receivedQuantity: 3.3, overPct: 10 });
    expect(result.status).toBe('within_tolerance');
  });

  it('turns a blocked line into an approved override once a buyer approved it', () => {
    expect(computeTolerance({ ...base, receivedQuantity: 120, approvedOverride: true }).status).toBe('approved_override');
  });

  it('keeps a line within tolerance even when approved', () => {
    expect(computeTolerance({ ...base, approvedOverride: true }).status).toBe('within_tolerance');
  });

  it('treats a line that was not ordered as a full over-delivery', () => {
    const result = computeTolerance({ ...base, orderedQuantity: 0, receivedQuantity: 5 });
    expect(result.variancePct).toBe(100);
    expect(result.status).toBe('over_tolerance_blocked');
  });
});

describe('toleranceSeverity', () => {
  it('maps the statuses to the badge colours', () => {
    expect(toleranceSeverity('within_tolerance')).toBe('green');
    expect(toleranceSeverity('over_tolerance_warning')).toBe('amber');
    expect(toleranceSeverity('under_tolerance_warning')).toBe('amber');
    expect(toleranceSeverity('over_tolerance_blocked')).toBe('red');
    expect(toleranceSeverity('under_tolerance_blocked')).toBe('red');
    expect(toleranceSeverity('approved_override')).toBe('blue');
  });

  it('tells the blocked statuses apart', () => {
    expect(isToleranceBlocked('over_tolerance_blocked')).toBe(true);
    expect(isToleranceBlocked('under_tolerance_blocked')).toBe(true);
    expect(isToleranceBlocked('over_tolerance_warning')).toBe(false);
    expect(isToleranceBlocked('approved_override')).toBe(false);
  });
});
