import { describe, expect, it } from 'vitest';
import {
  classifyCancellationUrgency,
  computeDaysUntilDate,
  computeLastValidCancellationDate,
  hasOnerousArt1341Clauses,
} from './clm-contract.models';

describe('clm-contract.models domain utilities', () => {
  it('computes last_valid_cancellation_date as initial_end_date minus termination_notice_days', () => {
    expect(computeLastValidCancellationDate('2027-12-31', 90, 'AutoRenewEvergreen')).toBe('2027-10-02');
    expect(computeLastValidCancellationDate('2027-12-31', 90, 'Perpetual')).toBeNull();
    expect(computeLastValidCancellationDate(null, 90, 'FixedTerm')).toBeNull();
  });

  it('detects Art. 1341 c.c. onerous clauses', () => {
    expect(hasOnerousArt1341Clauses([{ is_onerous_art_1341: false }])).toBe(false);
    expect(hasOnerousArt1341Clauses([{ is_onerous_art_1341: false }, { is_onerous_art_1341: true }])).toBe(true);
  });

  it('classifies cancellation urgency tiers (30/60/90/overdue)', () => {
    const ref = new Date('2026-06-01T00:00:00Z');
    expect(classifyCancellationUrgency(computeDaysUntilDate('2026-05-28', ref))).toBe('overdue');
    expect(classifyCancellationUrgency(computeDaysUntilDate('2026-06-15', ref))).toBe('critical');
    expect(classifyCancellationUrgency(computeDaysUntilDate('2026-07-15', ref))).toBe('warning');
    expect(classifyCancellationUrgency(computeDaysUntilDate('2026-08-20', ref))).toBe('watch');
    expect(classifyCancellationUrgency(computeDaysUntilDate('2026-12-01', ref))).toBe('safe');
    expect(classifyCancellationUrgency(null)).toBe('none');
  });
});
