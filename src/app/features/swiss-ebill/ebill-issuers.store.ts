import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import { EbillIssuer, EbillIssuerPayload, SwissEbillApiService } from '@core';
import { EBILL_OK, EbillOutcome, failureOf } from './swiss-ebill.util';

export interface EbillIssuersState {
  issuers: EbillIssuer[];
  loading: boolean;
  saving: boolean;
  error: string | null;
}

/** The eBill issuers of the tenant: list, creation, changes and secret rotation. */
export const EbillIssuersStore = signalStore(
  withState<EbillIssuersState>({ issuers: [], loading: false, saving: false, error: null }),
  withMethods((store, api = inject(SwissEbillApiService)) => ({
    load: async (): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        patchState(store, { issuers: (await firstValueFrom(api.listIssuers())).data ?? [], loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: failureOf(error).errorKey });
      }
    },
    create: async (payload: EbillIssuerPayload): Promise<EbillOutcome> => {
      patchState(store, { saving: true });
      try {
        const response = await firstValueFrom(api.createIssuer(payload));
        patchState(store, { issuers: [...store.issuers(), response.data], saving: false });
        return EBILL_OK;
      } catch (error) {
        patchState(store, { saving: false });
        return failureOf(error);
      }
    },
    /** Puts the saved issuer in the list, without the secret the answer may carry. */
    replace: (issuer: EbillIssuer): void => {
      patchState(store, {
        issuers: store.issuers().map((item) => (item.id === issuer.id ? { ...issuer, webhook_secret: null } : item)),
      });
    },
    /** Hands the new secret to the caller, which shows it once; the store never keeps it. */
    rotateSecret: async (id: string): Promise<EbillOutcome & { secret: string | null }> => {
      try {
        const { data } = await firstValueFrom(api.rotateIssuerWebhookSecret(id));
        patchState(store, {
          issuers: store.issuers().map((item) => (item.id === id ? { ...item, has_webhook_secret: true } : item)),
        });
        return { ...EBILL_OK, secret: data.webhook_secret };
      } catch (error) {
        return { ...failureOf(error), secret: null };
      }
    },
    makeDefault: async (id: string): Promise<EbillOutcome> => {
      try {
        await firstValueFrom(api.makeDefaultIssuer(id));
        patchState(store, { issuers: store.issuers().map((item) => ({ ...item, is_default: item.id === id })) });
        return EBILL_OK;
      } catch (error) {
        return failureOf(error);
      }
    },
    remove: async (id: string): Promise<EbillOutcome> => {
      try {
        await firstValueFrom(api.deleteIssuer(id));
        patchState(store, { issuers: store.issuers().filter((item) => item.id !== id) });
        return EBILL_OK;
      } catch (error) {
        return failureOf(error);
      }
    },
    testConnection: async (id: string): Promise<EbillOutcome> => {
      try {
        const { settings } = (await firstValueFrom(api.testIssuerConnection(id))).data;
        patchState(store, { issuers: store.issuers().map((item) => (item.id === id ? { ...item, ...settings } : item)) });
        return EBILL_OK;
      } catch (error) {
        return failureOf(error);
      }
    },
  })),
);
