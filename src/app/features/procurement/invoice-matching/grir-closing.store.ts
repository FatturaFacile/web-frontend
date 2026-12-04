import { computed, inject } from '@angular/core';
import { GrIrClosingApiService } from '@data-access/procurement/grir-closing-api.service';
import {
  GrIrClosingPreview,
  GrIrClosingRun,
  ReverseGrIrClosingPayload,
} from '@domain/procurement/grir-closing.models';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom, Observable } from 'rxjs';
import { extractApiErrorMessage } from '../requisitions/pr-status.helpers';
import { MatchingOutcome } from './invoice-matching.store';

export interface GrIrClosingState {
  runs: GrIrClosingRun[];
  preview: GrIrClosingPreview | null;
  loading: boolean;
  previewing: boolean;
  busy: boolean;
  failed: boolean;
  error: string | null;
}

const initialState: GrIrClosingState = {
  runs: [],
  preview: null,
  loading: false,
  previewing: false,
  busy: false,
  failed: false,
  error: null,
};

/** Replaces a run in a list (same id) or puts it first (new period). */
export function upsertRun(runs: GrIrClosingRun[], run: GrIrClosingRun): GrIrClosingRun[] {
  return runs.some((row) => row.id === run.id)
    ? runs.map((row) => (row.id === run.id ? run : row))
    : [run, ...runs];
}

/** Signal store of the month-end GR/IR closing page: preview of a month, the closing and its reversal. */
export const GrIrClosingStore = signalStore(
  withState(initialState),
  withComputed(({ preview }) => ({
    /** A month can be closed once, even when nothing is to be accrued (the closing is then recorded without entry). */
    canClose: computed(() => {
      const current = preview();
      return current !== null && current.existing_run === null;
    }),
    hasAccrual: computed(() => Number(preview()?.total_amount ?? 0) > 0),
  })),
  withMethods((store, api = inject(GrIrClosingApiService)) => {
    const mutate = async <T>(
      call: Observable<T>,
      onSuccess: (result: T) => void,
    ): Promise<MatchingOutcome<T>> => {
      patchState(store, { busy: true });
      try {
        const result = await firstValueFrom(call);
        onSuccess(result);
        patchState(store, { busy: false });
        return { ok: true, forbidden: false, message: null, result };
      } catch (error) {
        patchState(store, { busy: false });
        return {
          ok: false,
          forbidden: false,
          message: extractApiErrorMessage(error) || null,
          result: null,
        };
      }
    };

    return {
      async load(): Promise<void> {
        patchState(store, { loading: true, failed: false, error: null });
        try {
          patchState(store, { runs: await firstValueFrom(api.list()), loading: false });
        } catch (error) {
          patchState(store, {
            loading: false,
            failed: true,
            error: extractApiErrorMessage(error) || null,
          });
        }
      },

      async loadPreview(period: string): Promise<MatchingOutcome<GrIrClosingPreview>> {
        patchState(store, { previewing: true, preview: null });
        try {
          const preview = await firstValueFrom(api.preview(period));
          patchState(store, { preview, previewing: false });
          return { ok: true, forbidden: false, message: null, result: preview };
        } catch (error) {
          patchState(store, { previewing: false });
          return {
            ok: false,
            forbidden: false,
            message: extractApiErrorMessage(error) || null,
            result: null,
          };
        }
      },

      /** Closes the month; the closing replaces the `existing_run` of the preview so it cannot be closed twice. */
      close(period: string): Promise<MatchingOutcome<GrIrClosingRun>> {
        return mutate(api.run(period), (run) => {
          const preview = store.preview();
          patchState(store, {
            runs: upsertRun(store.runs(), run),
            preview: preview && preview.period_key === run.period_key ? { ...preview, existing_run: run } : preview,
          });
        });
      },

      reverse(id: string, payload: ReverseGrIrClosingPayload = {}): Promise<MatchingOutcome<GrIrClosingRun>> {
        return mutate(api.reverse(id, payload), (run) => {
          const preview = store.preview();
          patchState(store, {
            runs: upsertRun(store.runs(), run),
            preview: preview?.existing_run?.id === run.id ? { ...preview, existing_run: run } : preview,
          });
        });
      },
    };
  }),
);
