import { HttpErrorResponse } from '@angular/common/http';

/** Dictionary keys of the enumeration labels (seeded by the API in AiGovernanceFrontendTranslations). */
export const sensitivityKey = (value: string): string =>
  `AI_GOV.SENSITIVITY_${value.toUpperCase()}`;
export const featureKey = (value: string): string => `AI_GOV.FEATURE_${value.toUpperCase()}`;
export const providerKey = (value: string): string => `AI_GOV.PROVIDER_${value.toUpperCase()}`;
export const regionKey = (value: string): string => `AI_GOV.REGION_${value.toUpperCase()}`;
export const modeKey = (value: string): string => `AI_GOV.MODE_${value.toUpperCase()}`;
export const actionKey = (value: string): string => `AI_GOV.ACTION_${value.toUpperCase()}`;
export const statusKey = (value: string): string => `AI_GOV.STATUS_${value.toUpperCase()}`;
export const hitlKey = (value: string): string => `AI_GOV.HITL_${value.toUpperCase()}`;
export const subjectKey = (value: string): string => `AI_GOV.SUBJECT_${value.toUpperCase()}`;
export const piiKey = (value: string): string => `AI_GOV.PII_${value.toUpperCase()}`;
export const levelKey = (value: string): string => `AI_GOV.LEVEL_${value.toUpperCase()}`;
export const budgetStateKey = (value: string): string =>
  `AI_GOV.BUDGET_STATE_${value.toUpperCase()}`;

export function statusColor(status: string): string {
  switch (status) {
    case 'completed':
    case 'hitl_approved':
      return 'success';
    case 'pending_hitl_approval':
      return 'warning';
    case 'error':
    case 'hitl_rejected':
      return 'error';
    default:
      return 'volcano';
  }
}

export function hitlColor(status: string): string {
  switch (status) {
    case 'approved':
      return 'success';
    case 'pending':
      return 'warning';
    case 'rejected':
      return 'error';
    default:
      return 'default';
  }
}

export function budgetColor(state: string): string {
  return state === 'exceeded' ? 'exception' : state === 'warning' ? 'active' : 'normal';
}

/** Progress status of NG-ZORRO for a percentage: 100% exception, the alert threshold active. */
export function progressStatus(
  percent: number,
  threshold = 80,
): 'success' | 'exception' | 'active' | 'normal' {
  return percent >= 100 ? 'exception' : percent >= threshold ? 'active' : 'normal';
}

/** Splits a multi-line field into trimmed non-empty lines. */
export function lines(text: string): string[] {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '');
}

/** The first validation message of a Laravel error response, or null. */
export function firstError(error: unknown): string | null {
  if (!(error instanceof HttpErrorResponse)) {
    return null;
  }

  const body = error.error as { detail?: string; errors?: Record<string, string[]> } | null;
  const first = body?.errors ? Object.values(body.errors)[0]?.[0] : undefined;

  return first ?? body?.detail ?? null;
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}
