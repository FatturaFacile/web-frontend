import { HttpErrorResponse } from '@angular/common/http';
import {
  SvyAuthority,
  SvyCatalog,
  SvyCatalogSurvey,
  SvyColumnType,
  SvyField,
  SvyMapping,
  SvyObligation,
  SvyPlausibilityResult,
  SvyPlausibilityStatus,
  SvyProblem,
  SvyRun,
  SvyStatus,
  SvySurveyCode,
  SvyUnit,
} from '@core';

/** Module key of the access map (`MODULE_ACCESS`): finance roles write, the readers of the books read. */
export const STATISTICAL_SURVEYS_MODULE = 'statistical_surveys';

/** Largest receipt file the API accepts. */
export const SVY_RECEIPT_MAX_BYTES = 5 * 1024 * 1024;
export const SVY_RECEIPT_EXTENSIONS = ['pdf', 'xml', 'png', 'jpg', 'jpeg'] as const;
/** Value of the `accept` attribute of the receipt input. */
export const SVY_RECEIPT_ACCEPT = SVY_RECEIPT_EXTENSIONS.map((extension) => `.${extension}`).join(
  ',',
);

// --- Outcomes of the writes ---

/** What a store write answers: the screens show the refusal of the API. */
export interface SvyOutcome {
  ok: boolean;
  /** Code of the refusal when the API sent one, null on success. */
  code: string | null;
  /** Message of the refusal (detail of the problem), localised by the API. */
  message: string | null;
}

export const SVY_OK: SvyOutcome = { ok: true, code: null, message: null };

/** What a screen shows after a write: a success message or the refusal of the API. */
export interface SvyFeedback {
  type: 'success' | 'error';
  /** Translation key shown when the API sent no message. */
  key: string;
  /** Message of the API, preferred to the key when present. */
  text: string | null;
}

export const SVY_UNKNOWN_ERROR_KEY = 'STATSURVEY.UI.error.unknown';

export function problemOf(error: unknown): SvyProblem | null {
  if (!(error instanceof HttpErrorResponse)) {
    return null;
  }
  const body: unknown = error.error;
  return body !== null && typeof body === 'object' ? (body as SvyProblem) : null;
}

/** The outcome of a failed call: the most specific message of the problem details (detail, message, first field error, title). */
export function failureOf(error: unknown): SvyOutcome {
  const problem = problemOf(error);
  const firstFieldError = Object.values(problem?.errors ?? {})[0]?.[0] ?? null;
  const candidates = [problem?.detail, problem?.message, firstFieldError, problem?.title];
  const message = candidates.find((text) => typeof text === 'string' && text.trim() !== '') ?? null;
  return { ok: false, code: problem?.code ?? null, message };
}

/** Runs a write: the outcome carries the refusal instead of throwing into the template. */
export async function attempt(work: () => Promise<unknown>): Promise<SvyOutcome> {
  try {
    await work();
    return SVY_OK;
  } catch (error) {
    return failureOf(error);
  }
}

export function feedbackOf(outcome: SvyOutcome, successKey: string): SvyFeedback {
  return outcome.ok
    ? { type: 'success', key: successKey, text: null }
    : { type: 'error', key: SVY_UNKNOWN_ERROR_KEY, text: outcome.message };
}

// --- Values ---

export function blankToNull(value: string | null | undefined): string | null {
  const trimmed = (value ?? '').trim();
  return trimmed === '' ? null : trimmed;
}

/** The value a field shows and exports: the manual override when there is one, else the official rounded value. */
export function effectiveValue(
  field: Pick<SvyField, 'manual_override_value' | 'rounded_official_value'>,
): number | null {
  return field.manual_override_value ?? field.rounded_official_value;
}

/** Locale of the number and date formats of the language of the user (Swiss formats for the Swiss languages). */
export function intlLocale(language: string): string {
  switch (language) {
    case 'de':
      return 'de-CH';
    case 'fr':
      return 'fr-CH';
    case 'it':
      return 'it-CH';
    default:
      return 'en-CH';
  }
}

