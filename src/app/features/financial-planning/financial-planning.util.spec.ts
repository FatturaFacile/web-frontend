import { describe, expect, it } from 'vitest';
import { SfpMonteCarlo } from '@core';
import { COMPARE, META, MONTHS, SIMULATION, assessment, month } from './financial-planning.fixtures';
import {
  buildCashBridge,
  buildStatementRows,
  buildVarianceRows,
  cashTrajectoryOption,
  clampDriver,
  covenantThreshold,
  driverGroups,
  driversDiffer,
  dscrTrajectoryOption,
  errorKeyOf,
  exportFileName,
  firstOfNextMonth,
  isBalanced,
  kpiNumber,
  monthsOfYear,
  probabilityPct,
  rankTornado,
  remedyKey,
  scenarioLabel,
  summarizeAssessment,
  tornadoOption,
  varianceCell,
  visibleRows,
  waterfallOption,
} from './financial-planning.util';

const lines = (kind: 'income' | 'balance' | 'cashflow') => MONTHS.map((entry) => entry[kind]);

describe('financial planning util', () => {
  describe('errors and labels', () => {
    it('maps the known problem codes to their key and the others to the generic one', () => {
      expect(errorKeyOf('no_ledger_history')).toBe('sfp.error.no_ledger_history');
      expect(errorKeyOf('preset_not_deletable')).toBe('sfp.error.preset_not_deletable');
      expect(errorKeyOf('boom')).toBe('sfp.error.generic');
      expect(errorKeyOf(null)).toBe('sfp.error.generic');
    });

    it('names the presets by key and a custom scenario by its own name', () => {
      const translate = (key: string): string => `t:${key}`;
      expect(scenarioLabel({ kind: 'stress', name: null }, translate)).toBe('t:sfp.scenario.stress');
      expect(scenarioLabel({ kind: 'custom', name: 'Cost cut' }, translate)).toBe('Cost cut');
      expect(scenarioLabel({ kind: 'custom', name: null }, translate)).toBe('t:sfp.scenario.custom');
    });

    it('builds a safe export file name', () => {
      expect(exportFileName('Plan 2027', 'Scenario base', 'xlsx')).toBe('financial-plan-plan-2027-scenario-base.xlsx');
      expect(exportFileName('###', '', 'pdf')).toBe('financial-plan-export.pdf');
    });

    it('keeps the remedy only for the amber and red lights', () => {
      expect(remedyKey('dscr_12m', 'green')).toBeNull();
      expect(remedyKey('dscr_12m', 'amber')).toBe('sfp.assess.dscr_12m.remedy_amber');
      expect(remedyKey('dscr_12m', 'red')).toBe('sfp.assess.dscr_12m.remedy_red');
    });
  });

  describe('drivers', () => {
    it('groups the drivers that are not featured, in display order', () => {
      expect(driverGroups(META.drivers).map((group) => group.group)).toEqual(['hr', 'liquidity']);
      expect(driverGroups(META.drivers)[0].keys).toEqual(['tfr_rate_pct']);
    });

    it('detects a changed draft and clamps to the bounds', () => {
      expect(driversDiffer({ dso: 60 }, { dso: 60 })).toBe(false);
      expect(driversDiffer({ dso: 61 }, { dso: 60 })).toBe(true);
      expect(driversDiffer({ dso: 60, dpo: 30 }, { dso: 60 })).toBe(true);
      expect(clampDriver(500, 0, 240)).toBe(240);
      expect(clampDriver(-1, 0, 240)).toBe(0);
    });
  });

  describe('statement rows', () => {
    it('builds the income statement with the personnel breakdown under its parent', () => {
      const rows = buildStatementRows('income', lines('income'));
      expect(rows).toHaveLength(18);
      const personnel = rows.find((row) => row.id === 'income.personnel');
      expect(personnel?.hasChildren).toBe(true);
      expect(rows.filter((row) => row.parentId === 'income.personnel').map((row) => row.labelKey)).toEqual([
        'sfp.line.income.personnel_gross',
        'sfp.line.income.personnel_charges',
        'sfp.line.income.personnel_pension',
        'sfp.line.income.personnel_tfr',
      ]);
      expect(rows[0].values).toEqual([100000, 100000, 100000]);
      expect(rows.find((row) => row.id === 'income.ebitda')?.kind).toBe('total');
    });

    it('builds the balance sheet in three sections plus the totals and the check', () => {
      const rows = buildStatementRows('balance', lines('balance'));
      expect(rows.filter((row) => row.kind === 'section').map((row) => row.labelKey)).toEqual([
        'sfp.stmt.section.assets',
        'sfp.stmt.section.liabilities',
        'sfp.stmt.section.equity',
      ]);
      expect(rows.at(-1)?.id).toBe('balance.check');
      expect(rows.find((row) => row.kind === 'section')?.values).toEqual([null, null, null]);
    });

    it('builds the cash flow statement in operating, investing and financing sections', () => {
      const rows = buildStatementRows('cashflow', lines('cashflow'));
      expect(rows.filter((row) => row.kind === 'section')).toHaveLength(3);
      expect(rows.find((row) => row.id === 'cashflow.closing_cash')?.values).toEqual([107500, 115000, 122500]);
    });

    it('fills a missing line with null', () => {
      const rows = buildStatementRows('income', [{ revenue: 5 }]);
      expect(rows.find((row) => row.id === 'income.cogs')?.values).toEqual([null]);
    });

    it('hides the rows under a collapsed ancestor, at any depth', () => {
      const income = buildStatementRows('income', lines('income'));
      expect(visibleRows(income, new Set(['income.personnel']))).toHaveLength(14);
      const balance = buildStatementRows('balance', lines('balance'));
      expect(visibleRows(balance, new Set(['balance.section.assets']))).toHaveLength(balance.length - 6);
      expect(visibleRows(balance, new Set())).toHaveLength(balance.length);
    });
  });

  describe('variance', () => {
    it('computes the absolute delta and the percentage on the compared value', () => {
      expect(varianceCell(110, 100)).toEqual({ abs: 10, pct: 10 });
      expect(varianceCell(80, 100)).toEqual({ abs: -20, pct: -20 });
      expect(varianceCell(-50, -100)).toEqual({ abs: 50, pct: 50 });
      expect(varianceCell(5, 0)).toEqual({ abs: 5, pct: null });
      expect(varianceCell(null, 10)).toEqual({ abs: null, pct: null });
    });

    it('builds the delta rows of two statements over the same layout', () => {
      const current = buildStatementRows('income', [{ revenue: 120 }, { revenue: 130 }]);
      const other = buildStatementRows('income', [{ revenue: 100 }, { revenue: 100 }]);
      const rows = buildVarianceRows(current, other);
      expect(rows).toHaveLength(current.length);
      expect(rows[0].cells).toEqual([
        { abs: 20, pct: 20 },
        { abs: 30, pct: 30 },
      ]);
      expect(rows.find((row) => row.id === 'income.cogs')?.cells[0]).toEqual({ abs: null, pct: null });
    });
  });

  describe('balance check', () => {
    it('is balanced only when every month checks to zero', () => {
      expect(isBalanced(MONTHS)).toBe(true);
      expect(isBalanced([...MONTHS, month(4, '2027-04', { check: 0.5 })])).toBe(false);
      expect(isBalanced([month(1, '2027-01', { check: 0.004 })])).toBe(true);
      expect(isBalanced([])).toBe(false);
    });
  });

  describe('cash bridge', () => {
    it('derives opening, the four groups of flows and ending, and the steps add up', () => {
      const steps = buildCashBridge(MONTHS);
      expect(steps.map((step) => step.key)).toEqual(['opening', 'operating', 'working_capital', 'capex', 'debt_service', 'ending']);
      expect(steps.map((step) => step.value)).toEqual([100000, 40500, -4500, -3000, -10500, 122500]);
      const flows = steps.filter((step) => !step.total).reduce((carry, step) => carry + step.value, 0);
      expect(steps[0].value + flows).toBe(steps[5].value);
      expect(steps[2].start).toBe(140500);
      expect(steps[2].end).toBe(136000);
    });

    it('is empty without months', () => {
      expect(buildCashBridge([])).toEqual([]);
    });

    it('selects the months of a plan year', () => {
      expect(monthsOfYear(SIMULATION, null)).toHaveLength(3);
      expect(monthsOfYear(SIMULATION, 1)).toHaveLength(3);
      expect(monthsOfYear(SIMULATION, 2)).toHaveLength(0);
      expect(monthsOfYear(SIMULATION, 9)).toEqual([]);
    });

    it('draws the bridge as a custom series with a colour per step', () => {
      const labels = { title: 'Bridge', steps: { opening: 'o', operating: 'p', working_capital: 'w', capex: 'c', debt_service: 'd', ending: 'e' } };
      const option = waterfallOption(buildCashBridge(MONTHS), labels, String) as { series: { data: { value: number[]; itemStyle: { color: string } }[] }[]; xAxis: { data: string[] } };
      expect(option.xAxis.data).toEqual(['o', 'p', 'w', 'c', 'd', 'e']);
      expect(option.series[0].data[1].itemStyle.color).toBe('#52c41a');
      expect(option.series[0].data[2].itemStyle.color).toBe('#f5222d');
      expect(option.series[0].data[0].value).toEqual([0, 0, 100000]);
    });
  });

  describe('tornado', () => {
    it('ranks the drivers by the swing of the selected metric', () => {
      const bars = rankTornado(SIMULATION.sensitivity, 'ending_cash');
      expect(bars.map((bar) => bar.driver)).toEqual(['volume_growth_pct', 'dso']);
      expect(bars[0]).toMatchObject({ low: -22500, high: 17500, swing: 40000 });
      expect(rankTornado(SIMULATION.sensitivity, 'min_dscr_12m')[0].swing).toBe(0.5);
    });

    it('limits the bars and answers nothing without a sensitivity', () => {
      expect(rankTornado(SIMULATION.sensitivity, 'total_ebitda', 1)).toHaveLength(1);
      expect(rankTornado(null, 'ending_cash')).toEqual([]);
    });

    it('lists the widest swing on top of the category axis', () => {
      const bars = rankTornado(SIMULATION.sensitivity, 'ending_cash');
      const option = tornadoOption(bars, { title: 'T', low: 'Low', high: 'High', drivers: { dso: 'DSO', volume_growth_pct: 'Volume' } }, String) as { yAxis: { data: string[] } };
      expect(option.yAxis.data).toEqual(['DSO', 'Volume']);
    });
  });

  describe('trajectory', () => {
    const labels = { title: 'T', threshold: 'Threshold', band: 'Band', median: 'Median', scenarios: { 'sc-base': 'Base', 'sc-stress': 'Stress' } };
    const monteCarlo: SfpMonteCarlo = {
      iterations: 200,
      seed: 1,
      months: [1, 2, 3].map((index) => ({ index, cash: { p10: 90, p50: 100, p90: 110 }, dscr: index === 1 ? null : { p10: 1, p50: 1.2, p90: 1.4 } })),
      ending_cash: { p10: 90, p50: 100, p90: 110 },
      min_dscr: null,
      probability_liquidity_shortfall: 0.05,
      probability_dscr_below_one: 0.12,
    };

    it('draws one line per scenario and adds the fan with the Monte Carlo result', () => {
      const plain = cashTrajectoryOption(COMPARE, null, labels, String) as { series: { name: string }[] };
      expect(plain.series.map((entry) => entry.name)).toEqual(['Base', 'Stress']);
      const fan = cashTrajectoryOption(COMPARE, monteCarlo, labels, String) as { series: { name: string; data: (number | null)[] }[] };
      expect(fan.series).toHaveLength(5);
      expect(fan.series.map((entry) => entry.name)).toContain('Median');
      expect(fan.series.find((entry) => entry.name === 'Band')?.data).toEqual([20, 20, 20]);
    });

    it('keeps the DSCR gaps as null and sets the threshold as reference line', () => {
      const option = dscrTrajectoryOption(COMPARE, 1.2, monteCarlo, labels, String) as { series: { name: string; data: (number | null)[]; markLine?: { data: { yAxis: number }[] } }[] };
      expect(option.series[0].data).toEqual([null, 1.3, 1.35]);
      expect(option.series[0].markLine?.data[0].yAxis).toBe(1.2);
      expect(option.series.find((entry) => entry.name === 'Band')?.data).toEqual([null, 0.4, 0.4]);
    });

    it('formats probabilities and picks the active covenant threshold', () => {
      expect(probabilityPct(0.123)).toBe(12.3);
      expect(covenantThreshold([{ code: 'dscr_12m', threshold: 1.25, is_active: true }], 'dscr_12m')).toBe(1.25);
      expect(covenantThreshold([{ code: 'dscr_12m', threshold: 1.25, is_active: false }], 'dscr_12m')).toBeNull();
    });
  });

  describe('assessments and kpis', () => {
    it('words the timing line by the first breach, else the first warning, else none', () => {
      expect(summarizeAssessment(assessment('a', 'red', { first_breach_period: '2027-11', first_warning_period: '2027-08' }))).toMatchObject({
        messageKey: 'sfp.msg.breach_from',
        params: { period: '2027-11' },
      });
      expect(summarizeAssessment(assessment('a', 'amber', { first_warning_period: '2027-08' }))).toMatchObject({
        messageKey: 'sfp.msg.warning_from',
        params: { period: '2027-08' },
      });
      expect(summarizeAssessment(assessment('a', 'green'))).toEqual({ value: 'number', messageKey: 'sfp.msg.no_breach', params: null });
    });

    it('tells an undefined worst value from a missing one', () => {
      expect(summarizeAssessment(assessment('a', 'green', { unbounded: true, worst_value: null })).value).toBe('unbounded');
      expect(summarizeAssessment(assessment('a', 'green', { worst_value: null })).value).toBe('none');
    });

    it('reads a KPI as a number or null', () => {
      expect(kpiNumber(5)).toBe(5);
      expect(kpiNumber('2.5')).toBe(2.5);
      expect(kpiNumber(null)).toBeNull();
      expect(kpiNumber('n/a')).toBeNull();
    });

    it('starts a new plan on the first day of the next month', () => {
      expect(firstOfNextMonth(new Date(2026, 11, 15))).toBe('2027-01-01');
      expect(firstOfNextMonth(new Date(2027, 0, 31))).toBe('2027-02-01');
    });
  });
});
