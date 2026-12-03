import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  DebtLeasingApiService,
  DlInstallment,
  DlLeasing,
  DlLeasingCloseStatus,
  DlLeasingPayload,
  DlListFilters,
  DlMaxicanone,
  DlNotaFilters,
  DlNotaIntegrativa,
  DlPageMeta,
} from '@core';
import { DL_OK, DlOutcome, failureOf } from './debt-leasing.util';

export interface LeasingState {
  contracts: DlLeasing[];
  meta: DlPageMeta | null;
  filters: DlListFilters;
  selected: DlLeasing | null;
  schedule: DlInstallment[];
  maxicanone: DlMaxicanone | null;
  nota: DlNotaIntegrativa | null;
  notaFilters: DlNotaFilters;
  loading: boolean;
  detailLoading: boolean;
  saving: boolean;
  error: string | null;
}

/** Leasing contracts: register, schedule, multi-year maxicanone deferral (OIC 12) and the Nota Integrativa reconciliation. */
export const LeasingStore = signalStore(
  withState<LeasingState>({
    contracts: [],
    meta: null,
    filters: {},
    selected: null,
    schedule: [],
    maxicanone: null,
    nota: null,
    notaFilters: { tax_rate_percent: '24' },
    loading: false,
    detailLoading: false,
    saving: false,
    error: null,
  }),
  withMethods((store, api = inject(DebtLeasingApiService)) => {
    const load = async (filters?: DlListFilters): Promise<void> => {
      const active = filters ?? store.filters();
      patchState(store, { filters: active, loading: true, error: null });
      try {
        const response = await firstValueFrom(api.listLeasing(active));
        patchState(store, {
          contracts: response.data,
          meta: response.meta ?? null,
          loading: false,
        });
      } catch (error) {
        patchState(store, { loading: false, error: failureOf(error).errorKey });
      }
    };

    /** The reconciliation of every OIC 12 contract (art. 2427 n. 22 c.c.), for a fiscal year and a tax rate. */
    const loadNota = async (filters?: DlNotaFilters): Promise<void> => {
      const active = filters ?? store.notaFilters();
      patchState(store, { notaFilters: active, loading: true, error: null });
      try {
        const response = await firstValueFrom(api.getNotaIntegrativa(active));
        patchState(store, { nota: response.data, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: failureOf(error).errorKey });
      }
    };

    const open = async (id: string): Promise<void> => {
      patchState(store, {
        selected: store.contracts().find((lease) => lease.id === id) ?? null,
        schedule: [],
        maxicanone: null,
        detailLoading: true,
        error: null,
      });
      try {
        const [lease, schedule, maxicanone] = await Promise.all([
          firstValueFrom(api.getLeasing(id)),
          firstValueFrom(api.getLeasingSchedule(id)),
          firstValueFrom(api.getLeasingMaxicanone(id)).catch(() => null),
        ]);
        patchState(store, {
          selected: lease.data,
          schedule: schedule.data,
          maxicanone: maxicanone?.data ?? null,
          detailLoading: false,
        });
      } catch (error) {
        patchState(store, { detailLoading: false, error: failureOf(error).errorKey });
      }
    };

    const close = (): void => patchState(store, { selected: null, schedule: [], maxicanone: null });

    const write = async (call: () => Promise<unknown>): Promise<DlOutcome> => {
      patchState(store, { saving: true });
      try {
        await call();
        patchState(store, { saving: false });
        const current = store.selected();
        await load();
        if (current !== null) {
          await open(current.id);
        }
        return DL_OK;
      } catch (error) {
        patchState(store, { saving: false });
        return failureOf(error);
      }
    };

    return {
      load,
      loadNota,
      open,
      close,
      save: async (payload: DlLeasingPayload, id?: string): Promise<DlOutcome> => {
        patchState(store, { saving: true });
        try {
          const response = await firstValueFrom(
            id ? api.updateLeasing(id, payload) : api.createLeasing(payload),
          );
          patchState(store, { saving: false });
          await load();
          if (store.selected()?.id === response.data.id) {
            await open(response.data.id);
          }
          return DL_OK;
        } catch (error) {
          patchState(store, { saving: false });
          return failureOf(error);
        }
      },
      remove: async (id: string): Promise<DlOutcome> => {
        patchState(store, { saving: true });
        try {
          await firstValueFrom(api.deleteLeasing(id));
          patchState(store, { saving: false });
          if (store.selected()?.id === id) {
            close();
          }
          await load();
          return DL_OK;
        } catch (error) {
          patchState(store, { saving: false });
          return failureOf(error);
        }
      },
      closeContract: (id: string, status: DlLeasingCloseStatus): Promise<DlOutcome> =>
        write(() => firstValueFrom(api.closeLeasing(id, status))),
      generate: (id: string): Promise<DlOutcome> =>
        write(() => firstValueFrom(api.generateLeasingSchedule(id))),
      post: (id: string, number?: number): Promise<DlOutcome> =>
        write(() =>
          firstValueFrom(
            api.postLeasingInstallment(id, number ? { installment_number: number } : {}),
          ),
        ),
      markPaid: (id: string, number: number, paidAt?: string): Promise<DlOutcome> =>
        write(() => firstValueFrom(api.payLeasingInstallment(id, number, paidAt))),
      /** Posts the risconto attivo of the maxicanone for a fiscal year (OIC 12 contracts only). */
      postDeferral: (id: string, fiscalYear: number): Promise<DlOutcome> =>
        write(() =>
          firstValueFrom(
            api.postLeasingInstallment(id, {
              post_installment: false,
              post_maxicanone_deferral: true,
              fiscal_year: fiscalYear,
            }),
          ),
        ),
    };
  }),
);