/** A value of a field in its unit: currency without cents noise, counts as integers, percent with one decimal. */
export function formatValue(
  value: number | null | undefined,
  unit: SvyUnit,
  language = 'en',
): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return '—';
  }
  const locale = intlLocale(language);
  switch (unit) {
    case 'CHF':
    case 'EUR':
      return new Intl.NumberFormat(locale, {
        style: 'currency',
        currency: unit,
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
      }).format(value);
    case 'COUNT':
      return new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(value);
    case 'PERCENT':
      return `${new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(value)} %`;
    case 'HOURS':
      return new Intl.NumberFormat(locale, {
        style: 'unit',
        unit: 'hour',
        unitDisplay: 'short',
        maximumFractionDigits: 2,
      }).format(value);
    case 'YEARS':
      return new Intl.NumberFormat(locale, {
        style: 'unit',
        unit: 'year',
        unitDisplay: 'short',
        maximumFractionDigits: 1,
      }).format(value);
    case 'FTE':
      return `${new Intl.NumberFormat(locale, { minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(value)} FTE`;
    default:
      return String(value);
  }
}

/** A cell of the drill-down table by the declared column type. */
export function formatCell(value: unknown, type: SvyColumnType, language = 'en'): string {
  if (value === null || value === undefined || value === '') {
    return '—';
  }
  const locale = intlLocale(language);
  switch (type) {
    case 'money': {
      const amount = typeof value === 'number' ? value : Number(value);
      return Number.isFinite(amount)
        ? new Intl.NumberFormat(locale, {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          }).format(amount)
        : String(value);
    }
    case 'number': {
      const amount = typeof value === 'number' ? value : Number(value);
      return Number.isFinite(amount)
        ? new Intl.NumberFormat(locale, { maximumFractionDigits: 4 }).format(amount)
        : String(value);
    }
    case 'date': {
      const date = new Date(String(value));
      return Number.isNaN(date.getTime())
        ? String(value)
        : new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(date);
    }
    default:
      return typeof value === 'object' ? JSON.stringify(value) : String(value);
  }
}

/** Numbers and money are right aligned. */
export function isNumericColumn(type: SvyColumnType): boolean {
  return type === 'number' || type === 'money';
}

/** A readable value of an unknown scalar (lineage summary, filter criteria). */
export function scalarText(value: unknown): string {
  if (value === null || value === undefined) {
    return '—';
  }
  if (Array.isArray(value)) {
    return value.map((item) => scalarText(item)).join(', ');
  }
  return typeof value === 'object' ? JSON.stringify(value) : String(value);
}

/** The entries of a free JSON object as key/text pairs (empty for anything that is not an object). */
export function entriesOf(value: unknown): { key: string; text: string }[] {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return [];
  }
  return Object.entries(value).map(([key, item]) => ({ key, text: scalarText(item) }));
}

// --- Colours, flags and severity ---

/** Flag emoji of an authority: Switzerland for UST/BFS, Italy for ISTAT. */
export function authorityFlag(authority: SvyAuthority): string {
  return authority === 'UST_BFS_CH' ? '🇨🇭' : '🇮🇹';
}

export function statusColor(status: SvyStatus): string {
  switch (status) {
    case 'ACKNOWLEDGED':
      return 'green';
    case 'SUBMITTED':
      return 'cyan';
    case 'VALIDATED':
      return 'blue';
    case 'PLAUSIBILITY_WARNING':
      return 'orange';
    case 'DRAFT_COMPILED':
      return 'geekblue';
    default:
      return 'default';
  }
}

export function plausibilityColor(status: SvyPlausibilityStatus): string {
  switch (status) {
    case 'PASSED':
      return 'green';
    case 'WARNINGS':
      return 'orange';
    default:
      return 'red';
  }
}

export function plausibilityAlertType(
  status: SvyPlausibilityStatus,
): 'success' | 'warning' | 'error' {
  switch (status) {
    case 'PASSED':
      return 'success';
    case 'WARNINGS':
      return 'warning';
    default:
      return 'error';
  }
}

export type DeadlineSeverity = 'done' | 'overdue' | 'critical' | 'warning' | 'ok';

