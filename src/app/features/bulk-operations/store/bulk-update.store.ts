import { computed, inject } from '@angular/core';
import {
  patchState,
  signalStore,
  withComputed,
  withHooks,
  withMethods,
  withState,
} from '@ngrx/signals';
import { firstValueFrom, Subscription } from 'rxjs';
import {
  BulkFeedback,
  BulkFilterRow,
  changeModesForField,
  coerceValue,
  failureFeedback,
  filterRowsToRecord,
  modeNeedsValue,
  parseIds,
  successFeedback,
} from '../bulk-operations.util';
import { BulkOperationActions } from '../data-access/bulk-operation-actions.service';
import { BulkOperationsApi } from '../data-access/bulk-operations-api.service';
import { pollOperation } from '../data-access/operation-poller';
import {
  BulkChange,
  BulkOperation,
  BulkUpdatePreview,
  BulkUpdateRequest,
} from '../models/bulk-operations.models';
import { BulkCatalogStore } from './bulk-catalog.store';

export type BulkSelectionMode = 'filters' | 'ids';

export interface BulkChangeRow {
  id: number;
  field: string | null;
  mode: string | null;
  value: string;
}

export interface BulkUpdateState {
  entityKey: string | null;
  selectionMode: BulkSelectionMode;
  filterRows: BulkFilterRow[];
  search: string;
  idsText: string;
  changeRows: BulkChangeRow[];
  previewing: boolean;
  preview: BulkUpdatePreview | null;
  executing: boolean;
  operation: BulkOperation | null;
  feedback: BulkFeedback | null;
}

const INITIAL: BulkUpdateState = {
  entityKey: null,
  selectionMode: 'filters',
  filterRows: [],
  search: '',
  idsText: '',
  changeRows: [],
  previewing: false,
  preview: null,
  executing: false,
  operation: null,
  feedback: null,
};

