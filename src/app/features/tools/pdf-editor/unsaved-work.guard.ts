import { CanDeactivateFn } from '@angular/router';

/** A page that holds work which only exists in memory. */
export interface HoldsUnsavedWork {
  /** True when the work may be thrown away, after asking if there is any. */
  confirmDiscard(): boolean | Promise<boolean>;
}

export const unsavedWorkGuard: CanDeactivateFn<HoldsUnsavedWork> = (component) =>
  component.confirmDiscard();
