import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  AdventureParksApiService,
  ApParticipant,
  ApPublicWaiver,
  ApSignWaiverPayload,
} from '@core';
import { AP_OK, ApOutcome, failureOf } from './adventure-parks.util';

export interface WaiverState {
  token: string;
  waiver: ApPublicWaiver | null;
  loading: boolean;
  saving: boolean;
  /** Translation key of the failure to open the link (an invalid or expired ticket). */
  loadErrorKey: string | null;
  /** The waiver is signed: the confirmation step shows the QR code of the ticket. */
  signed: boolean;
  qrPayload: string | null;
  participants: ApParticipant[];
}

/** The public pre-check-in: the waiver of a ticket (in the language of the visitor), its signature and the QR code to scan at the desk. */
export const WaiverStore = signalStore(
  withState<WaiverState>({
    token: '',
    waiver: null,
    loading: false,
    saving: false,
    loadErrorKey: null,
    signed: false,
    qrPayload: null,
    participants: [],
  }),
  withMethods((store, api = inject(AdventureParksApiService)) => ({
    async load(token: string, locale?: string): Promise<void> {
      patchState(store, { token, loading: true, loadErrorKey: null });
      try {
        const response = await firstValueFrom(api.getPublicWaiver(token, locale));
        patchState(store, {
          waiver: response.data,
          loading: false,
          signed: response.data.signed || store.signed(),
          qrPayload: response.data.qr_payload,
        });
      } catch (error) {
        patchState(store, { loading: false, loadErrorKey: failureOf(error).errorKey });
      }
    },
    async sign(payload: ApSignWaiverPayload): Promise<ApOutcome> {
      patchState(store, { saving: true });
      try {
        const response = await firstValueFrom(api.signWaiver(store.token(), payload));
        patchState(store, {
          saving: false,
          signed: response.data.signed,
          qrPayload: response.data.qr_payload,
          participants: response.data.participants,
        });
        return AP_OK;
      } catch (error) {
        patchState(store, { saving: false });
        return failureOf(error);
      }
    },
  })),
);
