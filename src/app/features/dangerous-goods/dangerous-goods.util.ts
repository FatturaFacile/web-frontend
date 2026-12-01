import { HttpErrorResponse } from '@angular/common/http';
import {
  AdrCategoryRow,
  AdrDeliveryStatus,
  AdrEvaluation,
  AdrGhsPictogram,
  AdrProfile,
  AdrProfilePayload,
  AdrQuantityBasis,
  AdrSdsRevision,
  AdrSdsStatus,
  AdrSdsTrigger,
  AdrSeverity,
  AdrSignalWord,
  AdrUnEntry,
} from '@core';

/** Module key of the access rules, the feature flag and the menu. */
export const DANGEROUS_GOODS_MODULE = 'dangerous_goods';

/** Points above which the full ADR applies (ADR 1.1.3.6); the API sends the threshold, this is the fallback of the gauge. */
export const ADR_POINTS_THRESHOLD = 1000;

// --- Outcome of a call ---

/** The refusal of the API (RFC 7807 problem): its code, the localised detail and the offending values. */
export interface AdrProblem {
  code: string | null;
  detail: string | null;
  fields: string[];
  context: Record<string, unknown>;
}

interface ProblemBody {
  code?: string;
  detail?: string;
  message?: string;
  errors?: Record<string, string[]>;
  context?: Record<string, unknown>;
}

export function problemOf(error: unknown): AdrProblem {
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
    context: body?.context ?? {},
  };
}

// --- Gauge of the 1,000 point rule ---

export type AdrGaugeStatus = 'normal' | 'active' | 'exception';

export interface AdrGauge {
  /** Share of the threshold already used, capped at 100 for the progress bar. */
  percent: number;
  /** Green below 80%, amber from 80% up to the threshold, red above it (the full ADR applies). */
  status: AdrGaugeStatus;
  /** Colour of the status for tags and text. */
  color: 'green' | 'orange' | 'red';
  overThreshold: boolean;
}

/** State of the gauge for the points of a transport unit: the threshold itself is still exempt. */
export function gaugeOf(
  points: number,
  threshold = ADR_POINTS_THRESHOLD,
  requiresFullAdr = false,
): AdrGauge {
  const safeThreshold = threshold > 0 ? threshold : ADR_POINTS_THRESHOLD;
  const ratio = Math.max(0, points) / safeThreshold;
  const overThreshold = requiresFullAdr || points > safeThreshold;

  if (overThreshold) {
    return {
      percent: Math.min(100, Math.round(ratio * 100)),
      status: 'exception',
      color: 'red',
      overThreshold: true,
    };
  }

  return ratio >= 0.8
    ? { percent: Math.round(ratio * 100), status: 'active', color: 'orange', overThreshold: false }
    : { percent: Math.round(ratio * 100), status: 'normal', color: 'green', overThreshold: false };
}

/** Categories of the breakdown that carry a line, in category order. */
export function usedCategories(rows: readonly AdrCategoryRow[]): AdrCategoryRow[] {
  return rows.filter((row) => row.lines > 0).sort((a, b) => a.category - b.category);
}

/** "640" or "640.5": at most three decimals, no trailing zeros. */
export function numberText(value: number): string {
  return String(Math.round(value * 1000) / 1000);
}

/** The most restrictive code of the hierarchy B to (-), as the API ranks them. */
export const ADR_TUNNEL_HIERARCHY = [
  'B',
  'B/C',
  'B/D',
  'B/E',
  'C',
  'C/D',
  'C/E',
  'D',
  'D/E',
  'E',
  '-',
] as const;

export function tunnelRank(code: string | null): number {
  const clean = (code ?? '').replace(/[() ]/g, '').toUpperCase();
  const rank = (ADR_TUNNEL_HIERARCHY as readonly string[]).indexOf(clean);
  return rank === -1 ? ADR_TUNNEL_HIERARCHY.length : rank;
}

export function mostRestrictiveTunnel(codes: readonly (string | null)[]): string | null {
  const known = codes.filter((code) => tunnelRank(code) < ADR_TUNNEL_HIERARCHY.length);
  if (known.length === 0) {
    return null;
  }
  return (
    known
      .map((code) => (code ?? '').replace(/[() ]/g, '').toUpperCase())
      .sort((a, b) => tunnelRank(a) - tunnelRank(b))[0] ?? null
  );
}

/** Colour of a tunnel code badge: the restricted codes (B, C) in red, D in orange, E and (-) green. */
export function tunnelColor(code: string | null): string {
  const rank = tunnelRank(code);
  if (rank >= ADR_TUNNEL_HIERARCHY.length) {
    return 'default';
  }
  if (rank <= 3) {
    return 'red';
  }
  return rank <= 8 ? 'orange' : 'green';
}

// --- Summary of an evaluation ---

export interface AdrEvaluationView {
  blocked: boolean;
  fullAdr: boolean;
  errors: number;
  warnings: number;
  hasConditionalLoading: boolean;
  driverProblem: boolean;
  vehicleProblem: boolean;
}

