import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import { SupplierErrorFormatter } from '../core/supplier-api-error';
import { SupplierQualificationRepository } from '../data-access/repositories/supplier-qualification.repository';
import {
  actionableRows,
  DocumentUpload,
  Dossier,
  DossierDocument,
} from '../domain/qualification.model';
import { failed, Outcome, saveDownload, succeeded } from './store.utils';

export interface DossierState {
  dossier: Dossier | null;
  loading: boolean;
  /** Text of the failure to load the dossier. */
  error: string | null;
  /** Versions of the document of a requirement, by requirement id. */
  history: Record<string, DossierDocument[]>;
  historyLoading: string | null;
  uploading: boolean;
}

/** The compliance dossier of the signed-in supplier: checklist, history, upload (new or renewal) and file download. */
export const DossierStore = signalStore(
  withState<DossierState>({
    dossier: null,
    loading: false,
    error: null,
    history: {},
    historyLoading: null,
    uploading: false,
  }),
  withComputed(({ dossier }) => ({
    rows: computed(() => dossier()?.rows ?? []),
    isBlocked: computed(() => dossier()?.blockedWarning.isBlocked ?? false),
    actionable: computed(() => actionableRows(dossier()?.rows ?? [])),
  })),
  withMethods(
    (
      store,
      repository = inject(SupplierQualificationRepository),
      errors = inject(SupplierErrorFormatter),
    ) => ({
      async load(): Promise<void> {
        patchState(store, { loading: true, error: null });
        try {
          patchState(store, { dossier: await firstValueFrom(repository.dossier()), loading: false });
        } catch (error) {
          patchState(store, { loading: false, error: errors.message(error) });
        }
      },

      async loadHistory(requirementId: string): Promise<Outcome<DossierDocument[]>> {
        patchState(store, { historyLoading: requirementId });
        try {
          const versions = await firstValueFrom(repository.history(requirementId));
          patchState(store, {
            history: { ...store.history(), [requirementId]: versions },
            historyLoading: null,
          });
          return succeeded(versions);
        } catch (error) {
          patchState(store, { historyLoading: null });
          return failed(error, errors);
        }
      },

      /** Sends the file with its dates; on success the dossier and the history of the requirement are read again. */
      async upload(upload: DocumentUpload): Promise<Outcome<DossierDocument>> {
        patchState(store, { uploading: true });
        let document: DossierDocument;
        try {
          document = await firstValueFrom(repository.upload(upload));
        } catch (error) {
          patchState(store, { uploading: false });
          return failed(error, errors);
        }
        patchState(store, { uploading: false });

        // The file is stored: a failure to read the dossier again must not look like a failed upload.
        try {
          patchState(store, { dossier: await firstValueFrom(repository.dossier()) });
          if (store.history()[upload.requirementId]) {
            patchState(store, {
              history: {
                ...store.history(),
                [upload.requirementId]: await firstValueFrom(repository.history(upload.requirementId)),
              },
            });
          }
        } catch {
          // The next load shows the up to date dossier.
        }
        return succeeded(document);
      },

      async download(document: DossierDocument): Promise<Outcome> {
        try {
          saveDownload(await firstValueFrom(repository.file(document.id)), document.originalName ?? 'document');
          return succeeded(undefined);
        } catch (error) {
          return failed(error, errors, 'SUPPLIER_AREA.ERROR.DOWNLOAD_FAILED');
        }
      },
    }),
  ),
);
