import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  BeAnalysisPayload,
  BeBatch,
  BeBatchPayload,
  BeekeepingApiService,
  BeIntake,
  BeIntakePayload,
  BeJarringPayload,
  BeJarringRun,
  BeTrace,
} from '@core';
import { attempt, BeResult } from './beekeeping.attempt';
import { failureOf } from './beekeeping.util';

export interface HoneyState {
  intakes: BeIntake[];
  batches: BeBatch[];
  trace: BeTrace | null;
  loading: boolean;
  saving: boolean;
  error: string | null;
}

const initialState: HoneyState = {
  intakes: [],
  batches: [],
  trace: null,
  loading: false,
  saving: false,
  error: null,
};

/** The honey room: super intakes, extraction batches (HACCP lots), analysis, jarring and the traceability viewer. */
export const HoneyStore = signalStore(
  withState(initialState),
  withComputed(({ intakes }) => ({
    pendingIntakes: computed(() =>
      intakes().filter((intake) => intake.extraction_batch_id === null),
    ),
  })),
  withMethods((store, api = inject(BeekeepingApiService)) => {
    const load = async (): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        const [intakes, batches] = await Promise.all([
          firstValueFrom(api.listIntakes()),
          firstValueFrom(api.listBatches()),
        ]);
        patchState(store, { intakes: intakes.data, batches: batches.data, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: (await failureOf(error)).errorKey });
      }
    };

    const run = async <T>(call: () => Promise<T>): Promise<BeResult<T>> => {
      patchState(store, { saving: true });
      const result = await attempt(call);
      patchState(store, { saving: false });
      return result;
    };

    const reloadAfter = async <T>(result: BeResult<T>): Promise<BeResult<T>> => {
      if (result.ok) {
        await load();
      }
      return result;
    };

    return {
      load,
      async addIntake(payload: BeIntakePayload): Promise<BeResult<BeIntake>> {
        return reloadAfter(
          await run(async () => (await firstValueFrom(api.createIntake(payload))).data),
        );
      },
      async createBatch(payload: BeBatchPayload): Promise<BeResult<BeBatch>> {
        return reloadAfter(
          await run(async () => (await firstValueFrom(api.createBatch(payload))).data),
        );
      },
      async saveAnalysis(id: string, payload: BeAnalysisPayload): Promise<BeResult<BeBatch>> {
        return reloadAfter(
          await run(async () => (await firstValueFrom(api.saveAnalysis(id, payload))).data),
        );
      },
      async jar(id: string, payload: BeJarringPayload): Promise<BeResult<BeJarringRun>> {
        return reloadAfter(
          await run(async () => (await firstValueFrom(api.createJarringRun(id, payload))).data),
        );
      },
      async traceBackward(lotCode: string): Promise<BeResult<BeTrace>> {
        const result = await run(
          async () => (await firstValueFrom(api.traceBackward(lotCode.trim()))).data,
        );
        patchState(store, { trace: result.value });
        return result;
      },
      async traceForward(
        type: 'apiary' | 'batch' | 'intake',
        id: string,
      ): Promise<BeResult<BeTrace>> {
        const result = await run(
          async () => (await firstValueFrom(api.traceForward(type, id))).data,
        );
        patchState(store, { trace: result.value });
        return result;
      },
      clearTrace(): void {
        patchState(store, { trace: null });
      },
      downloadLabel: (runId: string, locale: string): Promise<BeResult<Blob>> =>
        run(() => firstValueFrom(api.downloadDocument(`jarring-runs/${runId}/label`, { locale }))),
      downloadHaccp: (batchId: string, locale: string): Promise<BeResult<Blob>> =>
        run(() => firstValueFrom(api.downloadDocument(`batches/${batchId}/haccp`, { locale }))),
    };
  }),
);
