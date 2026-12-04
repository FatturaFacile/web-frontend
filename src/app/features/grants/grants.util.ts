import { HttpErrorResponse } from '@angular/common/http';
import {
  GrComplianceStatus,
  GrDashboardAsset,
  GrLight,
  GrPillarKey,
  GrProblem,
  GrProjectType,
  GrProjectTypeInfo,
  GrQuotaStatus,
  GrTimesheetStatus,
} from '@core';

/** Module key of the access rules (config/permissions.php `grants`) and of the feature flag. */
export const GRANTS_MODULE = 'grants';

// --- Outcome of a write ---

export interface GrOutcome {
  ok: boolean;
  /** Stable code of the refusal (`GRANTS.ERR.<code>`). */
  code: string | null;
  /** Text the API localised for the refusal. */
  message: string | null;
  /** Values of the placeholders of the refusal (`{count}`, `{year}`). */
  context: Record<string, string | number>;
}

export const GR_OK: GrOutcome = { ok: true, code: null, message: null, context: {} };

/** What a screen shows after a write: a success text key or the refusal of the API. */
export interface GrFeedback {
  type: 'success' | 'error';
  /** Dictionary key of the success message. */
  key: string;
  outcome: GrOutcome;
}

export function problemOf(error: unknown): GrProblem | null {
  if (!(error instanceof HttpErrorResponse)) {
    return null;
  }
  const body: unknown = error.error;
  return body !== null && typeof body === 'object' ? (body as GrProblem) : null;
}

/** The outcome of a failed call: the `code` of the problem and the message the API localised. */
export function failureOf(error: unknown): GrOutcome {
  const problem = problemOf(error);
  const firstFieldError = Object.values(problem?.errors ?? {})[0]?.[0] ?? null;
  const text = [problem?.detail, problem?.message].find((value) => !!value?.trim()) ?? null;
  const context: Record<string, string | number> = {};

  for (const [key, value] of Object.entries(problem?.context ?? {})) {
    if (value !== null && value !== undefined) {
      context[key] = value;
    }
  }

  return { ok: false, code: problem?.code ?? null, message: text ?? firstFieldError, context };
}

/** Runs a write: the outcome carries the refusal instead of throwing into the template. */
export async function attempt(work: () => Promise<unknown>): Promise<GrOutcome> {
  try {
    await work();
    return GR_OK;
  } catch (error) {
    return failureOf(error);
  }
}

export function feedbackOf(outcome: GrOutcome, successKey: string): GrFeedback {
  return { type: outcome.ok ? 'success' : 'error', key: successKey, outcome };
}

/** Key of the dictionary text of a refusal code of the API. */
export function errorKey(code: string | null): string {
  return code ? `GRANTS.ERR.${code}` : 'GRANTS.FEEDBACK.unknown';
}

/**
 * The text of a refusal: the dictionary text of its code, otherwise the message the API sent, otherwise the generic text.
 * `translate` returns the key itself when the dictionary has no text for it.
 */
export function errorText(
  outcome: GrOutcome,
  translate: (key: string, params?: Record<string, string | number>) => string,
): string {
  if (outcome.code) {
    const key = errorKey(outcome.code);
    const text = translate(key, outcome.context);
    if (text !== key) {
      return text;
    }
  }

  return outcome.message ?? translate('GRANTS.FEEDBACK.unknown');
}

// --- Values and dates ---

export function toNumber(value: string | number | null | undefined): number {
  const parsed = typeof value === 'number' ? value : Number.parseFloat(value ?? '');
  return Number.isFinite(parsed) ? parsed : 0;
}

