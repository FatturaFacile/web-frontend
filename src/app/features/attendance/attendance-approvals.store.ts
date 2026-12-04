import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  AttendanceApiService,
  AttendanceApprovals,
  AttendanceJurisdiction,
  AttendanceMonthlyCloseResult,
  AttendanceOvertimeMode,
} from '@core';
import { ActionResult } from './attendance-clock.store';
import { asList, currentMonth, shiftMonth } from './attendance.util';

/** The personnel office's choice for the overtime of one employee. */
export interface OvertimeAllocation {
  mode: AttendanceOvertimeMode;
  /** Minutes to approve; null approves all the overtime of the month. */
  approvedMinutes: number | null;
}

export interface ApprovalsState {
  year: number;
  month: number;
  jurisdiction: AttendanceJurisdiction | null;
  data: AttendanceApprovals | null;
  defaultMode: AttendanceOvertimeMode;
  /** Per employee id; an employee without an entry follows `defaultMode` and approves everything. */
  allocations: Record<string, OvertimeAllocation>;
  loading: boolean;
  saving: boolean;
  loadError: unknown;
  /** The answer of the last monthly close: the employees closed and those that need attention. */
  closeResult: AttendanceMonthlyCloseResult | null;
}

const now = currentMonth('Europe/Zurich');

const initialState: ApprovalsState = {
  // The month that just ended is the one the personnel office closes.
  ...shiftMonth(now.year, now.month, -1),
  jurisdiction: null,
  data: null,
  defaultMode: 'time_bank_gleitzeit',
  allocations: {},
  loading: false,
  saving: false,
  loadError: null,
  closeResult: null,
};

/** State of the approvals screen: pending corrections, days with findings, overtime and the monthly close. */
export const ApprovalsStore = signalStore(
  withState(initialState),
  withComputed(({ data, allocations, defaultMode }) => ({
    corrections: computed(() => data()?.corrections ?? []),
    anomalies: computed(() => asList(data()?.anomalies)),
    overtime: computed(() => asList(data()?.overtime)),
    closable: computed(() =>
      asList(data()?.overtime).filter((row) => row.can_close && !row.closed),
    ),
    closedCount: computed(() => asList(data()?.overtime).filter((row) => row.closed).length),
    allocationOf: computed(() => (employeeId: string): OvertimeAllocation => {
      return allocations()[employeeId] ?? { mode: defaultMode(), approvedMinutes: null };
    }),
  })),
  withMethods((store, api = inject(AttendanceApiService)) => {
    let sequence = 0;

    const load = async (): Promise<void> => {
      const ticket = ++sequence;
      patchState(store, { loading: true, loadError: null });
      try {
        const response = await firstValueFrom(
          api.getApprovals(store.year(), store.month(), store.jurisdiction() ?? undefined),
        );
        if (ticket === sequence) {
          patchState(store, { data: response.data, loading: false });
        }
      } catch (error) {
        if (ticket === sequence) {
          patchState(store, { data: null, loading: false, loadError: error });
        }
      }
    };

    const save = async (call: () => Promise<unknown>): Promise<ActionResult> => {
      patchState(store, { saving: true });
      try {
        await call();
        await load();
        patchState(store, { saving: false });
        return { ok: true };
      } catch (error) {
        patchState(store, { saving: false });
        return { ok: false, error };
      }
    };

    return {
      load,
      async navigate(delta: -1 | 1): Promise<void> {
        patchState(store, {
          ...shiftMonth(store.year(), store.month(), delta),
          allocations: {},
          closeResult: null,
        });
        await load();
      },
      async setJurisdiction(jurisdiction: AttendanceJurisdiction | null): Promise<void> {
        patchState(store, { jurisdiction, closeResult: null });
        await load();
      },
      setDefaultMode(defaultMode: AttendanceOvertimeMode): void {
        patchState(store, { defaultMode });
      },
      setAllocation(employeeId: string, change: Partial<OvertimeAllocation>): void {
        const current = store.allocationOf()(employeeId);
        patchState(store, {
          allocations: { ...store.allocations(), [employeeId]: { ...current, ...change } },
        });
      },
      approve(id: string): Promise<ActionResult> {
        return save(() => firstValueFrom(api.approveCorrection(id)));
      },
      reject(id: string, reason: string): Promise<ActionResult> {
        return save(() => firstValueFrom(api.rejectCorrection(id, reason.trim())));
      },
      /** Acknowledges a day with findings so the month can be closed. */
      acknowledge(timesheetId: string, note: string): Promise<ActionResult> {
        return save(() => firstValueFrom(api.validateDay(timesheetId, note.trim() || undefined)));
      },
      /** Approves the overtime, splits it between time bank and payroll and locks the month. */
      async closeMonth(employeeIds: readonly string[]): Promise<ActionResult> {
        patchState(store, { saving: true, closeResult: null });
        try {
          const response = await firstValueFrom(
            api.closeMonth({
              year: store.year(),
              month: store.month(),
              employee_ids: [...employeeIds],
              default_mode: store.defaultMode(),
              allocations: employeeIds.map((employeeId) => {
                const allocation = store.allocationOf()(employeeId);
                return {
                  employee_id: employeeId,
                  mode: allocation.mode,
                  approved_minutes: allocation.approvedMinutes,
                };
              }),
            }),
          );
          patchState(store, { closeResult: response.data });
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
