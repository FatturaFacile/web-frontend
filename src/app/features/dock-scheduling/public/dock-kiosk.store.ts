import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  DockDriverLanguage,
  DockKioskAppointment,
  DockKioskCheckInResult,
  DockKioskCredential,
  DockKioskPpe,
  DockSchedulingPublicApiService,
} from '@core';
import { problemOf } from '../dock-scheduling.util';
import { canCheckIn, emptyPpe, errorKeyOf, KioskStep } from './dock-kiosk.logic';

export interface DockKioskState {
  step: KioskStep;
  credential: DockKioskCredential | null;
  appointment: DockKioskAppointment | null;
  ppe: DockKioskPpe;
  signature: string | null;
  result: DockKioskCheckInResult | null;
  /** Confirmation text of the API, written in the language of the check-in. */
  message: string | null;
  busy: boolean;
  /** Dictionary key of the refusal shown to the driver; `null` when there is none. */
  errorKey: string | null;
  /** Text of the refusal as the API wrote it (in the language it was asked in). */
  errorDetail: string | null;
}

const INITIAL: DockKioskState = {
  step: 'scan',
  credential: null,
  appointment: null,
  ppe: emptyPpe(),
  signature: null,
  result: null,
  message: null,
  busy: false,
  errorKey: null,
  errorDetail: null,
};

/** State of the gatehouse kiosk wizard: scan, verify the appointment, safety rules with PPE and signature, confirmation. */
export const DockKioskStore = signalStore(
  withState<DockKioskState>(INITIAL),
  withComputed((store) => ({
    /** Whether the driver can send the check-in: every PPE item confirmed and a signature drawn. */
    readyToSign: computed(() => canCheckIn(store.ppe(), store.signature())),
    /** Whether the verified appointment may start the safety step. */
    canContinue: computed(() => {
      const appointment = store.appointment();
      return appointment !== null && appointment.can_check_in && !appointment.already_checked_in;
    }),
  })),
  withMethods((store, api = inject(DockSchedulingPublicApiService)) => ({
    reset: (): void => {
      patchState(store, { ...INITIAL, ppe: emptyPpe() });
    },
    clearError: (): void => {
      patchState(store, { errorKey: null, errorDetail: null });
    },
    setPpe: (field: keyof DockKioskPpe, value: boolean): void => {
      patchState(store, { ppe: { ...store.ppe(), [field]: value } });
    },
    setSignature: (signature: string | null): void => {
      patchState(store, { signature });
    },
    back: (): void => {
      patchState(store, {
        step: store.step() === 'safety' ? 'verify' : 'scan',
        errorKey: null,
        errorDetail: null,
      });
    },
    /** Looks the appointment up with the QR code, or with the booking reference and the plate. */
    lookup: async (credential: DockKioskCredential): Promise<boolean> => {
      patchState(store, { busy: true, errorKey: null, errorDetail: null });
      try {
        const appointment = (await firstValueFrom(api.kioskLookup(credential))).data;
        patchState(store, { busy: false, credential, appointment, step: 'verify' });
        return true;
      } catch (error) {
        const problem = problemOf(error);
        patchState(store, {
          busy: false,
          errorKey: errorKeyOf(problem.code),
          errorDetail: problem.detail,
        });
        return false;
      }
    },
    /** Moves from the verification to the safety step; an appointment that cannot check in stays on screen with its reason. */
    confirmVehicle: (): void => {
      const appointment = store.appointment();
      if (appointment === null) {
        return;
      }
      if (appointment.already_checked_in) {
        patchState(store, { errorKey: errorKeyOf('already_checked_in'), errorDetail: null });
      } else if (!appointment.can_check_in) {
        patchState(store, { errorKey: errorKeyOf(null), errorDetail: null });
      } else {
        patchState(store, { step: 'safety', errorKey: null, errorDetail: null });
      }
    },
    checkIn: async (locale: DockDriverLanguage, rulesVersion: string): Promise<boolean> => {
      const credential = store.credential();
      const signature = store.signature();
      if (credential === null || signature === null) {
        patchState(store, { errorKey: errorKeyOf('signature_required'), errorDetail: null });
        return false;
      }
      if (!store.readyToSign()) {
        patchState(store, { errorKey: errorKeyOf('ppe_incomplete'), errorDetail: null });
        return false;
      }
      patchState(store, { busy: true, errorKey: null, errorDetail: null });
      try {
        const envelope = await firstValueFrom(
          api.kioskCheckIn({
            ...credential,
            locale,
            safety_rules_version: rulesVersion,
            signature_data: signature,
            ppe: store.ppe(),
          }),
        );
        const result = envelope.data;
        patchState(store, { busy: false, result, message: envelope.message || null, step: 'done' });
        return true;
      } catch (error) {
        const problem = problemOf(error);
        patchState(store, {
          busy: false,
          errorKey: errorKeyOf(problem.code),
          errorDetail: problem.detail,
        });
        return false;
      }
    },
  })),
);
