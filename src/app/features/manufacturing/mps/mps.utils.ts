import {
  MpsBucket,
  MpsGranularity,
  MpsHorizon,
  MpsHorizonPayload,
  MpsLotPolicy,
  MpsMatrixRow,
  MpsRccp,
  MpsRule,
  MpsSchedule,
  MpsScheduleStatus,
  MpsValidation,
  MpsZone,
} from './mps.models';

/** Translation keys (served by the API) of the enum values; nothing is translated in the frontend sources. */
export const ZONE_KEYS: Record<MpsZone, string> = {
  Frozen: 'MPS.ZONE_FROZEN',
  Slushy: 'MPS.ZONE_SLUSHY',
  Liquid: 'MPS.ZONE_LIQUID',
};

export const ZONE_COLORS: Record<MpsZone, string> = {
  Frozen: 'blue',
  Slushy: 'orange',
  Liquid: 'green',
};

export const GRANULARITIES: readonly MpsGranularity[] = ['Daily', 'Weekly', 'Monthly'];

export const GRANULARITY_KEYS: Record<MpsGranularity, string> = {
  Daily: 'MPS.GRANULARITY_DAILY',
  Weekly: 'MPS.GRANULARITY_WEEKLY',
  Monthly: 'MPS.GRANULARITY_MONTHLY',
};

export const RULES: readonly MpsRule[] = [
  'MaxOfForecastOrActual',
  'ForecastPlusActual',
  'BackwardForwardForecastConsumption',
];

export const RULE_KEYS: Record<MpsRule, string> = {
  MaxOfForecastOrActual: 'MPS.RULE_MAX',
  ForecastPlusActual: 'MPS.RULE_PLUS',
  BackwardForwardForecastConsumption: 'MPS.RULE_BACKWARD_FORWARD',
};

export const POLICIES: readonly MpsLotPolicy[] = [
  'LotForLot',
  'FixedOrderQty',
  'EconomicOrderQty_EOQ',
  'PeriodOrderQty',
];

export const POLICY_KEYS: Record<MpsLotPolicy, string> = {
  LotForLot: 'MPS.POLICY_LOT_FOR_LOT',
  FixedOrderQty: 'MPS.POLICY_FIXED',
  EconomicOrderQty_EOQ: 'MPS.POLICY_EOQ',
  PeriodOrderQty: 'MPS.POLICY_PERIOD',
};

export const STATUS_KEYS: Record<MpsScheduleStatus, string> = {
  Draft: 'MPS.STATUS_DRAFT',
  Validated: 'MPS.STATUS_VALIDATED',
  ReleasedToMrp: 'MPS.STATUS_RELEASED',
};

export const STATUS_COLORS: Record<MpsScheduleStatus, string> = {
  Draft: 'default',
  Validated: 'processing',
  ReleasedToMrp: 'success',
};

/** The eight metric lines of an item block, in display order. */
export type MpsRowKey =
  'onHand' | 'forecast' | 'firm' | 'net' | 'suggested' | 'confirmed' | 'pab' | 'atp';

export interface MpsRowDef {
  key: MpsRowKey;
  labelKey: string;
  editable: boolean;
}

export const ROW_DEFS: readonly MpsRowDef[] = [
  { key: 'onHand', labelKey: 'MPS.ROW_ON_HAND', editable: false },
  { key: 'forecast', labelKey: 'MPS.ROW_FORECAST', editable: true },
  { key: 'firm', labelKey: 'MPS.ROW_FIRM_ORDERS', editable: false },
  { key: 'net', labelKey: 'MPS.ROW_NET_DEMAND', editable: false },
  { key: 'suggested', labelKey: 'MPS.ROW_SUGGESTED', editable: false },
  { key: 'confirmed', labelKey: 'MPS.ROW_CONFIRMED', editable: true },
  { key: 'pab', labelKey: 'MPS.ROW_PAB', editable: false },
  { key: 'atp', labelKey: 'MPS.ROW_ATP', editable: false },
];

/**
 * How an edit of a bucket is governed by the time fences: `free` in the liquid zone, `warn` in the slushy zone (the server
 * returns a capacity and material warning), `override` for a frozen, locked or released bucket (management override and note).
 */
export type CellPolicy = 'free' | 'warn' | 'override';

export function cellPolicy(bucket: MpsBucket): CellPolicy {
  if (bucket.is_frozen || bucket.is_manually_locked || bucket.released_at !== null) {
    return 'override';
  }

  return bucket.time_fence_zone === 'Slushy' ? 'warn' : 'free';
}

/** The value a metric line shows for a bucket: on hand is the opening stock, i.e. the balance carried from the bucket before. */
export function metricValue(row: MpsMatrixRow, index: number, key: MpsRowKey): number | null {
  const cell = row.cells[index];

  if (cell === undefined) {
    return null;
  }

  switch (key) {
    case 'onHand':
      return index === 0
        ? row.schedule.initial_on_hand_qty
        : (row.cells[index - 1]?.projected_available_balance_pab ?? 0);
    case 'forecast':
      return cell.forecast_demand_qty;
    case 'firm':
      return cell.firm_sales_order_qty;
    case 'net':
      return cell.net_demand_qty;
    case 'suggested':
      return cell.suggested_mps_receipt_qty;
    case 'confirmed':
      return cell.confirmed_mps_receipt_qty;
    case 'pab':
      return cell.projected_available_balance_pab;
    case 'atp':
      return cell.available_to_promise_atp;
  }
}

export type PabState = 'negative' | 'low' | 'ok';

