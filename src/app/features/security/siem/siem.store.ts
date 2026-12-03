import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import { SiemApiService } from '../../../core/api/siem-api.service';
import {
  SiemAccessLog,
  SiemAccessLogFilters,
  SiemChainReport,
  SiemDashboard,
  SiemExportPackage,
  SiemExportPayload,
  SiemJournalEntry,
  SiemPageMeta,
  SiemSeriesPoint,
  SiemSession,
  SiemSessionFilters,
  SiemTechnicalError,
  SiemTechnicalErrorFilters,
  SiemTrace,
} from '../../../core/models/siem.model';
import { failureKey } from './siem.util';

/** `mine`: the own devices of any member; `tenant`: every session of the company (administrators, CISO, DPO). */
export type SiemSessionScope = 'mine' | 'tenant';

export interface SiemState {
  dashboard: SiemDashboard | null;
  dashboardLoading: boolean;
  sessions: SiemSession[];
  sessionsMeta: SiemPageMeta | null;
  sessionFilters: SiemSessionFilters;
  sessionsLoading: boolean;
  revokingIds: string[];
  revokingAll: boolean;
  accessLogs: SiemAccessLog[];
  accessMeta: SiemPageMeta | null;
  accessFilters: SiemAccessLogFilters;
  accessLoading: boolean;
  errors: SiemTechnicalError[];
  series: SiemSeriesPoint[];
  errorsMeta: SiemPageMeta | null;
  errorFilters: SiemTechnicalErrorFilters;
  errorsLoading: boolean;
  trace: SiemTrace | null;
  traceLoading: boolean;
  chain: SiemChainReport | null;
  verifying: boolean;
  journal: SiemJournalEntry[];
  exportPackage: SiemExportPackage | null;
  exporting: boolean;
  error: string | null;
  notice: string | null;
}

const initialState: SiemState = {
  dashboard: null,
  dashboardLoading: false,
  sessions: [],
  sessionsMeta: null,
  sessionFilters: { status: 'active' },
  sessionsLoading: false,
  revokingIds: [],
  revokingAll: false,
  accessLogs: [],
  accessMeta: null,
  accessFilters: {},
  accessLoading: false,
  errors: [],
  series: [],
  errorsMeta: null,
  errorFilters: { bucket: 'hour' },
  errorsLoading: false,
  trace: null,
  traceLoading: false,
  chain: null,
  verifying: false,
  journal: [],
  exportPackage: null,
  exporting: false,
  error: null,
  notice: null,
};

