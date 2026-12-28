import { ResourcePageQuery } from './resource.model';

/** DTOs of the `ADVENTURE_PARKS_SETUP_PAGE` screen: responses follow the API contract, requests the fields the API accepts. */

export interface Slot {
  id: string;
  start_time: string;
  end_time: string;
  duration_minutes: number;
  wristband_color: string;
  weekdays: number[] | null;
  is_active: boolean;
}

export interface CreateSlotRequest {
  start_time: string;
  end_time: string;
  wristband_color: 'RED' | 'BLUE' | 'GREEN' | 'YELLOW' | 'ORANGE' | 'PURPLE' | 'PINK' | 'WHITE';
  weekdays?: string[];
  is_active?: boolean;
}

export interface Workshop {
  id: string;
  code: string;
  duration_minutes: number;
  max_participants: number;
  price_per_student: number;
  is_active: boolean;
  name: string;
  name_translations: Record<string, string>;
  description_translations: Record<string, string>;
  is_standard: boolean;
}

export interface CreateWorkshopRequest {
  code: string;
  duration_minutes: number;
  max_participants: number;
  price_per_student: number | string;
  name_translations: unknown;
  description_translations?: unknown;
  is_active?: boolean;
}

export interface UpdateWorkshopRequest {
  duration_minutes: number;
  max_participants: number;
  price_per_student: number | string;
  name_translations: unknown;
  description_translations?: unknown;
  is_active?: boolean;
}

export interface PpeQuery extends ResourcePageQuery {
  search?: string;
  category?:
    | 'HARNESS'
    | 'LANYARD_LONGE'
    | 'CARABINER'
    | 'PULLEY'
    | 'ENERGY_ABSORBER'
    | 'HELMET'
    | 'COURSE_CABLE';
  size?: 'BABY' | 'JUNIOR' | 'ADULT' | 'XL' | 'UNIVERSAL';
  status?: 'AVAILABLE' | 'IN_USE' | 'MAINTENANCE_REQUIRED' | 'EXPIRED_BLOCKED' | 'DECOMMISSIONED';
}

export interface Ppe {
  id: string;
  serial_code: string;
  category: string;
  size: string;
  min_height_cm: number | null;
  max_height_cm: number | null;
  min_weight_kg: number | null;
  max_weight_kg: number | null;
  brand: string | null;
  model: string | null;
  batch_number: string | null;
  purchase_date: string | null;
  first_use_date: string | null;
  manufacturer_max_lifespan_date: string;
  rental_cycle_count: number;
  cumulative_usage_hours: number;
  last_inspection_date: string | null;
  next_inspection_due_date: string | null;
  status: string;
  blocked_reason: string | null;
  lifespan_remaining_days: number;
  lifespan_percent_used: number;
  is_assignable: boolean;
}

export interface UpdatePpeRequest {
  serial_code: string;
  category:
    | 'HARNESS'
    | 'LANYARD_LONGE'
    | 'CARABINER'
    | 'PULLEY'
    | 'ENERGY_ABSORBER'
    | 'HELMET'
    | 'COURSE_CABLE';
  size?: 'BABY' | 'JUNIOR' | 'ADULT' | 'XL' | 'UNIVERSAL';
  min_height_cm?: number;
  max_height_cm?: number;
  min_weight_kg?: number;
  max_weight_kg?: number;
  brand?: string;
  model?: string;
  batch_number?: string;
  purchase_date?: string;
  first_use_date?: string;
  manufacturer_max_lifespan_date: string;
  rental_cycle_count?: number;
  cumulative_usage_hours?: number | string;
  last_inspection_date?: string;
  next_inspection_due_date?: string;
  status?: 'AVAILABLE' | 'IN_USE' | 'MAINTENANCE_REQUIRED' | 'EXPIRED_BLOCKED' | 'DECOMMISSIONED';
  notes?: string;
}
