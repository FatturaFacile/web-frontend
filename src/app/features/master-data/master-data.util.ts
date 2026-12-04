import { HttpErrorResponse } from '@angular/common/http';
import {
  ContactLegalType,
  MdmDetectPayload,
  MdmDuplicateMatch,
  MdmFieldValue,
  MdmMergePreviewPartner,
  MdmRegistryResult,
  MdmRegistryWarning,
} from '@core';

/** Module key of the access map (`MODULE_ACCESS`): finance and sales roles write, the readers of the books read. */
export const MASTER_DATA_MODULE = 'mdm';

/** Shortest text the registry search accepts. */
export const MDM_MIN_SEARCH_LENGTH = 3;

/** A duplicate at or above this score is shown as a probable duplicate (the API only returns matches above its own minimum). */
export const MDM_HIGH_SCORE = 90;

export const MDM_UNKNOWN_ERROR_KEY = 'MDM.UI.center.loadError';

// --- Outcomes of the writes ---

/** What a store write answers: the screens show the refusal of the API. */
export interface MdmOutcome {
  ok: boolean;
  /** Message of the refusal (detail of the problem), localised by the API. */
  message: string | null;
  status: number | null;
}

export const MDM_OK: MdmOutcome = { ok: true, message: null, status: null };

/** The refusal carried by an HTTP error: the detail of the RFC 7807 problem, or the first validation error. */
export function failureOf(error: unknown): MdmOutcome {
  if (!(error instanceof HttpErrorResponse)) {
    return { ok: false, message: null, status: null };
  }
  const body: unknown = error.error;
  const record = body !== null && typeof body === 'object' ? (body as Record<string, unknown>) : {};
  const detail = typeof record['detail'] === 'string' ? record['detail'] : null;
  const message = typeof record['message'] === 'string' ? record['message'] : null;

  return { ok: false, message: detail ?? message, status: error.status };
}

// --- Registry search ---

/** The text is long enough to be sent to the registries. */
export function canSearchRegistry(term: string): boolean {
  return term.trim().length >= MDM_MIN_SEARCH_LENGTH;
}

/** The registries that did not answer, as `{registry}` parameters of the warning messages. */
export function warningKey(warning: MdmRegistryWarning): string {
  return warning.reason === 'circuit_open'
    ? 'MDM.UI.registry.warning.circuitOpen'
    : 'MDM.UI.registry.warning.unavailable';
}

/** Translation key of the registry name shown in the warnings (`ch` and `it` are the registry families of the API). */
export function registryNameKey(registry: string): string {
  return registry === 'ch' ? 'MDM.UI.registry.registryName.ch' : 'MDM.UI.registry.registryName.it';
}

/** The identifier line of a result card: the UID, the VAT number or the EU VAT number. */
export function registryIdentifier(result: MdmRegistryResult): string | null {
  return (
    result.uid_che_number ??
    (result.italian_vat_number ? `IT${result.italian_vat_number}` : null) ??
    result.eu_vat_number ??
    result.tax_code_codice_fiscale
  );
}

/** "Via Roma 1, 20100 Milano (MI)" — the registered office on one line. */
export function addressLine(result: MdmRegistryResult): string {
  const a = result.registered_address;
  const street = [a.street, a.house_number].filter(Boolean).join(' ');
  const city = [a.postal_code, a.city].filter(Boolean).join(' ');
  const region = a.region ? ` (${a.region})` : '';

  return [street, `${city}${region}`.trim()].filter((part) => part !== '').join(', ');
}

// --- Autofill of the client form ---

/** The controls of the client form that a registry result can fill. */
export type AutofillControl =
  | 'company_name'
  | 'legal_type'
  | 'country'
  | 'vat_number'
  | 'fiscal_code'
  | 'uid_number'
  | 'sdi_code'
  | 'pec';

export type AutofillAddressControl = 'street' | 'house_number' | 'postal_code' | 'city' | 'state_canton';

export type AutofillControls = Partial<Record<Exclude<AutofillControl, 'legal_type'>, string>> & {
  legal_type?: ContactLegalType;
};

/** What a registry result writes into the form, and the metadata saved with the partner. */
export interface RegistryAutofill {
  controls: AutofillControls;
  address: Partial<Record<AutofillAddressControl, string>>;
  /** Certified registry metadata sent with the partner payload. */
  registry: {
    registry_source: MdmRegistryResult['registry_source'];
    rea_number_province: string | null;
    share_capital: number | null;
    legal_form: MdmRegistryResult['legal_form'];
    vat_active_status: MdmRegistryResult['vat_active_status'];
    registry_last_verified_at: string;
  };
  /** Keys of every control that was filled, for the highlight (address controls are prefixed `address.`). */
  filled: string[];
}

