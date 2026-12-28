import { HttpParams } from '@angular/common/http';
import { FormGroup } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { ApiValidationErrorResponse } from '@core/models/api.models';

/** Builds HttpParams, dropping undefined / null / empty-string values. */
export function toHttpParams(source: object): HttpParams {
  let params = new HttpParams();
  for (const [key, value] of Object.entries(source)) {
    if (value === undefined || value === null || value === '') {
      continue;
    }
    if (typeof value === 'object' && !Array.isArray(value) && !(value instanceof Date)) {
      // Grid filters: { filter: { status: ['a', 'b'] }, filter_like: { name: 'x' } }
      for (const [inner, innerValue] of Object.entries(value)) {
        if (Array.isArray(innerValue)) {
          for (const item of innerValue) {
            params = params.append(`${key}[${inner}][]`, String(item));
          }
        } else if (innerValue !== undefined && innerValue !== null && innerValue !== '') {
          params = params.set(`${key}[${inner}]`, String(innerValue));
        }
      }
      continue;
    }
    params = params.set(key, String(value));
  }
  return params;
}

export function isValidationError(err: unknown): err is HttpErrorResponse & {
  error: ApiValidationErrorResponse;
} {
  return (
    err instanceof HttpErrorResponse &&
    (err.status === 400 || err.status === 422) &&
    typeof err.error === 'object' &&
    err.error !== null &&
    !!(err.error as Partial<ApiValidationErrorResponse>).errors
  );
}

/**
 * Binds an RFC 9457 ValidationProblemDetails response (400 or 422) to the matching form controls via
 * `setErrors({ serverError: message })`. Dotted keys (`address.city`,
 * `items.0.quantity`) resolve through `FormGroup.get`. The API names fields in snake_case, so a
 * camelCase control (`paymentTerms` for `payment_terms`) is matched as well.
 * Returns the messages of fields that could not be mapped to a control.
 */
export function applyServerErrors(form: FormGroup, err: unknown): string[] {
  if (!isValidationError(err)) {
    return [];
  }
  const unmapped: string[] = [];
  const fallback = err.error.message ?? err.error.detail ?? err.error.title ?? '';
  for (const [field, messages] of Object.entries(err.error.errors)) {
    const control = form.get(field) ?? form.get(toCamelCase(field));
    const message = (messages as string[])[0] ?? fallback;
    if (control) {
      control.setErrors({ serverError: message });
      control.markAsDirty();
    } else {
      unmapped.push(message);
    }
  }
  return unmapped;
}

function toCamelCase(field: string): string {
  return field.replace(/_([a-z0-9])/g, (_, char: string) => char.toUpperCase());
}

/** Message to display in `nzErrorTip` for a control (server error first). */
export function serverErrorMessage(form: FormGroup, path: string): string | null {
  const error = form.get(path)?.errors?.['serverError'];
  return typeof error === 'string' ? error : null;
}

