import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  BeCensus,
  BeCountry,
  BeekeepingApiService,
  BeMovement,
  BeMovementPayload,
  BeMovementStatus,
} from '@core';
import { attempt, BeResult } from './beekeeping.attempt';
import { failureOf } from './beekeeping.util';

export interface ComplianceState {
  census: BeCensus[];
  movements: BeMovement[];
  loading: boolean;
  saving: boolean;
  error: string | null;
}

const initialState: ComplianceState = {
  census: [],
  movements: [],
  loading: false,
  saving: false,
  error: null,
};

/** BDA / cantonal compliance: annual overwintering census declarations and nomadism / sale movements. */
export const ComplianceStore = signalStore(
  withState(initialState),
  withMethods((store, api = inject(BeekeepingApiService)) => {
    const load = async (): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        const [census, movements] = await Promise.all([
          firstValueFrom(api.listCensus()),
          firstValueFrom(api.listMovements()),
        ]);
        patchState(store, { census: census.data, movements: movements.data, loading: false });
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

    return {
      load,
      async generateCensus(year: number, country: BeCountry): Promise<BeResult<BeCensus>> {
        const result = await run(
          async () => (await firstValueFrom(api.generateCensus(year, country))).data,
        );
        if (result.ok) {
          await load();
        }
        return result;
      },
      async submitCensus(id: string, reference: string | null): Promise<BeResult<BeCensus>> {
        const result = await run(
          async () => (await firstValueFrom(api.submitCensus(id, reference))).data,
        );
        if (result.ok) {
          await load();
        }
        return result;
      },
      exportCensus: (id: string, format: 'csv' | 'xml'): Promise<BeResult<Blob>> =>
        run(() => firstValueFrom(api.exportCensus(id, format))),
      downloadCensusPdf: (id: string, locale: string): Promise<BeResult<Blob>> =>
        run(() => firstValueFrom(api.downloadDocument(`census/${id}`, { locale }))),
      async createMovement(payload: BeMovementPayload): Promise<BeResult<BeMovement>> {
        const result = await run(
          async () => (await firstValueFrom(api.createMovement(payload))).data,
        );
        if (result.ok) {
          await load();
        }
        return result;
      },
      async changeStatus(id: string, status: BeMovementStatus): Promise<BeResult<BeMovement>> {
        const result = await run(
          async () => (await firstValueFrom(api.changeMovementStatus(id, status))).data,
        );
        if (result.ok) {
          await load();
        }
        return result;
      },
      downloadMovementDocument: (id: string, locale: string): Promise<BeResult<Blob>> =>
        run(() => firstValueFrom(api.downloadDocument(`movements/${id}`, { locale }))),
    };
  }),
);