export function viewOf(evaluation: AdrEvaluation | null): AdrEvaluationView {
  if (evaluation === null) {
    return {
      blocked: false,
      fullAdr: false,
      errors: 0,
      warnings: 0,
      hasConditionalLoading: false,
      driverProblem: false,
      vehicleProblem: false,
    };
  }
  return {
    blocked: evaluation.blocked,
    fullAdr: evaluation.points.requires_full_adr,
    errors: evaluation.warnings.filter((warning) => warning.severity === 'error').length,
    warnings: evaluation.warnings.filter((warning) => warning.severity !== 'error').length,
    hasConditionalLoading: evaluation.mixed_loading.has_conditional,
    driverProblem: evaluation.driver.checked && evaluation.driver.valid === false,
    vehicleProblem: evaluation.vehicle.checked && evaluation.vehicle.valid === false,
  };
}

export function severityColor(severity: AdrSeverity): string {
  return severity === 'error' ? 'red' : 'orange';
}

// --- UFI ---

/**
 * Live mask of the UFI input: upper case, only letters and digits, at most 16 characters, grouped by four with a dash (XXXX-XXXX-XXXX-XXXX).
 */
export function formatUfiInput(value: string): string {
  const compact = value
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 16);
  return (compact.match(/.{1,4}/g) ?? []).join('-');
}

/** The canonical UFI of an input (16 alphanumeric characters), null when it is not one. */
export function normalizeUfi(value: string | null | undefined): string | null {
  const compact = (value ?? '').toUpperCase().replace(/[\s-]+/g, '');
  return /^[A-Z0-9]{16}$/.test(compact) ? (compact.match(/.{4}/g) ?? []).join('-') : null;
}

/** An empty UFI is valid (the field is optional); a filled one needs the 16 characters. */
export function isUfiValid(value: string | null | undefined): boolean {
  return (value ?? '').trim() === '' || normalizeUfi(value) !== null;
}

// --- Product profile form ---

export interface AdrProfileForm {
  is_dangerous_good: boolean;
  adr_un_catalog_id: string | null;
  custom_technical_name_it: string;
  custom_technical_name_de: string;
  custom_technical_name_fr: string;
  custom_technical_name_en: string;
  net_explosive_mass_kg: number | null;
  density_kg_l: number | null;
  content_per_unit: number | null;
  content_unit: AdrQuantityBasis | null;
  is_limited_quantity: boolean;
  is_excepted_quantity: boolean;
  ghs_pictograms: AdrGhsPictogram[];
  signal_word: AdrSignalWord;
  hazard_statements: string[];
  precautionary_statements: string[];
  ufi_code: string;
  swiss_rpc_szid: string;
  cas_numbers: string;
  ec_numbers: string;
  storage_class_trgs510: string;
  suva_vkf_notes: string;
}

export function blankProfileForm(): AdrProfileForm {
  return {
    is_dangerous_good: false,
    adr_un_catalog_id: null,
    custom_technical_name_it: '',
    custom_technical_name_de: '',
    custom_technical_name_fr: '',
    custom_technical_name_en: '',
    net_explosive_mass_kg: null,
    density_kg_l: null,
    content_per_unit: null,
    content_unit: null,
    is_limited_quantity: false,
    is_excepted_quantity: false,
    ghs_pictograms: [],
    signal_word: 'none',
    hazard_statements: [],
    precautionary_statements: [],
    ufi_code: '',
    swiss_rpc_szid: '',
    cas_numbers: '',
    ec_numbers: '',
    storage_class_trgs510: '',
    suva_vkf_notes: '',
  };
}

/** Comma, semicolon or line separated list typed in a text field (CAS / EC numbers). */
export function splitList(text: string): string[] {
  return text
    .split(/[\s,;]+/)
    .map((item) => item.trim())
    .filter((item) => item !== '');
}

export function profileFormOf(profile: AdrProfile | null): AdrProfileForm {
  if (profile === null) {
    return blankProfileForm();
  }
  return {
    is_dangerous_good: profile.is_dangerous_good,
    adr_un_catalog_id: profile.adr_un_catalog_id,
    custom_technical_name_it: profile.custom_technical_name_it ?? '',
    custom_technical_name_de: profile.custom_technical_name_de ?? '',
    custom_technical_name_fr: profile.custom_technical_name_fr ?? '',
    custom_technical_name_en: profile.custom_technical_name_en ?? '',
    net_explosive_mass_kg: profile.net_explosive_mass_kg,
    density_kg_l: profile.density_kg_l,
    content_per_unit: profile.content_per_unit,
    content_unit: profile.content_unit,
    is_limited_quantity: profile.is_limited_quantity,
    is_excepted_quantity: profile.is_excepted_quantity,
    ghs_pictograms: [...profile.ghs_pictograms],
    signal_word: profile.signal_word,
    hazard_statements: [...profile.hazard_statements],
    precautionary_statements: [...profile.precautionary_statements],
    ufi_code: profile.ufi_code ?? '',
    swiss_rpc_szid: profile.swiss_rpc_szid ?? '',
    cas_numbers: profile.cas_numbers.join(', '),
    ec_numbers: profile.ec_numbers.join(', '),
    storage_class_trgs510: profile.storage_class_trgs510 ?? '',
    suva_vkf_notes: profile.suva_vkf_notes ?? '',
  };
}