/** Whether the obligation has been handed over to the authority (nothing is due any more). */
export function isHandedOver(status: SvyStatus): boolean {
  return status === 'SUBMITTED' || status === 'ACKNOWLEDGED';
}

/** How urgent a deadline is: overdue, within a week (critical), within 30 days (warning); handed over obligations are done. */
export function deadlineSeverity(
  obligation: Pick<SvyObligation, 'days_to_deadline' | 'is_overdue' | 'status'>,
): DeadlineSeverity {
  if (isHandedOver(obligation.status)) {
    return 'done';
  }
  if (obligation.is_overdue || obligation.days_to_deadline < 0) {
    return 'overdue';
  }
  if (obligation.days_to_deadline <= 7) {
    return 'critical';
  }
  if (obligation.days_to_deadline <= 30) {
    return 'warning';
  }
  return 'ok';
}

export function deadlineColor(severity: DeadlineSeverity): string {
  switch (severity) {
    case 'done':
      return 'green';
    case 'overdue':
      return 'red';
    case 'critical':
      return 'volcano';
    case 'warning':
      return 'orange';
    default:
      return 'default';
  }
}

// --- Workflow ---

/** The steps of the workflow shown in the cockpit: the warning status is a state of the draft step. */
export const SVY_WORKFLOW_STEPS: readonly SvyStatus[] = [
  'PENDING',
  'DRAFT_COMPILED',
  'VALIDATED',
  'SUBMITTED',
  'ACKNOWLEDGED',
];

export function workflowStepIndex(status: SvyStatus): number {
  return status === 'PLAUSIBILITY_WARNING' ? 1 : SVY_WORKFLOW_STEPS.indexOf(status);
}

/** The step of a warning is flagged; the others follow the NG-ZORRO default. */
export function workflowStepStatus(status: SvyStatus): 'process' | 'error' {
  return status === 'PLAUSIBILITY_WARNING' ? 'error' : 'process';
}

// --- Actions ---

/** A questionnaire can be compiled until it has been handed over to the authority. */
export function canCompile(obligation: Pick<SvyObligation, 'status'>): boolean {
  return !isHandedOver(obligation.status);
}

/** The official file can be downloaded once the latest run generated it. */
export function canDownload(obligation: Pick<SvyObligation, 'latest_run'>): boolean {
  return obligation.latest_run?.has_file === true;
}

/** The export is blocked while the plausibility checks fail (the API refuses it with a 422 too). */
export function isExportBlocked(
  run: Pick<SvyRun, 'plausibility_status'> & { export_blocked?: boolean },
): boolean {
  return run.export_blocked === true || run.plausibility_status === 'FAILED';
}

/** Warnings do not block the export, but the user confirms it. */
export function exportNeedsConfirmation(run: Pick<SvyRun, 'plausibility_status'>): boolean {
  return run.plausibility_status === 'WARNINGS';
}

// --- Plausibility ---

export interface PlausibilityGroups {
  errors: SvyPlausibilityResult[];
  warnings: SvyPlausibilityResult[];
  passed: SvyPlausibilityResult[];
}

export function groupPlausibility(
  results: readonly SvyPlausibilityResult[] | undefined,
): PlausibilityGroups {
  const groups: PlausibilityGroups = { errors: [], warnings: [], passed: [] };
  for (const result of results ?? []) {
    if (result.severity === 'ERROR') {
      groups.errors.push(result);
    } else if (result.severity === 'WARNING') {
      groups.warnings.push(result);
    } else {
      groups.passed.push(result);
    }
  }
  return groups;
}

/** Id of the element that holds the focus of a field of the questionnaire (the target of the jump links). */
export function fieldElementId(fieldCode: string): string {
  return `ss-field-${fieldCode.replace(/[^A-Za-z0-9_-]/g, '-')}`;
}

/** Index of the section that holds a field code, -1 when the run has no such field. */
export function sectionIndexOfField(run: Pick<SvyRun, 'sections'>, fieldCode: string): number {
  return (run.sections ?? []).findIndex((section) =>
    section.fields.some((field) => field.field_code === fieldCode),
  );
}

