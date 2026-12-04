import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  OaiConfigurableCountry,
  OaiForeignCountry,
  OaiForeignInvoicePayload,
  OaiFrResponsePayload,
  OaiImportPayload,
  OaiInvoice,
  OaiInvoiceFilters,
  OaiItalianSendPayload,
  OaiPageMeta,
  OaiXmlValidation,
  OpenApiInvoiceApiService,
} from '@core';
import { OaiOutcome, attempt, failureOf } from './openapi-invoice.util';

export interface OaiInvoicesState {
  invoices: OaiInvoice[];
  meta: OaiPageMeta | null;
  filters: OaiInvoiceFilters;
  detail: OaiInvoice | null;
  validation: OaiXmlValidation | null;
  loading: boolean;
  busy: boolean;
  error: string | null;
}

/** Invoice list with filters, the detail with its status timeline, and every transmission action (SDI, EU, WW, import, simulation). */
export const OaiInvoicesStore = signalStore(
  withState<OaiInvoicesState>({
    invoices: [],
    meta: null,
    filters: {},
    detail: null,
    validation: null,
    loading: false,
    busy: false,
    error: null,
  }),
  withMethods((store, api = inject(OpenApiInvoiceApiService)) => {
    const load = async (filters: OaiInvoiceFilters = store.filters()): Promise<void> => {
      patchState(store, { loading: true, error: null, filters });
      try {
        const response = await firstValueFrom(api.listInvoices(filters));
        patchState(store, { invoices: response.data, meta: response.meta ?? null, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: failureOf(error).errorKey });
      }
    };

    const write = async (action: () => Promise<unknown>, reload = true): Promise<OaiOutcome> => {
      patchState(store, { busy: true });
      const outcome = await attempt(action);
      patchState(store, { busy: false });
      if (outcome.ok && reload) {
        await load();
      }
      return outcome;
    };

    const open = async (id: string): Promise<void> => {
      try {
        patchState(store, { detail: (await firstValueFrom(api.getInvoice(id))).data });
      } catch (error) {
        patchState(store, { error: failureOf(error).errorKey });
      }
    };

    return {
      load,
      open,
      close: (): void => patchState(store, { detail: null }),
      clearValidation: (): void => patchState(store, { validation: null }),
      validate: async (xml: string): Promise<OaiOutcome> => {
        patchState(store, { busy: true, validation: null });
        try {
          patchState(store, {
            validation: (await firstValueFrom(api.validateXml(xml))).data,
            busy: false,
          });
          return { ok: true, errorKey: null, code: null, detail: null, remote: null };
        } catch (error) {
          patchState(store, { busy: false });
          return failureOf(error);
        }
      },
      sendItalian: (payload: OaiItalianSendPayload): Promise<OaiOutcome> =>
        write(() => firstValueFrom(api.sendItalianInvoice(payload))),
      sendForeign: (
        country: OaiForeignCountry,
        payload: OaiForeignInvoicePayload,
      ): Promise<OaiOutcome> =>
        write(() => firstValueFrom(api.sendForeignInvoice(country, payload))),
      importInvoice: (payload: OaiImportPayload): Promise<OaiOutcome> =>
        write(() => firstValueFrom(api.importInvoice(payload))),
      simulateSupplier: (fiscalId: string, xml?: string): Promise<OaiOutcome> =>
        write(() => firstValueFrom(api.simulateSupplierInvoice(fiscalId, xml))),
      sync: (country: OaiConfigurableCountry): Promise<OaiOutcome> =>
        write(() => firstValueFrom(api.syncInvoices(country))),
      refresh: (id: string): Promise<OaiOutcome> =>
        write(async () => {
          patchState(store, { detail: (await firstValueFrom(api.refreshInvoice(id))).data });
        }),
      retry: (id: string): Promise<OaiOutcome> => write(() => firstValueFrom(api.retryInvoice(id))),
      respond: (id: string, payload: OaiFrResponsePayload): Promise<OaiOutcome> =>
        write(async () => {
          patchState(store, {
            detail: (await firstValueFrom(api.respondToInvoice(id, payload))).data,
          });
        }),
      download: async (id: string, format: 'xml' | 'pdf'): Promise<Blob | null> => {
        try {
          return await firstValueFrom(api.downloadInvoice(id, format));
        } catch (error) {
          patchState(store, { error: failureOf(error).errorKey });
          return null;
        }
      },
      downloadAttachment: async (id: string, index: number): Promise<Blob | null> => {
        try {
          return await firstValueFrom(api.downloadAttachment(id, index));
        } catch (error) {
          patchState(store, { error: failureOf(error).errorKey });
          return null;
        }
      },
    };
  }),
);
