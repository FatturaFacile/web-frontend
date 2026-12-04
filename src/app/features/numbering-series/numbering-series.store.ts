import { HttpErrorResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  NumberingDocumentType,
  NumberingSeries,
  NumberingSeriesApiService,
  NumberingSeriesFilters,
  NumberingSeriesRequest,
} from '@core';

export interface NumberingSeriesState {
  series: NumberingSeries[];
  documentTypes: NumberingDocumentType[];
  filters: NumberingSeriesFilters;
  loading: boolean;
  saving: boolean;
  /** A translation key or the message sent by the API. */
  error: string | null;
}

const initialState: NumberingSeriesState = {
  series: [],
  documentTypes: [],
  filters: {},
  loading: false,
  saving: false,
  error: null,
};

/** The message the API sent for a failed call (validation error first), or null when it sent none. */
export function numberingErrorMessage(error: unknown): string | null {
  if (!(error instanceof HttpErrorResponse)) {
    return null;
  }
  const body = error.error as { message?: string; detail?: string; errors?: Record<string, string[]> } | null;
  const first = body?.errors ? Object.values(body.errors).flat()[0] : undefined;
  return first ?? body?.detail ?? body?.message ?? null;
}

/** The number a series will give its next document: prefix, fiscal year and zero-padded sequence. */
export function formatSeriesNumber(prefix: string, fiscalYear: number, next: number, padding: number): string {
  return `${prefix}${fiscalYear}-${String(next).padStart(padding, '0')}`;
}

/** State of the numbering series page: the series of the company, the document types and the filters. */
export const NumberingSeriesStore = signalStore(
  withState(initialState),
  withMethods((store, api = inject(NumberingSeriesApiService)) => {
    const run = async (action: () => Promise<void>, flag: 'loading' | 'saving'): Promise<boolean> => {
      patchState(store, flag === 'loading' ? { loading: true, error: null } : { saving: true, error: null });
      try {
        await action();
        return true;
      } catch (error) {
        patchState(store, { error: numberingErrorMessage(error) ?? 'NUMBERING.LOAD_ERROR' });
        return false;
      } finally {
        patchState(store, flag === 'loading' ? { loading: false } : { saving: false });
      }
    };

    const refresh = async (): Promise<void> => {
      const response = await firstValueFrom(api.list(store.filters()));
      patchState(store, { series: response.data });
    };

    return {
      /** Loads the document types once and the series with the current filters. */
      load: (): Promise<boolean> =>
        run(async () => {
          if (store.documentTypes().length === 0) {
            const types = await firstValueFrom(api.documentTypes());
            patchState(store, { documentTypes: types.data });
          }
          await refresh();
        }, 'loading'),

      setFilters: (filters: NumberingSeriesFilters): Promise<boolean> => {
        patchState(store, { filters });
        return run(refresh, 'loading');
      },

      create: (payload: NumberingSeriesRequest): Promise<boolean> =>
        run(async () => {
          await firstValueFrom(api.create(payload));
          await refresh();
        }, 'saving'),

      update: (id: string, payload: NumberingSeriesRequest): Promise<boolean> =>
        run(async () => {
          await firstValueFrom(api.update(id, payload));
          await refresh();
        }, 'saving'),
    };
  }),
);
