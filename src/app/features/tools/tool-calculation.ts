import { linkedSignal, Signal, signal } from '@angular/core';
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

/** Compares two inputs by content, so that an unrelated change does not send the same one again. */
export function sameInput<T>(previous: T, next: T): boolean {
  return JSON.stringify(previous) === JSON.stringify(next);
}

/** Keeps with an answer the input it answers, so that a tool can tell a stale answer from a current one. */
export function answering<I, T>(
  call: (input: I) => Observable<ApiResponse<T>>,
): (input: I) => Observable<ApiResponse<T & { input: I }>> {
  return (input) =>
    call(input).pipe(map((response) => ({ ...response, data: { ...response.data, input } })));
}

/** Adapts a file request to a calculation, so that a preview follows the input like any result. */
export function fileAnswer<I>(
  call: (input: I) => Observable<Blob>,
): (input: I) => Observable<ApiResponse<Blob>> {
  return (input) => call(input).pipe(map((data) => ({ success: true, message: '', data })));
}

/**
 * The input of a preview document: built from a current answer only, and kept while a newer input is still being
 * checked so that the preview does not blink. `build` returns null when there is nothing to preview.
 */
export function previewInput<I, R extends { input: I }, P>(
  input: Signal<I | null>,
  answer: Signal<R | null>,
  build: (answer: R) => P | null,
): Signal<P | null> {
  return linkedSignal<P | null | undefined, P | null>({
    source: () => {
      const typed = input();
      const latest = answer();
      if (typed === null) {
        return null;
      }
      return latest !== null && latest.input === typed ? build(latest) : undefined;
    },
    computation: (next, previous) => (next === undefined ? (previous?.value ?? null) : next),
    equal: sameInput,
  });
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
