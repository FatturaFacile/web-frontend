import { inject } from '@angular/core';
import { SupplierMasterApiService } from '@data-access/procurement/supplier-master-api.service';
import {
  ExportFormat,
  RatingSettings,
  RegistryFilters,
  RegistryPageMeta,
  RegistryQuery,
  RegistryRow,
} from '@domain/procurement/supplier-master.models';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { downloadBlob } from '@shared';
import { catchError, finalize, of, tap } from 'rxjs';
import { extractApiErrorMessage } from '../requisitions/pr-status.helpers';
import { exportFileName, fieldErrors, isForbidden } from './supplier-master.helpers';

export interface SupplierMasterState {
  rows: RegistryRow[];
  meta: RegistryPageMeta | null;
  loading: boolean;
  exporting: ExportFormat | null;
  error: string | null;
  settings: RatingSettings | null;
  settingsLoading: boolean;
  settingsSaving: boolean;
  settingsFieldErrors: Record<string, string>;
  settingsForbidden: boolean;
  recalculating: boolean;
  recalculated: number | null;
}

const initialState: SupplierMasterState = {
  rows: [],
  meta: null,
  loading: false,
  exporting: null,
  error: null,
  settings: null,
  settingsLoading: false,
  settingsSaving: false,
  settingsFieldErrors: {},
  settingsForbidden: false,
  recalculating: false,
  recalculated: null,
};

/** Signal store of the supplier registry (server-side paging, filters, export) and of the rating settings. */
export const SupplierMasterStore = signalStore(
  withState(initialState),
  withMethods((store, api = inject(SupplierMasterApiService)) => {
    const message = (err: unknown): string => extractApiErrorMessage(err) || String(err);

    return {
      loadRegistry(query: RegistryQuery = {}): void {
        patchState(store, { loading: true, error: null });
        api
          .registry(query)
          .pipe(
            tap((page) => patchState(store, { rows: page.data, meta: page.meta })),
            catchError((err: unknown) => {
              patchState(store, { error: message(err) });
              return of(null);
            }),
            finalize(() => patchState(store, { loading: false })),
          )
          .subscribe();
      },

      /** Downloads the registry with the filters of the list; the export is audited by the API. */
      exportRegistry(format: ExportFormat, filters: RegistryFilters = {}): void {
        patchState(store, { exporting: format, error: null });
        api
          .exportRegistry(format, filters)
          .pipe(
            tap((blob) => downloadBlob(blob, exportFileName(format))),
            catchError((err: unknown) => {
              patchState(store, { error: message(err) });
              return of(null);
            }),
            finalize(() => patchState(store, { exporting: null })),
          )
          .subscribe();
      },

      loadSettings(): void {
        patchState(store, { settingsLoading: true, error: null });
        api
          .settings()
          .pipe(
            tap((settings) => patchState(store, { settings })),
            catchError((err: unknown) => {
              patchState(store, { error: message(err) });
              return of(null);
            }),
            finalize(() => patchState(store, { settingsLoading: false })),
          )
          .subscribe();
      },

      saveSettings(settings: RatingSettings, done?: () => void): void {
        patchState(store, {
          settingsSaving: true,
          settingsFieldErrors: {},
          settingsForbidden: false,
          error: null,
        });
        api
          .saveSettings(settings)
          .pipe(
            tap((saved) => {
              patchState(store, { settings: saved });
              done?.();
            }),
            catchError((err: unknown) => {
              patchState(store, {
                settingsFieldErrors: fieldErrors(err),
                settingsForbidden: isForbidden(err),
                error: message(err),
              });
              return of(null);
            }),
            finalize(() => patchState(store, { settingsSaving: false })),
          )
          .subscribe();
      },

      recalculateAll(): void {
        patchState(store, { recalculating: true, recalculated: null, error: null });
        api
          .recalculateAllRatings()
          .pipe(
            tap((rated) => patchState(store, { recalculated: rated })),
            catchError((err: unknown) => {
              patchState(store, { settingsForbidden: isForbidden(err), error: message(err) });
              return of(null);
            }),
            finalize(() => patchState(store, { recalculating: false })),
          )
          .subscribe();
      },
    };
  }),
);