/** A finite number, or null for a blank field. */
export function numberOrNull(value: string | number | null | undefined): number | null {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  const parsed = typeof value === 'number' ? value : Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function blankToNull(value: string | null | undefined): string | null {
  const trimmed = (value ?? '').trim();
  return trimmed === '' ? null : trimmed;
}

export function todayIso(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

// --- Enumerations and traffic lights ---

/** Dictionary key of the label of an enumeration value (`GRANTS.V.<ENUM>.<value>`). */
export function enumKey(
  kind:
    | 'PROJECT_TYPE'
    | 'PROJECT_STATUS'
    | 'CONTRIBUTION_TYPE'
    | 'TIMESHEET_STATUS'
    | 'COMPLIANCE_STATUS'
    | 'QUOTA_STATUS'
    | 'ENERGY_TIER'
    | 'PV_TIER'
    | 'GSE_STATUS'
    | 'DOSSIER_STATUS'
    | 'LIGHT'
    | 'PILLAR',
  value: string,
): string {
  return `GRANTS.V.${kind}.${value}`;
}

export function pillarReasonKey(reason: string): string {
  return `GRANTS.PILLAR.REASON.${reason}`;
}

/** NG-ZORRO tag colour of a traffic light. */
export function lightColor(light: GrLight): 'success' | 'warning' | 'error' {
  return light === 'green' ? 'success' : light === 'amber' ? 'warning' : 'error';
}

/** Number of pillars per light over the dashboard assets, the summary strip of the traffic light. */
export function lightCounts(assets: readonly GrDashboardAsset[]): Record<GrLight, number> {
  const counts: Record<GrLight, number> = { green: 0, amber: 0, red: 0 };
  for (const asset of assets) {
    for (const pillar of Object.values(asset.pillars)) {
      counts[pillar.light] += 1;
    }
  }
  return counts;
}

export function pillarLight(asset: GrDashboardAsset, pillar: GrPillarKey): GrLight {
  return asset.pillars[pillar]?.light ?? 'red';
}

export function complianceColor(status: GrComplianceStatus): 'success' | 'processing' | 'error' {
  return status === 'compliant' ? 'success' : status === 'regularized' ? 'processing' : 'error';
}

/** An anomaly blocks the closure of the dossier until it is regularised. */
export function isOpenAnomaly(status: GrComplianceStatus): boolean {
  return status === 'missing_cup' || status === 'missing_clause' || status === 'missing_both';
}

export function quotaColor(status: GrQuotaStatus): 'default' | 'success' | 'processing' | 'error' {
  switch (status) {
    case 'locked':
      return 'error';
    case 'available':
      return 'success';
    case 'partially_used':
      return 'processing';
    default:
      return 'default';
  }
}

export function timesheetColor(status: GrTimesheetStatus): 'default' | 'processing' | 'success' {
  return status === 'draft' ? 'default' : status === 'submitted' ? 'processing' : 'success';
}

/** Share of the worked hours booked on all the projects, as a rounded percent (not capped: above 100 the booking is refused). */
export function attendancePercent(booked: number, worked: number): number {
  return worked > 0 ? Math.round((booked / worked) * 10000) / 100 : 0;
}

export function progressStatus(percent: number): 'success' | 'active' | 'exception' {
  return percent > 100 ? 'exception' : percent === 100 ? 'success' : 'active';
}

/** Hours still bookable in the month on all the projects. */
export function remainingHours(booked: number, worked: number): number {
  return Math.round((worked - booked) * 100) / 100;
}

/** Whether the project type needs a CUP before it can be saved. */
export function cupRequired(
  types: readonly GrProjectTypeInfo[],
  type: GrProjectType | '' | null,
): boolean {
  return types.find((info) => info.code === type)?.requires_cup ?? false;
}

/** Cap of the role category from the catalog, null when the category has none. */
export function capOf(
  caps: readonly { code: string; value: number | null }[],
  role: string | null,
): number | null {
  return caps.find((cap) => cap.code === role)?.value ?? null;
}

/** Share of a budget already used, 0 for a missing budget. */
export function budgetPercent(used: number, budget: number): number {
  return budget > 0 ? Math.min(100, Math.round((used / budget) * 100)) : 0;
}

export function currentPeriod(now: Date = new Date()): { year: number; month: number } {
  return { year: now.getFullYear(), month: now.getMonth() + 1 };
}
