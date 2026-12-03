import { HttpErrorResponse } from '@angular/common/http';
import {
  PkgContainer,
  PkgContainerPayload,
  PkgDeclarationPayload,
  PkgDocumentType,
  PkgMovementPayload,
  PkgOptionItem,
  PkgOptions,
  PkgOptionsResponse,
  PkgPartnerProfile,
  PkgPartnerProfilePayload,
  PkgSpec,
  PkgTariff,
  PkgTariffPayload,
} from '@core';

/** Module key of the access rules, the feature flag and the menu. */
export const PACKAGING_MODULE = 'packaging_compliance';

/** Country that sells under the Swiss vRG schemes (SWICO, SENS, INOBAT, VetroSwiss); the Swiss fields stay editable in every country. */
export const SWISS_COUNTRY = 'CH';

/** Rows of the packaging levels are matched by this order when the API sends none. */
export const FALLBACK_LEVELS: readonly string[] = ['PRIMARY', 'SECONDARY', 'TERTIARY'];

/** Decimals the unit weight of a package is stored with. */
export const UNIT_WEIGHT_DECIMALS = 6;

// --- Outcome of a call ---

/** The refusal of the API (RFC 7807 problem): its code, the localised detail and the offending fields. */
export interface PkgProblem {
  code: string | null;
  detail: string | null;
  fields: string[];
}

interface ProblemBody {
  code?: string;
  detail?: string;
  message?: string;
  errors?: Record<string, string[]>;
}

export function problemOf(error: unknown): PkgProblem {
  const body: ProblemBody | null =
    error instanceof HttpErrorResponse && error.error !== null && typeof error.error === 'object'
      ? (error.error as ProblemBody)
      : null;
  const fieldErrors = Object.entries(body?.errors ?? {});
  const firstFieldError = fieldErrors[0]?.[1]?.[0] ?? null;
  const text = [body?.detail, body?.message].find((value) => !!value?.trim()) ?? firstFieldError;

  return {
    code: body?.code ?? null,
    detail: text ?? null,
    fields: fieldErrors.map(([field]) => field),
  };
}

// --- Dictionary keys of the enumerations ---

/** Kinds of enumeration whose value labels are seeded as `PKG.V.<KIND>.<VALUE>`. */
export type PkgEnumKind =
  | 'MATERIAL'
  | 'LEVEL'
  | 'SCHEME'
  | 'BASIS'
  | 'CONAI_STATUS'
  | 'DISPLAY'
  | 'CONTAINER'
  | 'ROLE'
  | 'MOVEMENT'
  | 'BILLING'
  | 'REGIME'
  | 'PERIOD'
  | 'FORM'
  | 'DECL_STATUS';

/** Dictionary key of the label of an enumeration value, for example `PKG.V.MATERIAL.STEEL`. */
export function enumKey(kind: PkgEnumKind, value: string): string {
  return `PKG.V.${kind}.${value}`;
}

/** Dictionary key of the label of a tariff code, for example `PKG.TARIFF.SWICO_1`. */
export function tariffKey(code: string): string {
  return `PKG.TARIFF.${code}`;
}

/** Label key of a tariff: the seeded key of a reference tariff, or its tariff code label. */
export function tariffLabelKey(tariff: Pick<PkgTariff, 'label_key' | 'tariff_code'>): string {
  return tariff.label_key !== null && tariff.label_key !== ''
    ? tariff.label_key
    : tariffKey(tariff.tariff_code);
}

// --- Options ---

const optionValue = (item: PkgOptionItem): string => (typeof item === 'string' ? item : item.value);

const optionValues = (items: readonly PkgOptionItem[] | null | undefined): string[] =>
  (items ?? []).map(optionValue);

