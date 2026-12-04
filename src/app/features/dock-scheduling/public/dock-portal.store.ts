import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  DockAccessPass,
  DockPortalBooking,
  DockPortalConfirmPayload,
  DockPortalSlot,
  DockSchedulingPublicApiService,
} from '@core';
import { isoDate, statusOf } from '../dock-scheduling.util';

/** Why the portal cannot go on: unknown link, expired link, slot taken meanwhile, or any other failure. */
export type PortalFailure = 'not_found' | 'expired' | 'slot_unavailable' | 'generic';

export function failureOf(error: unknown): PortalFailure {
  switch (statusOf(error)) {
    case 404:
      return 'not_found';
    case 410:
      return 'expired';
    case 409:
      return 'slot_unavailable';
    default:
      return 'generic';
  }
}

/** Dictionary key of a failure. */
export function failureKey(failure: PortalFailure): string {
  return `DOCK_SCHEDULING.PORTAL.ERR.${failure}`;
}

export interface SlotGroup {
  dockId: string;
  dockCode: string;
  slots: DockPortalSlot[];
}

/** Groups the free slots by dock, keeping the order of the API. */
export function groupSlots(slots: readonly DockPortalSlot[]): SlotGroup[] {
  const groups: SlotGroup[] = [];
  for (const slot of slots) {
    const group = groups.find((candidate) => candidate.dockId === slot.dock_id);
    if (group) {
      group.slots.push(slot);
    } else {
      groups.push({ dockId: slot.dock_id, dockCode: slot.dock_code, slots: [slot] });
    }
  }
  return groups;
}

export interface DockPortalState {
  token: string | null;
  booking: DockPortalBooking | null;
  pass: DockAccessPass | null;
  date: string;
  selected: DockPortalSlot | null;
  loading: boolean;
  submitting: boolean;
  failure: PortalFailure | null;
}

/** State of the carrier self-booking portal: the booking behind the link, the free slots of a day, the chosen slot and the access pass. */
export const DockPortalStore = signalStore(
  withState<DockPortalState>({
    token: null,
    booking: null,
    pass: null,
    date: isoDate(new Date()),
    selected: null,
    loading: false,
    submitting: false,
    failure: null,
  }),
  withComputed((store) => ({
    groups: computed(() => groupSlots(store.booking()?.slots ?? [])),
    hasSlots: computed(() => (store.booking()?.slots.length ?? 0) > 0),
    confirmed: computed(() => store.pass() !== null),
    usable: computed(() => store.failure() === null || store.failure() === 'slot_unavailable'),
  })),
  withMethods((store, api = inject(DockSchedulingPublicApiService)) => {
    const fetchBooking = async (locale: string, date?: string): Promise<void> => {
      const token = store.token();
      if (token === null) {
        return;
      }
      patchState(store, { loading: true });
      try {
        const booking = (await firstValueFrom(api.getBooking(token, locale, date))).data;
        patchState(store, {
          booking,
          date: booking.date || date || store.date(),
          loading: false,
          failure: null,
        });
        if (booking.confirmed && store.pass() === null) {
          patchState(store, { pass: (await firstValueFrom(api.getPass(token))).data });
        }
      } catch (error) {
        patchState(store, { loading: false, failure: failureOf(error) });
      }
    };

    return {
      /** Opens the link: loads the booking (and the pass when the carrier already confirmed). */
      open: async (token: string, locale: string, date?: string): Promise<void> => {
        patchState(store, { token, pass: null, selected: null, failure: null });
        await fetchBooking(locale, date ?? store.date());
      },
      setDate: async (date: string, locale: string): Promise<void> => {
        patchState(store, { date, selected: null });
        await fetchBooking(locale, date);
      },
      reload: (locale: string): Promise<void> => fetchBooking(locale, store.date()),
      select: (slot: DockPortalSlot | null): void => {
        patchState(store, { selected: slot });
      },
      /** Books the chosen slot with the data of the driver; a slot taken meanwhile reloads the free slots. */
      confirm: async (
        details: Omit<DockPortalConfirmPayload, 'slot_start' | 'dock_id'>,
        locale: string,
      ): Promise<boolean> => {
        const token = store.token();
        const slot = store.selected();
        if (token === null) {
          return false;
        }
        patchState(store, { submitting: true, failure: null });
        try {
          const pass = (
            await firstValueFrom(
              api.confirmBooking(token, {
                ...details,
                slot_start: slot?.start ?? store.booking()?.appointment.scheduled_start_at ?? '',
                dock_id: slot?.dock_id ?? store.booking()?.appointment.loading_dock_id ?? null,
              }),
            )
          ).data;
          patchState(store, { pass, submitting: false });
          return true;
        } catch (error) {
          const failure = failureOf(error);
          patchState(store, {
            submitting: false,
            failure,
            selected: failure === 'slot_unavailable' ? null : slot,
          });
          if (failure === 'slot_unavailable') {
            await fetchBooking(locale, store.date());
            patchState(store, { failure: 'slot_unavailable' });
          }
          return false;
        }
      },
    };
  }),
);
