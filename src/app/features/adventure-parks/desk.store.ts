import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import { AdventureParksApiService, ApTicket } from '@core';
import { AP_OK, ApOutcome, failureOf, openAssignments } from './adventure-parks.util';

export type DeskMode = 'dress' | 'return';

/** What the desk shows when a scanned PPE is refused: the high-visibility blocking dialog. */
export interface PpeBlock {
  serialCode: string | null;
  category: string | null;
  reason: string | null;
}

export interface DeskState {
  mode: DeskMode;
  ticket: ApTicket | null;
  selectedParticipantId: string | null;
  loading: boolean;
  /** Translation key of the last refusal that is not a PPE block. */
  errorKey: string | null;
  block: PpeBlock | null;
}

/** The dressing desk: scan a ticket, assign a PPE barcode to each participant, start the course, return the equipment. */
export const DeskStore = signalStore(
  withState<DeskState>({
    mode: 'dress',
    ticket: null,
    selectedParticipantId: null,
    loading: false,
    errorKey: null,
    block: null,
  }),
  withComputed(({ ticket, selectedParticipantId }) => ({
    selectedParticipant: computed(
      () => ticket()?.participants.find((p) => p.id === selectedParticipantId()) ?? null,
    ),
    openAssignmentCount: computed(() => openAssignments(ticket()?.participants ?? [])),
    /** The first participant without an open assignment: the one the next PPE scan goes to. */
    nextParticipantId: computed(
      () =>
        ticket()?.participants.find((p) => p.assignments.every((a) => a.returned_at !== null))
          ?.id ?? null,
    ),
  })),
  withMethods((store, api = inject(AdventureParksApiService)) => {
    const run = async (
      call: () => Promise<{ data: ApTicket }>,
      onBlock = true,
    ): Promise<ApOutcome> => {
      patchState(store, { loading: true, errorKey: null });
      try {
        const response = await call();
        const ticket = response.data;
        const stillSelected = ticket.participants.some(
          (p) => p.id === store.selectedParticipantId(),
        );
        patchState(store, {
          ticket,
          loading: false,
          selectedParticipantId: stillSelected ? store.selectedParticipantId() : null,
        });
        return AP_OK;
      } catch (error) {
        const outcome = failureOf(error);
        if (onBlock && outcome.code === 'ppe_blocked') {
          patchState(store, {
            loading: false,
            block: {
              serialCode: (outcome.context['serial_code'] as string | undefined) ?? null,
              category: (outcome.context['category'] as string | undefined) ?? null,
              reason: (outcome.context['reason'] as string | undefined) ?? null,
            },
          });
        } else {
          patchState(store, { loading: false, errorKey: outcome.errorKey });
        }
        return outcome;
      }
    };

    return {
      setMode(mode: DeskMode): void {
        patchState(store, { mode, errorKey: null });
      },
      selectParticipant(id: string | null): void {
        patchState(store, { selectedParticipantId: id });
      },
      dismissBlock(): void {
        patchState(store, { block: null });
      },
      reset(): void {
        patchState(store, {
          ticket: null,
          selectedParticipantId: null,
          errorKey: null,
          block: null,
        });
      },
      /** Looks a ticket up by the code or the token of its QR. The first participant that still needs a harness is selected. */
      async lookup(code: string): Promise<ApOutcome> {
        const outcome = await run(() => firstValueFrom(api.getTicketByCode(code.trim())));
        if (outcome.ok) {
          patchState(store, { selectedParticipantId: store.nextParticipantId() });
        } else {
          patchState(store, { ticket: null });
        }
        return outcome;
      },
      /** Assigns the scanned PPE to the selected participant (or the next one without equipment). */
      async assign(barcode: string): Promise<ApOutcome> {
        const ticket = store.ticket();
        const participantId = store.selectedParticipantId() ?? store.nextParticipantId();
        if (ticket === null || participantId === null) {
          return failureOf(null);
        }
        const outcome = await run(() =>
          firstValueFrom(
            api.assignPpe(ticket.id, { participant_id: participantId, barcode: barcode.trim() }),
          ),
        );
        if (outcome.ok) {
          patchState(store, { selectedParticipantId: store.nextParticipantId() });
        }
        return outcome;
      },
      /** Records the safety briefing of the ticket, given by the user at the desk. */
      async recordBriefing(instructorId: string): Promise<ApOutcome> {
        const ticket = store.ticket();
        return ticket === null
          ? failureOf(null)
          : run(() => firstValueFrom(api.recordBriefing(ticket.id, instructorId)));
      },
      async startCourse(): Promise<ApOutcome> {
        const ticket = store.ticket();
        return ticket === null
          ? failureOf(null)
          : run(() => firstValueFrom(api.startCourse(ticket.id)));
      },
      async markNoShow(): Promise<ApOutcome> {
        const ticket = store.ticket();
        return ticket === null
          ? failureOf(null)
          : run(() => firstValueFrom(api.markNoShow(ticket.id)));
      },
      /** Returns the given barcodes, or every open assignment of the ticket when none is given. */
      async returnPpe(barcodes?: string[]): Promise<ApOutcome> {
        const ticket = store.ticket();
        if (ticket === null) {
          return failureOf(null);
        }
        return run(() =>
          firstValueFrom(
            api.returnPpe(ticket.id, barcodes && barcodes.length > 0 ? { barcodes } : {}),
          ),
        );
      },
    };
  }),
);
