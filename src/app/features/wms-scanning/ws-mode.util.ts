import { DestroyRef } from '@angular/core';
import { catchError, concatMap, defer, EMPTY, Subscription } from 'rxjs';
import { KeyboardWedgeService, ScanInput } from './keyboard-wedge.service';

/**
 * Hands every scan of the scanner and of the entry bar to a flow, one at a time: a scan is handled after the previous one has been
 * answered, so two quick scans never overtake each other. The subscription ends with the component.
 */
export function handleScansInOrder(
  wedge: KeyboardWedgeService,
  destroyRef: DestroyRef,
  handler: (scan: ScanInput) => Promise<void>,
): Subscription {
  const subscription = wedge.scans$
    .pipe(concatMap((scan) => defer(() => handler(scan)).pipe(catchError(() => EMPTY))))
    .subscribe();
  destroyRef.onDestroy(() => subscription.unsubscribe());
  return subscription;
}

/** The step a feedback names as the next one, when the flow knows it; else the step that follows by default. */
export function followNext<T extends string>(
  next: string | null | undefined,
  known: readonly T[],
  fallback: T,
): T {
  return known.find((step) => step === next) ?? fallback;
}
