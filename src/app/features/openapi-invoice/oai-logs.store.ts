import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import { OaiApiLog, OaiPageMeta, OaiWebhookEvent, OpenApiInvoiceApiService } from '@core';
import { OaiOutcome, attempt, failureOf } from './openapi-invoice.util';

export interface OaiLogsState {
  apiLogs: OaiApiLog[];
  apiMeta: OaiPageMeta | null;
  apiOnlyFailed: boolean;
  events: OaiWebhookEvent[];
  eventsMeta: OaiPageMeta | null;
  eventStatus: string | null;
  loading: boolean;
  busy: boolean;
  error: string | null;
}

/** Audit logs: calls to the API (with the raw answers) and the callbacks received, with manual reprocessing. */
export const OaiLogsStore = signalStore(
  withState<OaiLogsState>({
    apiLogs: [],
    apiMeta: null,
    apiOnlyFailed: false,
    events: [],
    eventsMeta: null,
    eventStatus: null,
    loading: false,
    busy: false,
    error: null,
  }),
  withMethods((store, api = inject(OpenApiInvoiceApiService)) => {
    const loadApi = async (page = 1, onlyFailed = store.apiOnlyFailed()): Promise<void> => {
      patchState(store, { loading: true, error: null, apiOnlyFailed: onlyFailed });
      try {
        const response = await firstValueFrom(
          api.listApiLogs(onlyFailed ? false : undefined, page),
        );
        patchState(store, {
          apiLogs: response.data,
          apiMeta: response.meta ?? null,
          loading: false,
        });
      } catch (error) {
        patchState(store, { loading: false, error: failureOf(error).errorKey });
      }
    };

    const loadEvents = async (
      page = 1,
      status: string | null = store.eventStatus(),
    ): Promise<void> => {
      patchState(store, { loading: true, error: null, eventStatus: status });
      try {
        const response = await firstValueFrom(api.listWebhookEvents(status ?? undefined, page));
        patchState(store, {
          events: response.data,
          eventsMeta: response.meta ?? null,
          loading: false,
        });
      } catch (error) {
        patchState(store, { loading: false, error: failureOf(error).errorKey });
      }
    };

    return {
      loadApi,
      loadEvents,
      reprocess: async (id: string): Promise<OaiOutcome> => {
        patchState(store, { busy: true });
        const outcome = await attempt(() => firstValueFrom(api.reprocessWebhookEvent(id)));
        patchState(store, { busy: false });
        await loadEvents();
        return outcome;
      },
    };
  }),
);
