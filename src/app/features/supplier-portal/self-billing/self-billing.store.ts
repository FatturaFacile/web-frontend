import { inject } from '@angular/core';
import { SelfBillingApiService } from '@data-access/supplier-portal/self-billing-api.service';
import { EMPTY_PAGE_META, PageMeta } from '@domain/supplier-portal/common.models';
import {
  AcceptanceInput,
  Agreement,
  AgreementInput,
  AgreementQuery,
  HistoryEvent,
  Run,
  RunPreview,
  RunQuery,
  RunRequest,
  SdiOutcome,
  SourceGroup,
  SourcesQuery,
} from '@domain/supplier-portal/self-billing.models';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { catchError, finalize, map, Observable, of, tap } from 'rxjs';
import { problemOf, SpProblem } from '../shared/problem.util';

export interface SelfBillingState {
  agreements: Agreement[];
  agreementsMeta: PageMeta;
  agreement: Agreement | null;
  runs: Run[];
  runsMeta: PageMeta;
  run: Run | null;
  history: HistoryEvent[];
  sources: SourceGroup[];
  preview: RunPreview | null;
  loading: boolean;
  saving: boolean;
  error: SpProblem | null;
}

const initialState: SelfBillingState = {
  agreements: [],
  agreementsMeta: EMPTY_PAGE_META,
  agreement: null,
  runs: [],
  runsMeta: EMPTY_PAGE_META,
  run: null,
  history: [],
  sources: [],
  preview: null,
  loading: false,
  saving: false,
  error: null,
};

