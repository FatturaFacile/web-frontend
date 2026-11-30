import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  ChatEntrance,
  ChatHandoffState,
  ChatLocale,
  ChatMessage,
  ChatPaymentMethod,
  ChatSession,
  ChatTurnPayload,
  ChatWidgetConfig,
  PortalChatbotWidgetApiService,
} from '@core';
import {
  apiErrorMessage,
  CHAT_LOCALES,
  CHAT_MAX_MESSAGE_LENGTH,
  lastSequence,
  mergeMessages,
} from './portal-chatbot.util';

export interface PortalChatbotWidgetState {
  entrance: ChatEntrance | null;
  config: ChatWidgetConfig | null;
  session: ChatSession | null;
  /** Secret of a guest or omnichannel session; never stored beyond the life of the widget. */
  accessToken: string | null;
  messages: ChatMessage[];
  handoff: ChatHandoffState | null;
  locale: ChatLocale;
  starting: boolean;
  sending: boolean;
  /** Text of the message being sent, shown at once while the bot thinks. */
  pendingText: string | null;
  /** Translation key of the failure, or the text the API gave. */
  error: string | null;
  rated: boolean;
}

const initialState: PortalChatbotWidgetState = {
  entrance: null,
  config: null,
  session: null,
  accessToken: null,
  messages: [],
  handoff: null,
  locale: 'en',
  starting: false,
  sending: false,
  pendingText: null,
  error: null,
  rated: false,
};

export interface PortalChatbotActionResult {
  ok: boolean;
}

