import { HttpErrorResponse } from '@angular/common/http';

/** What a failed call of the goods receipt API says: the RFC 7807 problem or the Laravel validation body. */
export interface GrProblem {
  status: number;
  /** Stable machine-readable code (`po_not_receivable`, `tolerance_self_approval`...), when the API sends one. */
  code: string | null;
  /** Text the API already translated into the language of the request. */
  detail: string | null;
  /** Validation errors keyed by field (`lines.0.received_quantity`). */
  fieldErrors: Record<string, string[]>;
}

/** Anything that can translate a key: the I18nService, or a test double. */
export interface GrTranslator {
  translate(key: string, params?: Record<string, string | number>): string;
}

interface ProblemBody {
  code?: unknown;
  detail?: unknown;
  message?: unknown;
  title?: unknown;
  errors?: unknown;
}

function strings(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((entry): entry is string => typeof entry === 'string')
    : [];
}

/** Reads the problem out of whatever an HTTP call threw. */
export function problemOf(error: unknown): GrProblem {
  const status = error instanceof HttpErrorResponse ? error.status : 0;
  const raw: unknown =
    error instanceof HttpErrorResponse ? error.error : (error as { error?: unknown } | null)?.error;
  const body: ProblemBody = typeof raw === 'object' && raw !== null ? (raw as ProblemBody) : {};
  const detail = [body.detail, body.message, body.title].find(
    (entry): entry is string => typeof entry === 'string' && entry !== '',
  );
  const fieldErrors: Record<string, string[]> = {};
  if (typeof body.errors === 'object' && body.errors !== null) {
    for (const [field, messages] of Object.entries(body.errors)) {
      fieldErrors[field] = strings(messages);
    }
  }
  return {
    status,
    code: typeof body.code === 'string' ? body.code : null,
    detail: detail ?? null,
    fieldErrors,
  };
}

/** The text of a problem: the dictionary text of its code (`GR.ERR.<code>`), else the API text, else the first field error. */
export function problemText(i18n: GrTranslator, problem: GrProblem): string {
  if (problem.code) {
    const key = `GR.ERR.${problem.code}`;
    const text = i18n.translate(key);
    if (text !== key) {
      return text;
    }
  }
  if (problem.detail) {
    return problem.detail;
  }
  const firstField = Object.values(problem.fieldErrors)[0]?.[0];
  return firstField ?? i18n.translate('GR.ERR.generic');
}
