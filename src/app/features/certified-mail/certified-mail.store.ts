import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  CertifiedMailApiService,
  CertifiedMailAssignPayload,
  CertifiedMailDashboardStats,
  CertifiedMailDeadline,
  CertifiedMailDeadlineFilters,
  CertifiedMailDownloadKind,
  CertifiedMailEntityType,
  CertifiedMailMessage,
  CertifiedMailMessageDetail,
  CertifiedMailMessageFilters,
  CertifiedMailPageMeta,
  CertifiedMailReplyPayload,
  CertifiedMailSyncResult,
  CertifiedMailTriageStatus,
  CertifiedMailUrgency,
} from '@core';
import {
  apiErrorMessage,
  CM_PAGE_SIZE,
  CmScope,
  envelopeFileName,
  scopeToFilter,
} from './certified-mail.util';

/** Quick filter of the KPI bar: a traffic-light level, the escalated acts, or none. */
export type CmQuickFilter = CertifiedMailUrgency | 'escalated' | null;

export interface CertifiedMailState {
  messages: CertifiedMailMessage[];
  meta: CertifiedMailPageMeta | null;
  stats: CertifiedMailDashboardStats | null;
  scope: CmScope;
  quick: CmQuickFilter;
  filters: CertifiedMailMessageFilters;
  selectedId: string | null;
  detail: CertifiedMailMessageDetail | null;
  deadlines: CertifiedMailDeadline[];
  deadlineMeta: CertifiedMailPageMeta | null;
  deadlineFilters: CertifiedMailDeadlineFilters;
  loading: boolean;
  detailLoading: boolean;
  deadlinesLoading: boolean;
  syncing: boolean;
  saving: boolean;
  error: string | null;
  lastSync: CertifiedMailSyncResult | null;
}

const initialState: CertifiedMailState = {
  messages: [],
  meta: null,
  stats: null,
  scope: 'all',
  quick: null,
  filters: { sort: '-received_at', page: 1, per_page: CM_PAGE_SIZE },
  selectedId: null,
  detail: null,
  deadlines: [],
  deadlineMeta: null,
  deadlineFilters: { status: 'open', page: 1, per_page: CM_PAGE_SIZE },
  loading: false,
  detailLoading: false,
  deadlinesLoading: false,
  syncing: false,
  saving: false,
  error: null,
  lastSync: null,
};

export interface CertifiedMailOutcome {
  ok: boolean;
  /** Message of the failure: a translation key or the API text. */
  error: string | null;
}

export interface CertifiedMailDownload extends CertifiedMailOutcome {
  blob: Blob | null;
  filename: string;
}

const OK: CertifiedMailOutcome = { ok: true, error: null };

function failure(error: unknown): CertifiedMailOutcome {
  return { ok: false, error: apiErrorMessage(error) ?? 'certifiedMail.error.generic' };
}