/** State of the portal chat widget: one conversation of the customer, the supplier or the visitor. */
export const PortalChatbotWidgetStore = signalStore(
  withState(initialState),
  withComputed((store) => ({
    /** The operator has taken over (or is about to): the bot is silent and the person answers. */
    handedOff: computed(() => {
      const status = store.session()?.status;
      return status === 'handed_off' || store.handoff() !== null;
    }),
    operatorJoined: computed(() => store.handoff()?.operator_assigned === true),
    closed: computed(() => {
      const status = store.session()?.status;
      return status === 'closed' || status === 'resolved';
    }),
    lastSequence: computed(() => lastSequence(store.messages())),
    hasSession: computed(() => store.session() !== null),
    locales: computed((): ChatLocale[] => store.config()?.enabled_locales ?? [...CHAT_LOCALES]),
  })),
  withMethods((store, api = inject(PortalChatbotWidgetApiService)) => {
    const requireEntrance = (): ChatEntrance | null => store.entrance();

    const fail = (error: unknown): void => {
      patchState(store, { error: apiErrorMessage(error) ?? 'portalChatbot.error.generic' });
    };

    const apply = (turn: ChatTurnPayload): void => {
      patchState(store, {
        session: turn.session,
        messages: mergeMessages(store.messages(), turn.messages),
        handoff: turn.handoff,
        locale: turn.session.locale,
      });
    };

    return {
      configure(entrance: ChatEntrance): void {
        patchState(store, { ...initialState, entrance });
      },

      setLocale(locale: ChatLocale): void {
        patchState(store, { locale });
      },

      async loadConfig(): Promise<void> {
        const entrance = requireEntrance();
        if (!entrance) {
          return;
        }
        try {
          const config = (await firstValueFrom(api.getConfig(entrance))).data;
          patchState(store, {
            config,
            locale: store.session() ? store.locale() : config.default_locale,
          });
        } catch (error) {
          fail(error);
        }
      },

      /** Opens the conversation (once) and shows the greeting of the bot. */
      async start(): Promise<void> {
        const entrance = requireEntrance();
        if (!entrance || store.session() || store.starting()) {
          return;
        }
        patchState(store, { starting: true, error: null });
        try {
          const started = (await firstValueFrom(api.startSession(entrance, store.locale()))).data;
          patchState(store, {
            session: started.session,
            accessToken: started.access_token,
            messages: mergeMessages([], started.messages),
            locale: started.session.locale,
          });
        } catch (error) {
          fail(error);
        } finally {
          patchState(store, { starting: false });
        }
      },

      /** Sends a message of the user; the answer (cards, citations, guardrail verdict) arrives with it. */
      async send(text: string): Promise<PortalChatbotActionResult> {
        const entrance = requireEntrance();
        const session = store.session();
        const clean = text.trim();
        if (
          !entrance ||
          !session ||
          clean === '' ||
          clean.length > CHAT_MAX_MESSAGE_LENGTH ||
          store.sending()
        ) {
          return { ok: false };
        }
        patchState(store, { sending: true, pendingText: clean, error: null });
        try {
          const turn = (
            await firstValueFrom(
              api.sendMessage(entrance, session.id, clean, store.accessToken(), store.locale()),
            )
          ).data;
          apply(turn);
          return { ok: true };
        } catch (error) {
          fail(error);
          return { ok: false };
        } finally {
          patchState(store, { sending: false, pendingText: null });
        }
      },

      /** Fetches what arrived since the last message: the operator's replies and the notices of the desk. */
      async poll(): Promise<void> {
        const entrance = requireEntrance();
        const session = store.session();
        if (!entrance || !session || store.sending()) {
          return;
        }
        try {
          const turn = (
            await firstValueFrom(
              api.getMessages(
                entrance,
                session.id,
                store.lastSequence(),
                store.accessToken(),
                store.locale(),
              ),
            )
          ).data;
          apply(turn);
        } catch {
          // A missed poll is retried by the next one; the user is not interrupted for it.
        }
      },

      async requestHuman(): Promise<void> {
        const entrance = requireEntrance();
        const session = store.session();
        if (!entrance || !session) {
          return;
        }
        patchState(store, { sending: true, error: null });
        try {
          apply(
            (
              await firstValueFrom(
                api.requestHuman(entrance, session.id, store.accessToken(), store.locale()),
              )
            ).data,
          );
        } catch (error) {
          fail(error);
        } finally {
          patchState(store, { sending: false });
        }
      },

      async rate(rating: number, comment: string | null): Promise<void> {
        const entrance = requireEntrance();
        const session = store.session();
        if (!entrance || !session) {
          return;
        }
        try {
          const updated = (
            await firstValueFrom(
              api.rate(entrance, session.id, rating, comment, store.accessToken()),
            )
          ).data;
          patchState(store, { session: updated, rated: true });
        } catch (error) {
          fail(error);
        }
      },

      /** A fresh signed link to the PDF of an invoice card. */
      async invoiceLink(invoiceId: string): Promise<string | null> {
        const entrance = requireEntrance();
        const session = store.session();
        if (!entrance || !session) {
          return null;
        }
        try {
          return (
            await firstValueFrom(
              api.invoiceDownload(entrance, session.id, invoiceId, store.accessToken()),
            )
          ).data.url;
        } catch (error) {
          fail(error);
          return null;
        }
      },

      /** The hosted payment page (TWINT, PagoPA or card) of the open balance of an invoice card. */
      async paymentLink(
        invoiceId: string,
        method: ChatPaymentMethod | null,
      ): Promise<string | null> {
        const entrance = requireEntrance();
        const session = store.session();
        if (!entrance || !session) {
          return null;
        }
        try {
          return (
            await firstValueFrom(
              api.paymentIntent(entrance, session.id, invoiceId, method, store.accessToken()),
            )
          ).data.url;
        } catch (error) {
          fail(error);
          return null;
        }
      },

      dismissError(): void {
        patchState(store, { error: null });
      },

      /** Forgets the conversation (a new one starts on the next open). */
      reset(): void {
        patchState(store, {
          session: null,
          accessToken: null,
          messages: [],
          handoff: null,
          pendingText: null,
          error: null,
          rated: false,
        });
      },
    };
  }),
);
