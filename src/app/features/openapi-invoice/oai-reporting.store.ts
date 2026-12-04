import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import { OaiEreport, OaiEreportPayload, OpenApiInvoiceApiService } from '@core';
import { OaiOutcome, attempt, failureOf } from './openapi-invoice.util';

export interface OaiReportingState {
  reports: OaiEreport[];
  loading: boolean;
  busy: boolean;
  error: string | null;
}

/** French e-reporting (FR-ereporting) and payment notifications (FR-payment-notifications). */
export const OaiReportingStore = signalStore(
  withState<OaiReportingState>({ reports: [], loading: false, busy: false, error: null }),
  withMethods((store, api = inject(OpenApiInvoiceApiService)) => {
    const load = async (): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        patchState(store, {
          reports: (await firstValueFrom(api.listEreports())).data,
          loading: false,
        });
      } catch (error) {
        patchState(store, { loading: false, error: failureOf(error).errorKey });
      }
    };

    const write = async (action: () => Promise<unknown>): Promise<OaiOutcome> => {
      patchState(store, { busy: true });
      const outcome = await attempt(action);
      patchState(store, { busy: false });
      if (outcome.ok) {
        await load();
      }
      return outcome;
    };

    return {
      load,
      create: (payload: OaiEreportPayload): Promise<OaiOutcome> =>
        write(() => firstValueFrom(api.createEreport(payload))),
      sync: (): Promise<OaiOutcome> => write(() => firstValueFrom(api.syncEreports())),
      refresh: (id: string): Promise<OaiOutcome> =>
        write(() => firstValueFrom(api.refreshEreport(id))),
      notifyPayment: (payload: {
        invoice_id?: string;
        document_number?: string;
      }): Promise<OaiOutcome> => write(() => firstValueFrom(api.notifyPayment(payload))),
    };
  }),
);