/** State of the self-billing screens: agreements and their workflow, billable sources, the dry run and the billing runs. */
export const SelfBillingStore = signalStore(
  withState(initialState),
  withMethods((store, api = inject(SelfBillingApiService)) => {
    const fail = (error: unknown): void => patchState(store, { error: problemOf(error) });

    const write = <T>(call: Observable<T>, onSuccess: (value: T) => void): Observable<boolean> => {
      patchState(store, { saving: true, error: null });
      return call.pipe(
        tap((value) => onSuccess(value)),
        map(() => true),
        catchError((error: unknown) => {
          fail(error);
          return of(false);
        }),
        finalize(() => patchState(store, { saving: false })),
      );
    };

    const keepAgreement = (agreement: Agreement): void =>
      patchState(store, {
        agreement,
        agreements: store.agreements().map((candidate) => (candidate.id === agreement.id ? agreement : candidate)),
      });

    const keepRun = (run: Run): void =>
      patchState(store, { run, runs: store.runs().map((candidate) => (candidate.id === run.id ? { ...run, lines: [] } : candidate)) });

    return {
      clearError(): void {
        patchState(store, { error: null });
      },

      clearPreview(): void {
        patchState(store, { preview: null, sources: [] });
      },

      loadAgreements(query: AgreementQuery = {}): void {
        patchState(store, { loading: true, error: null });
        api
          .agreements(query)
          .pipe(
            tap((page) => patchState(store, { agreements: page.items, agreementsMeta: page.meta })),
            catchError((error: unknown) => {
              fail(error);
              return of(null);
            }),
            finalize(() => patchState(store, { loading: false })),
          )
          .subscribe();
      },

      loadAgreement(id: string): void {
        patchState(store, { loading: true, error: null, agreement: null, history: [] });
        api
          .agreement(id)
          .pipe(
            tap((agreement) => patchState(store, { agreement })),
            catchError((error: unknown) => {
              fail(error);
              return of(null);
            }),
            finalize(() => patchState(store, { loading: false })),
          )
          .subscribe();
        api
          .agreementHistory(id)
          .pipe(
            tap((history) => patchState(store, { history })),
            catchError(() => of(null)),
          )
          .subscribe();
      },

      /** Reloads the history of the agreement after an action. */
      loadAgreementHistory(id: string): void {
        api
          .agreementHistory(id)
          .pipe(
            tap((history) => patchState(store, { history })),
            catchError(() => of(null)),
          )
          .subscribe();
      },

      saveAgreement(id: string | null, input: AgreementInput): Observable<boolean> {
        return write(id ? api.updateAgreement(id, input) : api.createAgreement(input), keepAgreement);
      },

      deleteAgreement(id: string): Observable<boolean> {
        return write(api.deleteAgreement(id), () => patchState(store, { agreements: store.agreements().filter((agreement) => agreement.id !== id) }));
      },

      transition(id: string, action: 'submit' | 'approve' | 'resume'): Observable<boolean> {
        return write(api.transition(id, action), keepAgreement);
      },

      transitionWithReason(id: string, action: 'reject' | 'suspend' | 'terminate', reason: string): Observable<boolean> {
        return write(api.transitionWithReason(id, action, reason), keepAgreement);
      },

      recordAcceptance(id: string, input: AcceptanceInput): Observable<boolean> {
        return write(api.recordAcceptance(id, input), keepAgreement);
      },

      loadSources(query: SourcesQuery): void {
        patchState(store, { loading: true, error: null, sources: [] });
        api
          .sources(query)
          .pipe(
            tap((sources) => patchState(store, { sources })),
            catchError((error: unknown) => {
              fail(error);
              return of(null);
            }),
            finalize(() => patchState(store, { loading: false })),
          )
          .subscribe();
      },

      /** Dry run: totals and VAT per rate for the period; writes nothing and reserves nothing. */
      previewRun(request: RunRequest): Observable<boolean> {
        patchState(store, { preview: null });
        return write(api.preview(request), (preview) => patchState(store, { preview }));
      },

      /** Creates the run (claims the sources), optionally generating the document in the same call. */
      createRun(request: RunRequest): Observable<Run | null> {
        patchState(store, { saving: true, error: null });
        return api.createRun(request).pipe(
          tap((run) => patchState(store, { run })),
          catchError((error: unknown) => {
            fail(error);
            return of(null);
          }),
          finalize(() => patchState(store, { saving: false })),
        );
      },

      loadRuns(query: RunQuery = {}): void {
        patchState(store, { loading: true, error: null });
        api
          .runs(query)
          .pipe(
            tap((page) => patchState(store, { runs: page.items, runsMeta: page.meta })),
            catchError((error: unknown) => {
              fail(error);
              return of(null);
            }),
            finalize(() => patchState(store, { loading: false })),
          )
          .subscribe();
      },

      loadRun(id: string): void {
        patchState(store, { loading: true, error: null, run: null, history: [] });
        api
          .run(id)
          .pipe(
            tap((run) => patchState(store, { run })),
            catchError((error: unknown) => {
              fail(error);
              return of(null);
            }),
            finalize(() => patchState(store, { loading: false })),
          )
          .subscribe();
        api
          .runHistory(id)
          .pipe(
            tap((history) => patchState(store, { history })),
            catchError(() => of(null)),
          )
          .subscribe();
      },

      loadRunHistory(id: string): void {
        api
          .runHistory(id)
          .pipe(
            tap((history) => patchState(store, { history })),
            catchError(() => of(null)),
          )
          .subscribe();
      },

      /** Reads the run again without touching the error shown to the user. */
      refreshRun(id: string): void {
        api
          .run(id)
          .pipe(
            tap((run) => patchState(store, { run })),
            catchError(() => of(null)),
          )
          .subscribe();
      },

      runAction(id: string, action: 'generate' | 'regenerate' | 'issue'): Observable<boolean> {
        return write(api.runAction(id, action), keepRun);
      },

      cancelRun(id: string, reason: string): Observable<boolean> {
        return write(api.cancelRun(id, reason), keepRun);
      },

      recordSdiOutcome(id: string, outcome: SdiOutcome, message: string | null): Observable<boolean> {
        return write(api.recordSdiOutcome(id, outcome, message), keepRun);
      },
    };
  }),
);