/** State of the bulk update panel: selection (filters or ids), list of changes, preview, execution and polling. */
export const BulkUpdateStore = signalStore(
  withState<BulkUpdateState>(INITIAL),
  withComputed((store, catalog = inject(BulkCatalogStore)) => {
    const entity = computed(() => catalog.entity(store.entityKey()));
    const updatableFields = computed(() =>
      (entity()?.fields ?? []).filter((field) => field.bulk_updatable),
    );
    const ids = computed(() => parseIds(store.idsText()));
    const changes = computed<BulkChange[]>(() => {
      const result: BulkChange[] = [];
      for (const row of store.changeRows()) {
        if (!row.field || !row.mode) {
          continue;
        }
        const field = updatableFields().find((candidate) => candidate.name === row.field);
        if (!modeNeedsValue(row.mode)) {
          result.push({ field: row.field, mode: row.mode, value: null });
        } else if (row.value.trim() !== '') {
          result.push({
            field: row.field,
            mode: row.mode,
            value: coerceValue(row.value.trim(), field),
          });
        }
      }
      return result;
    });
    /** A selection by filters needs at least one filter or a search text: an empty one would mean every record. */
    const hasSelection = computed(() =>
      store.selectionMode() === 'ids'
        ? ids().length > 0
        : Object.keys(filterRowsToRecord(store.filterRows(), entity()?.fields ?? [])).length > 0 ||
          store.search().trim() !== '',
    );
    return {
      entity,
      updatableFields,
      ids,
      changes,
      hasSelection,
      /** Every row of the changes list is complete: field, mode and a value when the mode needs one. */
      changesComplete: computed(
        () => store.changeRows().length > 0 && changes().length === store.changeRows().length,
      ),
      isRunning: computed(() => {
        const operation = store.operation();
        return operation !== null && !operation.is_finished;
      }),
    };
  }),
  withMethods(
    (
      store,
      api = inject(BulkOperationsApi),
      actions = inject(BulkOperationActions),
      catalog = inject(BulkCatalogStore),
    ) => {
      let polling: Subscription | null = null;
      let nextRowId = 1;

      const stopPolling = (): void => {
        polling?.unsubscribe();
        polling = null;
      };

      /** Body of the preview and execute endpoints. */
      const request = (): BulkUpdateRequest | null => {
        const entityKey = store.entityKey();
        if (entityKey === null) {
          return null;
        }
        const body: BulkUpdateRequest = { entity: entityKey, changes: store.changes() };
        if (store.selectionMode() === 'ids') {
          body.ids = store.ids();
        } else {
          const filters = filterRowsToRecord(store.filterRows(), store.entity()?.fields ?? []);
          if (Object.keys(filters).length > 0) {
            body.filters = filters;
          }
          if (store.search().trim() !== '') {
            body.search = store.search().trim();
          }
        }
        return body;
      };

      const stalePreview = { preview: null, feedback: null } as const;

      return {
        stopPolling,
        request,
        clearFeedback: (): void => patchState(store, { feedback: null }),
        selectEntity: (entityKey: string | null): void => {
          stopPolling();
          patchState(store, { ...INITIAL, entityKey, selectionMode: store.selectionMode() });
        },
        /** Prefills the selection with a list of ids (used by the action bar of the entity lists). */
        selectIds: (entityKey: string, ids: readonly string[]): void => {
          stopPolling();
          patchState(store, {
            ...INITIAL,
            entityKey: catalog.entity(entityKey) ? entityKey : null,
            selectionMode: 'ids',
            idsText: ids.join('\n'),
          });
        },
        setSelectionMode: (selectionMode: BulkSelectionMode): void =>
          patchState(store, { selectionMode, ...stalePreview }),
        setFilterRows: (filterRows: BulkFilterRow[]): void =>
          patchState(store, { filterRows, ...stalePreview }),
        setSearch: (search: string): void => patchState(store, { search, ...stalePreview }),
        setIdsText: (idsText: string): void => patchState(store, { idsText, ...stalePreview }),
        addChange: (): void =>
          patchState(store, {
            changeRows: [
              ...store.changeRows(),
              { id: nextRowId++, field: null, mode: null, value: '' },
            ],
            ...stalePreview,
          }),
        updateChange: (id: number, patch: Partial<Omit<BulkChangeRow, 'id'>>): void =>
          patchState(store, {
            changeRows: store.changeRows().map((row) => {
              if (row.id !== id) {
                return row;
              }
              const next = { ...row, ...patch };
              if (patch.field !== undefined) {
                // A new field may not support the mode that was picked.
                const field = store
                  .updatableFields()
                  .find((candidate) => candidate.name === next.field);
                const allowed = changeModesForField(field, catalog.changeModes());
                next.mode = allowed.includes(next.mode ?? '') ? next.mode : (allowed[0] ?? null);
                next.value =
                  patch.field === row.field || patch.value !== undefined ? next.value : '';
              }
              return next;
            }),
            ...stalePreview,
          }),
        removeChange: (id: number): void =>
          patchState(store, {
            changeRows: store.changeRows().filter((row) => row.id !== id),
            ...stalePreview,
          }),
        /** "Preview affected records": count and a before/after sample. */
        previewAffected: async (): Promise<void> => {
          const body = request();
          if (body === null || !store.changesComplete() || !store.hasSelection()) {
            return;
          }
          patchState(store, { previewing: true, feedback: null, preview: null });
          try {
            const preview = await firstValueFrom(api.previewBulkUpdate(body));
            patchState(store, { previewing: false, preview });
          } catch (error) {
            patchState(store, {
              previewing: false,
              feedback: failureFeedback(error, 'BULKUI.error.preview'),
            });
          }
        },
        /** Applies the changes (only after a preview with at least one affected record) and follows the operation. */
        execute: async (): Promise<void> => {
          const body = request();
          const preview = store.preview();
          if (
            body === null ||
            preview === null ||
            preview.affected_count === 0 ||
            store.executing()
          ) {
            return;
          }
          stopPolling();
          patchState(store, { executing: true, feedback: null });
          try {
            const operation = await firstValueFrom(api.startBulkUpdate(body));
            patchState(store, { executing: false, operation });
            if (!operation.is_finished) {
              polling = pollOperation(api, operation.id).subscribe({
                next: (current) => patchState(store, { operation: current }),
                error: (error: unknown) =>
                  patchState(store, { feedback: failureFeedback(error, 'BULKUI.error.poll') }),
              });
            }
          } catch (error) {
            patchState(store, {
              executing: false,
              feedback: failureFeedback(error, 'BULKUI.error.update'),
            });
          }
        },
        rollback: async (): Promise<void> => {
          const operation = store.operation();
          if (operation === null || !operation.can_rollback) {
            return;
          }
          try {
            const rolledBack = await actions.rollback(operation);
            patchState(store, {
              operation: rolledBack,
              feedback: successFeedback('BULKUI.feedback.rolledBack'),
            });
          } catch (error) {
            patchState(store, { feedback: failureFeedback(error, 'BULKUI.error.rollback') });
          }
        },
        reset: (): void => {
          stopPolling();
          patchState(store, {
            ...INITIAL,
            entityKey: store.entityKey(),
            selectionMode: store.selectionMode(),
          });
        },
      };
    },
  ),
  withHooks({
    onDestroy: (store) => store.stopPolling(),
  }),
);
