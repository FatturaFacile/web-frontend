import {
  CARRIER_SENDER_FIELDS,
  CarrierConnection,
  CarrierConnectionPayload,
  CarrierDriverDefinition,
  CarrierRateRequest,
} from './carrier-connections.models';

export type FieldValues = Record<string, string>;

export interface CarrierFormValue {
  code: string;
  name: string;
  driver: string;
  contract_number: string;
  tracking_url_template: string;
  is_active: boolean;
  credentials: FieldValues;
  sender: FieldValues;
}

export interface CarrierRateForm {
  name: string;
  address: string;
  city: string;
  postal_code: string;
  country: string;
  packages_count: number | null;
  gross_weight_kg: number | null;
}

export const senderFieldKeys: readonly string[] = CARRIER_SENDER_FIELDS;

export const emptyCarrierForm = (): CarrierFormValue => ({
  code: '',
  name: '',
  driver: '',
  contract_number: '',
  tracking_url_template: '',
  is_active: true,
  credentials: {},
  sender: {},
});

export const emptyRateForm = (): CarrierRateForm => ({
  name: '',
  address: '',
  city: '',
  postal_code: '',
  country: 'CH',
  packages_count: 1,
  gross_weight_kg: 1,
});

/**
 * The form of an existing carrier. Secrets and stored credentials are never sent to the browser, so those fields start
 * empty (an empty field keeps the stored value); the settings the API shows (URL, service, label format, sender) are filled in.
 */
export function formOfCarrier(carrier: CarrierConnection): CarrierFormValue {
  const credentials: FieldValues = {};
  const shown: Record<string, string | null> = {
    base_url: carrier.base_url,
    service_code: carrier.service_code,
    label_format: carrier.label_format,
  };

  for (const [key, value] of Object.entries(shown)) {
    if (value) {
      credentials[key] = value;
    }
  }

  return {
    code: carrier.code,
    name: carrier.name,
    driver: carrier.driver,
    contract_number: carrier.contract_number ?? '',
    tracking_url_template: carrier.tracking_url_template ?? '',
    is_active: carrier.is_active,
    credentials,
    sender: { ...(carrier.sender ?? {}) },
  };
}

const filled = (values: FieldValues): FieldValues =>
  Object.fromEntries(Object.entries(values).filter(([, value]) => value.trim() !== ''));

/**
 * The request body. Only filled credentials are sent: on an update the API keeps the stored value of every credential left out,
 * and a driver that needs no credentials sends none. The code and the driver are fixed once the carrier exists.
 */
export function buildCarrierPayload(
  form: CarrierFormValue,
  definition: CarrierDriverDefinition | undefined,
  creating: boolean,
): CarrierConnectionPayload {
  const allowed = new Set(definition?.fields.map((field) => field.key) ?? []);
  const credentials: Record<string, unknown> = filled(
    Object.fromEntries(Object.entries(form.credentials).filter(([key]) => allowed.has(key))),
  );
  const sender = definition?.sender ? filled(form.sender) : {};

  if (Object.keys(sender).length > 0) {
    credentials['sender'] = sender;
  }

  const payload: CarrierConnectionPayload = {
    name: form.name.trim(),
    is_active: form.is_active,
    ...(form.contract_number.trim() ? { contract_number: form.contract_number.trim() } : {}),
    ...(form.tracking_url_template.trim()
      ? { tracking_url_template: form.tracking_url_template.trim() }
      : {}),
    ...(Object.keys(credentials).length > 0 ? { credentials } : {}),
  };

  return creating ? { code: form.code.trim(), driver: form.driver, ...payload } : payload;
}

/** Whether the form can be saved: a required credential may stay empty on an update when it is already stored. */
export function carrierFormValid(
  form: CarrierFormValue,
  definition: CarrierDriverDefinition | undefined,
  stored: readonly string[],
  creating: boolean,
): boolean {
  if (form.name.trim() === '' || definition === undefined) {
    return false;
  }

  if (creating && form.code.trim() === '') {
    return false;
  }

  return definition.fields.every(
    (field) =>
      !field.required ||
      (form.credentials[field.key] ?? '').trim() !== '' ||
      (!creating && stored.includes(field.key)),
  );
}

export function rateFormValid(form: CarrierRateForm): boolean {
  return (
    form.name.trim() !== '' &&
    form.address.trim() !== '' &&
    form.city.trim() !== '' &&
    form.postal_code.trim() !== '' &&
    /^[A-Za-z]{2}$/.test(form.country.trim())
  );
}

export function buildRateRequest(form: CarrierRateForm): CarrierRateRequest {
  return {
    recipient: {
      name: form.name.trim(),
      address: form.address.trim(),
      city: form.city.trim(),
      postal_code: form.postal_code.trim(),
      country: form.country.trim().toUpperCase(),
    },
    ...(form.packages_count ? { packages_count: form.packages_count } : {}),
    ...(form.gross_weight_kg !== null ? { gross_weight_kg: form.gross_weight_kg } : {}),
  };
}

/** The message of a failed call: the one the API sent (Laravel `message`), or null. */
export function errorMessageOf(error: unknown): string | null {
  const body = (error as { error?: { message?: unknown } } | null)?.error;

  return typeof body?.message === 'string' && body.message !== '' ? body.message : null;
}
