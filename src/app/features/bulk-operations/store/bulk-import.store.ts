import { computed, inject } from '@angular/core';
import { I18nService } from '@core';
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
  failureFeedback,
  normalizerApplies,
  successFeedback,
} from '../bulk-operations.util';
import { BulkOperationActions } from '../data-access/bulk-operation-actions.service';
import { BulkOperationsApi } from '../data-access/bulk-operations-api.service';
import { isValidationDone, pollOperation } from '../data-access/operation-poller';
import {
  BulkDryRunTotals,
  BulkField,
  BulkFileFormat,
  BulkImportOptions,
  BulkImportUpload,
  BulkOperation,
  BulkPreview,
} from '../models/bulk-operations.models';
import { BulkCatalogStore } from './bulk-catalog.store';

/** 0 entity and file, 1 mapping and dedupe, 2 preview and pre-flight validation, 3 execution. */
export type BulkImportStep = 0 | 1 | 2 | 3;

export const BULK_MAX_UPLOAD_BYTES = 50 * 1024 * 1024;
export const BULK_UPLOAD_EXTENSIONS: readonly string[] = ['csv', 'xlsx', 'txt'];
export const BULK_PREVIEW_SAMPLE_SIZE = 20;

export interface BulkImportState {
  step: BulkImportStep;
  entityKey: string | null;
  templateFormat: BulkFileFormat;
  templateDelimiter: string;
  templateBom: boolean;
  uploading: boolean;
  upload: BulkImportUpload | null;
  mapping: Record<string, string | null>;
  delimiter: string | null;
  encoding: string | null;
  dedupeKey: string | null;
  strategy: string;
  updateMode: string;
  normalizations: string[];
  previewing: boolean;
  preview: BulkPreview | null;
  dryRunning: boolean;
  dryRun: BulkDryRunTotals | null;
  starting: boolean;
  operation: BulkOperation | null;
  rollingBack: boolean;
  feedback: BulkFeedback | null;
}

const INITIAL: BulkImportState = {
  step: 0,
  entityKey: null,
  templateFormat: 'xlsx',
  templateDelimiter: ';',
  templateBom: true,
  uploading: false,
  upload: null,
  mapping: {},
  delimiter: null,
  encoding: null,
  dedupeKey: null,
  strategy: 'skip',
  updateMode: 'merge_non_empty',
  normalizations: [],
  previewing: false,
  preview: null,
  dryRunning: false,
  dryRun: null,
  starting: false,
  operation: null,
  rollingBack: false,
  feedback: null,
};