/** The field of a run by id. */
export function findField(
  run: Pick<SvyRun, 'sections'> | null,
  fieldId: string | null,
): SvyField | null {
  if (run === null || fieldId === null) {
    return null;
  }
  for (const section of run.sections ?? []) {
    const field = section.fields.find((candidate) => candidate.id === fieldId);
    if (field) {
      return field;
    }
  }
  return null;
}

/** Label key of every field code of a run (the jump links are named after the field). */
export function fieldLabelKeys(run: Pick<SvyRun, 'sections'> | null): Map<string, string> {
  const labels = new Map<string, string>();
  for (const section of run?.sections ?? []) {
    for (const field of section.fields) {
      labels.set(field.field_code, field.field_label_key);
    }
  }
  return labels;
}

// --- Manual override ---

export interface OverrideDraft {
  value: number | null;
  reason: string;
}

/** A value needs a reason (the audit trail of the official figure); clearing the override needs none. */
export function isOverrideValid(draft: OverrideDraft): boolean {
  return draft.value !== null && Number.isFinite(draft.value) && draft.reason.trim() !== '';
}

// --- Receipt file ---

export type ReceiptFileError = 'size' | 'type';

/** Why a receipt file cannot be uploaded (type pdf, xml, png or jpg; at most 5 MB), null when it can. */
export function receiptFileError(file: Pick<File, 'name' | 'size'>): ReceiptFileError | null {
  const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
  if (!(SVY_RECEIPT_EXTENSIONS as readonly string[]).includes(extension)) {
    return 'type';
  }
  return file.size > SVY_RECEIPT_MAX_BYTES ? 'size' : null;
}

// --- Dates ---

export function toIsoDate(date: Date): string {
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

/** Value of a `datetime-local` input for a moment ("YYYY-MM-DDTHH:mm"). */
export function toLocalDateTime(date: Date = new Date()): string {
  const hours = `${date.getHours()}`.padStart(2, '0');
  const minutes = `${date.getMinutes()}`.padStart(2, '0');
  return `${toIsoDate(date)}T${hours}:${minutes}`;
}

/** ISO 8601 instant of a `datetime-local` value, null when empty or invalid. */
export function localToIso(value: string | null | undefined): string | null {
  if (!value) {
    return null;
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

/** The years offered by the filters: two years back to the next one. */
export function yearOptions(now: Date = new Date()): number[] {
  const year = now.getFullYear();
  return [year + 1, year, year - 1, year - 2];
}

// --- Catalog ---

export function surveysOf(
  catalog: SvyCatalog | null,
  authority: SvyAuthority | null,
): SvyCatalogSurvey[] {
  const surveys = catalog?.surveys ?? [];
  return authority === null ? surveys : surveys.filter((survey) => survey.authority === authority);
}

export function surveyOf(
  catalog: SvyCatalog | null,
  code: SvySurveyCode | null,
): SvyCatalogSurvey | null {
  return catalog?.surveys.find((survey) => survey.survey_code === code) ?? null;
}

/** The authority that owns a survey (a survey belongs to exactly one). */
export function authorityOfSurvey(
  catalog: SvyCatalog | null,
  code: SvySurveyCode,
): SvyAuthority | null {
  return surveyOf(catalog, code)?.authority ?? null;
}

// --- Mapping rules ---

/** System default rules are maintained by the platform: they can be read but not changed or deleted. */
export function isMappingEditable(rule: Pick<SvyMapping, 'is_system_default'>): boolean {
  return !rule.is_system_default;
}

export type FilterJsonResult = { ok: true; value: Record<string, unknown> } | { ok: false };

/** The filter criteria typed as JSON: an empty text is an empty object, anything but an object is refused. */
export function parseFilterJson(text: string): FilterJsonResult {
  const trimmed = text.trim();
  if (trimmed === '') {
    return { ok: true, value: {} };
  }
  try {
    const parsed: unknown = JSON.parse(trimmed);
    return parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)
      ? { ok: true, value: parsed as Record<string, unknown> }
      : { ok: false };
  } catch {
    return { ok: false };
  }
}

export function stringifyFilter(value: Record<string, unknown> | null | undefined): string {
  return value === null || value === undefined || Object.keys(value).length === 0
    ? ''
    : JSON.stringify(value, null, 2);
}
