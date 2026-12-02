import { HttpErrorResponse } from '@angular/common/http';
import { hasTranslation, SpParams, SpTranslator, translateWith } from './sp-i18n';

/** What a failed call of the supplier portal API says: the RFC 7807 problem or the Laravel validation body. */
export interface SpProblem {
  status: number;
  /** Stable machine-readable code (`ASN_NOT_RECEIVABLE`, `weights_must_sum_to_100`...), when the API sends one. */
  code: string | null;
  /** Every code of the answer (the profile can list several). */
  codes: string[];
  params: SpParams;
  /** Text the API already translated into the language of the request. */
  detail: string | null;
  fieldErrors: Record<string, string[]>;
}

interface ProblemBody {
  code?: unknown;
  codes?: unknown;
  params?: unknown;
  detail?: unknown;
  message?: unknown;
  title?: unknown;
  errors?: unknown;
  invalid_params?: unknown;
}

function cleanParams(value: unknown): SpParams {
  const params: SpParams = {};
  if (typeof value === 'object' && value !== null) {
    for (const [name, entry] of Object.entries(value)) {
      if (typeof entry === 'string' || typeof entry === 'number') {
        params[name] = entry;
      }
    }
  }
  return params;
}

function asStrings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === 'string') : [];
}

/** Reads the problem out of whatever an HTTP call threw. */
export function problemOf(error: unknown): SpProblem {
  const status = error instanceof HttpErrorResponse ? error.status : 0;
  const raw: unknown = error instanceof HttpErrorResponse ? error.error : (error as { error?: unknown } | null)?.error;
  const body: ProblemBody = typeof raw === 'object' && raw !== null ? (raw as ProblemBody) : {};

  const invalid = Array.isArray(body.invalid_params) ? (body.invalid_params as { code?: unknown; params?: unknown }[]) : [];
  const firstInvalid = invalid[0];
  const invalidCode = typeof firstInvalid?.code === 'string' ? firstInvalid.code : null;
  const codes = asStrings(body.codes);
  const code = typeof body.code === 'string' ? body.code : (codes[0] ?? invalidCode);
  const detail = [body.detail, body.message, body.title].find((entry): entry is string => typeof entry === 'string' && entry !== '');

  const fieldErrors: Record<string, string[]> = {};
  if (typeof body.errors === 'object' && body.errors !== null) {
    for (const [field, messages] of Object.entries(body.errors)) {
      fieldErrors[field] = asStrings(messages);
    }
  }

  return {
    status,
    code,
    codes: codes.length > 0 ? codes : code ? [code] : [],
    params: { ...cleanParams(firstInvalid?.params), ...cleanParams(body.params) },
    detail: detail ?? null,
    fieldErrors,
  };
}

export interface ProblemTextOptions {
  /** Prefix of the error dictionary (`SUPPLIER_QUALIFICATION.ERROR.`). */
  prefix: string;
  /** The key is the code in upper case (`VENDOR_RATING.ERROR.WEIGHTS_MUST_SUM_TO_100`). */
  upperCase: boolean;
  /** Text key used when nothing better is known. */
  fallbackKey: string;
}

/**
 * The message to show for a problem: the dictionary text of its code, else what the API answered in the user's language,
 * else the first field error, else a generic text.
 */
export function problemText(i18n: SpTranslator, problem: SpProblem, options: ProblemTextOptions): string {
  const messages: string[] = [];
  for (const code of problem.codes) {
    const key = `${options.prefix}${options.upperCase ? code.toUpperCase() : code}`;
    if (hasTranslation(i18n, key)) {
      messages.push(translateWith(i18n, key, problem.params));
    }
  }
  if (messages.length > 0) {
    return messages.join(' ');
  }
  if (problem.detail) {
    return problem.detail;
  }
  const firstField = Object.values(problem.fieldErrors)[0]?.[0];
  return firstField ?? translateWith(i18n, options.fallbackKey);
}