/** State of the guided import wizard; provide it on the wizard page so it ends with the page (and stops its polling). */
export const BulkImportStore = signalStore(
  withState<BulkImportState>(INITIAL),
  withComputed((store, catalog = inject(BulkCatalogStore)) => {
    const entity = computed(() => catalog.entity(store.entityKey()));
    const mappedFieldNames = computed(() =>
      Object.values(store.mapping()).filter((name): name is string => name !== null && name !== ''),
    );
    const mappedFields = computed<BulkField[]>(() => {
      const fields = entity()?.fields ?? [];
      const names = new Set(mappedFieldNames());
      return fields.filter((field) => names.has(field.name));
    });
    const applicableNormalizers = computed(() =>
      catalog
        .normalizers()
        .filter((normalizer) => normalizerApplies(normalizer, mappedFields(), store.entityKey())),
    );
    const missingRequired = computed<BulkField[]>(() => {
      const names = new Set(mappedFieldNames());
      return (entity()?.fields ?? []).filter((field) => field.required && !names.has(field.name));
    });
    const duplicateMapped = computed<string[]>(() => {
      const seen = new Set<string>();
      const duplicated = new Set<string>();
      for (const name of mappedFieldNames()) {
        if (seen.has(name)) {
          duplicated.add(name);
        }
        seen.add(name);
      }
      return Array.from(duplicated);
    });
    return {
      entity,
      mappedFields,
      applicableNormalizers,
      missingRequired,
      duplicateMapped,
      canUpload: computed(() => store.entityKey() !== null && !store.uploading()),
      canPreview: computed(
        () =>
          store.upload() !== null &&
          missingRequired().length === 0 &&
          duplicateMapped().length === 0 &&
          mappedFieldNames().length > 0 &&
          !store.previewing() &&
          !store.dryRunning(),
      ),
      /** The import can start once a preview exists, unless every checked row of the sample is an error. */
      canStart: computed(() => {
        const preview = store.preview();
        if (preview === null || store.starting() || store.previewing() || store.dryRunning()) {
          return false;
        }
        const { checked, errors } = preview.summary;
        return !(checked > 0 && errors === checked);
      }),
      isRunning: computed(() => {
        const operation = store.operation();
        return store.step() === 3 && operation !== null && !operation.is_finished;
      }),
    };
  }),
  withMethods(
    (
      store,
      api = inject(BulkOperationsApi),
      actions = inject(BulkOperationActions),
      i18n = inject(I18nService),
      catalog = inject(BulkCatalogStore),
    ) => {
      let polling: Subscription | null = null;

      const stopPolling = (): void => {
        polling?.unsubscribe();
        polling = null;
      };

      /** The options of the preview and start endpoints, as set on step 2. */
      const options = (): BulkImportOptions => {
        const applicable = new Set(
          store.applicableNormalizers().map((normalizer) => normalizer.code),
        );
        const result: BulkImportOptions = {
          mapping: store.mapping(),
          dedupe_key: store.dedupeKey(),
          dedupe_strategy: store.strategy(),
          normalizations: store.normalizations().filter((code) => applicable.has(code)),
        };
        if (store.delimiter()) {
          result.delimiter = store.delimiter() as string;
        }
        if (store.encoding()) {
          result.encoding = store.encoding() as string;
        }
        if (store.strategy() === 'update_existing') {
          result.update_mode = store.updateMode();
        }
        return result;
      };

      /** Any change of the settings makes the preview and the dry-run totals stale. */
      const invalidatePreview = (): void => {
        stopPolling();
        patchState(store, { preview: null, dryRun: null, dryRunning: false });
      };

      return {
        stopPolling,
        options,
        clearFeedback: (): void => patchState(store, { feedback: null }),
        setFeedback: (feedback: BulkFeedback | null): void => patchState(store, { feedback }),
        setTemplateFormat: (templateFormat: BulkFileFormat): void =>
          patchState(store, { templateFormat }),
        setTemplateDelimiter: (templateDelimiter: string): void =>
          patchState(store, { templateDelimiter }),
        setTemplateBom: (templateBom: boolean): void => patchState(store, { templateBom }),
        selectEntity: (entityKey: string | null): void => {
          stopPolling();
          patchState(store, {
            ...INITIAL,
            entityKey,
            templateFormat: store.templateFormat(),
            templateDelimiter: store.templateDelimiter(),
            templateBom: store.templateBom(),
          });
        },
        downloadTemplate: async (): Promise<void> => {
          const entityKey = store.entityKey();
          if (entityKey === null) {
            return;
          }
          try {
            await actions.downloadTemplate(
              entityKey,
              store.templateFormat(),
              store.templateDelimiter(),
              store.templateBom(),
              i18n.currentLanguage(),
            );
          } catch (error) {
            patchState(store, { feedback: failureFeedback(error, 'BULKUI.error.download') });
          }
        },
        uploadFile: async (file: File): Promise<boolean> => {
          const entityKey = store.entityKey();
          if (entityKey === null) {
            return false;
          }
          stopPolling();
          patchState(store, { uploading: true, feedback: null });
          try {
            const upload = await firstValueFrom(api.uploadImport(entityKey, file));
            patchState(store, {
              uploading: false,
              upload,
              mapping: { ...upload.suggested_mapping },
              delimiter: upload.file.delimiter,
              encoding: upload.file.encoding,
              dedupeKey: null,
              strategy: 'skip',
              updateMode: 'merge_non_empty',
              normalizations: catalog.normalizers().map((normalizer) => normalizer.code),
              preview: null,
              dryRun: null,
              operation: upload,
              step: 1,
            });
            return true;
          } catch (error) {
            patchState(store, {
              uploading: false,
              feedback: failureFeedback(error, 'BULKUI.error.upload'),
            });
            return false;
          }
        },
        setMapping: (column: string, field: string | null): void => {
          patchState(store, { mapping: { ...store.mapping(), [column]: field } });
          invalidatePreview();
        },
        setDelimiter: (delimiter: string): void => {
          patchState(store, { delimiter });
          invalidatePreview();
        },
        setEncoding: (encoding: string): void => {
          patchState(store, { encoding });
          invalidatePreview();
        },
        setDedupeKey: (dedupeKey: string | null): void => {
          patchState(store, { dedupeKey });
          invalidatePreview();
        },
        setStrategy: (strategy: string): void => {
          patchState(store, { strategy });
          invalidatePreview();
        },
        setUpdateMode: (updateMode: string): void => {
          patchState(store, { updateMode });
          invalidatePreview();
        },
        toggleNormalizer: (code: string, enabled: boolean): void => {
          const current = store.normalizations().filter((existing) => existing !== code);
          patchState(store, { normalizations: enabled ? [...current, code] : current });
          invalidatePreview();
        },
        /** Pre-flight validation of a sample of rows (step 2). */
        runPreview: async (): Promise<boolean> => {
          const upload = store.upload();
          if (upload === null || !store.canPreview()) {
            return false;
          }
          stopPolling();
          patchState(store, { previewing: true, feedback: null, dryRun: null });
          try {
            const preview = await firstValueFrom(
              api.previewImport(upload.id, { ...options(), sample_size: BULK_PREVIEW_SAMPLE_SIZE }),
            );
            patchState(store, {
              previewing: false,
              preview,
              operation: preview.operation,
              step: 2,
            });
            return true;
          } catch (error) {
            patchState(store, {
              previewing: false,
              feedback: failureFeedback(error, 'BULKUI.error.preview'),
            });
            return false;
          }
        },
        /** Validation of the whole file: polls the operation until it leaves `validating`, then shows its totals. */
        runFullDryRun: async (): Promise<void> => {
          const upload = store.upload();
          if (upload === null || !store.canPreview()) {
            return;
          }
          stopPolling();
          patchState(store, { dryRunning: true, feedback: null, dryRun: null });
          try {
            const preview = await firstValueFrom(
              api.previewImport(upload.id, {
                ...options(),
                sample_size: BULK_PREVIEW_SAMPLE_SIZE,
                full_dry_run: true,
              }),
            );
            patchState(store, { preview, operation: preview.operation });
            const finish = (operation: BulkOperation): void => {
              patchState(store, {
                dryRunning: false,
                dryRun: operation.dry_run,
                operation,
                feedback:
                  operation.status === 'failed'
                    ? { type: 'error', key: 'BULKUI.error.dryRun', text: operation.failure_reason }
                    : successFeedback('BULKUI.preview.dryRunDone'),
              });
            };
            if (isValidationDone(preview.operation)) {
              finish(preview.operation);
              return;
            }
            polling = pollOperation(api, upload.id, isValidationDone).subscribe({
              next: (operation) => {
                patchState(store, { operation });
                if (isValidationDone(operation)) {
                  finish(operation);
                }
              },
              error: (error: unknown) =>
                patchState(store, {
                  dryRunning: false,
                  feedback: failureFeedback(error, 'BULKUI.error.dryRun'),
                }),
            });
          } catch (error) {
            patchState(store, {
              dryRunning: false,
              feedback: failureFeedback(error, 'BULKUI.error.dryRun'),
            });
          }
        },
        /** Starts the asynchronous import and follows it until the API has finished with it (step 3). */
        startImport: async (): Promise<void> => {
          const upload = store.upload();
          if (upload === null || !store.canStart()) {
            return;
          }
          stopPolling();
          patchState(store, { starting: true, feedback: null });
          try {
            const operation = await firstValueFrom(api.startImport(upload.id, options()));
            patchState(store, { starting: false, operation, step: 3 });
            if (operation.is_finished) {
              return;
            }
            polling = pollOperation(api, operation.id).subscribe({
              next: (current) => patchState(store, { operation: current }),
              error: (error: unknown) =>
                patchState(store, { feedback: failureFeedback(error, 'BULKUI.error.poll') }),
            });
          } catch (error) {
            patchState(store, {
              starting: false,
              feedback: failureFeedback(error, 'BULKUI.error.start'),
            });
          }
        },
        rollback: async (): Promise<void> => {
          const operation = store.operation();
          if (operation === null || !operation.can_rollback) {
            return;
          }
          patchState(store, { rollingBack: true, feedback: null });
          try {
            const rolledBack = await actions.rollback(operation);
            patchState(store, {
              rollingBack: false,
              operation: rolledBack,
              feedback: successFeedback('BULKUI.feedback.rolledBack'),
            });
          } catch (error) {
            patchState(store, {
              rollingBack: false,
              feedback: failureFeedback(error, 'BULKUI.error.rollback'),
            });
          }
        },
        goToStep: (step: BulkImportStep): void => {
          if (step < store.step() && step < 3) {
            stopPolling();
            patchState(store, { step, feedback: null });
          }
        },
        reset: (): void => {
          stopPolling();
          patchState(store, {
            ...INITIAL,
            templateFormat: store.templateFormat(),
            templateDelimiter: store.templateDelimiter(),
            templateBom: store.templateBom(),
          });
        },
      };
    },
  ),
  withHooks({
    onDestroy: (store) => store.stopPolling(),
  }),
);

/** The dictionary key of the reason an upload is refused before it is sent (type or size), or `null` when it is fine. */
export function uploadRefusalKey(file: { name: string; size: number }): string | null {
  const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
  if (!BULK_UPLOAD_EXTENSIONS.includes(extension)) {
    return 'BULKUI.error.fileType';
  }
  return file.size > BULK_MAX_UPLOAD_BYTES ? 'BULKUI.error.fileSize' : null;
}
