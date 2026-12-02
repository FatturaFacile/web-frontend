import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  ChatbotChannelConfig,
  ChatbotChannelPayload,
  ChatbotKnowledgeDocument,
  ChatbotKnowledgePayload,
  ChatbotKnowledgeStatus,
  ChatbotOptions,
  PortalChatbotAdminApiService,
} from '@core';
import { apiErrorMessage } from './portal-chatbot.util';

export interface ChatbotConfigState {
  channels: ChatbotChannelConfig[];
  options: ChatbotOptions | null;
  documents: ChatbotKnowledgeDocument[];
  status: ChatbotKnowledgeStatus | null;
  loading: boolean;
  saving: boolean;
  error: string | null;
}

const initialState: ChatbotConfigState = {
  channels: [],
  options: null,
  documents: [],
  status: null,
  loading: false,
  saving: false,
  error: null,
};

export interface ChatbotConfigOutcome {
  ok: boolean;
  error: string | null;
}

function failure(error: unknown): ChatbotConfigOutcome {
  return { ok: false, error: apiErrorMessage(error) ?? 'portalChatbot.error.generic' };
}

/** State of the chatbot configuration page: channels (with their public keys and tool matrix) and the knowledge base. */
export const ChatbotConfigStore = signalStore(
  withState(initialState),
  withMethods((store, api = inject(PortalChatbotAdminApiService)) => {
    /** Runs a write call with the saving flag; refreshes with `after` on success. */
    const write = async (
      call: () => Promise<unknown>,
      after: () => Promise<void>,
    ): Promise<ChatbotConfigOutcome> => {
      patchState(store, { saving: true, error: null });
      try {
        await call();
        await after();
        return { ok: true, error: null };
      } catch (error) {
        const outcome = failure(error);
        patchState(store, { error: outcome.error });
        return outcome;
      } finally {
        patchState(store, { saving: false });
      }
    };

    const loadChannels = async (): Promise<void> => {
      patchState(store, { channels: (await firstValueFrom(api.listChannels())).data });
    };

    const loadKnowledge = async (): Promise<void> => {
      const [documents, status] = await Promise.all([
        firstValueFrom(api.listDocuments()),
        firstValueFrom(api.getKnowledgeStatus()),
      ]);
      patchState(store, { documents: documents.data, status: status.data });
    };

    return {
      async load(): Promise<void> {
        patchState(store, { loading: true, error: null });
        try {
          const [options] = await Promise.all([
            firstValueFrom(api.getOptions()),
            loadChannels(),
            loadKnowledge(),
          ]);
          patchState(store, { options: options.data });
        } catch (error) {
          patchState(store, { error: failure(error).error });
        } finally {
          patchState(store, { loading: false });
        }
      },

      createChannel: (payload: ChatbotChannelPayload): Promise<ChatbotConfigOutcome> =>
        write(() => firstValueFrom(api.createChannel(payload)), loadChannels),

      updateChannel: (
        id: string,
        payload: Partial<ChatbotChannelPayload>,
      ): Promise<ChatbotConfigOutcome> =>
        write(() => firstValueFrom(api.updateChannel(id, payload)), loadChannels),

      rotateKey: (id: string): Promise<ChatbotConfigOutcome> =>
        write(() => firstValueFrom(api.rotateChannelKey(id)), loadChannels),

      deleteChannel: (id: string): Promise<ChatbotConfigOutcome> =>
        write(() => firstValueFrom(api.deleteChannel(id)), loadChannels),

      saveDocument: (payload: ChatbotKnowledgePayload): Promise<ChatbotConfigOutcome> =>
        write(() => firstValueFrom(api.saveDocument(payload)), loadKnowledge),

      deleteDocument: (document: ChatbotKnowledgeDocument): Promise<ChatbotConfigOutcome> =>
        write(
          () =>
            firstValueFrom(
              api.deleteDocument(document.source_type, document.source_id ?? '', document.locale),
            ),
          loadKnowledge,
        ),

      reindex: (): Promise<ChatbotConfigOutcome> =>
        write(() => firstValueFrom(api.reindexKnowledge()), loadKnowledge),

      dismissError(): void {
        patchState(store, { error: null });
      },
    };
  }),
);
