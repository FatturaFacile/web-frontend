import { JobCostLineFigures, JobCostStatementLine, JobCostStatementLines } from '@core';
import { percentOf, signOf, subtractDecimals, sumDecimals } from './job-cost.util';

/** `cost` lines above the standard are unfavourable, `revenue` and `margin` lines below the standard are; `ratio` lines are the margin percentages. */
export type StatementLineKind = 'revenue' | 'cost' | 'margin' | 'ratio';

export type VarianceTone = 'favourable' | 'unfavourable' | 'neutral';

export type StatementRowKey =
  | JobCostStatementLine
  | 'direct_costs'
  | 'first_margin_pct'
  | 'second_margin_pct'
  | 'third_margin_pct';

export interface StatementDisplayLine {
  key: StatementRowKey;
  /** Dictionary key of the label (`JOBCOST.V.LINE.<key>`). */
  labelKey: string;
  kind: StatementLineKind;
  /** 0 for the headline and margin rows, 1 for the components of the direct costs. */
  level: 0 | 1;
  figures: JobCostLineFigures;
}

const KIND_OF: Readonly<Record<JobCostStatementLine | 'direct_costs', StatementLineKind>> = {
  revenue: 'revenue',
  direct_materials: 'cost',
  direct_labor: 'cost',
  subcontracting: 'cost',
  direct_costs: 'cost',
  indirect_labor: 'cost',
  industrial_overhead: 'cost',
  general_admin: 'cost',
  first_margin: 'margin',
  second_margin: 'margin',
  third_margin: 'margin',
};

export function lineKind(key: StatementRowKey): StatementLineKind {
  return key in KIND_OF ? KIND_OF[key as keyof typeof KIND_OF] : 'ratio';
}

/**
 * Favourable or unfavourable variance of a line. The variance is `actual - standard`: a cost above its standard is unfavourable (the margin shrinks),
 * revenue, margins and margin percentages below their standard are unfavourable; no variance is neutral.
 */
export function varianceTone(kind: StatementLineKind, variance: string | null): VarianceTone {
  const sign = signOf(variance);
  if (sign === 0) {
    return 'neutral';
  }
  const higherIsBetter = kind !== 'cost';
  return sign > 0 === higherIsBetter ? 'favourable' : 'unfavourable';
}

/** CSS class of the variance cells. */
export function varianceClass(tone: VarianceTone): string {
  return `variance-${tone}`;
}

/** Margin percentage of a figure: the one computed by the API or, when it is missing, `margin / revenue * 100` with two decimals. */
export function marginPct(
  apiValue: string | null | undefined,
  margin: string | null | undefined,
  revenue: string | null | undefined,
): string | null {
  return apiValue ?? percentOf(margin, revenue, 2);
}

/** Direct costs: materials + labour hours + subcontracting, standard / actual / variance summed exactly and the variance percentage of the standard. */
export function directCostsFigures(lines: JobCostStatementLines): JobCostLineFigures {
  const parts = [lines.direct_materials, lines.direct_labor, lines.subcontracting];
  const standard = sumDecimals(parts.map((part) => part.standard));
  const actual = sumDecimals(parts.map((part) => part.actual));
  const variance = subtractDecimals(actual, standard);
  return { standard, actual, variance, variance_pct: percentOf(variance, standard, 2) };
}

function ratioFigures(
  lines: JobCostStatementLines,
  margin: 'first_margin' | 'second_margin' | 'third_margin',
): JobCostLineFigures {
  const ratio = lines.margin_pct?.[margin];
  const standard = marginPct(ratio?.standard, lines[margin].standard, lines.revenue.standard);
  const actual = marginPct(ratio?.actual, lines[margin].actual, lines.revenue.actual);
  return {
    standard: standard ?? '',
    actual: actual ?? '',
    variance: standard !== null && actual !== null ? subtractDecimals(actual, standard) : '',
    variance_pct: null,
  };
}

/** The ordered rows of the hierarchical statement: revenue, direct costs with their components, 1st margin, indirect costs, 2nd margin, G&A, 3rd margin, each margin followed by its percentage. */
export function buildStatementLines(lines: JobCostStatementLines): StatementDisplayLine[] {
  const row = (
    key: JobCostStatementLine | 'direct_costs',
    level: 0 | 1,
    figures: JobCostLineFigures,
  ): StatementDisplayLine => ({
    key,
    labelKey: `JOBCOST.V.LINE.${key}`,
    kind: KIND_OF[key],
    level,
    figures,
  });
  const ratio = (key: 'first_margin' | 'second_margin' | 'third_margin'): StatementDisplayLine => ({
    key: `${key}_pct`,
    labelKey: `JOBCOST.V.LINE.${key}_pct`,
    kind: 'ratio',
    level: 0,
    figures: ratioFigures(lines, key),
  });

  return [
    row('revenue', 0, lines.revenue),
    row('direct_costs', 0, directCostsFigures(lines)),
    row('direct_materials', 1, lines.direct_materials),
    row('direct_labor', 1, lines.direct_labor),
    row('subcontracting', 1, lines.subcontracting),
    row('first_margin', 0, lines.first_margin),
    ratio('first_margin'),
    row('indirect_labor', 0, lines.indirect_labor),
    row('industrial_overhead', 0, lines.industrial_overhead),
    row('second_margin', 0, lines.second_margin),
    ratio('second_margin'),
    row('general_admin', 0, lines.general_admin),
    row('third_margin', 0, lines.third_margin),
    ratio('third_margin'),
  ];
}
