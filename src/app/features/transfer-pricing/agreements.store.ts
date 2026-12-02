import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  TpAgreement,
  TpAgreementFilters,
  TpAgreementPayload,
  TpBenefitTestPayload,
  TpDictionary,
  TpPageMeta,
  TransferPricingApiService,
} from '@core';
import { saveBlob, TP_OK, TpOutcome, tpFailureOf } from './transfer-pricing.util';

export interface AgreementsState {
  rows: TpAgreement[];
  meta: TpPageMeta | null;
  filters: TpAgreementFilters;
  dictionary: TpDictionary | null;
  loading: boolean;
  saving: boolean;
  error: string | null;
}

const initialState: AgreementsState = {
  rows: [],
  meta: null,
  filters: { page: 1, per_page: 20 },
  dictionary: null,
  loading: false,
  saving: false,
  error: null,
};

/** Intercompany agreement registry: filters, save, life cycle (activate, suspend), benefit test and contract attachment. */
export const AgreementsStore = signalStore(
  withState(initialState),
  withMethods((store, api = inject(TransferPricingApiService)) => {
    let sequence = 0;

    const fail = async (error: unknown): Promise<TpOutcome> => {
      const outcome = await tpFailureOf(error);
      patchState(store, { error: outcome.errorKey });
      return outcome;
    };

    const load = async (): Promise<void> => {
      const ticket = ++sequence;
      patchState(store, { loading: true, error: null });
      try {
        const response = await firstValueFrom(api.listAgreements(store.filters()));
        if (ticket === sequence) {
          patchState(store, { rows: response.data, meta: response.meta, loading: false });
        }
      } catch (error) {
        if (ticket === sequence) {
          patchState(store, { loading: false });
          await fail(error);
        }
      }
    };

    const write = async (call: () => Promise<unknown>): Promise<TpOutcome> => {
      patchState(store, { saving: true, error: null });
      try {
        await call();
        patchState(store, { saving: false });
        await load();
        return TP_OK;
      } catch (error) {
        patchState(store, { saving: false });
        return fail(error);
      }
    };

    return {
      load,
      async init(): Promise<void> {
        try {
          const dictionary = await firstValueFrom(api.getDictionary());
          patchState(store, { dictionary: dictionary.data });
        } catch (error) {
          await fail(error);
        }
        await load();
      },
      async setFilters(change: Partial<TpAgreementFilters>): Promise<void> {
        patchState(store, { filters: { ...store.filters(), page: 1, ...change } });
        await load();
      },
      async setPage(page: number): Promise<void> {
        patchState(store, { filters: { ...store.filters(), page } });
        await load();
      },
      /** Creates (without id) or changes an agreement; the optional contract document is uploaded right after. */
      save(
        id: string | null,
        payload: TpAgreementPayload,
        document: File | null,
      ): Promise<TpOutcome> {
        return write(async () => {
          const saved = await firstValueFrom(
            id === null ? api.createAgreement(payload) : api.updateAgreement(id, payload),
          );
          if (document !== null) {
            await firstValueFrom(api.uploadAttachment(saved.data.id, document));
          }
        });
      },
      remove(id: string): Promise<TpOutcome> {
        return write(() => firstValueFrom(api.deleteAgreement(id)));
      },
      activate(id: string): Promise<TpOutcome> {
        return write(() => firstValueFrom(api.activateAgreement(id)));
      },
      suspend(id: string): Promise<TpOutcome> {
        return write(() => firstValueFrom(api.suspendAgreement(id)));
      },
      saveBenefitTest(id: string, payload: TpBenefitTestPayload): Promise<TpOutcome> {
        return write(() => firstValueFrom(api.saveBenefitTest(id, payload)));
      },
      async downloadAttachment(agreement: TpAgreement): Promise<TpOutcome> {
        try {
          saveBlob(
            await firstValueFrom(api.downloadAttachment(agreement.id)),
            `${agreement.contract_code}.pdf`,
          );
          return TP_OK;
        } catch (error) {
          return fail(error);
        }
      },
      clearError(): void {
        patchState(store, { error: null });
      },
    };
  }),
);
