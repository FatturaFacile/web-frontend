import { HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { AbstractControl, FormGroup } from '@angular/forms';
import { SupplierTranslator } from './supplier-translator.service';

type ErrorParams = Record<string, string | number>;

/** What the supplier API answered, whatever the shape of the error (RFC 7807, validation, plain). */
export interface SupplierApiError {
  status: number;
  /** Machine readable cause: `invalid_params[0].code` (qualification, lower case) or `code` (orders, upper case). */
  code: string | null;
  params: ErrorParams;
  /** Text the server wrote in the language of the request. */
  detail: string | null;
  /** validation messages by field (`lines.0.quantity`). */
  fieldErrors: Record<string, string[]>;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function toParams(value: unknown): ErrorParams {
  const record = asRecord(value);
  const params: ErrorParams = {};
  if (record) {
    for (const [key, item] of Object.entries(record)) {
      if (typeof item === 'string' || typeof item === 'number') {
        params[key] = item;
      }
    }
  }
  return params;
}

function asText(value: unknown): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value : null;
}

export function parseApiError(error: unknown): SupplierApiError {
  if (!(error instanceof HttpErrorResponse)) {
    return { status: 0, code: null, params: {}, detail: null, fieldErrors: {} };
  }
  const body = asRecord(error.error);
  const issue = Array.isArray(body?.['invalid_params']) ? asRecord((body['invalid_params'] as unknown[])[0]) : null;

  const code = asText(issue?.['code']) ?? asText(body?.['code']);
  const params = issue ? toParams(issue['params']) : toParams(body?.['params']);

  // A supplier portal rule answers its text in the language of the request as the detail; its field messages are not
  // translated, so the detail stands in for them.
  const translated = code?.startsWith('supplier_portal.errors.') ? asText(body?.['detail']) : null;

  const fieldErrors: Record<string, string[]> = {};
  const errors = asRecord(body?.['errors']);
  if (errors) {
    for (const [field, messages] of Object.entries(errors)) {
      if (Array.isArray(messages)) {
        fieldErrors[field] = translated ? [translated] : messages.filter((message): message is string => typeof message === 'string');
      }
    }
  }

  return {
    status: error.status,
    code,
    params,
    detail: asText(body?.['detail']) ?? asText(body?.['message']),
    fieldErrors,
  };
}

/** Translation keys the API reports business codes with: qualification codes are lower case, order codes upper case. */
export function errorKeyCandidates(code: string): string[] {
  return [
    `SUPPLIER_QUALIFICATION.ERROR.${code}`,
    `SUPPLIER_ORDERS.ERROR.${code}`,
    `SUPPLIER_ORDERS.ERROR.${code.toUpperCase()}`,
    `SELF_BILLING.ERROR.${code.toUpperCase()}`,
  ];
}

/** Generic failure of a request, by HTTP status; texts of `SUPPLIER_AREA.ERROR.*` in the API dictionary. */
export function statusErrorKey(status: number): string {
  switch (true) {
    case status === 0:
      return 'SUPPLIER_AREA.ERROR.NETWORK';
    case status === 401:
      return 'SUPPLIER_QUALIFICATION.PORTAL.LOGIN.SESSION_EXPIRED';
    case status === 403:
      return 'SUPPLIER_AREA.ERROR.FORBIDDEN';
    case status === 404:
      return 'SUPPLIER_AREA.ERROR.NOT_FOUND';
    case status === 429:
      return 'SUPPLIER_AREA.ERROR.RATE_LIMITED';
    default:
      return 'SUPPLIER_AREA.ERROR.GENERIC';
  }
}

/** `lines.0.unit_price` becomes `lines.0.unitPrice`: the form controls are camelCase, the API is snake_case. */
export function fieldToControlPath(field: string): string {
  return field
    .split('.')
    .map((segment) => (/^\d+$/.test(segment) ? segment : segment.replace(/_([a-z])/g, (_m, letter: string) => letter.toUpperCase())))
    .join('.');
}

/**
 * Puts the validation messages of the server on the matching controls (`setErrors({ serverError })`). Returns the messages
 * of fields that have no control, so the page can show them next to the form.
 */
export function applyFieldErrors(
  form: FormGroup,
  error: unknown,
  remap: (field: string) => string = (field) => field,
): string[] {
  const parsed = parseApiError(error);
  const unmapped: string[] = [];
  for (const [field, messages] of Object.entries(parsed.fieldErrors)) {
    const control: AbstractControl | null = form.get(fieldToControlPath(remap(field)));
    const message = messages[0] ?? parsed.detail ?? '';
    if (control) {
      control.setErrors({ serverError: message });
      control.markAsTouched();
      control.markAsDirty();
    } else if (message) {
      unmapped.push(message);
    }
  }
  return unmapped;
}

/** The text of a failed call for the supplier: dictionary text of the cause, else the server's own words, else by status. */
@Injectable({ providedIn: 'root' })
export class SupplierErrorFormatter {
  private readonly translator = inject(SupplierTranslator);

  message(error: unknown, fallbackKey?: string): string {
    const parsed = parseApiError(error);

    if (parsed.code) {
      for (const key of errorKeyCandidates(parsed.code)) {
        const text = this.translator.find(key, parsed.params);
        if (text !== null) {
          return text;
        }
      }
    }

    const firstField = Object.values(parsed.fieldErrors)[0]?.[0];
    if (firstField) {
      return firstField;
    }

    if (parsed.detail && parsed.status >= 400 && parsed.status < 500 && parsed.status !== 401) {
      return parsed.detail;
    }

    return this.translator.t(fallbackKey && parsed.status !== 0 ? fallbackKey : statusErrorKey(parsed.status));
  }
}
