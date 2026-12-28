import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  AdventureParksApiService,
  ApLookups,
  ApQuote,
  ApQuoteParams,
  ApSchoolBooking,
  ApSchoolBookingPayload,
} from '@core';
import { AP_OK, ApOutcome, failureOf } from './adventure-parks.util';

export interface SchoolState {
  bookings: ApSchoolBooking[];
  lookups: ApLookups | null;
  status: string | null;
  quote: ApQuote | null;
  loading: boolean;
  /** Translation key of the failure of the last load. */
  error: string | null;
  /** The booking the FatturaPA was just generated for: the result panel. */
  invoiced: ApSchoolBooking | null;
}

/** The educational farm and school trips: bookings with workshops, the live teacher calculator and the FatturaPA of a booking. */
export const SchoolStore = signalStore(
  withState<SchoolState>({
    bookings: [],
    lookups: null,
    status: null,
    quote: null,
    loading: false,
    error: null,
    invoiced: null,
  }),
  withMethods((store, api = inject(AdventureParksApiService)) => {
    let sequence = 0;
    let quoteSequence = 0;

    const load = async (): Promise<void> => {
      const ticket = ++sequence;
      patchState(store, { loading: true, error: null });
      try {
        const response = await firstValueFrom(api.listSchoolBookings(store.status() ?? undefined));
        if (ticket === sequence) {
          patchState(store, { bookings: response.data, loading: false });
        }
      } catch (error) {
        if (ticket === sequence) {
          patchState(store, { loading: false, error: failureOf(error).errorKey });
        }
      }
    };

    const replace = (booking: ApSchoolBooking): void => {
      patchState(store, {
        bookings: store.bookings().map((item) => (item.id === booking.id ? booking : item)),
      });
    };

    const transition = async (call: () => Promise<ApSchoolBooking>): Promise<ApOutcome> => {
      try {
        replace(await call());
        return AP_OK;
      } catch (error) {
        return failureOf(error);
      }
    };

    return {
      load,
      async loadLookups(): Promise<void> {
        try {
          patchState(store, { lookups: (await firstValueFrom(api.getLookups())).data });
        } catch (error) {
          patchState(store, { error: failureOf(error).errorKey });
        }
      },
      async setStatus(status: string | null): Promise<void> {
        patchState(store, { status });
        await load();
      },
      /** The live calculator: free and charged teachers, picnic seats and the total of a draft (the latest answer wins). */
      async requestQuote(params: ApQuoteParams): Promise<void> {
        const ticket = ++quoteSequence;
        try {
          const response = await firstValueFrom(api.quoteSchoolBooking(params));
          if (ticket === quoteSequence) {
            patchState(store, { quote: response.data });
          }
        } catch {
          if (ticket === quoteSequence) {
            patchState(store, { quote: null });
          }
        }
      },
      clearQuote(): void {
        quoteSequence++;
        patchState(store, { quote: null });
      },
      async create(payload: ApSchoolBookingPayload): Promise<ApOutcome> {
        try {
          await firstValueFrom(api.createSchoolBooking(payload));
          await load();
          return AP_OK;
        } catch (error) {
          return failureOf(error);
        }
      },
      async update(id: string, payload: ApSchoolBookingPayload): Promise<ApOutcome> {
        return transition(
          async () => (await firstValueFrom(api.updateSchoolBooking(id, payload))).data,
        );
      },
      async remove(id: string): Promise<ApOutcome> {
        try {
          await firstValueFrom(api.deleteSchoolBooking(id));
          await load();
          return AP_OK;
        } catch (error) {
          return failureOf(error);
        }
      },
      confirm: (id: string) =>
        transition(async () => (await firstValueFrom(api.confirmSchoolBooking(id))).data),
      complete: (id: string) =>
        transition(async () => (await firstValueFrom(api.completeSchoolBooking(id))).data),
      async generateFatturaPa(id: string): Promise<ApOutcome> {
        const outcome = await transition(async () => {
          const booking = (await firstValueFrom(api.generateFatturaPa(id))).data;
          patchState(store, { invoiced: booking });
          return booking;
        });
        return outcome;
      },
      dismissInvoiced(): void {
        patchState(store, { invoiced: null });
      },
    };
  }),
);
