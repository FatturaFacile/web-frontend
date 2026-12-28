/** DTOs of the `ANALYTICAL_DRIVERS_PAGE` screen: responses follow the API contract, requests the fields the API accepts. */

export interface Driver {
  id?: string;
  code?: string;
  name?: string;
  driver_type?: string;
  unit?: string | null;
  is_system?: boolean;
  is_active?: boolean;
}

export interface CreateDriverRequest {
  code: string;
  name: string;
  driver_type:
    | 'AREA_SQM'
    | 'HEADCOUNT_FTE'
    | 'MACHINE_HOURS'
    | 'REVENUE_VOLUME'
    | 'FIXED_PERCENTAGE'
    | 'CUSTOM';
  unit?: string;
  is_active?: boolean;
}

export interface DriverValue {
  id?: string;
  allocation_driver_id?: string;
  analytical_center_id?: string;
  period_key?: string;
  value?: number;
}

export interface UpdateDriverValuesRequest {
  period_key: string;
  values: { analytical_center_id: string; value: number | string }[];
}

export interface Center {
  id?: string;
  parent_id?: string | null;
  code?: string;
  name?: string;
  name_translations?: Record<string, string> | null;
  center_type?: string;
  category?: string;
  path?: string;
  depth?: number;
  manager_user_id?: string | null;
  manager_name?: string | null;
  is_active?: boolean;
  valid_from?: string | null;
  valid_to?: string | null;
  default_profit_center_id?: string | null;
  default_project_id?: string | null;
  default_product_line_id?: string | null;
  default_cost_element_type?: string | null;
  metadata?: unknown | null;
}

export interface CenterRow {
  id?: string;
  parent_id?: string | null;
  code?: string;
  name?: string;
  center_type?: string;
  category?: string;
  depth?: number;
  path?: string;
  manager_user_id?: string | null;
  manager_name?: string | null;
  is_active?: boolean;
  valid_from?: string | null;
  valid_to?: string | null;
}
