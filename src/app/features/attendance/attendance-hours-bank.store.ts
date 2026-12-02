import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  AttendanceApiService,
  AttendanceTimeBankAdjustmentPayload,
  AttendanceTimeBankBucket,
  AttendanceTimeBankLedgerFilters,
  AttendanceTimeBankStatus,
  AttendanceTimeBankTransaction,
  AttendanceTimeBankTransactionType,
} from '@core';
import { ActionResult } from './attendance-clock.store';

export interface HoursBankState {
  employeeId: string;
  bucket: AttendanceTimeBankBucket | '';
  type: AttendanceTimeBankTransactionType | '';
  from: string;
  to: string;
  page: number;
  perPage: number;
  total: number;
  status: AttendanceTimeBankStatus | null;
  transactions: AttendanceTimeBankTransaction[];
  loading: boolean;
  saving: boolean;
  loadError: unknown;
}

const initialState: HoursBankState = {
  employeeId: 'me',
  bucket: '',
  type: '',
  from: '',
  to: '',
  page: 1,
  perPage: 25,
  total: 0,
  status: null,
  transactions: [],
  loading: false,
  saving: false,
  loadError: null,
};

/** State for the Hours Bank (`Banca Ore / Gleitzeit`) ledger and manual adjustments. */
export const HoursBankStore = signalStore(
  withState(initialState),
  withComputed(({ status }) => ({
    ledger: computed(() => status()?.ledger ?? null),
    telework: computed(() => status()?.telework ?? null),
    employee: computed(() => status()?.employee ?? null),
  })),
  withMethods((store, api = inject(AttendanceApiService)) => {
    let sequence = 0;

    const load = async (): Promise<void> => {
      const ticket = ++sequence;
      patchState(store, { loading: true, loadError: null });
      const filters: AttendanceTimeBankLedgerFilters = {
        page: store.page(),
        per_page: store.perPage(),
        ...(store.bucket() ? { bucket: store.bucket() as AttendanceTimeBankBucket } : {}),
        ...(store.type() ? { type: store.type() as AttendanceTimeBankTransactionType } : {}),
        ...(store.from() ? { from: store.from() } : {}),
        ...(store.to() ? { to: store.to() } : {}),
      };
      try {
        const [statusRes, ledgerRes] = await Promise.all([
          firstValueFrom(api.getTimeBank(store.employeeId())),
          firstValueFrom(api.getTimeBankLedger(store.employeeId(), filters)),
        ]);
        if (ticket === sequence) {
          patchState(store, {
            status: statusRes.data,
            transactions: ledgerRes.data,
            total: ledgerRes.meta.total,
            loading: false,
          });
        }
      } catch (error) {
        if (ticket === sequence) {
          patchState(store, { loading: false, loadError: error });
        }
      }
    };

    return {
      load,
      async setEmployee(employeeId: string): Promise<void> {
        patchState(store, { employeeId: employeeId || 'me', page: 1 });
        await load();
      },
      async setFilters(filters: {
        bucket?: AttendanceTimeBankBucket | '';
        type?: AttendanceTimeBankTransactionType | '';
        from?: string;
        to?: string;
      }): Promise<void> {
        patchState(store, { ...filters, page: 1 });
        await load();
      },
      async setPage(page: number): Promise<void> {
        patchState(store, { page });
        await load();
      },
      async adjust(
        employeeId: string,
        payload: AttendanceTimeBankAdjustmentPayload,
      ): Promise<ActionResult> {
        patchState(store, { saving: true });
        try {
          await firstValueFrom(api.adjustTimeBank(employeeId, payload));
          await load();
          patchState(store, { saving: false });
          return { ok: true };
        } catch (error) {
          patchState(store, { saving: false });
          return { ok: false, error };
        }
      },
    };
  }),
);
