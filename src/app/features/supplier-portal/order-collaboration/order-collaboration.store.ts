import { inject } from '@angular/core';
import { OrderCollaborationApiService } from '@data-access/supplier-portal/order-collaboration-api.service';
import { EMPTY_PAGE_META, PageMeta } from '@domain/supplier-portal/common.models';
import {
  Asn,
  AsnQuery,
  ChangeProposal,
  ProposalQuery,
  ReceivingInfo,
} from '@domain/supplier-portal/order-collaboration.models';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { catchError, finalize, map, Observable, of, tap } from 'rxjs';
import { problemOf, SpProblem } from '../shared/problem.util';

export interface OrderCollaborationState {
  proposals: ChangeProposal[];
  proposalsMeta: PageMeta;
  proposal: ChangeProposal | null;
  asns: Asn[];
  asnsMeta: PageMeta;
  asn: Asn | null;
  receiving: ReceivingInfo | null;
  loading: boolean;
  saving: boolean;
  error: SpProblem | null;
}

const initialState: OrderCollaborationState = {
  proposals: [],
  proposalsMeta: EMPTY_PAGE_META,
  proposal: null,
  asns: [],
  asnsMeta: EMPTY_PAGE_META,
  asn: null,
  receiving: null,
  loading: false,
  saving: false,
  error: null,
};

/** State of the change proposal queue and of the incoming shipping notices with their receiving data. */
export const OrderCollaborationStore = signalStore(
  withState(initialState),
  withMethods((store, api = inject(OrderCollaborationApiService)) => {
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

    const loadReceiving = (id: string, sscc: string | null = null): void => {
      api
        .receiving(id, sscc)
        .pipe(
          tap((receiving) => patchState(store, { receiving })),
          catchError((error: unknown) => {
            // The warehouse data needs the inventory module: without it the notice is still shown, only a pallet the user picked reports the failure.
            if (sscc !== null) {
              fail(error);
            }
            return of(null);
          }),
        )
        .subscribe();
    };

    return {
      clearError(): void {
        patchState(store, { error: null });
      },

      loadProposals(query: ProposalQuery = {}): void {
        patchState(store, { loading: true, error: null });
        api
          .proposals(query)
          .pipe(
            tap((page) => patchState(store, { proposals: page.items, proposalsMeta: page.meta })),
            catchError((error: unknown) => {
              fail(error);
              return of(null);
            }),
            finalize(() => patchState(store, { loading: false })),
          )
          .subscribe();
      },

      loadProposal(id: string): void {
        patchState(store, { loading: true, error: null, proposal: null });
        api
          .proposal(id)
          .pipe(
            tap((proposal) => patchState(store, { proposal })),
            catchError((error: unknown) => {
              fail(error);
              return of(null);
            }),
            finalize(() => patchState(store, { loading: false })),
          )
          .subscribe();
      },

      approveProposal(id: string, reason: string | null): Observable<boolean> {
        return write(api.approveProposal(id, reason), (proposal) => patchState(store, { proposal }));
      },

      rejectProposal(id: string, reason: string): Observable<boolean> {
        return write(api.rejectProposal(id, reason), (proposal) => patchState(store, { proposal }));
      },

      loadAsns(query: AsnQuery = {}): void {
        patchState(store, { loading: true, error: null });
        api
          .asns(query)
          .pipe(
            tap((page) => patchState(store, { asns: page.items, asnsMeta: page.meta })),
            catchError((error: unknown) => {
              fail(error);
              return of(null);
            }),
            finalize(() => patchState(store, { loading: false })),
          )
          .subscribe();
      },

      /** Loads a notice together with its receiving data (what the warehouse needs to book the goods). */
      loadAsn(id: string, sscc: string | null = null): void {
        patchState(store, { loading: true, error: null, asn: null, receiving: null });
        api
          .asn(id)
          .pipe(
            tap((asn) => patchState(store, { asn })),
            catchError((error: unknown) => {
              fail(error);
              return of(null);
            }),
            finalize(() => patchState(store, { loading: false })),
          )
          .subscribe();
        loadReceiving(id, sscc);
      },

      /** Receiving data of the whole notice, or of one pallet or box when its SSCC is given. */
      loadReceiving,

      /** Looks a notice up by SSCC, notice number or delivery note and keeps its receiving data. */
      lookup(code: string): Observable<boolean> {
        patchState(store, { receiving: null });
        return write(api.lookup(code), (receiving) => patchState(store, { receiving }));
      },

      startReceiving(id: string): Observable<boolean> {
        return write(api.startReceiving(id), (asn) => patchState(store, { asn }));
      },

      linkReceipt(id: string, purchaseReceiptId: string): Observable<boolean> {
        return write(api.linkReceipt(id, purchaseReceiptId), (asn) => patchState(store, { asn }));
      },
    };
  }),
);
