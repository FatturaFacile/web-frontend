import { inject } from '@angular/core';
import { QualificationApiService } from '@data-access/supplier-portal/qualification-api.service';
import { EMPTY_PAGE_META, PageMeta } from '@domain/supplier-portal/common.models';
import {
  ApproveDocumentInput,
  ComplianceDocument,
  ComplianceOverride,
  ComplianceSuppliersQuery,
  ComplianceSupplierSummary,
  Dossier,
  GrantOverrideInput,
  InvitePortalUserInput,
  PortalUser,
  RejectDocumentInput,
} from '@domain/supplier-portal/qualification.models';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { catchError, finalize, map, Observable, of, tap } from 'rxjs';
import { problemOf, SpProblem } from '../shared/problem.util';

export interface QualificationState {
  suppliers: ComplianceSupplierSummary[];
  suppliersMeta: PageMeta;
  dossier: Dossier | null;
  history: ComplianceDocument[];
  overrides: ComplianceOverride[];
  portalUsers: PortalUser[];
  loading: boolean;
  saving: boolean;
  error: SpProblem | null;
}

const initialState: QualificationState = {
  suppliers: [],
  suppliersMeta: EMPTY_PAGE_META,
  dossier: null,
  history: [],
  overrides: [],
  portalUsers: [],
  loading: false,
  saving: false,
  error: null,
};

/**
 * State of the supplier qualification screens: the list of the dossiers, one dossier with the history of a requirement, the
 * emergency overrides and the portal users of a supplier. Actions answer `true` when they succeeded; the problem of a failure
 * is in `error` so the screen can show it translated.
 */
export const QualificationStore = signalStore(
  withState(initialState),
  withMethods((store, api = inject(QualificationApiService)) => {
    const fail = (error: unknown): void => patchState(store, { error: problemOf(error) });

    /** Runs a write: flags `saving`, keeps the problem of a failure and answers whether it worked. */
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

    const replaceOverride = (updated: ComplianceOverride): ComplianceOverride[] => {
      const rest = store.overrides().filter((override) => override.id !== updated.id);
      return [updated, ...rest];
    };

    const replaceUser = (updated: PortalUser): PortalUser[] =>
      store.portalUsers().map((user) => (user.id === updated.id ? updated : user));

    const loadOverrides = (supplierId: string): void => {
      api
        .overrides(supplierId)
        .pipe(
          tap((overrides) => patchState(store, { overrides })),
          catchError((error: unknown) => {
            fail(error);
            return of(null);
          }),
        )
        .subscribe();
    };

    return {
      loadOverrides,

      clearError(): void {
        patchState(store, { error: null });
      },

      loadSuppliers(query: ComplianceSuppliersQuery = {}): void {
        patchState(store, { loading: true, error: null });
        api
          .suppliers(query)
          .pipe(
            tap((page) => patchState(store, { suppliers: page.items, suppliersMeta: page.meta })),
            catchError((error: unknown) => {
              fail(error);
              return of(null);
            }),
            finalize(() => patchState(store, { loading: false })),
          )
          .subscribe();
      },

      /** Loads the dossier of a supplier together with its emergency overrides (the active one and the past ones). */
      loadDossier(supplierId: string): void {
        patchState(store, { loading: true, error: null, dossier: null, history: [] });
        api
          .dossier(supplierId)
          .pipe(
            tap((dossier) => patchState(store, { dossier })),
            catchError((error: unknown) => {
              fail(error);
              return of(null);
            }),
            finalize(() => patchState(store, { loading: false })),
          )
          .subscribe();
        loadOverrides(supplierId);
      },

      loadHistory(supplierId: string, requirementId: string): void {
        patchState(store, { history: [] });
        api
          .history(supplierId, requirementId)
          .pipe(
            tap((history) => patchState(store, { history })),
            catchError((error: unknown) => {
              fail(error);
              return of(null);
            }),
          )
          .subscribe();
      },

      loadPortalUsers(supplierId: string): void {
        api
          .portalUsers(supplierId)
          .pipe(
            tap((portalUsers) => patchState(store, { portalUsers })),
            catchError((error: unknown) => {
              fail(error);
              return of(null);
            }),
          )
          .subscribe();
      },

      approveDocument(documentId: string, input: ApproveDocumentInput): Observable<boolean> {
        return write(api.approveDocument(documentId, input), () => undefined);
      },

      rejectDocument(documentId: string, input: RejectDocumentInput): Observable<boolean> {
        return write(api.rejectDocument(documentId, input), () => undefined);
      },

      grantOverride(input: GrantOverrideInput): Observable<boolean> {
        return write(api.grantOverride(input), (override) => patchState(store, { overrides: replaceOverride(override) }));
      },

      revokeOverride(overrideId: string, reason: string | null): Observable<boolean> {
        return write(api.revokeOverride(overrideId, reason), (override) => patchState(store, { overrides: replaceOverride(override) }));
      },

      invitePortalUser(supplierId: string, input: InvitePortalUserInput): Observable<boolean> {
        return write(api.invitePortalUser(supplierId, input), (user) => patchState(store, { portalUsers: [...store.portalUsers(), user] }));
      },

      suspendPortalUser(userId: string): Observable<boolean> {
        return write(api.suspendPortalUser(userId), (user) => patchState(store, { portalUsers: replaceUser(user) }));
      },

      reactivatePortalUser(userId: string): Observable<boolean> {
        return write(api.reactivatePortalUser(userId), (user) => patchState(store, { portalUsers: replaceUser(user) }));
      },

      resendInvitation(userId: string): Observable<boolean> {
        return write(api.resendInvitation(userId), () => undefined);
      },
    };
  }),
);
