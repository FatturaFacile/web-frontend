import { describe, expect, it } from 'vitest';
import {
  buildStatementLines,
  directCostsFigures,
  lineKind,
  marginPct,
  varianceClass,
  varianceTone,
} from './job-cost-statement.util';
import { figures, statementLines } from './job-cost.testing';

describe('varianceTone', () => {
  it('treats a cost above its standard as unfavourable and below as favourable', () => {
    expect(varianceTone('cost', '5.00')).toBe('unfavourable');
    expect(varianceTone('cost', '-5.00')).toBe('favourable');
  });

  it('treats revenue and margins below the standard as unfavourable', () => {
    expect(varianceTone('revenue', '-5.00')).toBe('unfavourable');
    expect(varianceTone('revenue', '5.00')).toBe('favourable');
    expect(varianceTone('margin', '-0.01')).toBe('unfavourable');
    expect(varianceTone('margin', '10.00')).toBe('favourable');
    expect(varianceTone('ratio', '-1.20')).toBe('unfavourable');
  });

  it('is neutral without a variance', () => {
    expect(varianceTone('cost', '0.00')).toBe('neutral');
    expect(varianceTone('margin', null)).toBe('neutral');
    expect(varianceTone('revenue', 'n/a')).toBe('neutral');
  });

  it('maps the tone to a css class', () => {
    expect(varianceClass('favourable')).toBe('variance-favourable');
    expect(varianceClass('unfavourable')).toBe('variance-unfavourable');
    expect(varianceClass('neutral')).toBe('variance-neutral');
  });

  it('knows the kind of every line', () => {
    expect(lineKind('revenue')).toBe('revenue');
    expect(lineKind('direct_costs')).toBe('cost');
    expect(lineKind('general_admin')).toBe('cost');
    expect(lineKind('second_margin')).toBe('margin');
    expect(lineKind('third_margin_pct')).toBe('ratio');
  });
});

describe('margin percentages', () => {
  it('prefers the percentage of the API and computes it from the margin otherwise', () => {
    expect(marginPct('42.73', '470.00', '1100.00')).toBe('42.73');
    expect(marginPct(null, '470.00', '1100.00')).toBe('42.73');
    expect(marginPct(undefined, '200.00', '1000.00')).toBe('20.00');
    expect(marginPct(null, '10.00', '0.00')).toBeNull();
  });
});

describe('directCostsFigures', () => {
  it('sums materials, labour and subcontracting exactly with the variance of the standard', () => {
    expect(directCostsFigures(statementLines())).toEqual({
      standard: '600.00',
      actual: '630.00',
      variance: '30.00',
      variance_pct: '5.00',
    });
  });

  it('has no variance percentage without a standard', () => {
    const zero = figures('0.00', '10.10', '10.10');
    const lines = statementLines({
      direct_materials: zero,
      direct_labor: figures('0.00', '0.20', '0.20'),
      subcontracting: figures('0.00', '0.00', '0.00'),
    });

    expect(directCostsFigures(lines)).toEqual({
      standard: '0.00',
      actual: '10.30',
      variance: '10.30',
      variance_pct: null,
    });
  });
});

describe('buildStatementLines', () => {
  it('orders the hierarchy from revenue to the third margin', () => {
    const rows = buildStatementLines(statementLines());

    expect(rows.map((row) => row.key)).toEqual([
      'revenue',
      'direct_costs',
      'direct_materials',
      'direct_labor',
      'subcontracting',
      'first_margin',
      'first_margin_pct',
      'indirect_labor',
      'industrial_overhead',
      'second_margin',
      'second_margin_pct',
      'general_admin',
      'third_margin',
      'third_margin_pct',
    ]);
    expect(rows.filter((row) => row.level === 1).map((row) => row.key)).toEqual([
      'direct_materials',
      'direct_labor',
      'subcontracting',
    ]);
    expect(rows[1].labelKey).toBe('JOBCOST.V.LINE.direct_costs');
  });

  it('shows the margin percentage rows with their variance in points', () => {
    const ratio = buildStatementLines(statementLines()).find(
      (row) => row.key === 'first_margin_pct',
    );

    expect(ratio?.kind).toBe('ratio');
    expect(ratio?.figures).toEqual({
      standard: '40.00',
      actual: '42.73',
      variance: '2.73',
      variance_pct: null,
    });
  });

  it('falls back to margin over revenue when the API sends no percentages', () => {
    const lines = statementLines();
    const bare = { ...lines, margin_pct: undefined } as unknown as typeof lines;
    const ratio = buildStatementLines(bare).find((row) => row.key === 'third_margin_pct');

    expect(ratio?.figures.standard).toBe('20.00');
    expect(ratio?.figures.actual).toBe('23.64');
  });
});
