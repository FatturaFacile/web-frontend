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
