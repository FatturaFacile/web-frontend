/** Quality and maintenance (Area 10) executive dashboard returned by `GET /quality/area10/dashboard`. */
export interface Area10Dashboard {
  as_of: string;
  qms: {
    fpy_percent: number | null;
    inspections_completed: number;
    open_ncr_by_severity: { minor: number; major: number; critical: number };
    copq: { CHF: string; EUR: string };
    inspection_copq_total: number;
    active_8d: number;
    on_time_closure_rate: number | null;
    overdue_calibrations: number;
  };
  eam: {
    pm_compliance_percent: number | null;
    mttr_hours: number | null;
    mtbf_days: number | null;
    open_breakdown_work_orders: number;
    total_maintenance_cost: string;
  };
  alerts: {
    overdue_capa: { id: string; description: string; due_date: string }[];
    overdue_calibrations: { id: string; code: string; name: string; next_due_on: string }[];
    upcoming_preventive: { id: string; name: string; asset_id: string | null; next_due_date: string }[];
  };
}

export interface Area10Response {
  data: Area10Dashboard;
}
