import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  DairyAuthority,
  DairyCheeseApiService,
  DairyRecallReport,
  DairyRegulatoryPreview,
  DairySubmission,
  DairyTraceDirection,
  DairyTraceResult,
  DairyTraceSource,
} from '@core';
import { attempt } from './dairy-cheese.http';
import { currentPeriod, DairyOutcome, failureOf, previousPeriod } from './dairy-cheese.util';

export interface ComplianceState {
  period: string;
  previews: Partial<Record<DairyAuthority, DairyRegulatoryPreview>>;
  submissions: DairySubmission[];
  traceType: DairyTraceSource;
  traceDirection: DairyTraceDirection;
  traceQuery: string;
  trace: DairyTraceResult | null;
  recall: DairyRecallReport | null;
  loading: boolean;
  saving: boolean;
  error: string | null;
}

const initialState: ComplianceState = {
  period: previousPeriod(currentPeriod()),
  previews: {},
  submissions: [],
  traceType: 'wheel',
  traceDirection: 'backward',
  traceQuery: '',
  trace: null,
  recall: null,
  loading: false,
  saving: false,
  error: null,
};

/** Regulatory filings (DBMilch.ch / TSM and SIAN milk register) and the HACCP bidirectional traceability. */
export const ComplianceStore = signalStore(
  withState(initialState),
  withComputed(({ submissions }) => ({
    byAuthority: computed(
      () => (authority: DairyAuthority) =>
        submissions().filter((submission) => submission.authority === authority),
    ),
  })),
  withMethods((store, api = inject(DairyCheeseApiService)) => {
    let traceTicket = 0;

    const loadSubmissions = async (): Promise<void> => {
      const result = await attempt(api.listSubmissions());
      patchState(store, {
        submissions: result.data ?? store.submissions(),
        error: result.outcome.errorKey,
      });
    };

    const write = async <T>(
      call: () => ReturnType<typeof attempt<T>>,
      after?: (data: T) => Promise<void> | void,
    ): Promise<DairyOutcome> => {
      patchState(store, { saving: true, error: null });
      const result = await call();
      if (result.data !== null && after) {
        await after(result.data);
      }
      patchState(store, { saving: false, error: result.outcome.errorKey });
      return result.outcome;
    };

    return {
      loadSubmissions,
      setPeriod(period: string): void {
        patchState(store, { period, previews: {} });
      },
      clearError(): void {
        patchState(store, { error: null });
      },

      preview(authority: DairyAuthority): Promise<DairyOutcome> {
        return write(
          () => attempt(api.previewFiling({ authority, period: store.period() })),
          (preview) => {
            patchState(store, { previews: { ...store.previews(), [authority]: preview } });
          },
        );
      },

      generate(authority: DairyAuthority, format?: 'xml' | 'csv'): Promise<DairyOutcome> {
        return write(
          () => attempt(api.generateFiling({ authority, period: store.period(), format })),
          loadSubmissions,
        );
      },

      markSubmitted(id: string): Promise<DairyOutcome> {
        return write(() => attempt(api.markSubmitted(id)), loadSubmissions);
      },

      /** The file of a generated filing; null when the download failed (the error is in the store). */
      async download(id: string): Promise<Blob | null> {
        try {
          return await firstValueFrom(api.downloadSubmission(id));
        } catch (error) {
          patchState(store, { error: (await failureOf(error)).errorKey });
          return null;
        }
      },

      setTraceInput(
        change: Partial<Pick<ComplianceState, 'traceType' | 'traceDirection' | 'traceQuery'>>,
      ): void {
        patchState(store, change);
      },

      async runTrace(): Promise<DairyOutcome> {
        const ticket = ++traceTicket;
        const query = store.traceQuery().trim();
        patchState(store, { loading: true, error: null, recall: null });
        const byId = store.traceType() !== 'wheel' || /^[0-9a-f-]{36}$/i.test(query);
        const result = await attempt(
          api.trace({
            direction: store.traceDirection(),
            type: store.traceType(),
            ...(byId ? { id: query } : { serial: query }),
          }),
        );
        if (ticket === traceTicket) {
          patchState(store, {
            trace: result.data ?? null,
            loading: false,
            error: result.outcome.errorKey,
          });
        }
        return result.outcome;
      },

      /** Generates the recall report of the traced root; `apply` also marks the affected wheels as recalled. */
      recallReport(reason: string, apply: boolean): Promise<DairyOutcome> {
        const root = store.trace()?.root;
        const type = store.traceType();
        if (!root) {
          return Promise.resolve({
            ok: false,
            errorKey: 'DAIRY.ERROR.NOT_FOUND',
            detail: null,
            errors: {},
          });
        }
        return write(
          () => attempt(api.recallReport({ type, id: root.id, reason, apply })),
          (report) => {
            patchState(store, { recall: report });
          },
        );
      },
    };
  }),
);
