import {
  MpsBucket,
  MpsColumn,
  MpsHorizon,
  MpsMatrix,
  MpsMatrixRow,
  MpsRccp,
  MpsSchedule,
  MpsValidation,
  MpsZone,
} from './mps.models';

export const HORIZON: MpsHorizon = {
  id: 'h1',
  code: 'MPS-1',
  name: 'Main horizon',
  is_active: true,
  horizon_start: '2028-02-07',
  horizon_end: '2028-04-02',
  anchor_date: '2028-02-07',
  bucket_granularity: 'Weekly',
  frozen_time_fence_days: 7,
  slushy_time_fence_days: 14,
  liquid_time_fence_days: 35,
  net_demand_consumption_rule: 'MaxOfForecastOrActual',
  consumption_backward_buckets: 1,
  consumption_forward_buckets: 1,
  working_calendar_id: null,
  last_import_at: null,
  last_recalculated_at: '2028-02-01T08:00:00+00:00',
  released_at: null,
};

export const SCHEDULE: MpsSchedule = {
  id: 's1',
  horizon_id: 'h1',
  mfg_item_id: 'i1',
  product_id: 'p1',
  warehouse_id: 'w1',
  warehouse_name: 'Main warehouse',
  lot_sizing_policy: 'LotForLot',
  fixed_order_qty: 0,
  eoq_qty: 0,
  period_order_buckets: 1,
  minimum_order_qty: 0,
  order_multiple_qty: 0,
  lead_time_days: 3,
  safety_stock_qty: 10,
  initial_on_hand_qty: 30,
  net_demand_consumption_rule: null,
  sales_quota_share_pct: 0,
  status: 'Draft',
  item_code: 'FG-1',
  item_name: 'Finished good',
  uom: 'pcs',
};

const ZONES: MpsZone[] = ['Frozen', 'Slushy', 'Slushy', 'Liquid'];

export function column(index: number, zone: MpsZone = ZONES[index] ?? 'Liquid'): MpsColumn {
  return {
    index,
    period_start: `2028-02-${String(7 + index * 7).padStart(2, '0')}`,
    period_end: `2028-02-${String(13 + index * 7).padStart(2, '0')}`,
    working_days: 5,
    time_fence_zone: zone,
  };
}

export function bucket(index: number, patch: Partial<MpsBucket> = {}): MpsBucket {
  const zone = ZONES[index] ?? 'Liquid';

  return {
    id: `b${index}`,
    schedule_id: 's1',
    bucket_index: index,
    period_start: column(index).period_start,
    period_end: column(index).period_end,
    working_days_count: 5,
    time_fence_zone: zone,
    is_frozen: zone === 'Frozen',
    is_manually_locked: false,
    forecast_demand_qty: 70,
    forecast_is_manual: false,
    firm_sales_order_qty: 20,
    consumed_forecast_qty: 20,
    net_demand_qty: 70,
    suggested_mps_receipt_qty: 50,
    confirmed_mps_receipt_qty: 50,
    confirmed_is_manual: false,
    projected_available_balance_pab: 10,
    available_to_promise_atp: 30,
    override_reason: null,
    released_at: null,
    ...patch,
  };
}

export function row(
  patch: Partial<MpsBucket>[] = [],
  schedule: Partial<MpsSchedule> = {},
): MpsMatrixRow {
  return {
    schedule: { ...SCHEDULE, ...schedule },
    cells: [0, 1, 2, 3].map((index) => bucket(index, patch[index] ?? {})),
  };
}

export const RCCP: MpsRccp = {
  work_centers: [
    {
      work_center_id: 'wc1',
      work_center_name: 'Press',
      peak_load_pct: 127.5,
      overloaded_buckets: 1,
      buckets: [
        {
          period_start: '2028-02-07',
          period_end: '2028-02-13',
          available_hours: 40,
          required_hours: 20,
          load_pct: 50,
          is_overloaded: false,
        },
        {
          period_start: '2028-02-14',
          period_end: '2028-02-20',
          available_hours: 40,
          required_hours: 51,
          load_pct: 127.5,
          is_overloaded: true,
        },
      ],
    },
  ],
  overloaded_buckets: 1,
  generated_at: '2028-02-01T08:00:00+00:00',
};

export function matrix(rows: MpsMatrixRow[] = [row()]): MpsMatrix {
  return {
    horizon: HORIZON,
    columns: [0, 1, 2, 3].map((index) => column(index)),
    rows,
    rccp: RCCP,
  };
}

export const VALIDATION: MpsValidation = {
  can_release: true,
  requires_acknowledgement: true,
  blocking: [],
  receipts: { buckets: 3, quantity: 240, items: 1 },
  negative_pab: [{ schedule_id: 's1', item_code: 'FG-1', period_start: '2028-02-07', pab: -30 }],
  below_safety_stock: [],
  rccp_overloads: [
    {
      work_center_id: 'wc1',
      work_center_name: 'Press',
      period_start: '2028-02-14',
      load_pct: 127.5,
    },
  ],
};