const blankToNull = (value: string): string | null => (value.trim() === '' ? null : value.trim());

/** The body of the profile save: empty texts go as null, a product that is not dangerous drops its UN entry. */
export function profilePayloadOf(form: AdrProfileForm): AdrProfilePayload {
  const dangerous = form.is_dangerous_good;
  return {
    is_dangerous_good: dangerous,
    adr_un_catalog_id: dangerous ? form.adr_un_catalog_id : null,
    custom_technical_name_it: blankToNull(form.custom_technical_name_it),
    custom_technical_name_de: blankToNull(form.custom_technical_name_de),
    custom_technical_name_fr: blankToNull(form.custom_technical_name_fr),
    custom_technical_name_en: blankToNull(form.custom_technical_name_en),
    net_explosive_mass_kg: form.net_explosive_mass_kg,
    density_kg_l: form.density_kg_l,
    content_per_unit: form.content_per_unit,
    content_unit: form.content_per_unit === null ? null : form.content_unit,
    is_limited_quantity: dangerous && form.is_limited_quantity,
    is_excepted_quantity: dangerous && form.is_excepted_quantity,
    ghs_pictograms: form.ghs_pictograms,
    signal_word: form.signal_word,
    hazard_statements: form.hazard_statements,
    precautionary_statements: form.precautionary_statements,
    ufi_code: normalizeUfi(form.ufi_code),
    swiss_rpc_szid: blankToNull(form.swiss_rpc_szid),
    cas_numbers: splitList(form.cas_numbers),
    ec_numbers: splitList(form.ec_numbers),
    storage_class_trgs510: blankToNull(form.storage_class_trgs510),
    suva_vkf_notes: blankToNull(form.suva_vkf_notes),
  };
}

/** Why a profile cannot be saved yet: the code of the first problem, null when it can. */
export function profileProblem(
  form: AdrProfileForm,
  entry: AdrUnEntry | null,
): 'un_entry_required' | 'ufi_invalid' | 'lq_not_allowed' | null {
  if (!isUfiValid(form.ufi_code)) {
    return 'ufi_invalid';
  }
  if (form.is_dangerous_good && form.adr_un_catalog_id === null) {
    return 'un_entry_required';
  }
  if (
    form.is_dangerous_good &&
    form.is_limited_quantity &&
    entry !== null &&
    entry.lq_max_quantity === null
  ) {
    return 'lq_not_allowed';
  }
  return null;
}

// --- Safety data sheet revisions ---

export interface AdrSdsForm {
  language: string;
  version_number: string;
  revision_date: Date | null;
  effective_date: Date | null;
  reach_compliant: boolean;
  opchim_compliant: boolean;
  is_extended_sds: boolean;
  change_summary: string;
}

export function blankSdsForm(): AdrSdsForm {
  return {
    language: 'it',
    version_number: '',
    revision_date: new Date(),
    effective_date: null,
    reach_compliant: true,
    opchim_compliant: false,
    is_extended_sds: false,
    change_summary: '',
  };
}

export function isoDate(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

/** A revision can be published while it is a draft; an active or superseded one is history. */
export function canPublish(revision: AdrSdsRevision): boolean {
  return revision.status === 'draft';
}

export function sdsStatusColor(status: AdrSdsStatus): string {
  return status === 'active' ? 'green' : status === 'draft' ? 'blue' : 'default';
}

/** The active revision of each language of a product. */
export function activeByLanguage(
  revisions: readonly AdrSdsRevision[],
): Record<string, AdrSdsRevision> {
  const active: Record<string, AdrSdsRevision> = {};
  for (const revision of revisions) {
    if (revision.status === 'active') {
      active[revision.language] = revision;
    }
  }
  return active;
}

// --- Ledger ---

export function deliveryStatusColor(status: AdrDeliveryStatus): string {
  switch (status) {
    case 'delivered':
      return 'green';
    case 'sent':
      return 'cyan';
    case 'queued':
      return 'blue';
    case 'bounced':
      return 'orange';
    default:
      return 'red';
  }
}

export function triggerColor(trigger: AdrSdsTrigger): string {
  return trigger === 'revision_update_12m'
    ? 'purple'
    : trigger === 'manual_resend'
      ? 'gold'
      : 'geekblue';
}

/** First characters of a SHA-256 fingerprint for the table; the full value stays in the tooltip. */
export function shortHash(hash: string, length = 12): string {
  return hash.length > length ? `${hash.slice(0, length)}…` : hash;
}

/** The hazard class of a catalogue entry with its subsidiary labels: `8 (6.1)`. */
export function classText(entry: Pick<AdrUnEntry, 'hazard_class' | 'labels'>): string {
  const subsidiary = entry.labels.filter((label) => label !== entry.hazard_class);
  return subsidiary.length === 0
    ? entry.hazard_class
    : `${entry.hazard_class} (${subsidiary.join(', ')})`;
}
