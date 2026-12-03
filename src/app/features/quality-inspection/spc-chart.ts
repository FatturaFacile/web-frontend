import { QiSpcChart, QiSpcPoint } from '@core';
import { ChartBox, chartScale, polylinePoints } from './quality-inspection.util';

/** The size of the SVG charts of the SPC dashboard. */
export const XBAR_BOX: ChartBox = {
  width: 980,
  height: 340,
  padLeft: 56,
  padRight: 120,
  padTop: 20,
  padBottom: 28,
};
export const RANGE_BOX: ChartBox = {
  width: 980,
  height: 220,
  padLeft: 56,
  padRight: 120,
  padTop: 16,
  padBottom: 24,
};

export interface ChartLine {
  /** Dictionary suffix of the label (`QI.F.<key>`) and the CSS class of the line. */
  key: 'ucl' | 'lcl' | 'cl' | 'usl' | 'lsl' | 'nominal';
  value: number;
  y: number;
}

export interface ChartDot {
  x: number;
  y: number;
  outlier: boolean;
  point: QiSpcPoint;
}

export interface SpcSeries {
  box: ChartBox;
  lines: ChartLine[];
  dots: ChartDot[];
  polyline: string;
}

/** The X-bar chart: subgroup means with the center line, the control limits, the specification limits and the nominal. */
export function buildXbarChart(chart: QiSpcChart, box: ChartBox = XBAR_BOX): SpcSeries {
  const marks: { key: ChartLine['key']; value: number | null }[] = [
    { key: 'usl', value: chart.parameter.usl },
    { key: 'ucl', value: chart.ucl },
    { key: 'nominal', value: chart.parameter.nominal },
    { key: 'cl', value: chart.center_line },
    { key: 'lcl', value: chart.lcl },
    { key: 'lsl', value: chart.parameter.lsl },
  ];
  const scale = chartScale(
    [...chart.points.map((point) => point.mean), ...marks.map((mark) => mark.value)],
    box,
  );
  const dots = chart.points.map((point, index) => ({
    x: scale.x(index, chart.points.length),
    y: scale.y(point.mean),
    outlier: point.out_of_control || point.out_of_spec,
    point,
  }));

  return {
    box,
    lines: marks
      .filter((mark): mark is { key: ChartLine['key']; value: number } => mark.value !== null)
      .map((mark) => ({ key: mark.key, value: mark.value, y: scale.y(mark.value) })),
    dots,
    polyline: polylinePoints(dots),
  };
}

/** The R chart: subgroup ranges with the average range and its control limits. */
export function buildRangeChart(chart: QiSpcChart, box: ChartBox = RANGE_BOX): SpcSeries {
  const marks: { key: ChartLine['key']; value: number | null }[] = [
    { key: 'ucl', value: chart.range_ucl },
    { key: 'cl', value: chart.range_center },
    { key: 'lcl', value: chart.range_lcl },
  ];
  const scale = chartScale(
    [...chart.points.map((point) => point.range), ...marks.map((mark) => mark.value)],
    box,
  );
  const dots = chart.points.map((point, index) => ({
    x: scale.x(index, chart.points.length),
    y: scale.y(point.range),
    outlier: chart.range_ucl !== null && point.range > chart.range_ucl,
    point,
  }));

  return {
    box,
    lines: marks
      .filter((mark): mark is { key: ChartLine['key']; value: number } => mark.value !== null)
      .map((mark) => ({ key: mark.key, value: mark.value, y: scale.y(mark.value) })),
    dots,
    polyline: polylinePoints(dots),
  };
}
