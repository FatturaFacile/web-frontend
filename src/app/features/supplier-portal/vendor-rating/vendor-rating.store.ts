import { inject } from '@angular/core';
import { VendorRatingApiService } from '@data-access/supplier-portal/vendor-rating-api.service';
import { EMPTY_PAGE_META, PageMeta } from '@domain/supplier-portal/common.models';
import {
  RatingDashboardQuery,
  RatingDashboardRow,
  RatingHistoryQuery,
  RatingProfile,
  RatingProfileValues,
  RatingSnapshot,
  Scorecard,
  TierDistribution,
} from '@domain/supplier-portal/vendor-rating.models';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { catchError, finalize, map, Observable, of, tap } from 'rxjs';
import { problemOf, SpProblem } from '../shared/problem.util';

export interface VendorRatingState {
  rows: RatingDashboardRow[];
  rowsMeta: PageMeta;
  distribution: TierDistribution;
  scorecard: Scorecard | null;
  history: RatingSnapshot[];
  historyMeta: PageMeta;
  profile: RatingProfile | null;
  loading: boolean;
  saving: boolean;
  error: SpProblem | null;
}

const EMPTY_DISTRIBUTION: TierDistribution = { A: 0, B: 0, C: 0, BLOCKED: 0, UNRATED: 0, total: 0 };

const initialState: VendorRatingState = {
  rows: [],
  rowsMeta: EMPTY_PAGE_META,
  distribution: EMPTY_DISTRIBUTION,
  scorecard: null,
  history: [],
  historyMeta: EMPTY_PAGE_META,
  profile: null,
  loading: false,
  saving: false,
  error: null,
};

/** State of the vendor rating screens: dashboard, supplier scorecard with its history, and the tenant profile. */
export const VendorRatingStore = signalStore(
  withState(initialState),
  withMethods((store, api = inject(VendorRatingApiService)) => {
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

    return {
      clearError(): void {
        patchState(store, { error: null });
      },

      loadDashboard(query: RatingDashboardQuery = {}): void {
        patchState(store, { loading: true, error: null });
        api
          .dashboard(query)
          .pipe(
            tap(({ page, distribution }) => patchState(store, { rows: page.items, rowsMeta: page.meta, distribution })),
            catchError((error: unknown) => {
              fail(error);
              return of(null);
            }),
            finalize(() => patchState(store, { loading: false })),
          )
          .subscribe();
      },

      loadScorecard(supplierId: string): void {
        patchState(store, { loading: true, error: null, scorecard: null });
        api
          .scorecard(supplierId)
          .pipe(
            tap((scorecard) => patchState(store, { scorecard })),
            catchError((error: unknown) => {
              fail(error);
              return of(null);
            }),
            finalize(() => patchState(store, { loading: false })),
          )
          .subscribe();
      },

      loadHistory(supplierId: string, query: RatingHistoryQuery = {}): void {
        api
          .history(supplierId, query)
          .pipe(
            tap((page) => patchState(store, { history: page.items, historyMeta: page.meta })),
            catchError((error: unknown) => {
              fail(error);
              return of(null);
            }),
          )
          .subscribe();
      },

      /** Rates one supplier now; the scorecard is refreshed with the new snapshot at the end of the trend. */
      recalculate(supplierId: string): Observable<boolean> {
        return write(api.recalculate(supplierId), () => undefined);
      },

      /** Queues the recalculation of every supplier; emits the number of queued jobs (null on failure). */
      recalculateAll(): Observable<number | null> {
        patchState(store, { saving: true, error: null });
        return api.recalculateAll().pipe(
          catchError((error: unknown) => {
            fail(error);
            return of(null);
          }),
          finalize(() => patchState(store, { saving: false })),
        );
      },

      loadProfile(): void {
        patchState(store, { loading: true, error: null });
        api
          .profile()
          .pipe(
            tap((profile) => patchState(store, { profile })),
            catchError((error: unknown) => {
              fail(error);
              return of(null);
            }),
            finalize(() => patchState(store, { loading: false })),
          )
          .subscribe();
      },

      saveProfile(values: RatingProfileValues): Observable<boolean> {
        return write(api.saveProfile(values), (profile) => patchState(store, { profile }));
      },
    };
  }),
);