/** State of the "Security, active sessions and technical logs" console (issue #359). */
export const SiemStore = signalStore(
  { providedIn: 'root' },
  withState<SiemState>(initialState),
  withComputed((store) => ({
    kpis: computed(() => store.dashboard()?.kpis ?? null),
    origins: computed(() => store.dashboard()?.origins ?? []),
    anomalousOrigins: computed(() =>
      (store.dashboard()?.origins ?? []).filter((origin) => origin.anomalous),
    ),
    liveSessions: computed(() => store.sessions().filter((session) => session.status === 'active')),
    otherLiveSessions: computed(() =>
      store.sessions().filter((session) => session.status === 'active' && !session.is_current),
    ),
    chainIntact: computed(() => {
      const chain = store.chain();
      return chain === null
        ? null
        : chain.access_log.status !== 'broken' && chain.personal_data_journal.status !== 'broken';
    }),
    traceComponents: computed(() => store.trace()?.components ?? []),
  })),
  withMethods((store, api = inject(SiemApiService)) => ({
    clearFeedback: (): void => patchState(store, { error: null, notice: null }),

    loadDashboard: async (): Promise<void> => {
      patchState(store, { dashboardLoading: true, error: null });
      try {
        const response = await firstValueFrom(api.dashboard());
        patchState(store, { dashboard: response.data, dashboardLoading: false });
      } catch (error) {
        patchState(store, { dashboardLoading: false, error: failureKey(error) });
      }
    },

    loadSessions: async (scope: SiemSessionScope, filters?: SiemSessionFilters): Promise<void> => {
      const applied = filters ?? store.sessionFilters();
      patchState(store, { sessionsLoading: true, sessionFilters: applied, error: null });
      try {
        const response = await firstValueFrom(
          scope === 'mine' ? api.mySessions(applied) : api.sessions(applied),
        );
        patchState(store, {
          sessions: response.data,
          sessionsMeta: response.meta ?? null,
          sessionsLoading: false,
        });
      } catch (error) {
        patchState(store, { sessions: [], sessionsLoading: false, error: failureKey(error) });
      }
    },

    /** Ends one session; the row turns revoked at once and the count of the dashboard follows. */
    revokeSession: async (scope: SiemSessionScope, id: string): Promise<boolean> => {
      patchState(store, { revokingIds: [...store.revokingIds(), id], error: null, notice: null });
      try {
        const response = await firstValueFrom(
          scope === 'mine' ? api.revokeMySession(id) : api.revokeSession(id),
        );
        patchState(store, {
          sessions: store
            .sessions()
            .map((session) => (session.id === id ? { ...session, ...response.data } : session)),
          revokingIds: store.revokingIds().filter((revoking) => revoking !== id),
          notice: 'SIEM.NOTICE.SESSION_REVOKED',
        });
        return true;
      } catch (error) {
        patchState(store, {
          revokingIds: store.revokingIds().filter((revoking) => revoking !== id),
          error: failureKey(error),
        });
        return false;
      }
    },

    /** "Disconnect all devices": every live session but the current one; `userId` limits it to one user (administrators). */
    revokeAll: async (scope: SiemSessionScope, userId?: string): Promise<number | null> => {
      patchState(store, { revokingAll: true, error: null, notice: null });
      try {
        const response = await firstValueFrom(
          scope === 'mine' ? api.revokeMyDevices(true) : api.revokeAllSessions(userId, true),
        );
        const now = new Date().toISOString();
        patchState(store, {
          sessions: store
            .sessions()
            .map((session) =>
              session.status === 'active' &&
              !session.is_current &&
              (scope === 'mine' || !userId || session.user_id === userId)
                ? { ...session, status: 'revoked' as const, revoked_at: now }
                : session,
            ),
          revokingAll: false,
          notice: 'SIEM.NOTICE.SESSIONS_REVOKED',
        });
        return response.data.revoked;
      } catch (error) {
        patchState(store, { revokingAll: false, error: failureKey(error) });
        return null;
      }
    },

    loadAccessLogs: async (filters?: SiemAccessLogFilters): Promise<void> => {
      const applied = filters ?? store.accessFilters();
      patchState(store, { accessLoading: true, accessFilters: applied, error: null });
      try {
        const response = await firstValueFrom(api.accessLogs(applied));
        patchState(store, {
          accessLogs: response.data,
          accessMeta: response.meta ?? null,
          accessLoading: false,
        });
      } catch (error) {
        patchState(store, { accessLogs: [], accessLoading: false, error: failureKey(error) });
      }
    },

    loadErrors: async (filters?: SiemTechnicalErrorFilters): Promise<void> => {
      const applied = filters ?? store.errorFilters();
      patchState(store, { errorsLoading: true, errorFilters: applied, error: null });
      try {
        const response = await firstValueFrom(api.technicalErrors(applied));
        patchState(store, {
          errors: response.data.errors,
          series: response.data.series,
          errorsMeta: response.meta ?? null,
          errorsLoading: false,
        });
      } catch (error) {
        patchState(store, {
          errors: [],
          series: [],
          errorsLoading: false,
          error: failureKey(error),
        });
      }
    },

    /** Opens the end-to-end timeline of a trace (the slide-over drawer). */
    openTrace: async (traceId: string): Promise<void> => {
      patchState(store, {
        trace: { trace_id: traceId, components: [], timeline: [] },
        traceLoading: true,
        error: null,
      });
      try {
        const response = await firstValueFrom(api.trace(traceId));
        patchState(store, { trace: response.data, traceLoading: false });
      } catch (error) {
        patchState(store, { traceLoading: false, error: failureKey(error) });
      }
    },

    closeTrace: (): void => patchState(store, { trace: null, traceLoading: false }),

    verifyChain: async (): Promise<void> => {
      patchState(store, { verifying: true, error: null });
      try {
        const response = await firstValueFrom(api.verifyChain());
        patchState(store, { chain: response.data, verifying: false });
      } catch (error) {
        patchState(store, { verifying: false, error: failureKey(error) });
      }
    },

    loadJournal: async (page = 1): Promise<void> => {
      try {
        const response = await firstValueFrom(api.personalDataJournal(page));
        patchState(store, { journal: response.data });
      } catch (error) {
        patchState(store, { journal: [], error: failureKey(error) });
      }
    },

    /** Generates the signed inspection package of a jurisdiction; the caller saves it (see `downloadPackage`). */
    generateExport: async (payload: SiemExportPayload): Promise<SiemExportPackage | null> => {
      patchState(store, { exporting: true, exportPackage: null, error: null, notice: null });
      try {
        const response = await firstValueFrom(api.exportPackage(payload));
        patchState(store, {
          exportPackage: response.data,
          exporting: false,
          notice: 'SIEM.NOTICE.EXPORT_READY',
        });
        return response.data;
      } catch (error) {
        patchState(store, { exporting: false, error: failureKey(error) });
        return null;
      }
    },
  })),
);
