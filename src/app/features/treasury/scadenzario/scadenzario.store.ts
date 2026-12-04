import { HttpErrorResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import { ScadenzarioEntry, ScadenzarioSource, ScadenzarioTotals, TreasuryBankingApiService } from '@core';

export const SCADENZARIO_SOURCES: readonly ScadenzarioSource[] = ['receivables', 'payables', 'f24'];

export interface ScadenzarioState {
  from: string | null;
  to: string | null;
  sources: ScadenzarioSource[];
  entries: ScadenzarioEntry[];
  summary: Record<string, ScadenzarioTotals>;
  truncated: boolean;
  loading: boolean;
  /** A translation key or the message sent by the API. */
  error: string | null;
}

const initialState: ScadenzarioState = {
  from: null,
  to: null,
  sources: [...SCADENZARIO_SOURCES],
  entries: [],
  summary: {},
  truncated: false,
  loading: false,
  error: null,
};

/** The message the API sent for a failed call (validation error first), or null when it sent none. */
export function scadenzarioErrorMessage(error: unknown): string | null {
  if (!(error instanceof HttpErrorResponse)) {
    return null;
  }
  const body = error.error as { message?: string; detail?: string; errors?: Record<string, string[]> } | null;
  const first = body?.errors ? Object.values(body.errors).flat()[0] : undefined;
  return first ?? body?.detail ?? body?.message ?? null;
}

/** Entries of one period from receivables, payables and F24, filtered by source, with the totals per currency. */
export const ScadenzarioStore = signalStore(
  withState(initialState),
  withMethods((store, api = inject(TreasuryBankingApiService)) => {
    const load = async (): Promise<boolean> => {
      patchState(store, { loading: true, error: null });
      try {
        const result = await firstValueFrom(
          api.getScadenzario({
            from: store.from() ?? undefined,
            to: store.to() ?? undefined,
            sources: store.sources().length === SCADENZARIO_SOURCES.length ? undefined : store.sources(),
          }),
        );
        patchState(store, {
          entries: result.data,
          summary: result.meta.summary,
          truncated: result.meta.truncated,
          from: result.meta.from,
          to: result.meta.to,
        });
        return true;
      } catch (error) {
        patchState(store, { error: scadenzarioErrorMessage(error) ?? 'SCADENZARIO.LOAD_ERROR' });
        return false;
      } finally {
        patchState(store, { loading: false });
      }
    };

    return {
      load,
      setPeriod: (from: string | null, to: string | null): Promise<boolean> => {
        patchState(store, { from, to });
        return load();
      },
      setSources: (sources: ScadenzarioSource[]): Promise<boolean> => {
        patchState(store, { sources });
        return load();
      },
    };
  }),
);
