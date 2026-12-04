import { HttpErrorResponse } from '@angular/common/http';
import {
  QMC_ACTION_STATUSES,
  QMC_ACTION_TYPES,
  QMC_CALIBRATION_STATUSES,
  QMC_CONDITION_DIRECTIONS,
  QMC_CONDITION_STATUSES,
  QMC_CRITICALITIES,
  QMC_DISPOSITIONS,
  QMC_EIGHT_D_KINDS,
  QMC_EIGHT_D_ORIGINS,
  QMC_EIGHT_D_STATUSES,
  QMC_INSPECTION_SCOPES,
  QMC_INSPECTION_STATUSES,
  QMC_INSPECTION_TYPES,
  QMC_MAINTENANCE_TYPES,
  QMC_NCR_STATUSES,
  QMC_NODE_TYPES,
  QMC_OPERATIONAL_STATUSES,
  QMC_OUTCOMES,
  QMC_PLAN_STATUSES,
  QMC_PLAN_STRATEGIES,
  QMC_RECURRENCE_UNITS,
  QMC_REFERENCE_TYPES,
  QMC_SAMPLING_METHODS,
  QMC_SEVERITIES,
  QMC_TRIGGER_TYPES,
  QMC_WO_KINDS,
  QMC_WO_PRIORITIES,
  QMC_WO_STATUSES,
  QmcAlert,
  QmcProblem,
  QmcResult,
} from '@core';

/** Module key of the access map (`MODULE_ACCESS`) and of the feature flag. */
export const QUALITY_MAINTENANCE_MODULE = 'quality_maintenance';

// --- Labels of the enumerations ---

/**
 * Every enumeration of the API and its values. The label of a value is the dictionary key `QMC.V.<GROUP>.<value>`, seeded by the API module
 * (`QualityMaintenanceCatalogTranslations`); this map is the single list of the keys the screens use.
 */
export const QMC_ENUM_VALUES = {
  PLAN_SCOPE: QMC_INSPECTION_SCOPES,
  PLAN_STATUS: QMC_PLAN_STATUSES,
  SAMPLING_METHOD: QMC_SAMPLING_METHODS,
  INSPECTION_TYPE: QMC_INSPECTION_TYPES,
  SEVERITY: QMC_SEVERITIES,
  INSPECTION_STATUS: QMC_INSPECTION_STATUSES,
  OUTCOME: QMC_OUTCOMES,
  REFERENCE_TYPE: QMC_REFERENCE_TYPES,
  NCR_STATUS: QMC_NCR_STATUSES,
  DISPOSITION: QMC_DISPOSITIONS,
  EIGHTD_ORIGIN: QMC_EIGHT_D_ORIGINS,
  EIGHTD_KIND: QMC_EIGHT_D_KINDS,
  EIGHTD_STATUS: QMC_EIGHT_D_STATUSES,
  ACTION_TYPE: QMC_ACTION_TYPES,
  ACTION_STATUS: QMC_ACTION_STATUSES,
  CALIBRATION_STATUS: QMC_CALIBRATION_STATUSES,
  CRITICALITY: QMC_CRITICALITIES,
  OPERATIONAL_STATUS: QMC_OPERATIONAL_STATUSES,
  NODE_TYPE: QMC_NODE_TYPES,
  STRATEGY: QMC_PLAN_STRATEGIES,
  MAINTENANCE_TYPE: QMC_MAINTENANCE_TYPES,
  TRIGGER_TYPE: QMC_TRIGGER_TYPES,
  RECURRENCE_UNIT: QMC_RECURRENCE_UNITS,
  DIRECTION: QMC_CONDITION_DIRECTIONS,
  READING_STATUS: QMC_CONDITION_STATUSES,
  WO_KIND: QMC_WO_KINDS,
  WO_STATUS: QMC_WO_STATUSES,
  PRIORITY: QMC_WO_PRIORITIES,
} as const;

export type QmcEnumGroup = keyof typeof QMC_ENUM_VALUES;

/** Dictionary key of the label of an enumeration value, for example `QMC.V.WO_KIND.breakdown`. */
export function qmcLabel(group: QmcEnumGroup, value: string | null | undefined): string {
  return `QMC.V.${group}.${value ?? ''}`;
}