/** Reduces every enumeration of the options answer to its plain values. */
export function optionsOf(response: PkgOptionsResponse): PkgOptions {
  return {
    country: response.country,
    currency: response.currency,
    materials: optionValues(response.materials),
    levels: optionValues(response.levels),
    schemes: optionValues(response.schemes),
    tariffBases: optionValues(response.tariff_bases),
    conaiStatuses: optionValues(response.conai_statuses),
    displayModes: optionValues(response.display_modes),
    containerKinds: optionValues(response.container_kinds),
    partnerRoles: optionValues(response.partner_roles),
    movementTypes: optionValues(response.movement_types),
    billingStatuses: optionValues(response.billing_statuses),
    depositRegimes: optionValues(response.deposit_regimes),
    periodTypes: optionValues(response.period_types),
    declarationForms: {
      IT: optionValues(response.declaration_forms?.IT),
      CH: optionValues(response.declaration_forms?.CH),
    },
    tariffCodes: {
      SWICO: optionValues(response.tariff_codes?.SWICO),
      SENS: optionValues(response.tariff_codes?.SENS),
      INOBAT: optionValues(response.tariff_codes?.INOBAT),
      VETROSWISS: optionValues(response.tariff_codes?.VETROSWISS),
    },
    containers: response.containers ?? [],
  };
}

/** Declaration forms of a country: IT forms or CH forms, the others have none. */
export function formsOf(options: PkgOptions | null, country: string): string[] {
  if (options === null) {
    return [];
  }
  return country === 'IT'
    ? options.declarationForms.IT
    : country === 'CH'
      ? options.declarationForms.CH
      : [];
}

/** True for the "no packaging material" choice. */
export function isNoMaterial(material: string | null): boolean {
  return material === null || material.trim() === '' || material.trim().toLowerCase() === 'none';
}

// --- Misc helpers ---

