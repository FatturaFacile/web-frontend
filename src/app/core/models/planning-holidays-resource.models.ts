import { ResourcePageQuery } from './resource.model';

/** DTOs of the `PLANNING_HOLIDAYS_PAGE` screen: responses follow the API contract, requests the fields the API accepts. */

export interface HolidaysQuery extends ResourcePageQuery {
  country?: 'CH' | 'IT';
  region?: string;
  municipality?: string;
  year?: number;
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

export interface RecalculateCapacitySnapshotsRequest {
  from: string;
  to: string;
}