/** Every label key of the enumerations (used by the translation spec). */
export function qmcEnumLabelKeys(): string[] {
  return (Object.keys(QMC_ENUM_VALUES) as QmcEnumGroup[]).flatMap((group) =>
    QMC_ENUM_VALUES[group].map((value) => qmcLabel(group, value)),
  );
}

/** Label keys of the alert types, answered by the API as `label_key` (`QMC.ALERT.<type>`). */
export const QMC_ALERT_TYPES = [
  'calibration_overdue',
  'breakdown_open',
  'capa_overdue',
  'eight_d_overdue',
  'condition_critical',
] as const;

// --- Colours of the tags ---

export const SEVERITY_COLORS: Record<string, string> = {
  minor: 'gold',
  major: 'orange',
  critical: 'red',
};
export const CRITICALITY_COLORS: Record<string, string> = {
  low: 'default',
  medium: 'blue',
  high: 'orange',
  critical: 'red',
};
export const PRIORITY_COLORS: Record<string, string> = CRITICALITY_COLORS;
export const OUTCOME_COLORS: Record<string, string> = {
  pass: 'green',
  warning_near_limit: 'orange',
  fail: 'red',
};
export const CALIBRATION_COLORS: Record<string, string> = {
  calibrated: 'green',
  due_soon: 'orange',
  overdue: 'red',
  out_of_service: 'default',
};
export const OPERATIONAL_COLORS: Record<string, string> = {
  operational: 'green',
  degraded: 'orange',
  under_maintenance: 'blue',
  breakdown: 'red',
  decommissioned: 'default',
};
export const INSPECTION_STATUS_COLORS: Record<string, string> = {
  pending: 'default',
  in_progress: 'blue',
  passed: 'green',
  conditionally_approved: 'orange',
  rejected: 'red',
};
export const WO_STATUS_COLORS: Record<string, string> = {
  draft: 'default',
  scheduled: 'blue',
  in_progress: 'processing',
  waiting_parts: 'orange',
  completed: 'green',
  verified: 'cyan',
  cancelled: 'default',
};
export const EIGHT_D_STATUS_COLORS: Record<string, string> = {
  open: 'blue',
  in_progress: 'processing',
  completed: 'green',
  verified: 'cyan',
  cancelled: 'default',
};
export const CONDITION_COLORS: Record<string, string> = {
  normal: 'green',
  warning: 'orange',
  critical: 'red',
};

export function colorOf(map: Record<string, string>, value: string | null | undefined): string {
  return map[value ?? ''] ?? 'default';
}

// --- Workflows ---

/** Steps of the workflow of a non-conformity (the extended status); `cancelled` is outside of it. */
export const NCR_WORKFLOW = [
  'draft',
  'open',
  'under_investigation',
  'containment_applied',
  'capa_in_progress',
  'verification',
  'closed',
] as const;

/** Index of the current step of the NCR workflow, -1 for a cancelled or unknown status. */
export function ncrStepIndex(status: string | null | undefined): number {
  return NCR_WORKFLOW.indexOf((status ?? '') as (typeof NCR_WORKFLOW)[number]);
}

/** The NCR can still be worked on. */
export function isNcrOpen(status: string | null | undefined): boolean {
  return status !== 'closed' && status !== 'cancelled';
}

/** The disciplines D1 to D8 of an 8D report. */
export const EIGHT_D_DISCIPLINES = [1, 2, 3, 4, 5, 6, 7, 8] as const;

/** Index (0 based) of the step of the nz-steps component for the current discipline, clamped to the eight disciplines. */
export function disciplineStepIndex(discipline: number | null | undefined): number {
  return Math.min(8, Math.max(1, discipline ?? 1)) - 1;
}

/** An 8D can be edited and advanced while it is open or in progress. */
export function isEightDActive(status: string | null | undefined): boolean {
  return status === 'open' || status === 'in_progress';
}

/** Work orders that still accept changes. */
export function isWorkOrderOpen(status: string | null | undefined): boolean {
  return (
    status === 'draft' ||
    status === 'scheduled' ||
    status === 'in_progress' ||
    status === 'waiting_parts'
  );
}

