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
  failureFeedback,
  filterRowsToRecord,
} from '../bulk-operations.util';
import { BulkOperationActions } from '../data-access/bulk-operation-actions.service';
import { BulkOperationsApi } from '../data-access/bulk-operations-api.service';
import { pollOperation } from '../data-access/operation-poller';
import { BulkExportRequest, BulkFileFormat, BulkOperation } from '../models/bulk-operations.models';
import { BulkCatalogStore } from './bulk-catalog.store';

export interface BulkExportState {
  entityKey: string | null;
  format: BulkFileFormat;
  delimiter: string;
  bom: boolean;
  columns: string[];
  filterRows: BulkFilterRow[];
  search: string;
  submitting: boolean;
  operation: BulkOperation | null;
  feedback: BulkFeedback | null;
}

const INITIAL: BulkExportState = {
  entityKey: null,
  format: 'csv',
  delimiter: ';',
  bom: true,
  columns: [],
  filterRows: [],
  search: '',
  submitting: false,
  operation: null,
  feedback: null,
};

/** State of the export drawer: what to export, then the operation that produces the file. */
export const BulkExportStore = signalStore(
  withState<BulkExportState>(INITIAL),
  withComputed((store, catalog = inject(BulkCatalogStore)) => {
    const entity = computed(() => catalog.entity(store.entityKey()));
    return {
      entity,
      filterableFields: computed(() =>
        (entity()?.fields ?? []).filter((field) => field.filterable),
      ),
      canSubmit: computed(
        () =>
          store.entityKey() !== null &&
          store.columns().length > 0 &&
          !store.submitting() &&
          !isActive(store.operation()),
      ),
      isRunning: computed(() => isActive(store.operation())),
      canDownload: computed(() => {
        const operation = store.operation();
        return operation !== null && operation.status === 'completed' && operation.has_output_file;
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

      const buildRequest = (): BulkExportRequest | null => {
        const entityKey = store.entityKey();
        if (entityKey === null) {
          return null;
        }
        const request: BulkExportRequest = {
          entity: entityKey,
          format: store.format(),
          columns: store.columns(),
        };
        if (store.format() === 'csv') {
          request.delimiter = store.delimiter();
          request.bom = store.bom();
        }
        const filters = filterRowsToRecord(store.filterRows(), store.entity()?.fields ?? []);
        if (Object.keys(filters).length > 0) {
          request.filters = filters;
        }
        if (store.search().trim() !== '') {
          request.search = store.search().trim();
        }
        return request;
      };

      return {
        stopPolling,
        selectEntity: (entityKey: string | null): void => {
          stopPolling();
          const columns = catalog.entity(entityKey)?.fields.map((field) => field.name) ?? [];
          patchState(store, {
            entityKey,
            columns,
            filterRows: [],
            search: '',
            operation: null,
            feedback: null,
          });
        },
        setFormat: (format: BulkFileFormat): void => patchState(store, { format }),
        setDelimiter: (delimiter: string): void => patchState(store, { delimiter }),
        setBom: (bom: boolean): void => patchState(store, { bom }),
        setSearch: (search: string): void => patchState(store, { search }),
        setColumns: (columns: string[]): void => patchState(store, { columns }),
        toggleColumn: (name: string, checked: boolean): void => {
          const all = store.entity()?.fields.map((field) => field.name) ?? [];
          const selected = new Set(store.columns());
          if (checked) {
            selected.add(name);
          } else {
            selected.delete(name);
          }
          // Keep the order of the entity, which is the order of the exported columns.
          patchState(store, { columns: all.filter((column) => selected.has(column)) });
        },
        setFilterRows: (filterRows: BulkFilterRow[]): void => patchState(store, { filterRows }),
        addFilterRow: (): void =>
          patchState(store, {
            filterRows: [...store.filterRows(), { id: nextRowId++, field: null, value: '' }],
          }),
        request: buildRequest,
        /** Creates the export operation and follows it until the file is ready. */
        submit: async (): Promise<void> => {
          const request = buildRequest();
          if (request === null || !store.canSubmit()) {
            return;
          }
          stopPolling();
          patchState(store, { submitting: true, feedback: null, operation: null });
          try {
            const operation = await firstValueFrom(api.startExport(request));
            patchState(store, { submitting: false, operation });
            if (!operation.is_finished) {
              polling = pollOperation(api, operation.id).subscribe({
                next: (current) => patchState(store, { operation: current }),
                error: (error: unknown) =>
                  patchState(store, { feedback: failureFeedback(error, 'BULKUI.error.poll') }),
              });
            }
          } catch (error) {
            patchState(store, {
              submitting: false,
              feedback: failureFeedback(error, 'BULKUI.error.export'),
            });
          }
        },
        download: async (): Promise<void> => {
          const operation = store.operation();
          if (operation === null) {
            return;
          }
          try {
            await actions.downloadOutput(operation);
          } catch (error) {
            patchState(store, { feedback: failureFeedback(error, 'BULKUI.error.download') });
          }
        },
        reset: (): void => {
          stopPolling();
          patchState(store, INITIAL);
        },
      };
    },
  ),
  withHooks({
    onDestroy: (store) => store.stopPolling(),
  }),
);

function isActive(operation: BulkOperation | null): boolean {
  return (
    operation !== null &&
    !operation.is_finished &&
    operation.status !== 'failed' &&
    operation.status !== 'completed'
  );
}