/** The VAT number in the form of the partner country: digits for Italy, UID with MWST for a VAT-liable Swiss company, EU number otherwise. */
export function vatNumberOf(result: MdmRegistryResult): string | null {
  if (result.italian_vat_number) {
    return result.italian_vat_number;
  }
  if (result.uid_che_number && result.vat_active_status === 'Active') {
    return `${result.uid_che_number} MWST`;
  }

  return result.eu_vat_number;
}

export function countryOf(result: MdmRegistryResult): string | null {
  const iso = result.registered_address.country_iso;
  if (iso) {
    return iso.toUpperCase();
  }
  if (result.uid_che_number) {
    return 'CH';
  }

  return result.italian_vat_number ? 'IT' : null;
}

/**
 * What a registry result writes into the client form: a value the registry did not certify is left alone, never blanked.
 * The legal name is only written when the registry delivered one (VIES often answers with a blank name).
 */
export function registryAutofill(result: MdmRegistryResult, verifiedAt: Date = new Date()): RegistryAutofill {
  const controls: AutofillControls = {};
  const address: Partial<Record<AutofillAddressControl, string>> = {};
  const set = (key: Exclude<AutofillControl, 'legal_type'>, value: string | null | undefined): void => {
    if (value !== null && value !== undefined && value.trim() !== '') {
      controls[key] = value.trim();
    }
  };

  set('company_name', result.legal_name);
  set('country', countryOf(result));
  set('uid_number', result.uid_che_number);
  set('vat_number', vatNumberOf(result));
  set('fiscal_code', result.tax_code_codice_fiscale);
  set('sdi_code', result.sdi_recipient_code);
  set('pec', result.pec_address);
  if (controls.company_name !== undefined) {
    controls.legal_type = 'company';
  }

  const a = result.registered_address;
  const addressValues: Record<AutofillAddressControl, string | null> = {
    street: a.street,
    house_number: a.house_number,
    postal_code: a.postal_code,
    city: a.city,
    state_canton: a.region,
  };
  for (const [key, value] of Object.entries(addressValues) as [AutofillAddressControl, string | null][]) {
    if (value !== null && value.trim() !== '') {
      address[key] = value.trim();
    }
  }

  return {
    controls,
    address,
    registry: {
      registry_source: result.registry_source,
      rea_number_province: result.rea_number_and_province,
      share_capital: result.share_capital === null ? null : Number(result.share_capital),
      legal_form: result.legal_form,
      vat_active_status: result.vat_active_status,
      registry_last_verified_at: verifiedAt.toISOString(),
    },
    filled: [...Object.keys(controls), ...Object.keys(address).map((key) => `address.${key}`)],
  };
}

// --- Duplicate detection ---

/** The key fields of the form that decide whether a partner is a duplicate. */
export interface DuplicateKeys {
  company_name: string;
  first_name: string;
  last_name: string;
  vat_number: string;
  uid_number: string;
  fiscal_code: string;
  iban: string;
  email: string;
  phone: string;
  type: string;
  country: string;
}

/** The detection payload: empty fields are dropped; null when no key field is filled (nothing to compare). */
export function detectPayloadOf(
  keys: DuplicateKeys,
  excludePartnerId: string | null,
  persist = false,
): MdmDetectPayload | null {
  const payload: MdmDetectPayload = {};
  const compared: (keyof DuplicateKeys)[] = [
    'company_name',
    'first_name',
    'last_name',
    'vat_number',
    'uid_number',
    'fiscal_code',
    'iban',
    'email',
    'phone',
  ];
  let any = false;
  for (const key of compared) {
    const value = keys[key].trim();
    if (value !== '') {
      payload[key] = value;
      any = true;
    }
  }
  if (!any) {
    return null;
  }
  payload.type = keys.type;
  payload.country = keys.country.trim().length === 2 ? keys.country.trim().toUpperCase() : null;
  if (excludePartnerId !== null) {
    payload.exclude_partner_id = excludePartnerId;
  }
  if (persist) {
    payload.persist = true;
  }

  return payload;
}

/** Whether two detection payloads would give the same answer (so the screen does not ask again). */
export function sameDetection(a: MdmDetectPayload | null, b: MdmDetectPayload | null): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** `Similarity {score}%` parameter: the score rounded to a whole percent. */
export function scoreLabel(match: Pick<MdmDuplicateMatch, 'similarity_score_percentage'>): number {
  return Math.round(match.similarity_score_percentage);
}

export function isProbableDuplicate(match: Pick<MdmDuplicateMatch, 'similarity_score_percentage'>): boolean {
  return match.similarity_score_percentage >= MDM_HIGH_SCORE;
}

