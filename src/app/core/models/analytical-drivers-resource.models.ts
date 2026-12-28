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
