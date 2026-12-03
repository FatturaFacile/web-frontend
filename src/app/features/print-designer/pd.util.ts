import { HttpErrorResponse } from '@angular/common/http';
import { PdViolation } from '@core';

/** Result of an action of the screens: the text comes from the API (already in the language of the user) or from a key. */
export interface PdFeedback {
  type: 'success' | 'error' | 'warning' | 'info';
  key: string;
  text?: string;
}

export function apiMessage(error: unknown): string | null {
  if (!(error instanceof HttpErrorResponse)) {
    return null;
  }
  const body = error.error as { message?: unknown; detail?: unknown } | null;
  if (typeof body?.detail === 'string') {
    return body.detail;
  }
  return typeof body?.message === 'string' ? body.message : null;
}

export function failure(error: unknown, key = 'PRINTD.UI.error.unknown'): PdFeedback {
  const text = apiMessage(error);
  return text === null ? { type: 'error', key } : { type: 'error', key, text };
}

export function success(key: string): PdFeedback {
  return { type: 'success', key };
}

/** The compliance violations of a 422 problem (`violations`, or `invalid_params` of the problem details). */
export function violationsOf(error: unknown): PdViolation[] {
  if (!(error instanceof HttpErrorResponse)) {
    return [];
  }
  const body = error.error as { violations?: unknown; invalid_params?: unknown } | null;
  const list = Array.isArray(body?.violations)
    ? body.violations
    : Array.isArray(body?.invalid_params)
      ? body.invalid_params
      : [];
  return (list as unknown[]).filter(
    (item): item is PdViolation =>
      typeof item === 'object' && item !== null && typeof (item as PdViolation).code === 'string',
  );
}

/** Decodes a base64 payload to a Blob (the PDF of a preview). */
export function base64ToBlob(content: string, mime: string): Blob {
  const binary = atob(content);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

/** Text of a preview: the content itself, or the decoded base64 (ESC/POS is shown as hexadecimal bytes). */
export function previewText(encoding: 'base64' | 'text', content: string, hex = false): string {
  if (encoding === 'text') {
    return content;
  }
  const binary = atob(content);
  if (!hex) {
    return binary;
  }
  return Array.from(binary, (char) => char.charCodeAt(0).toString(16).padStart(2, '0')).join(' ');
}
