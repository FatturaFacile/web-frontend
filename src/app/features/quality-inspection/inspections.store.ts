import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  QiCertificate,
  QiCertificatePayload,
  QiEvidencePayload,
  QiInspection,
  QiInspectionFilters,
  QiMeasurementInput,
  QiPageMeta,
  QiReleaseCheck,
  QiTriggerPayload,
  QualityInspectionApiService,
} from '@core';
import { failureOf, QI_OK, QiOutcome } from './quality-inspection.util';

export interface InspectionsState {
  inspections: QiInspection[];
  meta: QiPageMeta | null;
  filters: QiInspectionFilters;
  /** The inspection on the entry screen, with its plan parameters and measurements. */
  current: QiInspection | null;
  certificates: QiCertificate[];
  releaseCheck: QiReleaseCheck | null;
  loading: boolean;
  loadingCurrent: boolean;
  saving: boolean;
  error: string | null;
}

/** The inspection queue and the entry screen: measurements, evidence, completion, concession, cancel and certificates. */
export const InspectionsStore = signalStore(
  withState<InspectionsState>({
    inspections: [],
    meta: null,
    filters: { per_page: 25 },
    current: null,
    certificates: [],
    releaseCheck: null,
    loading: false,
    loadingCurrent: false,
    saving: false,
    error: null,
  }),
  withMethods((store, api = inject(QualityInspectionApiService)) => {
    const load = async (filters?: QiInspectionFilters): Promise<void> => {
      const active = filters ?? store.filters();
      patchState(store, { filters: active, loading: true, error: null });
      try {
        const response = await firstValueFrom(api.listInspections(active));
        patchState(store, {
          inspections: response.data,
          meta: response.meta ?? null,
          loading: false,
        });
      } catch (error) {
        patchState(store, { loading: false, error: failureOf(error).errorKey });
      }
    };

    const loadCertificates = async (inspectionId: string): Promise<void> => {
      try {
        patchState(store, {
          certificates: (await firstValueFrom(api.listCertificates(inspectionId))).data,
        });
      } catch {
        patchState(store, { certificates: [] });
      }
    };

    /** Runs a write that answers the updated inspection and keeps it as the current one. */
    const writeInspection = async (
      call: () => Promise<{ data: QiInspection }>,
    ): Promise<QiOutcome> => {
      patchState(store, { saving: true });
      try {
        const response = await call();
        patchState(store, { saving: false, current: response.data });

        return QI_OK;
      } catch (error) {
        patchState(store, { saving: false });

        return failureOf(error);
      }
    };

    return {
      load,
      loadCertificates,

      async open(id: string): Promise<void> {
        patchState(store, {
          loadingCurrent: true,
          error: null,
          current: null,
          certificates: [],
          releaseCheck: null,
        });
        try {
          const inspection = (await firstValueFrom(api.getInspection(id))).data;
          patchState(store, { current: inspection, loadingCurrent: false });
          await loadCertificates(id);
          if (inspection.source_type && inspection.source_id) {
            try {
              patchState(store, {
                releaseCheck: (
                  await firstValueFrom(
                    api.getReleaseCheck(inspection.source_type, inspection.source_id),
                  )
                ).data,
              });
            } catch {
              patchState(store, { releaseCheck: null });
            }
          }
        } catch (error) {
          patchState(store, { loadingCurrent: false, error: failureOf(error).errorKey });
        }
      },

      /** Opens the inspections of the plans that apply to a product at a stage; answers how many were opened. */
      async trigger(payload: QiTriggerPayload): Promise<QiOutcome & { created: QiInspection[] }> {
        patchState(store, { saving: true });
        try {
          const created = (await firstValueFrom(api.triggerInspections(payload))).data;
          patchState(store, { saving: false });
          await load();

          return { ...QI_OK, created };
        } catch (error) {
          patchState(store, { saving: false });

          return { ...failureOf(error), created: [] };
        }
      },

      saveMeasurements: (
        id: string,
        measurements: QiMeasurementInput[],
        complete: boolean,
      ): Promise<QiOutcome> =>
        writeInspection(() =>
          firstValueFrom(api.recordMeasurements(id, { measurements, complete })),
        ),

      uploadEvidence: (id: string, payload: QiEvidencePayload): Promise<QiOutcome> =>
        writeInspection(() => firstValueFrom(api.attachEvidence(id, payload))),

      concede: (id: string, notes: string): Promise<QiOutcome> =>
        writeInspection(() => firstValueFrom(api.concedeInspection(id, notes))),

      cancel: (id: string): Promise<QiOutcome> =>
        writeInspection(() => firstValueFrom(api.cancelInspection(id))),

      async generateCertificate(id: string, payload: QiCertificatePayload): Promise<QiOutcome> {
        patchState(store, { saving: true });
        try {
          await firstValueFrom(api.generateCertificate(id, payload));
          patchState(store, { saving: false });
          await loadCertificates(id);

          return QI_OK;
        } catch (error) {
          patchState(store, { saving: false });

          return failureOf(error);
        }
      },

      /** The PDF of a certificate; null when the download failed. */
      async downloadCertificate(id: string): Promise<Blob | null> {
        try {
          return await firstValueFrom(api.downloadCertificate(id));
        } catch (error) {
          patchState(store, { error: failureOf(error).errorKey });

          return null;
        }
      },
    };
  }),
);
