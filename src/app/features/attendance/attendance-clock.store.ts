import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  AttendanceApiService,
  AttendanceClockEvent,
  AttendancePosition,
  AttendancePunchType,
  AttendanceStatus,
  AttendanceWorkMode,
} from '@core';

/** What an action answered: the error is the raw failure, the screen turns it into a text. */
export type ActionResult = { ok: true } | { ok: false; error: unknown };

export interface ClockState {
  status: AttendanceStatus | null;
  /** The punch recorded last in this session: its badge tells whether the position matched a site. */
  lastEvent: AttendanceClockEvent | null;
  /** The API answered that the last punch had already been recorded. */
  lastDuplicate: boolean;
  /** Milliseconds the server clock is ahead of the device clock when the status was read. */
  serverOffsetMs: number;
  loading: boolean;
  acting: boolean;
  /** Set when the status could not be read. */
  loadError: unknown;
}

const initialState: ClockState = {
  status: null,
  lastEvent: null,
  lastDuplicate: false,
  serverOffsetMs: 0,
  loading: false,
  acting: false,
  loadError: null,
};

/** State of the clock widget of the signed-in employee: the shift, the balances and the punches. */
export const ClockStore = signalStore(
  withState(initialState),
  withComputed(({ status }) => ({
    state: computed(() => status()?.state ?? 'clocked_out'),
    /** The employee records a daily duration (art. 73b / 73a) instead of punches. */
    simplified: computed(() => status()?.simplified_entry === true),
    allowedActions: computed(() => status()?.allowed_actions ?? []),
    sites: computed(() => status()?.sites ?? []),
    timeZone: computed(() => status()?.timezone ?? 'Europe/Zurich'),
    teleworkApplicable: computed(() => status()?.telework.applicable === true),
    remoteAllowed: computed(() => status()?.profile.allow_remote_smart_working === true),
    geofencingRequired: computed(() => status()?.geofencing_required_onsite === true),
    gpsConsentAccepted: computed(() => Boolean(status()?.profile.gps_consent_accepted_at)),
    contractualDailyMinutes: computed(() => {
      const profile = status()?.profile;
      if (!profile) {
        return 0;
      }
      return profile.contractual_daily_minutes ?? Math.round(profile.weekly_contractual_minutes / 5);
    }),
  })),
  withMethods((store, api = inject(AttendanceApiService)) => {
    let sequence = 0;

    const load = async (): Promise<void> => {
      const ticket = ++sequence;
      patchState(store, { loading: true, loadError: null });
      try {
        const response = await firstValueFrom(api.getStatus());
        if (ticket === sequence) {
          patchState(store, {
            status: response.data,
            serverOffsetMs: Date.parse(response.data.server_time) - Date.now(),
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
      /** Records a punch; the position is the one read at the click, never kept. */
      async punch(
        eventType: AttendancePunchType,
        workMode: AttendanceWorkMode,
        position: AttendancePosition | null,
      ): Promise<ActionResult> {
        patchState(store, { acting: true });
        try {
          const response = await firstValueFrom(
            api.clock({
              event_type: eventType,
              work_mode: workMode,
              channel: 'web',
              ...(position
                ? {
                    latitude: position.latitude,
                    longitude: position.longitude,
                    ...(position.accuracy_meters !== null
                      ? { accuracy_meters: Math.round(position.accuracy_meters) }
                      : {}),
                  }
                : {}),
            }),
          );
          patchState(store, {
            lastEvent: response.data.event,
            lastDuplicate: response.data.duplicate,
          });
          await load();
          patchState(store, { acting: false });
          return { ok: true };
        } catch (error) {
          patchState(store, { acting: false });
          return { ok: false, error };
        }
      },
      /** Records explicit GDPR / Art. 4 L. 300/1970 punch-time GPS verification consent. */
      async acceptGpsConsent(): Promise<ActionResult> {
        patchState(store, { acting: true });
        try {
          await firstValueFrom(api.acceptGpsConsent());
          await load();
          patchState(store, { acting: false });
          return { ok: true };
        } catch (error) {
          patchState(store, { acting: false });
          return { ok: false, error };
        }
      },
      /** The daily duration of an employee under the simplified recording. */
      async recordDay(
        workDate: string,
        durationMinutes: number,
        workMode: AttendanceWorkMode,
      ): Promise<ActionResult> {
        patchState(store, { acting: true });
        try {
          const response = await firstValueFrom(
            api.simplifiedDaily({
              work_date: workDate,
              duration_minutes: durationMinutes,
              work_mode: workMode,
              channel: 'web',
            }),
          );
          patchState(store, {
            lastEvent: response.data.event,
            lastDuplicate: response.data.duplicate,
          });
          await load();
          patchState(store, { acting: false });
          return { ok: true };
        } catch (error) {
          patchState(store, { acting: false });
          return { ok: false, error };
        }
      },
    };
  }),
);
