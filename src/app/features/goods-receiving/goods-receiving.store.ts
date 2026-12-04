import { inject } from '@angular/core';
import { GoodsReceivingApiService } from '@data-access/goods-receiving/goods-receiving-api.service';
import {
  GoodsReceipt,
  GR_EMPTY_META,
  GrListQuery,
  GrPageMeta,
  QualityResolutionPayload,
  RaiseNcrPayload,
} from '@domain/goods-receiving/goods-receiving.models';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { catchError, finalize, Observable, of, tap } from 'rxjs';
import { GrProblem, problemOf } from './goods-receiving.problem';

export interface GoodsReceivingState {
  items: GoodsReceipt[];
  meta: GrPageMeta;
  receipt: GoodsReceipt | null;
  loading: boolean;
  saving: boolean;
  error: GrProblem | null;
}

const initialState: GoodsReceivingState = {
  items: [],
  meta: GR_EMPTY_META,
  receipt: null,
  loading: false,
  saving: false,
  error: null,
};

/** State of the goods receipt list and of the receipt open on the detail page, with the actions on it. */
export const GoodsReceivingStore = signalStore(
  withState(initialState),
  withMethods((store, api = inject(GoodsReceivingApiService)) => {
    const fail = (error: unknown): void => patchState(store, { error: problemOf(error) });

    /** Runs an action on a receipt; the answer replaces the open receipt and its row in the list. */
    const act = (call: Observable<GoodsReceipt>): Observable<GoodsReceipt | null> => {
      patchState(store, { saving: true, error: null });
      return call.pipe(
        tap((receipt) =>
          patchState(store, {
            receipt: store.receipt() ? { ...receipt, lines: receipt.lines ?? store.receipt()?.lines } : receipt,
            items: store.items().map((item) => (item.id === receipt.id ? { ...item, ...receipt } : item)),
          }),
        ),
        catchError((error: unknown): Observable<GoodsReceipt | null> => {
          fail(error);
          return of(null);
        }),
        finalize(() => patchState(store, { saving: false })),
      );
    };

    return {
      clearError(): void {
        patchState(store, { error: null });
      },

      loadList(query: GrListQuery): void {
        patchState(store, { loading: true, error: null });
        api
          .list(query)
          .pipe(finalize(() => patchState(store, { loading: false })))
          .subscribe({
            next: (page) => patchState(store, { items: page.items, meta: page.meta }),
            error: (error: unknown) => fail(error),
          });
      },

      loadReceipt(id: string): void {
        patchState(store, { loading: true, error: null, receipt: null });
        api
          .get(id)
          .pipe(finalize(() => patchState(store, { loading: false })))
          .subscribe({
            next: (receipt) => patchState(store, { receipt }),
            error: (error: unknown) => fail(error),
          });
      },

      /** Reloads the open receipt in the background (the lines change after an action and the answer may carry none). */
      refreshReceipt(id: string): void {
        api.get(id).subscribe({
          next: (receipt) => patchState(store, { receipt }),
          error: (error: unknown) => fail(error),
        });
      },

      /** Posts the receipt; the status of the answer says whether it was posted, quarantined or is waiting for the buyer. */
      post: (id: string): Observable<GoodsReceipt | null> => act(api.post(id)),
      approveTolerance: (id: string, notes: string): Observable<GoodsReceipt | null> =>
        act(api.approveTolerance(id, notes)),
      rejectTolerance: (id: string, notes: string): Observable<GoodsReceipt | null> =>
        act(api.rejectTolerance(id, notes)),
      cancel: (id: string): Observable<GoodsReceipt | null> => act(api.cancel(id)),
      resolveQuality: (
        id: string,
        lineId: string,
        payload: QualityResolutionPayload,
      ): Observable<GoodsReceipt | null> => act(api.resolveQuality(id, lineId, payload)),
      raiseNcr: (id: string, lineId: string, payload: RaiseNcrPayload): Observable<GoodsReceipt | null> =>
        act(api.raiseNcr(id, lineId, payload)),

      /** Deletes a draft; true when it is gone. */
      remove(id: string): Observable<boolean> {
        patchState(store, { saving: true, error: null });
        return new Observable<boolean>((subscriber) => {
          api
            .remove(id)
            .pipe(finalize(() => patchState(store, { saving: false })))
            .subscribe({
              next: () => {
                patchState(store, { items: store.items().filter((item) => item.id !== id) });
                subscriber.next(true);
                subscriber.complete();
              },
              error: (error: unknown) => {
                fail(error);
                subscriber.next(false);
                subscriber.complete();
              },
            });
        });
      },
    };
  }),
);
