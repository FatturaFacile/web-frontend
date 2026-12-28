import { ResourcePageQuery } from './resource.model';

/** DTOs of the `PLANNING_HOLIDAYS_PAGE` screen: responses follow the API contract, requests the fields the API accepts. */

export interface HolidaysQuery extends ResourcePageQuery {
  country?: 'CH' | 'IT';
  region?: string;
  municipality?: string;
  year?: number;
}

export interface RpHoliday {
  date: string;
  name: string;
  day_fraction: number;
}

export interface RpLocalHoliday {
  id: string;
  country: string;
  region_code: string | null;
  municipality: string | null;
  month: number;
  day: number;
  year: number | null;
  name: string;
  day_fraction: number;
  is_generic: boolean;
}

export interface CreateLocalHolidayRequest {
  country: 'CH' | 'IT';
  region_code?: string;
  municipality?: string;
  month: number;
  day: number;
  year?: number;
  name: string;
  day_fraction?: number | string;
}

export interface RpSnapshot {
  id: string;
  employee_id: string;
  week_start_date: string;
  contractual_hours: number;
  leave_and_holiday_hours: number;
  net_available_hours: number;
  billable_booked_hours: number;
  billable_committed_hours: number;
  internal_booked_hours: number;
  tentative_booked_hours: number;
  utilization_rate_percent: number;
  department_id: string | null;
  cost_center_id: string | null;
}

export interface RecalculateCapacitySnapshotsRequest {
  from: string;
  to: string;
}

export interface RpRecalculation {
  weeks: number;
  snapshots: number;
}

export interface AllocationsQuery extends ResourcePageQuery {
  from?: string;
  to?: string;
  employee_id?: string;
  project_id?: string;
  booking_type?: 'SoftTentative' | 'HardCommitted';
}

export interface RpAllocation {
  id: string;
  project_id: string | null;
  project_name: string | null;
  wbs_node_id: string | null;
  wbs_node_title: string | null;
  employee_id: string;
  employee_name: string | null;
  role_id: string | null;
  booking_type: string;
  start_date: string;
  end_date: string;
  allocated_hours_per_day: number;
  total_allocated_hours: number;
  is_billable: boolean;
  crm_opportunity_id: string | null;
  crm_opportunity_name: string | null;
  is_overloaded: boolean;
  peak_load_percent: number;
  notes: string | null;
}

export interface RpActuals {
  allocation_id: string;
  employee_id: string;
  project_id: string | null;
  wbs_node_id: string | null;
  booking_type: string;
  start_date: string;
  end_date: string;
  planned_hours: number;
  actual_hours: number;
  actual_billable_hours: number;
  actual_approved_hours: number;
  variance_hours: number;
  remaining_hours: number;
  consumed_percent: number;
  expected_hours_to_date: number;
  behind_schedule: boolean;
  over_budget: boolean;
  as_of: string;
}
