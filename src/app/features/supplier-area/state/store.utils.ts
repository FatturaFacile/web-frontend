import { HttpResponse } from '@angular/common/http';
import { SupplierErrorFormatter } from '../core/supplier-api-error';
import { filenameFromResponse, saveBlob } from '../core/supplier-file-download';

/** Result of an action of a store: the page decides what to show (toast, field errors) from it. */
export type Outcome<T = void> =
  | { ok: true; value: T }
  | { ok: false; error: unknown; message: string };

export function succeeded<T>(value: T): Outcome<T> {
  return { ok: true, value };
}

export function failed<T = void>(
  error: unknown,
  formatter: SupplierErrorFormatter,
  fallbackKey?: string,
): Outcome<T> {
  return { ok: false, error, message: formatter.message(error, fallbackKey) };
}

/** Saves a downloaded blob under the name the server gave (or the fallback). */
export function saveDownload(response: HttpResponse<Blob>, fallbackName: string): void {
  const blob = response.body;
  if (blob) {
    saveBlob(blob, filenameFromResponse(response, fallbackName));
  }
}
