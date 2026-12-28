import { Signal, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { catchError, debounceTime, map, Observable, of, switchMap, tap } from 'rxjs';
import type { ApiResponse } from '@core/models';

/** How long the input must rest before it is sent to the API. */
export const TOOL_CALCULATION_DELAY_MS = 300;

export interface ToolCalculation<T> {
  /** The answer to the latest input; null without a complete input or after a failure. */
  result: Signal<T | null>;
  loading: Signal<boolean>;
  /** A translation key when the latest calculation failed. */
  error: Signal<string | null>;
}

/**
 * Keeps the result of an API calculation in step with the input: the input rests first, a newer one cancels the
 * request on its way and `null` (incomplete input) clears the result. Call it in an injection context.
 */
export function toolCalculation<I, T>(
  input: Signal<I | null>,
  call: (input: I) => Observable<ApiResponse<T>>,
): ToolCalculation<T> {
  const result = signal<T | null>(null);
  const loading = signal(false);
  const error = signal<string | null>(null);

  toObservable(input)
    .pipe(
      debounceTime(TOOL_CALCULATION_DELAY_MS),
      tap((value) => loading.set(value !== null)),
      switchMap((value) =>
        value === null
          ? of({ data: null, failed: false })
          : call(value).pipe(
              map((response) => ({ data: response.data as T | null, failed: false })),
              catchError(() => of({ data: null, failed: true })),
            ),
      ),
      takeUntilDestroyed(),
    )
    .subscribe(({ data, failed }) => {
      result.set(data);
      error.set(failed ? 'TOOLS.CALCULATION.ERROR' : null);
      loading.set(false);
    });

  return {
    result: result.asReadonly(),
    loading: loading.asReadonly(),
    error: error.asReadonly(),
  };
}
