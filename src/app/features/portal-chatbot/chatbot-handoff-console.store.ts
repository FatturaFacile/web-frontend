import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  ChatbotDossier,
  ChatbotHandoff,
  ChatbotHandoffFilters,
  PortalChatbotAdminApiService,
} from '@core';
import { apiErrorMessage, lastSequence, mergeMessages } from './portal-chatbot.util';

export interface ChatbotHandoffConsoleState {
  handoffs: ChatbotHandoff[];
  filters: ChatbotHandoffFilters;
  selectedId: string | null;
  dossier: ChatbotDossier | null;
  loading: boolean;
  loadingDossier: boolean;
  busy: boolean;
  error: string | null;
}

const initialState: ChatbotHandoffConsoleState = {
  handoffs: [],
  filters: { status: '', priority: '', mine: false },
  selectedId: null,
  dossier: null,
  loading: false,
  loadingDossier: false,
  busy: false,
  error: null,
};

export interface ChatbotConsoleOutcome {
  ok: boolean;
  /** Translation key or API text of the failure. */
  error: string | null;
}

const OK: ChatbotConsoleOutcome = { ok: true, error: null };

function failed(error: unknown): ChatbotConsoleOutcome {
  return { ok: false, error: apiErrorMessage(error) ?? 'portalChatbot.error.generic' };
}

/** State of the customer care handoff desk: the queue, the dossier of the selected handoff and the live transcript. */
export const ChatbotHandoffConsoleStore = signalStore(
  withState(initialState),
  withComputed((store) => ({
    selected: computed(
      () => store.handoffs().find((handoff) => handoff.id === store.selectedId()) ?? null,
    ),
    transcriptEnd: computed(() => lastSequence(store.dossier()?.messages ?? [])),
    open: computed(() => {
      const status = store.dossier()?.handoff.status;
      return status !== undefined && status !== 'resolved';
    }),
  })),
  withMethods((store, api = inject(PortalChatbotAdminApiService)) => {
    /** Puts an updated handoff into the queue and into the open dossier. */
    const upsert = (handoff: ChatbotHandoff): void => {
      const dossier = store.dossier();
      patchState(store, {
        handoffs: store.handoffs().map((item) => (item.id === handoff.id ? handoff : item)),
        dossier: dossier?.handoff.id === handoff.id ? { ...dossier, handoff } : dossier,
      });
    };

    const loadQueue = async (): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        patchState(store, {
          handoffs: (await firstValueFrom(api.listHandoffs(store.filters()))).data,
        });
      } catch (error) {
        patchState(store, { error: failed(error).error });
      } finally {
        patchState(store, { loading: false });
      }
    };

    /** The messages that arrived since the last one (the customer's, the bot's and the notices); no spinner. */
    const refreshTranscript = async (): Promise<void> => {
      const dossier = store.dossier();
      if (!dossier) {
        return;
      }
      try {
        const incoming = (
          await firstValueFrom(api.getTranscript(dossier.handoff.id, store.transcriptEnd()))
        ).data;
        const current = store.dossier();
        if (incoming.length > 0 && current?.handoff.id === dossier.handoff.id) {
          patchState(store, {
            dossier: { ...current, messages: mergeMessages(current.messages, incoming) },
          });
        }
      } catch {
        // The next poll retries.
      }
    };

    /** Reloads one handoff (its status moves on when the operator replies). */
    const refreshHandoff = async (id: string): Promise<void> => {
      try {
        upsert((await firstValueFrom(api.getDossier(id))).data.handoff);
      } catch {
        // Keeps what is shown.
      }
    };

    return {
      loadQueue,
      refreshTranscript,

      async setFilters(filters: Partial<ChatbotHandoffFilters>): Promise<void> {
        patchState(store, { filters: { ...store.filters(), ...filters } });
        await loadQueue();
      },

      async select(id: string): Promise<void> {
        patchState(store, { selectedId: id, loadingDossier: true, error: null });
        try {
          patchState(store, { dossier: (await firstValueFrom(api.getDossier(id))).data });
        } catch (error) {
          patchState(store, { dossier: null, error: failed(error).error });
        } finally {
          patchState(store, { loadingDossier: false });
        }
      },

      async claim(): Promise<ChatbotConsoleOutcome> {
        const id = store.selectedId();
        if (!id) {
          return failed(null);
        }
        patchState(store, { busy: true });
        try {
          upsert((await firstValueFrom(api.claimHandoff(id))).data);
          await refreshTranscript();
          return OK;
        } catch (error) {
          return failed(error);
        } finally {
          patchState(store, { busy: false });
        }
      },

      async reply(message: string): Promise<ChatbotConsoleOutcome> {
        const dossier = store.dossier();
        const text = message.trim();
        if (!dossier || text === '') {
          return failed(null);
        }
        patchState(store, { busy: true });
        try {
          const sent = (await firstValueFrom(api.replyToHandoff(dossier.handoff.id, text))).data;
          const current = store.dossier() ?? dossier;
          patchState(store, {
            dossier: { ...current, messages: mergeMessages(current.messages, [sent]) },
          });
          await refreshHandoff(dossier.handoff.id);
          return OK;
        } catch (error) {
          return failed(error);
        } finally {
          patchState(store, { busy: false });
        }
      },

      async resolve(note: string | null): Promise<ChatbotConsoleOutcome> {
        const id = store.selectedId();
        if (!id) {
          return failed(null);
        }
        patchState(store, { busy: true });
        try {
          upsert((await firstValueFrom(api.resolveHandoff(id, note))).data);
          await refreshTranscript();
          return OK;
        } catch (error) {
          return failed(error);
        } finally {
          patchState(store, { busy: false });
        }
      },

      dismissError(): void {
        patchState(store, { error: null });
      },
    };
  }),
);
