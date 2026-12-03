import { describe, expect, it } from 'vitest';
import { QiSpcChart, QiSpcPoint } from '@core';
import { buildRangeChart, buildXbarChart } from './spc-chart';

const point = (
  key: string,
  mean: number,
  range: number,
  flags: Partial<QiSpcPoint> = {},
): QiSpcPoint => ({
  key,
  number: key,
  lot_code: null,
  inspected_at: null,
  n: 5,
  mean,
  range,
  out_of_control: false,
  out_of_spec: false,
  ...flags,
});

const chart = (overrides: Partial<QiSpcChart> = {}): QiSpcChart => ({
  points: [
    point('a', 10, 0.2),
    point('b', 10.4, 0.3, { out_of_control: true }),
    point('c', 9.9, 0.1),
  ],
  center_line: 10.1,
  ucl: 10.3,
  lcl: 9.9,
  range_center: 0.2,
  range_ucl: 0.4,
  range_lcl: 0,
  sigma: 0.1,
  mean: 10.1,
  cp: 1.2,
  cpk: 1.1,
  out_of_spec_pct: 0,
  sample_count: 15,
  subgroup_count: 3,
  parameter: { id: 'p', name: 'Diameter', unit: 'mm', nominal: 10, lsl: 9.5, usl: 10.5 },
  ...overrides,
});

describe('SPC charts', () => {
  it('draws the control, specification and nominal lines of the X-bar chart, highest value on top', () => {
    const series = buildXbarChart(chart());
    const y = (key: string) => series.lines.find((line) => line.key === key)?.y ?? NaN;

    expect(series.lines.map((line) => line.key).sort()).toEqual([
      'cl',
      'lcl',
      'lsl',
      'nominal',
      'ucl',
      'usl',
    ]);
    expect(y('usl')).toBeLessThan(y('ucl'));
    expect(y('ucl')).toBeLessThan(y('cl'));
    expect(y('cl')).toBeLessThan(y('lcl'));
    expect(y('lcl')).toBeLessThan(y('lsl'));
  });

  it('highlights the outliers and draws one dot per subgroup left to right', () => {
    const series = buildXbarChart(
      chart({ points: [...chart().points, point('d', 10, 0.2, { out_of_spec: true })] }),
    );

    expect(series.dots.map((dot) => dot.outlier)).toEqual([false, true, false, true]);
    expect(series.dots[0].x).toBeLessThan(series.dots[3].x);
    expect(series.polyline.split(' ')).toHaveLength(4);
  });

  it('leaves out the lines the API did not compute', () => {
    const series = buildXbarChart(
      chart({
        ucl: null,
        lcl: null,
        center_line: null,
        parameter: { id: 'p', name: 'X', unit: null, nominal: null, lsl: null, usl: 11 },
      }),
    );

    expect(series.lines.map((line) => line.key)).toEqual(['usl']);
  });

  it('draws the R chart with its limits and flags a range above the upper limit', () => {
    const series = buildRangeChart(chart({ points: [point('a', 10, 0.2), point('b', 10, 0.9)] }));

    expect(series.lines.map((line) => line.key)).toEqual(['ucl', 'cl', 'lcl']);
    expect(series.dots.map((dot) => dot.outlier)).toEqual([false, true]);
  });
});
