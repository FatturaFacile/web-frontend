import { computed, inject } from '@angular/core';
import {
  patchState,
  signalStore,
  withComputed,
  withHooks,
  withMethods,
  withState,
} from '@ngrx/signals';
import { firstValueFrom, Subscription, timer } from 'rxjs';
import { BulkFeedback, failureFeedback, successFeedback } from '../bulk-operations.util';
import { BulkOperationActions } from '../data-access/bulk-operation-actions.service';
import { BulkOperationsApi } from '../data-access/bulk-operations-api.service';
import {
  BULK_ACTIVE_STATUSES,
  BULK_EMPTY_META,
  BulkFileFormat,
  BulkOperation,
  BulkOperationFilters,
  BulkPageMeta,
} from '../models/bulk-operations.models';
import { BULK_POLL_INTERVAL_MS } from '../data-access/operation-poller';

export interface BulkHistoryState {
  items: BulkOperation[];
  meta: BulkPageMeta;
  filters: BulkOperationFilters;
  loading: boolean;
  busyId: string | null;
  feedback: BulkFeedback | null;
}

const EMPTY_FILTERS: BulkOperationFilters = { type: null, status: null, entity_type: null };

/** Operation history: paged and filtered list that refreshes itself while an operation is still running. */
export const BulkHistoryStore = signalStore(
  withState<BulkHistoryState>({
    items: [],
    meta: BULK_EMPTY_META,
    filters: EMPTY_FILTERS,
    loading: false,
    busyId: null,
    feedback: null,
  }),
  withComputed((store) => ({
    hasActive: computed(() =>
      store.items().some((operation) => BULK_ACTIVE_STATUSES.includes(operation.status)),
    ),
  })),
  withMethods((store, api = inject(BulkOperationsApi), actions = inject(BulkOperationActions)) => {
    let refresher: Subscription | null = null;

    const load = async (silent = false): Promise<void> => {
      if (!silent) {
        patchState(store, { loading: true });
      }
      try {
        const page = await firstValueFrom(
          api.listOperations(store.filters(), store.meta().current_page, store.meta().per_page),
        );
        patchState(store, { items: page.data, meta: page.meta, loading: false });
      } catch (error) {
        patchState(store, {
          loading: false,
          feedback: failureFeedback(error, 'BULKUI.error.list'),
        });
      }
    };

    const stopAutoRefresh = (): void => {
      refresher?.unsubscribe();
      refresher = null;
    };

    return {
      load,
      stopAutoRefresh,
      clearFeedback: (): void => patchState(store, { feedback: null }),
      /** Reloads the table every poll interval, but only while an operation is pending, validating or processing. */
      startAutoRefresh: (): void => {
        stopAutoRefresh();
        refresher = timer(BULK_POLL_INTERVAL_MS, BULK_POLL_INTERVAL_MS).subscribe(() => {
          if (store.hasActive() && !store.loading()) {
            void load(true);
          }
        });
      },
      setFilter: async (name: keyof BulkOperationFilters, value: string | null): Promise<void> => {
        patchState(store, {
          filters: { ...store.filters(), [name]: value },
          meta: { ...store.meta(), current_page: 1 },
        });
        await load();
      },
      resetFilters: async (): Promise<void> => {
        patchState(store, { filters: EMPTY_FILTERS, meta: { ...store.meta(), current_page: 1 } });
        await load();
      },
      setPage: async (page: number): Promise<void> => {
        patchState(store, { meta: { ...store.meta(), current_page: page } });
        await load();
      },
      setPageSize: async (perPage: number): Promise<void> => {
        patchState(store, { meta: { ...store.meta(), per_page: perPage, current_page: 1 } });
        await load();
      },
      downloadErrorReport: async (
        operation: BulkOperation,
        format: BulkFileFormat,
      ): Promise<void> => {
        try {
          await actions.downloadErrorReport(operation, format);
        } catch (error) {
          patchState(store, { feedback: failureFeedback(error, 'BULKUI.error.download') });
        }
      },
      downloadOutput: async (operation: BulkOperation): Promise<void> => {
        try {
          await actions.downloadOutput(operation);
        } catch (error) {
          patchState(store, { feedback: failureFeedback(error, 'BULKUI.error.download') });
        }
      },
      rollback: async (operation: BulkOperation): Promise<void> => {
        if (!operation.can_rollback) {
          return;
        }
        patchState(store, { busyId: operation.id, feedback: null });
        try {
          const updated = await actions.rollback(operation);
          patchState(store, {
            busyId: null,
            items: store.items().map((item) => (item.id === updated.id ? updated : item)),
            feedback: successFeedback('BULKUI.feedback.rolledBack'),
          });
        } catch (error) {
          patchState(store, {
            busyId: null,
            feedback: failureFeedback(error, 'BULKUI.error.rollback'),
          });
        }
      },
      /** Replaces one row with a fresher copy of the operation (used by the detail drawer). */
      replace: (updated: BulkOperation): void =>
        patchState(store, {
          items: store.items().map((item) => (item.id === updated.id ? updated : item)),
        }),
    };
  }),
  withHooks({
    onDestroy: (store) => store.stopAutoRefresh(),
  }),
);
