import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  BankAccountResource,
  CollectionRemittancesApiService,
  CrDictionary,
  CrMandate,
  CrMandateFilters,
  CrMandatePayload,
  CrPageMeta,
  TreasuryApiService,
} from '@core';
import { CR_OK, CrOutcome, failureOf, saveBlob } from './collection-remittances.util';

export interface MandatesState {
  rows: CrMandate[];
  meta: CrPageMeta | null;
  filters: CrMandateFilters;
  dictionary: CrDictionary | null;
  banks: BankAccountResource[];
  loading: boolean;
  saving: boolean;
  error: string | null;
}

const initialState: MandatesState = {
  rows: [],
  meta: null,
  filters: { page: 1, per_page: 20 },
  dictionary: null,
  banks: [],
  loading: false,
  saving: false,
  error: null,
};

/** The mandate archive: search and filters, and the mandate lifecycle (save, signed document, activate, suspend, revoke, PDF). */
export const MandatesStore = signalStore(
  withState(initialState),
  withMethods((store, api = inject(CollectionRemittancesApiService), treasury = inject(TreasuryApiService)) => {
    let sequence = 0;

    const load = async (): Promise<void> => {
      const ticket = ++sequence;
      patchState(store, { loading: true, error: null });
      try {
        const response = await firstValueFrom(api.listMandates(store.filters()));
        if (ticket === sequence) {
          patchState(store, { rows: response.data, meta: response.meta, loading: false });
        }
      } catch (error) {
        if (ticket === sequence) {
          patchState(store, { loading: false, error: (await failureOf(error)).errorKey });
        }
      }
    };

    const write = async (call: () => Promise<CrMandate | void>): Promise<CrOutcome> => {
      patchState(store, { saving: true, error: null });
      try {
        await call();
        patchState(store, { saving: false });
        await load();
        return CR_OK;
      } catch (error) {
        const outcome = await failureOf(error);
        patchState(store, { saving: false, error: outcome.errorKey });
        return outcome;
      }
    };

    return {
      load,
      async init(): Promise<void> {
        try {
          const [dictionary, banks] = await Promise.all([
            firstValueFrom(api.getDictionary()),
            firstValueFrom(treasury.getBankAccounts()),
          ]);
          patchState(store, { dictionary: dictionary.data, banks: banks.data });
        } catch (error) {
          patchState(store, { error: (await failureOf(error)).errorKey });
        }
        await load();
      },
      async setFilters(change: Partial<CrMandateFilters>): Promise<void> {
        patchState(store, { filters: { ...store.filters(), page: 1, ...change } });
        await load();
      },
      async setPage(page: number): Promise<void> {
        patchState(store, { filters: { ...store.filters(), page } });
        await load();
      },
      /** Creates (without id) or changes a mandate; the optional signed document is uploaded right after. */
      save(id: string | null, payload: CrMandatePayload, document: File | null): Promise<CrOutcome> {
        return write(async () => {
          const saved = await firstValueFrom(id === null ? api.createMandate(payload) : api.updateMandate(id, payload));
          if (document !== null) {
            await firstValueFrom(api.uploadMandateDocument(saved.data.id, document, payload.signed_at));
          }
        });
      },
      uploadDocument(id: string, file: File, signedAt: string | null): Promise<CrOutcome> {
        return write(async () => {
          await firstValueFrom(api.uploadMandateDocument(id, file, signedAt));
        });
      },
      activate(id: string): Promise<CrOutcome> {
        return write(async () => {
          await firstValueFrom(api.activateMandate(id));
        });
      },
      suspend(id: string): Promise<CrOutcome> {
        return write(async () => {
          await firstValueFrom(api.suspendMandate(id));
        });
      },
      revoke(id: string, reason: string): Promise<CrOutcome> {
        return write(async () => {
          await firstValueFrom(api.revokeMandate(id, reason));
        });
      },
      async downloadPdf(mandate: CrMandate): Promise<CrOutcome> {
        try {
          saveBlob(await firstValueFrom(api.downloadMandatePdf(mandate.id)), `mandate-${mandate.unique_mandate_reference}.pdf`);
          return CR_OK;
        } catch (error) {
          const outcome = await failureOf(error);
          patchState(store, { error: outcome.errorKey });
          return outcome;
        }
      },
      clearError(): void {
        patchState(store, { error: null });
      },
    };
  }),
);