/** PAB below zero is a shortage, below the safety stock a warning. */
export function pabState(schedule: MpsSchedule, pab: number): PabState {
  if (pab < 0) {
    return 'negative';
  }

  return pab < schedule.safety_stock_qty ? 'low' : 'ok';
}

export type LoadState = 'over' | 'high' | 'ok';

export function loadState(loadPct: number): LoadState {
  if (loadPct > 100) {
    return 'over';
  }

  return loadPct >= 85 ? 'high' : 'ok';
}

/** Parses what the user typed in a cell: a non-negative number, a comma accepted as decimal separator, empty = `null`. */
export function parseQuantity(raw: string): number | null | undefined {
  const text = raw.trim().replace(',', '.');

  if (text === '') {
    return null;
  }

  const value = Number(text);

  return Number.isFinite(value) && value >= 0 ? Math.round(value * 10000) / 10000 : undefined;
}

export function horizonToPayload(
  horizon: MpsHorizon,
  patch: Partial<MpsHorizonPayload> = {},
): MpsHorizonPayload {
  return {
    code: horizon.code,
    name: horizon.name,
    is_active: horizon.is_active,
    horizon_start: horizon.horizon_start,
    horizon_end: horizon.horizon_end,
    anchor_date: horizon.anchor_date,
    bucket_granularity: horizon.bucket_granularity,
    frozen_time_fence_days: horizon.frozen_time_fence_days,
    slushy_time_fence_days: horizon.slushy_time_fence_days,
    liquid_time_fence_days: horizon.liquid_time_fence_days,
    net_demand_consumption_rule: horizon.net_demand_consumption_rule,
    consumption_backward_buckets: horizon.consumption_backward_buckets,
    consumption_forward_buckets: horizon.consumption_forward_buckets,
    working_calendar_id: horizon.working_calendar_id,
    ...patch,
  };
}

/** True when the release summary has something the planner has to acknowledge or that stops the release. */
export function hasReleaseFindings(validation: MpsValidation): boolean {
  return (
    validation.blocking.length > 0 ||
    validation.negative_pab.length > 0 ||
    validation.rccp_overloads.length > 0
  );
}

export interface ChartBar {
  key: string;
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
  overloaded: boolean;
  title: string;
}

export interface ChartModel {
  width: number;
  height: number;
  plotLeft: number;
  plotRight: number;
  plotTop: number;
  plotBottom: number;
  bars: ChartBar[];
  thresholdY: number;
  max: number;
  ticks: { value: number; y: number }[];
  labels: { x: number; text: string }[];
  legend: { name: string; color: string }[];
}

/** Colour-blind-safe series colours of the work centres; an overloaded bar is drawn red whatever the series. */
export const SERIES_COLORS: readonly string[] = [
  '#1677ff',
  '#7a5af8',
  '#13a8a8',
  '#d46b08',
  '#389e0d',
  '#c41d7f',
];
export const OVERLOAD_COLOR = '#cf1322';

/**
 * Geometry of the RCCP chart: one cluster per bucket, one bar per work centre (height = load %), a dashed line at 100 %.
 * Bucket labels come from the period starts of the first work centre.
 */
export function buildChartModel(rccp: MpsRccp, width: number, height: number): ChartModel {
  const plotLeft = 44;
  const plotRight = width - 12;
  const plotTop = 12;
  const plotBottom = height - 28;
  const plotHeight = plotBottom - plotTop;
  const centers = rccp.work_centers;
  const peak = Math.max(120, ...centers.map((center) => center.peak_load_pct));
  const max = Math.ceil(peak / 20) * 20;
  const scale = (value: number): number => plotBottom - (Math.min(value, max) / max) * plotHeight;
  const periods = centers[0]?.buckets.map((bucket) => bucket.period_start) ?? [];
  const clusterWidth = periods.length > 0 ? (plotRight - plotLeft) / periods.length : 0;
  const barWidth = centers.length > 0 ? Math.max(2, (clusterWidth * 0.8) / centers.length) : 0;
  const bars: ChartBar[] = [];

  centers.forEach((center, centerIndex) => {
    center.buckets.forEach((bucket, bucketIndex) => {
      const x = plotLeft + bucketIndex * clusterWidth + clusterWidth * 0.1 + centerIndex * barWidth;
      const y = scale(bucket.load_pct);

      bars.push({
        key: `${center.work_center_id}-${bucket.period_start}`,
        x,
        y,
        width: barWidth,
        height: Math.max(0, plotBottom - y),
        color: bucket.is_overloaded
          ? OVERLOAD_COLOR
          : (SERIES_COLORS[centerIndex % SERIES_COLORS.length] ?? SERIES_COLORS[0] ?? '#1677ff'),
        overloaded: bucket.is_overloaded,
        title: `${center.work_center_name} · ${bucket.period_start}: ${bucket.required_hours} / ${bucket.available_hours} h (${bucket.load_pct}%)`,
      });
    });
  });

  const step = max / 4;

  return {
    width,
    height,
    plotLeft,
    plotRight,
    plotTop,
    plotBottom,
    bars,
    thresholdY: scale(100),
    max,
    ticks: [0, 1, 2, 3, 4].map((index) => ({ value: index * step, y: scale(index * step) })),
    labels: periods.map((period, index) => ({
      x: plotLeft + index * clusterWidth + clusterWidth / 2,
      text: period.slice(5),
    })),
    legend: centers.map((center, index) => ({
      name: center.work_center_name,
      color: SERIES_COLORS[index % SERIES_COLORS.length] ?? '#1677ff',
    })),
  };
}
