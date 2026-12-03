import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  AttendanceApiService,
  AttendanceCorrectionPayload,
  AttendanceDailyDetails,
  AttendanceMonthlyTimesheet,
  AttendanceWorkMode,
} from '@core';
import { ActionResult } from './attendance-clock.store';
import { currentMonth, shiftMonth } from './attendance.util';

export interface TimesheetState {
  year: number;
  month: number;
  /** The employee on screen; null is the signed-in employee. */
  employeeId: string | null;
  grid: AttendanceMonthlyTimesheet | null;
  loading: boolean;
  saving: boolean;
  loadError: unknown;
  selectedDayDetails: AttendanceDailyDetails | null;
  loadingDayDetails: boolean;
  dayDetailsError: unknown;
}

const now = currentMonth('Europe/Zurich');

const initialState: TimesheetState = {
  year: now.year,
  month: now.month,
  employeeId: null,
  grid: null,
  loading: false,
  saving: false,
  loadError: null,
  selectedDayDetails: null,
  loadingDayDetails: false,
  dayDetailsError: null,
};

/** State of the monthly timesheet grid: the month on screen, the employee and the day entries. */
export const TimesheetStore = signalStore(
  withState(initialState),
  withComputed(({ grid }) => ({
    days: computed(() => grid()?.days ?? []),
    totals: computed(() => grid()?.totals ?? null),
    profile: computed(() => grid()?.profile ?? null),
    timeBank: computed(() => grid()?.time_bank ?? null),
    closure: computed(() => grid()?.closure ?? null),
    timeZone: computed(() => grid()?.profile.timezone ?? 'Europe/Zurich'),
    regime: computed(() => grid()?.profile.effective_regime ?? null),
    simplified: computed(() => {
      const regime = grid()?.profile.effective_regime;
      return regime === 'simplified_art_73b' || regime === 'waiver_art_73a';
    }),
    jurisdiction: computed(() => grid()?.profile.jurisdiction ?? 'CH'),
    closed: computed(() => grid()?.closure != null),
  })),
  withMethods((store, api = inject(AttendanceApiService)) => {
    let sequence = 0;

    const load = async (): Promise<void> => {
      const ticket = ++sequence;
      patchState(store, { loading: true, loadError: null });
      try {
        const response = await firstValueFrom(
          api.getMonthlyTimesheet(store.year(), store.month(), store.employeeId() ?? undefined),
        );
        if (ticket === sequence) {
          patchState(store, { grid: response.data, loading: false });
        }
      } catch (error) {
        if (ticket === sequence) {
          patchState(store, { grid: null, loading: false, loadError: error });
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
        patchState(store, shiftMonth(store.year(), store.month(), delta));
        await load();
      },
      async setPeriod(year: number, month: number): Promise<void> {
        patchState(store, { year, month });
        await load();
      },
      async setEmployee(employeeId: string | null): Promise<void> {
        patchState(store, { employeeId });
        await load();
      },
      async loadDayDetails(workDate: string): Promise<void> {
        patchState(store, {
          selectedDayDetails: null,
          loadingDayDetails: true,
          dayDetailsError: null,
        });
        try {
          const response = await firstValueFrom(
            api.getDailyDetails(workDate, store.employeeId() ?? undefined),
          );
          patchState(store, { selectedDayDetails: response.data, loadingDayDetails: false });
        } catch (error) {
          patchState(store, { loadingDayDetails: false, dayDetailsError: error });
        }
      },
      clearDayDetails(): void {
        patchState(store, {
          selectedDayDetails: null,
          loadingDayDetails: false,
          dayDetailsError: null,
        });
      },
      /** Files a correction request or a missing punch justification for a day. */
      requestCorrection(payload: AttendanceCorrectionPayload): Promise<ActionResult> {
        return save(() =>
          firstValueFrom(
            api.requestCorrection({
              ...payload,
              ...(store.employeeId() ? { employee_id: store.employeeId() as string } : {}),
            }),
          ),
        );
      },
      /** The own daily duration of an employee under the simplified recording (art. 73b / 73a). */
      recordDay(
        workDate: string,
        durationMinutes: number,
        workMode: AttendanceWorkMode,
      ): Promise<ActionResult> {
        return save(() =>
          firstValueFrom(
            api.simplifiedDaily({
              work_date: workDate,
              duration_minutes: durationMinutes,
              work_mode: workMode,
              channel: 'web',
            }),
          ),
        );
      },
    };
  }),
);
