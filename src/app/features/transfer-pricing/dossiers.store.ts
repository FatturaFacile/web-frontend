import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  TpDossier,
  TpDossierFilters,
  TpExportFormat,
  TpExportSection,
  TpPageMeta,
  TransferPricingApiService,
} from '@core';
import { saveBlob, TP_OK, TpOutcome, tpFailureOf } from './transfer-pricing.util';

export interface DossiersState {
  rows: TpDossier[];
  meta: TpPageMeta | null;
  filters: TpDossierFilters;
  selected: TpDossier | null;
  loading: boolean;
  saving: boolean;
  error: string | null;
}

const initialState: DossiersState = {
  rows: [],
  meta: null,
  filters: { page: 1, per_page: 20 },
  selected: null,
  loading: false,
  saving: false,
  error: null,
};

/** Country file (IT) and ESTV benefit test (CH) dossier center: list, inspect, verify, fiscal year dossier and exports. */
export const DossiersStore = signalStore(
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
        const response = await firstValueFrom(api.listDossiers(store.filters()));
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

    const open = async (call: () => Promise<TpDossier>): Promise<TpOutcome> => {
      patchState(store, { saving: true, error: null });
      try {
        patchState(store, { selected: await call(), saving: false });
        return TP_OK;
      } catch (error) {
        patchState(store, { saving: false });
        return fail(error);
      }
    };

    return {
      load,
      async setFilters(change: Partial<TpDossierFilters>): Promise<void> {
        patchState(store, { filters: { ...store.filters(), page: 1, ...change } });
        await load();
      },
      async setPage(page: number): Promise<void> {
        patchState(store, { filters: { ...store.filters(), page } });
        await load();
      },
      select(id: string): Promise<TpOutcome> {
        return open(async () => (await firstValueFrom(api.getDossier(id))).data);
      },
      close(): void {
        patchState(store, { selected: null });
      },
      /** Unsaved preview of the fiscal year dossier. */
      previewFiscalYear(year: number): Promise<TpOutcome> {
        return open(async () => (await firstValueFrom(api.previewFiscalYearDossier(year))).data);
      },
      async generateFiscalYear(year: number): Promise<TpOutcome> {
        const outcome = await open(
          async () => (await firstValueFrom(api.generateFiscalYearDossier(year))).data,
        );
        await load();
        return outcome;
      },
      async verify(id: string, note: string | null): Promise<TpOutcome> {
        const outcome = await open(
          async () => (await firstValueFrom(api.verifyDossier(id, note))).data,
        );
        await load();
        return outcome;
      },
      async download(
        dossier: TpDossier,
        format: TpExportFormat,
        section: TpExportSection,
      ): Promise<TpOutcome> {
        try {
          const blob = await firstValueFrom(api.exportDossier(dossier.id, format, section));
          saveBlob(blob, `tp-dossier-${dossier.fiscal_year}-${section}.${format}`);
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