/** Ids of the review queue candidates recorded by a pre-save detection. */
export function candidateIdsOf(matches: readonly MdmDuplicateMatch[]): string[] {
  return matches.map((m) => m.candidate_id).filter((id): id is string => id !== null);
}

// --- Merge wizard ---

/** Fields compared in the wizard, in the order of the matrix (the API sends the same list). */
export const MDM_WIZARD_FIELDS = [
  'company_name',
  'first_name',
  'last_name',
  'legal_type',
  'legal_form',
  'country',
  'vat_number',
  'uid_number',
  'fiscal_code',
  'eori_number',
  'sdi_code',
  'pec',
  'email',
  'phone',
  'iban',
  'qr_iban',
  'payment_terms_days',
  'payment_term_id',
  'price_list_id',
  'document_language',
  'default_incoterm',
  'rea_number_province',
  'share_capital',
  'vat_active_status',
  'registry_source',
  'registry_last_verified_at',
] as const;

export function isBlank(value: MdmFieldValue | undefined): boolean {
  return value === null || value === undefined || String(value).trim() === '';
}

/** One row of the comparison matrix: the value of each partner and whether they differ. */
export interface ConflictRow {
  field: string;
  values: Record<string, MdmFieldValue>;
  /** At least two partners hold a different non-empty value. */
  conflict: boolean;
  /** Some partner holds a value, all partners together. */
  hasValue: boolean;
}

/** The comparison matrix of the partners, every mergeable field in the order of the wizard. */
export function conflictRows(partners: readonly MdmMergePreviewPartner[]): ConflictRow[] {
  return MDM_WIZARD_FIELDS.map((field) => {
    const values: Record<string, MdmFieldValue> = {};
    for (const entry of partners) {
      values[entry.partner.id] = entry.fields[field] ?? null;
    }
    const filled = Object.values(values).filter((value) => !isBlank(value)).map(String);

    return {
      field,
      values,
      conflict: new Set(filled).size > 1,
      hasValue: filled.length > 0,
    };
  }).filter((row) => row.hasValue);
}

/**
 * The choice of the user as the `field_resolutions` of the API: only the fields where the chosen partner is not the survivor
 * (the survivor keeps its own value by default), and only when the chosen partner has a value (an empty value never wipes a field).
 */
export function fieldResolutions(
  rows: readonly ConflictRow[],
  choices: Readonly<Record<string, string>>,
  survivorId: string,
): Record<string, string> {
  const resolutions: Record<string, string> = {};
  for (const row of rows) {
    const chosen = choices[row.field];
    if (chosen !== undefined && chosen !== survivorId && !isBlank(row.values[chosen])) {
      resolutions[row.field] = chosen;
    }
  }

  return resolutions;
}

/** Default choice of every conflicting field: the survivor's value when it has one, otherwise the first partner that has one. */
export function defaultChoices(rows: readonly ConflictRow[], survivorId: string): Record<string, string> {
  const choices: Record<string, string> = {};
  for (const row of rows) {
    if (!row.conflict) {
      continue;
    }
    choices[row.field] = !isBlank(row.values[survivorId])
      ? survivorId
      : (Object.keys(row.values).find((id) => !isBlank(row.values[id])) ?? survivorId);
  }

  return choices;
}

/** Takes every conflicting field from one partner (a partner without a value for a field keeps the survivor's choice). */
export function takeAllFrom(
  rows: readonly ConflictRow[],
  partnerId: string,
  current: Readonly<Record<string, string>>,
): Record<string, string> {
  const choices: Record<string, string> = { ...current };
  for (const row of rows) {
    if (row.conflict && !isBlank(row.values[partnerId])) {
      choices[row.field] = partnerId;
    }
  }

  return choices;
}

/** Count of the fields that come from a partner other than the survivor. */
export function takenFromOthers(resolutions: Readonly<Record<string, string>>): number {
  return Object.keys(resolutions).length;
}

/** Documents of a partner that a merge moves (invoices, orders, ledger entries, other links). */
export function movedDocuments(partner: MdmMergePreviewPartner): number {
  const d = partner.linked_documents;

  return d.invoices + d.orders + d.ledger_entries + d.other;
}

/** Display text of a field value in the matrix. */
export function displayValue(value: MdmFieldValue | undefined): string {
  return isBlank(value) ? '' : String(value);
}

/** Percent of the score for the progress bar, clamped to 0-100. */
export function scorePercent(score: number): number {
  return Math.max(0, Math.min(100, Math.round(score)));
}

/** `table.column` references of an audit record, summed per table for the details drawer. */
export function referenceRows(references: Readonly<Record<string, number>>): { reference: string; count: number }[] {
  return Object.entries(references)
    .map(([reference, count]) => ({ reference, count }))
    .sort((a, b) => b.count - a.count || a.reference.localeCompare(b.reference));
}