export function isoDate(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

export function parseIsoDate(value: string | null): Date | null {
  if (value === null || value === '') {
    return null;
  }
  const date = new Date(`${value.slice(0, 10)}T00:00:00`);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Colour of the status badge of a billing, declaration or CONAI status value. */
export function statusColor(value: string | null): string {
  const text = (value ?? '').toUpperCase();
  if (/OVERDUE|UNRETURNED|REJECT|CANCEL|ERROR/.test(text)) {
    return 'red';
  }
  if (/EXPORT|BILLED|SETTLED|CLOSED|PAID/.test(text)) {
    return 'green';
  }
  if (/FINAL|EMITTED|ISSUED/.test(text)) {
    return 'blue';
  }
  if (/PENDING|OPEN|PARTIAL/.test(text)) {
    return 'orange';
  }
  return 'default';
}

// --- Product packaging configurator ---

/** One level row of the configurator; a row without a material is not sent. */
export interface PkgSpecRow {
  level: string;
  material: string | null;
  units_per_package: number | null;
  packaging_unit_weight_kg: number | null;
  returnable_container_type_id: string | null;
  swico_sens_tariff_code_ch: string | null;
  inobat_battery_category_ch: string | null;
  vetroswiss_prs_code_ch: string | null;
  battery_weight_kg: number | null;
  units_subject_to_vrg: number | null;
  conai_paid_upstream: boolean;
}

export function blankRow(level: string): PkgSpecRow {
  return {
    level,
    material: null,
    units_per_package: 1,
    packaging_unit_weight_kg: null,
    returnable_container_type_id: null,
    swico_sens_tariff_code_ch: null,
    inobat_battery_category_ch: null,
    vetroswiss_prs_code_ch: null,
    battery_weight_kg: null,
    units_subject_to_vrg: null,
    conai_paid_upstream: false,
  };
}

/** One row per level, in the order of the levels of the API, filled with the stored specification. */
export function rowsOf(levels: readonly string[], specs: readonly PkgSpec[]): PkgSpecRow[] {
  const order = levels.length > 0 ? levels : FALLBACK_LEVELS;
  const known = new Map(specs.map((spec) => [spec.level, spec] as const));
  const extra = specs.filter((spec) => !order.includes(spec.level)).map((spec) => spec.level);

  return [...order, ...extra].map((level) => {
    const spec = known.get(level);
    return spec === undefined
      ? blankRow(level)
      : {
          level,
          material: spec.material,
          units_per_package: spec.units_per_package,
          packaging_unit_weight_kg: spec.packaging_unit_weight_kg,
          returnable_container_type_id: spec.returnable_container_type_id,
          swico_sens_tariff_code_ch: spec.swico_sens_tariff_code_ch,
          inobat_battery_category_ch: spec.inobat_battery_category_ch,
          vetroswiss_prs_code_ch: spec.vetroswiss_prs_code_ch,
          battery_weight_kg: spec.battery_weight_kg,
          units_subject_to_vrg: spec.units_subject_to_vrg,
          conai_paid_upstream: spec.conai_paid_upstream,
        };
  });
}

/** A row takes part in the specification when it names a material. */
export function isRowActive(row: PkgSpecRow): boolean {
  return row.material !== null && row.material.trim() !== '';
}

/** The levels sent to the API: only the rows with a material, empty numbers as the neutral value. */
export function specsOf(rows: readonly PkgSpecRow[]): PkgSpec[] {
  return rows.filter(isRowActive).map((row) => ({
    level: row.level,
    material: row.material,
    units_per_package: row.units_per_package ?? 1,
    packaging_unit_weight_kg: row.packaging_unit_weight_kg ?? 0,
    returnable_container_type_id: row.returnable_container_type_id,
    swico_sens_tariff_code_ch: blankToNull(row.swico_sens_tariff_code_ch),
    inobat_battery_category_ch: blankToNull(row.inobat_battery_category_ch),
    vetroswiss_prs_code_ch: blankToNull(row.vetroswiss_prs_code_ch),
    battery_weight_kg: row.battery_weight_kg,
    units_subject_to_vrg: row.units_subject_to_vrg,
    conai_paid_upstream: row.conai_paid_upstream,
  }));
}

function blankToNull(value: string | null): string | null {
  return value === null || value.trim() === '' ? null : value;
}

/** Why a row cannot be saved: empty means valid. */
export function rowIssues(row: PkgSpecRow, country: string): ('units' | 'weight' | 'swiss')[] {
  if (!isRowActive(row)) {
    return [];
  }
  const issues: ('units' | 'weight' | 'swiss')[] = [];
  if ((row.units_per_package ?? 0) <= 0) {
    issues.push('units');
  }
  if (row.packaging_unit_weight_kg === null || row.packaging_unit_weight_kg < 0) {
    issues.push('weight');
  }
  if (country === SWISS_COUNTRY && !isNoMaterial(row.material) && swissFieldsMissing(row)) {
    issues.push('swiss');
  }
  return issues;
}

/** In Switzerland a row needs the code of the scheme that applies to it: SWICO / SENS tariff, INOBAT category or VetroSwiss code. */
export function swissFieldsMissing(row: PkgSpecRow): boolean {
  return (
    blankToNull(row.swico_sens_tariff_code_ch) === null &&
    blankToNull(row.inobat_battery_category_ch) === null &&
    blankToNull(row.vetroswiss_prs_code_ch) === null
  );
}

export function isSpecValid(rows: readonly PkgSpecRow[], country: string): boolean {
  return rows.every((row) => {
    const issues = rowIssues(row, country);
    // The Swiss codes are a recommendation until the product is sold in Switzerland: only the numbers block the save.
    return issues.filter((issue) => issue !== 'swiss').length === 0;
  });
}

// --- Weight estimate (preview while the API estimate is on its way) ---

export interface PkgWeightLevel {
  level: string;
  material: string | null;
  packages: number;
  weight_kg: number;
}

export interface PkgWeightPreview {
  levels: PkgWeightLevel[];
  total_weight_kg: number;
}

/** Packages needed to hold `quantity` units: a started package counts as a whole one. */
export function packagesFor(quantity: number, unitsPerPackage: number | null): number {
  if (!(quantity > 0) || unitsPerPackage === null || !(unitsPerPackage > 0)) {
    return 0;
  }
  return Math.ceil(quantity / unitsPerPackage - 1e-9);
}

export function roundWeight(value: number): number {
  const factor = 10 ** UNIT_WEIGHT_DECIMALS;
  return Math.round(value * factor) / factor;
}

/** Local estimate of the packaging weight of `quantity` units; the server estimate (`POST packaging/estimate`) is authoritative. */
export function weightPreview(rows: readonly PkgSpecRow[], quantity: number): PkgWeightPreview {
  const levels = rows
    .filter((row) => isRowActive(row) && !isNoMaterial(row.material))
    .map((row) => {
      const packages = packagesFor(quantity, row.units_per_package);
      return {
        level: row.level,
        material: row.material,
        packages,
        weight_kg: roundWeight(packages * (row.packaging_unit_weight_kg ?? 0)),
      };
    });

  return {
    levels,
    total_weight_kg: roundWeight(levels.reduce((sum, level) => sum + level.weight_kg, 0)),
  };
}

// --- Partner environmental profile ---

export interface PkgProfileForm {
  conai_status: string | null;
  exemption_plafond_percentage: number | null;
  exemption_protocol_reference: string;
  exemption_valid_until: Date | null;
  display_mode: string | null;
}

export const DEFAULT_PROFILE_FORM: PkgProfileForm = {
  conai_status: null,
  exemption_plafond_percentage: null,
  exemption_protocol_reference: '',
  exemption_valid_until: null,
  display_mode: null,
};

export function profileFormOf(profile: PkgPartnerProfile | null): PkgProfileForm {
  return profile === null
    ? { ...DEFAULT_PROFILE_FORM }
    : {
        conai_status: profile.conai_status,
        exemption_plafond_percentage: profile.exemption_plafond_percentage,
        exemption_protocol_reference: profile.exemption_protocol_reference ?? '',
        exemption_valid_until: parseIsoDate(profile.exemption_valid_until),
        display_mode: profile.display_mode,
      };
}

/** The habitual exporter status (Mod. 6.5) is the only one that carries a plafond, a protocol and a validity date. */
export function isHabitualExporter(status: string | null): boolean {
  return status !== null && /EXPORT/i.test(status);
}

export function isProfileValid(form: PkgProfileForm): boolean {
  if (form.conai_status === null) {
    return false;
  }
  if (!isHabitualExporter(form.conai_status)) {
    return true;
  }
  const plafond = form.exemption_plafond_percentage;
  return plafond !== null && plafond >= 0 && plafond <= 100;
}

export function profilePayloadOf(form: PkgProfileForm): PkgPartnerProfilePayload {
  const exporter = isHabitualExporter(form.conai_status);
  return {
    conai_status: form.conai_status ?? '',
    exemption_plafond_percentage: exporter ? (form.exemption_plafond_percentage ?? 0) : 0,
    exemption_protocol_reference: exporter
      ? blankToNull(form.exemption_protocol_reference.trim())
      : null,
    exemption_valid_until:
      exporter && form.exemption_valid_until !== null ? isoDate(form.exemption_valid_until) : null,
    display_mode: form.display_mode,
  };
}

// --- Returnable movements ---

export interface PkgMovementForm {
  partner_id: string | null;
  partner_role: string | null;
  container_type_id: string | null;
  movement_type: string | null;
  quantity: number | null;
  document_date: Date | null;
  notes: string;
}

export function blankMovementForm(overrides: Partial<PkgMovementForm> = {}): PkgMovementForm {
  return {
    partner_id: null,
    partner_role: null,
    container_type_id: null,
    movement_type: null,
    quantity: null,
    document_date: new Date(),
    notes: '',
    ...overrides,
  };
}

export function isMovementValid(form: PkgMovementForm): boolean {
  const quantity = form.quantity;
  return (
    form.partner_id !== null &&
    form.partner_role !== null &&
    form.container_type_id !== null &&
    form.movement_type !== null &&
    quantity !== null &&
    quantity !== 0 &&
    // Only an adjustment may be negative.
    (quantity > 0 || form.movement_type === 'ADJUSTMENT')
  );
}

export function movementPayloadOf(
  form: PkgMovementForm,
  document: { type: PkgDocumentType; id: string } | null,
): PkgMovementPayload {
  return {
    partner_id: form.partner_id ?? '',
    partner_role: form.partner_role ?? '',
    container_type_id: form.container_type_id ?? '',
    movement_type: form.movement_type ?? '',
    quantity: form.quantity ?? 0,
    document_type: document?.type ?? null,
    document_id: document?.id ?? null,
    document_date: form.document_date === null ? null : isoDate(form.document_date),
    notes: blankToNull(form.notes.trim()),
  };
}

/** The option whose value is `wanted` (case insensitive), if the API offers it. */
export function findRole(roles: readonly string[], wanted: string): string | null {
  return roles.find((role) => role.toUpperCase() === wanted.toUpperCase()) ?? null;
}

/** The partner role of a carrier transfer: the option whose value is CARRIER, if the API offers it. */
export function carrierRole(roles: readonly string[]): string | null {
  return findRole(roles, 'CARRIER');
}

/** The movement type of a delivery of containers to the partner. */
export const DELIVERY_MOVEMENT = 'DELIVERY_OUT';

// --- Tariffs ---

export interface PkgTariffForm {
  country_iso: string | null;
  scheme: string | null;
  tariff_code: string;
  material: string | null;
  basis: string | null;
  rate_per_ton: number | null;
  rate_per_kg: number | null;
  rate_per_unit: number | null;
  currency: string;
  valid_from: Date | null;
  valid_to: Date | null;
  custom_label: string;
}

export function tariffFormOf(
  tariff: PkgTariff | null,
  country: string,
  currency: string,
): PkgTariffForm {
  return tariff === null
    ? {
        country_iso: country,
        scheme: null,
        tariff_code: '',
        material: null,
        basis: null,
        rate_per_ton: null,
        rate_per_kg: null,
        rate_per_unit: null,
        currency,
        valid_from: new Date(),
        valid_to: null,
        custom_label: '',
      }
    : {
        country_iso: tariff.country_iso,
        scheme: tariff.scheme,
        tariff_code: tariff.tariff_code,
        material: tariff.material,
        basis: tariff.basis,
        rate_per_ton: tariff.rate_per_ton,
        rate_per_kg: tariff.rate_per_kg,
        rate_per_unit: tariff.rate_per_unit,
        currency: tariff.currency,
        valid_from: parseIsoDate(tariff.valid_from),
        valid_to: parseIsoDate(tariff.valid_to),
        custom_label: tariff.custom_label ?? '',
      };
}

export function isTariffValid(form: PkgTariffForm): boolean {
  const range =
    form.valid_from !== null && (form.valid_to === null || form.valid_to >= form.valid_from);
  const hasRate =
    form.rate_per_ton !== null || form.rate_per_kg !== null || form.rate_per_unit !== null;
  return (
    form.country_iso !== null &&
    form.scheme !== null &&
    form.tariff_code.trim() !== '' &&
    form.basis !== null &&
    form.currency.trim().length === 3 &&
    hasRate &&
    range
  );
}

export function tariffPayloadOf(form: PkgTariffForm): PkgTariffPayload {
  return {
    country_iso: form.country_iso ?? '',
    scheme: form.scheme ?? '',
    tariff_code: form.tariff_code.trim(),
    material: form.material,
    basis: form.basis ?? '',
    rate_per_ton: form.rate_per_ton,
    rate_per_kg: form.rate_per_kg,
    rate_per_unit: form.rate_per_unit,
    currency: form.currency.trim().toUpperCase(),
    valid_from: form.valid_from === null ? '' : isoDate(form.valid_from),
    valid_to: form.valid_to === null ? null : isoDate(form.valid_to),
    custom_label: blankToNull(form.custom_label.trim()),
  };
}

// --- Container master ---

export interface PkgContainerForm {
  code: string;
  container_type: string | null;
  name: string;
  product_id: string | null;
  deposit_unit_value: number | null;
  currency: string;
  max_return_days: number | null;
  is_active: boolean;
}

export function containerFormOf(
  container: PkgContainer | null,
  currency: string,
): PkgContainerForm {
  return container === null
    ? {
        code: '',
        container_type: null,
        name: '',
        product_id: null,
        deposit_unit_value: null,
        currency,
        max_return_days: 30,
        is_active: true,
      }
    : {
        code: container.code,
        container_type: container.container_type,
        name: container.name,
        product_id: container.product_id,
        deposit_unit_value: container.deposit_unit_value,
        currency: container.currency,
        max_return_days: container.max_return_days,
        is_active: container.is_active,
      };
}

export function isContainerValid(form: PkgContainerForm): boolean {
  return (
    form.code.trim() !== '' &&
    form.container_type !== null &&
    form.name.trim() !== '' &&
    form.deposit_unit_value !== null &&
    form.deposit_unit_value >= 0 &&
    form.max_return_days !== null &&
    form.max_return_days >= 0 &&
    form.currency.trim().length === 3
  );
}

export function containerPayloadOf(form: PkgContainerForm): PkgContainerPayload {
  return {
    code: form.code.trim(),
    container_type: form.container_type ?? '',
    name: form.name.trim(),
    product_id: form.product_id,
    deposit_unit_value: form.deposit_unit_value ?? 0,
    currency: form.currency.trim().toUpperCase(),
    max_return_days: form.max_return_days ?? 0,
    is_active: form.is_active,
  };
}

// --- Declarations: period selector ---

/** How the period of a declaration is picked, derived from the period type value of the API. */
export type PkgPeriodKind = 'month' | 'quarter' | 'half' | 'year' | 'custom';

export function periodKindOf(periodType: string | null): PkgPeriodKind {
  const text = (periodType ?? '').toUpperCase();
  if (/MONTH/.test(text)) {
    return 'month';
  }
  if (/QUARTER|TRIMEST/.test(text)) {
    return 'quarter';
  }
  if (/HALF|SEMEST/.test(text)) {
    return 'half';
  }
  if (/YEAR|ANNUAL/.test(text)) {
    return 'year';
  }
  return 'custom';
}

/** Number of periods of a year for a period kind. */
export function periodCount(kind: PkgPeriodKind): number {
  return kind === 'month' ? 12 : kind === 'quarter' ? 4 : kind === 'half' ? 2 : 1;
}

/** First and last day (ISO) of the period `index` (1 based) of `year`. */
export function periodRange(
  kind: PkgPeriodKind,
  year: number,
  index: number,
): { start: string; end: string } {
  const months = kind === 'month' ? 1 : kind === 'quarter' ? 3 : kind === 'half' ? 6 : 12;
  const startMonth = kind === 'year' || kind === 'custom' ? 0 : (index - 1) * months;
  const start = new Date(year, startMonth, 1);
  const end = new Date(year, startMonth + months, 0);
  return { start: isoDate(start), end: isoDate(end) };
}

/** Name of a month (1 based) in the language of the user. */
export function monthName(month: number, locale: string): string {
  return new Intl.DateTimeFormat(locale, { month: 'long' }).format(new Date(2026, month - 1, 1));
}

export function declarationPayloadOf(
  country: string,
  form: string,
  periodType: string,
  start: string,
  end: string | null,
): PkgDeclarationPayload {
  return {
    country_iso: country,
    consortium_or_form_code: form,
    period_type: periodType,
    period_start: start,
    ...(end === null ? {} : { period_end: end }),
  };
}

/** File name of a downloaded declaration export. */
export function exportFileName(
  declaration: { consortium_or_form_code: string; period_start: string },
  format: string,
): string {
  return `${declaration.consortium_or_form_code}-${declaration.period_start}.${format}`.toLowerCase();
}

/** A declaration that was only saved: it can still be finalized and is not exported yet. */
export function isDraftDeclaration(status: string): boolean {
  return status.toUpperCase() === 'DRAFT';
}

/** Countries that have declaration forms. */
export const DECLARATION_COUNTRIES: readonly string[] = ['IT', 'CH'];
