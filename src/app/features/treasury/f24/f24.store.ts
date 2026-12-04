import { HttpErrorResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import { F24Deadline, F24Delegation, F24Payload, F24TaxCode, F24ValidationIssue, TreasuryBankingApiService } from '@core';

export interface F24State {
  year: number;
  deadlines: F24Deadline[];
  delegations: F24Delegation[];
  taxCodes: F24TaxCode[];
  /** Issues found by the last validation, shown next to the delegation. */
  issues: F24ValidationIssue[];
  loading: boolean;
  busy: boolean;
  /** A translation key or the message sent by the API. */
  error: string | null;
}

const initialState: F24State = {
  year: new Date().getFullYear(),
  deadlines: [],
  delegations: [],
  taxCodes: [],
  issues: [],
  loading: false,
  busy: false,
  error: null,
};

/** The message the API sent for a failed call (validation error first), or null when it sent none. */
export function f24ErrorMessage(error: unknown): string | null {
  if (!(error instanceof HttpErrorResponse)) {
    return null;
  }
  const body = error.error as { message?: string; detail?: string; errors?: Record<string, string[]> } | null;
  const first = body?.errors ? Object.values(body.errors).flat()[0] : undefined;
  return first ?? body?.detail ?? body?.message ?? null;
}

/** Deadlines of the year and the F24 delegations of the company, with the actions on a delegation. */
export const F24Store = signalStore(
  withState(initialState),
  withMethods((store, api = inject(TreasuryBankingApiService)) => {
    const run = async (action: () => Promise<void>, flag: 'loading' | 'busy', fallback: string): Promise<boolean> => {
      patchState(store, flag === 'loading' ? { loading: true, error: null } : { busy: true, error: null });
      try {
        await action();
        return true;
      } catch (error) {
        patchState(store, { error: f24ErrorMessage(error) ?? fallback });
        return false;
      } finally {
        patchState(store, flag === 'loading' ? { loading: false } : { busy: false });
      }
    };

    const refresh = async (): Promise<void> => {
      const [deadlines, delegations] = await Promise.all([
        firstValueFrom(api.getF24Deadlines(store.year())),
        firstValueFrom(api.getF24Delegations()),
      ]);
      patchState(store, { deadlines: deadlines.data, delegations: delegations.data });
    };

    const act = (call: () => Promise<unknown>): Promise<boolean> =>
      run(
        async () => {
          await call();
          await refresh();
        },
        'busy',
        'F24.ACTION_ERROR',
      );

    return {
      load: (): Promise<boolean> =>
        run(
          async () => {
            if (store.taxCodes().length === 0) {
              const codes = await firstValueFrom(api.getF24TaxCodes());
              patchState(store, { taxCodes: codes.data });
            }
            await refresh();
          },
          'loading',
          'F24.LOAD_ERROR',
        ),

      /** The delegation with its lines, for the editor; null when it cannot be read. */
      fetchDelegation: async (id: string): Promise<F24Delegation | null> => {
        try {
          return (await firstValueFrom(api.getF24Delegation(id))).data;
        } catch (error) {
          patchState(store, { error: f24ErrorMessage(error) ?? 'F24.ACTION_ERROR' });
          return null;
        }
      },

      /** Creates a delegation (no id) or replaces the data and lines of a draft or validated one. */
      save: (id: string | null, payload: F24Payload): Promise<boolean> =>
        act(() => firstValueFrom(id ? api.updateF24Delegation(id, payload) : api.createF24Delegation(payload))),

      setYear: (year: number): Promise<boolean> => {
        patchState(store, { year });
        return run(refresh, 'loading', 'F24.LOAD_ERROR');
      },

      /** Validates a delegation; the issues found stay in the state. */
      validate: async (id: string): Promise<boolean> => {
        patchState(store, { issues: [] });
        let valid = false;
        const ok = await act(async () => {
          const result = await firstValueFrom(api.validateF24Delegation(id));
          valid = result.data.valid;
          patchState(store, { issues: result.data.issues });
        });
        return ok && valid;
      },

      generate: (id: string): Promise<boolean> => act(() => firstValueFrom(api.generateF24File(id))),
      markPaid: (id: string): Promise<boolean> => act(() => firstValueFrom(api.markF24Paid(id))),
      remove: (id: string): Promise<boolean> => act(() => firstValueFrom(api.deleteF24Delegation(id))),

      downloadFile: async (id: string): Promise<Blob | null> => {
        try {
          return await firstValueFrom(api.downloadF24File(id));
        } catch (error) {
          patchState(store, { error: f24ErrorMessage(error) ?? 'F24.ACTION_ERROR' });
          return null;
        }
      },

      downloadSummary: async (id: string): Promise<Blob | null> => {
        try {
          return await firstValueFrom(api.downloadF24SummaryPdf(id));
        } catch (error) {
          patchState(store, { error: f24ErrorMessage(error) ?? 'F24.ACTION_ERROR' });
          return null;
        }
      },
    };
  }),
);
