/** Contracts of the carrier connection endpoints of the inventory module (`/inventory/carrier-drivers`, `/inventory/carriers`). */

export type CarrierFieldType = 'text' | 'secret' | 'url' | 'select';

export interface CarrierFieldDefinition {
  key: string;
  type: CarrierFieldType;
  required: boolean;
  options?: string[];
}

export interface CarrierDriverDefinition {
  driver: string;
  name: string;
  fields: CarrierFieldDefinition[];
  /** Whether the driver needs the sender address (name, street, zip code, city, country). */
  sender: boolean;
  capabilities: { rates: boolean; cancel: boolean; label_formats: string[] };
}

export interface CarrierConnection {
  id: string;
  tenant_id: string | null;
  code: string;
  name: string;
  driver: string;
  contract_number: string | null;
  tracking_url_template: string | null;
  is_active: boolean;
  /** Names of the credential keys that are stored: the values never leave the server. */
  configured_credentials: string[];
  sender: Record<string, string> | null;
  base_url: string | null;
  service_code: string | null;
  label_format: string | null;
  created_at: string | null;
}

export interface CarrierConnectionPayload {
  code?: string;
  name?: string;
  driver?: string;
  contract_number?: string;
  tracking_url_template?: string;
  is_active?: boolean;
  credentials?: Record<string, unknown>;
}

export interface CarrierRateQuote {
  service_code: string;
  service_name: string;
  amount: string;
  currency: string;
  transit_days: number | null;
  estimated_delivery: string | null;
}

export interface CarrierRateRequest {
  recipient: {
    name: string;
    address: string;
    city: string;
    postal_code: string;
    country: string;
  };
  packages_count?: number;
  gross_weight_kg?: number;
}

export interface CarrierConnectionTest {
  ok: boolean;
  driver: string;
}

export const CARRIER_SENDER_FIELDS = [
  'name',
  'street',
  'zip_code',
  'city',
  'country_code',
  'phone',
  'email',
] as const;