/** Command center of the certified mail gateway: KPI bar, inbox, envelope inspector and deadlines. */
export const CertifiedMailStore = signalStore(
  withState(initialState),
  withComputed(({ messages, quick, selectedId, stats }) => ({
    /** The inbox page, narrowed to the escalated acts when that quick filter is on. */
    visibleMessages: computed(() =>
      quick() === 'escalated' ? messages().filter((message) => message.is_escalated) : messages(),
    ),
    selected: computed(() => messages().find((message) => message.id === selectedId()) ?? null),
    urgencyCounts: computed(
      () =>
        stats()?.urgency ?? {
          critical_red: 0,
          warning_amber: 0,
          normal_green: 0,
          expired_black: 0,
        },
    ),
    escalatedCount: computed(() => stats()?.escalated_over_24h ?? 0),
    accounts: computed(() => stats()?.accounts ?? []),
    lastSyncAt: computed(() => {
      const times = (stats()?.accounts ?? [])
        .map((account) => account.last_sync_at)
        .filter((time): time is string => time !== null)
        .sort();

      return times.length > 0 ? times[times.length - 1] : null;
    }),
  })),
  withMethods((store, api = inject(CertifiedMailApiService)) => {
    let sequence = 0;
    let detailSequence = 0;

    const silently = async (task: () => Promise<void>): Promise<void> => {
      try {
        await task();
      } catch {
        // The inbox reports the failure of the workspace; a side panel that cannot load stays empty.
      }
    };

    const loadMessages = async (): Promise<void> => {
      const ticket = ++sequence;
      patchState(store, { loading: true, error: null });
      const filters: CertifiedMailMessageFilters = {
        ...store.filters(),
        ...scopeToFilter(store.scope()),
      };
      const quick = store.quick();
      if (quick !== null && quick !== 'escalated') {
        filters.urgency_level = quick;
      }
      try {
        const response = await firstValueFrom(api.listMessages(filters));
        if (ticket === sequence) {
          patchState(store, {
            messages: response.data,
            meta: response.meta ?? null,
            loading: false,
          });
        }
      } catch (error) {
        if (ticket === sequence) {
          patchState(store, {
            loading: false,
            error: apiErrorMessage(error) ?? 'certifiedMail.error.load',
          });
        }
      }
    };

    const loadStats = (): Promise<void> =>
      silently(async () => {
        patchState(store, { stats: (await firstValueFrom(api.getDashboardStats())).data });
      });

    const loadDeadlines = async (): Promise<void> => {
      patchState(store, { deadlinesLoading: true });
      try {
        const response = await firstValueFrom(api.listDeadlines(store.deadlineFilters()));
        patchState(store, {
          deadlines: response.data,
          deadlineMeta: response.meta ?? null,
          deadlinesLoading: false,
        });
      } catch (error) {
        patchState(store, {
          deadlinesLoading: false,
          error: apiErrorMessage(error) ?? 'certifiedMail.error.load',
        });
      }
    };

    const loadDetail = async (id: string): Promise<void> => {
      const ticket = ++detailSequence;
      patchState(store, { detailLoading: true });
      try {
        const response = await firstValueFrom(api.getMessage(id));
        if (ticket === detailSequence) {
          patchState(store, { detail: response.data, detailLoading: false });
        }
      } catch (error) {
        if (ticket === detailSequence) {
          patchState(store, {
            detailLoading: false,
            detail: null,
            error: apiErrorMessage(error) ?? 'certifiedMail.error.load',
          });
        }
      }
    };

    /** Runs a write that answers with the detail of the message, then refreshes the list and the KPIs. */
    const mutateDetail = async (
      task: () => Promise<{ data: CertifiedMailMessageDetail }>,
    ): Promise<CertifiedMailOutcome> => {
      patchState(store, { saving: true });
      try {
        const response = await task();
        patchState(store, { saving: false, detail: response.data });
        await Promise.all([loadMessages(), loadStats()]);

        return OK;
      } catch (error) {
        patchState(store, { saving: false });

        return failure(error);
      }
    };

    const fetchBlob = async (
      request: () => Promise<Blob>,
      filename: string,
    ): Promise<CertifiedMailDownload> => {
      try {
        return { ...OK, blob: await request(), filename };
      } catch (error) {
        return { ...failure(error), blob: null, filename };
      }
    };

    return {
      async init(): Promise<void> {
        await Promise.all([loadMessages(), loadStats()]);
      },

      async refresh(): Promise<void> {
        await Promise.all([loadMessages(), loadStats()]);
        const id = store.selectedId();
        if (id !== null) {
          await loadDetail(id);
        }
      },

      async setScope(scope: CmScope): Promise<void> {
        patchState(store, { scope, filters: { ...store.filters(), page: 1 } });
        await loadMessages();
      },

      async setQuick(quick: CmQuickFilter): Promise<void> {
        patchState(store, {
          quick: store.quick() === quick ? null : quick,
          filters: { ...store.filters(), page: 1 },
        });
        await loadMessages();
      },

      async setFilters(patch: Partial<CertifiedMailMessageFilters>): Promise<void> {
        patchState(store, { filters: { ...store.filters(), ...patch, page: patch.page ?? 1 } });
        await loadMessages();
      },

      async resetFilters(): Promise<void> {
        patchState(store, {
          quick: null,
          scope: 'all',
          filters: { sort: '-received_at', page: 1, per_page: CM_PAGE_SIZE },
        });
        await loadMessages();
      },

      async setPage(page: number): Promise<void> {
        patchState(store, { filters: { ...store.filters(), page } });
        await loadMessages();
      },

      async select(id: string | null): Promise<void> {
        patchState(store, { selectedId: id, detail: null });
        if (id !== null) {
          await loadDetail(id);
        }
      },

      async syncAll(): Promise<CertifiedMailOutcome> {
        patchState(store, { syncing: true });
        const totals: CertifiedMailSyncResult = { fetched: 0, new_messages: 0, errors: [] };
        try {
          const scope = scopeToFilter(store.scope());
          const accounts = store
            .accounts()
            .filter(
              (account) =>
                (scope.account_id === null || account.id === scope.account_id) &&
                (scope.provider_type === null || account.provider_type === scope.provider_type),
            );
          for (const account of accounts) {
            try {
              const result = (await firstValueFrom(api.syncAccount(account.id))).data;
              totals.fetched += result.fetched;
              totals.new_messages += result.new_messages;
              totals.errors.push(...result.errors);
            } catch (error) {
              totals.errors.push(apiErrorMessage(error) ?? account.name);
            }
          }
          patchState(store, { syncing: false, lastSync: totals });
          await Promise.all([loadMessages(), loadStats()]);

          return totals.errors.length === 0
            ? OK
            : { ok: false, error: totals.errors[0] ?? 'certifiedMail.error.sync' };
        } catch (error) {
          patchState(store, { syncing: false });

          return failure(error);
        }
      },

      assign: (id: string, payload: CertifiedMailAssignPayload) =>
        mutateDetail(() => firstValueFrom(api.assign(id, payload))),

      acknowledge: (id: string) => mutateDetail(() => firstValueFrom(api.acknowledge(id))),

      linkEntity: (id: string, type: CertifiedMailEntityType, entityId: string | null) =>
        mutateDetail(() => firstValueFrom(api.linkEntity(id, type, entityId))),

      setTriage: (id: string, status: CertifiedMailTriageStatus) =>
        mutateDetail(() => firstValueFrom(api.setTriage(id, status))),

      preserve: (id: string) => mutateDetail(() => firstValueFrom(api.preserve(id))),

      reply: (id: string, payload: CertifiedMailReplyPayload) =>
        mutateDetail(() => firstValueFrom(api.reply(id, payload))),

      async resolveDeadline(id: string, note?: string): Promise<CertifiedMailOutcome> {
        patchState(store, { saving: true });
        try {
          await firstValueFrom(api.resolveDeadline(id, note));
          patchState(store, { saving: false });
          const open = store.selectedId();
          await Promise.all([
            loadStats(),
            loadMessages(),
            loadDeadlines(),
            open !== null ? loadDetail(open) : Promise.resolve(),
          ]);

          return OK;
        } catch (error) {
          patchState(store, { saving: false });

          return failure(error);
        }
      },

      async loadDeadlines(patch: Partial<CertifiedMailDeadlineFilters> = {}): Promise<void> {
        patchState(store, {
          deadlineFilters: { ...store.deadlineFilters(), ...patch, page: patch.page ?? 1 },
        });
        await Promise.all([loadDeadlines(), loadStats()]);
      },

      downloadPart: (id: string, kind: CertifiedMailDownloadKind) =>
        fetchBlob(
          () => firstValueFrom(api.downloadEnvelopePart(id, kind)),
          envelopeFileName(id, kind),
        ),

      downloadAttachment: (id: string, attachmentId: string, filename: string) =>
        fetchBlob(() => firstValueFrom(api.downloadAttachment(id, attachmentId)), filename),

      async lookup(type: CertifiedMailEntityType, q: string) {
        try {
          return (await firstValueFrom(api.lookupEntities(type, q))).data;
        } catch {
          return [];
        }
      },

      async renderTemplate(templateId: string, messageId: string) {
        try {
          return (await firstValueFrom(api.renderTemplate(templateId, messageId))).data;
        } catch {
          return null;
        }
      },

      async listTemplates() {
        try {
          return (await firstValueFrom(api.listTemplates())).data;
        } catch {
          return [];
        }
      },
    };
  }),
);