/** The actions the screen offers on a work order in the given status. */
export function workOrderActions(status: string | null | undefined): {
  start: boolean;
  waitParts: boolean;
  complete: boolean;
  verify: boolean;
  cancel: boolean;
  edit: boolean;
  tasks: boolean;
} {
  const open = isWorkOrderOpen(status);
  return {
    start: status === 'scheduled' || status === 'draft' || status === 'waiting_parts',
    waitParts: status === 'in_progress',
    complete: status === 'in_progress' || status === 'waiting_parts',
    verify: status === 'completed',
    cancel: open,
    edit: open,
    tasks: status === 'in_progress' || status === 'waiting_parts',
  };
}

/** Route (relative to the module) of the screen that shows the record an alert points to. */
export function alertRoute(alert: Pick<QmcAlert, 'type'>): string {
  switch (alert.type) {
    case 'calibration_overdue':
      return '/qmc/instruments';
    case 'breakdown_open':
      return '/qmc/work-orders';
    case 'capa_overdue':
      return '/qmc/ncrs';
    case 'eight_d_overdue':
      return '/qmc/eight-d';
    case 'condition_critical':
      return '/qmc/plans';
  }
}

// --- Numbers, texts and errors ---

/** A numeric form control (null when empty) as the API expects it. */
export function numberOrNull(value: number | string | null | undefined): number | null {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

/** An empty text is sent as null. */
export function textOrNull(value: string | null | undefined): string | null {
  const text = (value ?? '').trim();
  return text === '' ? null : text;
}

const UUID_PATTERN =
  /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

/** Pattern of the reference to a user or a record (the API keys are UUIDs). */
export const UUID_REGEX = UUID_PATTERN;

export function isUuid(value: string | null | undefined): boolean {
  return UUID_PATTERN.test((value ?? '').trim());
}

/** The id of a user or a record typed in a form, null when empty. */
export function uuidOrNull(value: string | null | undefined): string | null {
  const text = textOrNull(value);
  return text !== null && isUuid(text) ? text : null;
}

/** Splits a comma or line separated text in its trimmed non-empty parts. */
export function splitList(value: string | null | undefined): string[] {
  return (value ?? '')
    .split(/[\n,;]/)
    .map((part) => part.trim())
    .filter((part) => part !== '');
}

/** Formats a number for a table cell, a dash when it is missing. */
export function formatNumber(value: number | null | undefined, digits = 2): string {
  return value === null || value === undefined
    ? '-'
    : value.toLocaleString(undefined, { maximumFractionDigits: digits });
}

/** The most specific message of a failed call: the API writes it in the language of the request (detail, message, first field error). */
export function qmcErrorText(error: unknown): string | null {
  if (!(error instanceof HttpErrorResponse)) {
    return null;
  }
  const body: unknown = error.error;
  if (body === null || typeof body !== 'object') {
    return null;
  }
  const problem = body as QmcProblem;
  const field = Object.values(problem.errors ?? {})[0]?.[0] ?? null;
  const candidates = [field, problem.detail, problem.message, problem.title];
  return candidates.find((text) => typeof text === 'string' && text.trim() !== '') ?? null;
}

/** What a write answers: the screens show the message of the API on success and its refusal on failure. */
export interface QmcOutcome<T = unknown> {
  ok: boolean;
  /** Result of the call, null on failure. */
  data: T | null;
  /** Message the API wrote in the language of the request (success). */
  message: string | null;
  /** Refusal text of the API (failure); null when it sent none (the screen then shows its own generic key). */
  error: string | null;
}

/** Runs a call and turns the refusal into an outcome instead of throwing into the template. */
export async function attempt<T>(work: () => Promise<QmcResult<T>>): Promise<QmcOutcome<T>> {
  try {
    const result = await work();
    return { ok: true, data: result.data, message: result.message, error: null };
  } catch (error) {
    return { ok: false, data: null, message: null, error: qmcErrorText(error) };
  }
}

/** The same for a call that answers a bare value (a read, or a delete that answers its message). */
export async function attemptPlain<T>(work: () => Promise<T>): Promise<QmcOutcome<T>> {
  try {
    return { ok: true, data: await work(), message: null, error: null };
  } catch (error) {
    return { ok: false, data: null, message: null, error: qmcErrorText(error) };
  }
}

/** Today as Y-m-d in the browser time zone. */
export function todayIso(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

/** Replaces the item with the same id, or puts the new one first. */
export function upsert<T extends { id: string }>(items: readonly T[], item: T): T[] {
  return items.some((current) => current.id === item.id)
    ? items.map((current) => (current.id === item.id ? item : current))
    : [item, ...items];
}
