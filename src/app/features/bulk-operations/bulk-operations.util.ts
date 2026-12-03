import { HttpErrorResponse } from '@angular/common/http';
import {
  BulkChangeMode,
  BulkField,
  BulkFilterValue,
  BulkNormalizer,
} from './models/bulk-operations.models';

/** Result of an action of the screens: a dictionary key, plus the text the API sent with a refusal when there is one. */
export interface BulkFeedback {
  type: 'success' | 'error' | 'warning' | 'info';
  key: string;
  params?: Record<string, string | number>;
  text?: string | null;
}

/** The message the API sent with a refusal (RFC 7807 `detail`, envelope `message`, or the first validation error). */
export function apiErrorText(error: unknown): string | null {
  if (!(error instanceof HttpErrorResponse)) {
    return null;
  }
  const body = error.error as {
    detail?: unknown;
    message?: unknown;
    errors?: Record<string, unknown>;
  } | null;
  if (body === null || typeof body !== 'object') {
    return null;
  }
  if (typeof body.detail === 'string' && body.detail !== '') {
    return body.detail;
  }
  if (body.errors && typeof body.errors === 'object') {
    for (const messages of Object.values(body.errors)) {
      if (Array.isArray(messages) && typeof messages[0] === 'string') {
        return messages[0];
      }
      if (typeof messages === 'string') {
        return messages;
      }
    }
  }
  return typeof body.message === 'string' && body.message !== '' ? body.message : null;
}

export function failureFeedback(error: unknown, key = 'BULKUI.error.generic'): BulkFeedback {
  return { type: 'error', key, text: apiErrorText(error) };
}

export function successFeedback(
  key: string,
  params: Record<string, string | number> = {},
): BulkFeedback {
  return { type: 'success', key, params };
}

/** Key of the label of a delimiter character. */
export function delimiterLabelKey(delimiter: string): string {
  switch (delimiter) {
    case ',':
      return 'BULKUI.delimiter.comma';
    case ';':
      return 'BULKUI.delimiter.semicolon';
    case '\t':
      return 'BULKUI.delimiter.tab';
    case '|':
      return 'BULKUI.delimiter.pipe';
    default:
      return 'BULKUI.delimiter.other';
  }
}

export function isNumericField(field: BulkField | undefined): boolean {
  return field?.type === 'decimal' || field?.type === 'integer';
}

/** The change modes that make sense for a field: percent and amount changes need a number, `clear` an optional field. */
export function changeModesForField(
  field: BulkField | undefined,
  allModes: readonly string[],
): string[] {
  if (!field) {
    return [];
  }
  return allModes.filter((mode) => {
    if (mode === 'set') {
      return true;
    }
    if (mode === 'clear') {
      return !field.required;
    }
    return isNumericField(field);
  });
}

export function modeNeedsValue(mode: BulkChangeMode | string): boolean {
  return mode !== 'clear';
}

/** Whether a normalizer is offered for the mapped fields of an entity (`applies_to` holds field types or entity keys). */
export function normalizerApplies(
  normalizer: BulkNormalizer,
  mappedFields: readonly BulkField[],
  entityKey: string | null,
): boolean {
  if (
    normalizer.applies_to.length === 0 ||
    normalizer.applies_to.some((x) => x === '*' || x === 'all')
  ) {
    return true;
  }
  return normalizer.applies_to.some(
    (target) =>
      target === entityKey ||
      mappedFields.some((field) => field.type === target || field.name === target),
  );
}

export interface BulkFilterRow {
  id: number;
  field: string | null;
  value: string;
}

/** Turns the rows of the filter builder into the `filters` object of the API (a number or boolean keeps its type). */
export function filterRowsToRecord(
  rows: readonly BulkFilterRow[],
  fields: readonly BulkField[],
): Record<string, BulkFilterValue> {
  const result: Record<string, BulkFilterValue> = {};
  for (const row of rows) {
    if (!row.field || row.value.trim() === '') {
      continue;
    }
    result[row.field] = coerceValue(
      row.value.trim(),
      fields.find((f) => f.name === row.field),
    );
  }
  return result;
}

export function coerceValue(value: string, field: BulkField | undefined): BulkFilterValue {
  if (field?.type === 'boolean') {
    return value === 'true' || value === '1';
  }
  if (isNumericField(field) && value !== '' && !Number.isNaN(Number(value))) {
    return Number(value);
  }
  return value;
}

/** Splits a pasted list of ids (whitespace, commas or semicolons) into distinct ids. */
export function parseIds(text: string): string[] {
  return Array.from(
    new Set(
      text
        .split(/[\s,;]+/)
        .map((id) => id.trim())
        .filter((id) => id !== ''),
    ),
  );
}

/** A cell of a record as text. */
export function displayValue(value: unknown): string {
  if (value === null || value === undefined) {
    return '';
  }
  if (typeof value === 'object') {
    return JSON.stringify(value);
  }
  return String(value);
}

/** The fields of a group of records in which the records differ. */
export function differingFields(records: readonly Record<string, unknown>[]): string[] {
  if (records.length < 2) {
    return [];
  }
  const names = new Set<string>();
  for (const record of records) {
    Object.keys(record).forEach((name) => names.add(name));
  }
  return Array.from(names).filter((name) => {
    const first = displayValue(records[0][name]);
    return records.some((record) => displayValue(record[name]) !== first);
  });
}

/** Fields shown in the comparison but never picked per field. */
export const BULK_TECHNICAL_FIELDS: readonly string[] = ['id', 'updated_at', 'created_at'];

export function fileNameFor(operationId: string, fileName: string | null, suffix: string): string {
  const base = (fileName ?? `bulk-${operationId}`).replace(/\.[A-Za-z0-9]+$/, '');
  return `${base}-${suffix}`;
}
