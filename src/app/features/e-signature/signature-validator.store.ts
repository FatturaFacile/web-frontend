import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import { ElectronicSignatureApiService, EsigTrustListStatus, EsigValidationReport } from '@core';
import { ESIG_OK, EsigOutcome, failureOf, validatorFileProblem } from './e-signature.util';

export interface SignatureValidatorState {
  file: File | null;
  report: EsigValidationReport | null;
  validating: boolean;
  /** Translation key of the last refusal of the validation. */
  error: string | null;
  trustLists: EsigTrustListStatus[];
  trustLoading: boolean;
  syncing: boolean;
  /** Translation key of the last refusal of the trust list calls. */
  trustError: string | null;
}

const initialState: SignatureValidatorState = {
  file: null,
  report: null,
  validating: false,
  error: null,
  trustLists: [],
  trustLoading: false,
  syncing: false,
  trustError: null,
};

/** Signature validator: checks the signatures of any signed file against the EU LOTL and the Swiss TSL trust lists. */
export const SignatureValidatorStore = signalStore(
  withState(initialState),
  withMethods((store, api = inject(ElectronicSignatureApiService)) => ({
    async init(): Promise<void> {
      patchState(store, { trustLoading: true, trustError: null });
      try {
        patchState(store, {
          trustLists: (await firstValueFrom(api.getTrustLists())).data,
          trustLoading: false,
        });
      } catch (error) {
        patchState(store, { trustLoading: false, trustError: (await failureOf(error)).errorKey });
      }
    },

    /** Validates a file; a file the API would refuse (format, size) is refused here without a call. */
    async validate(file: File): Promise<EsigOutcome> {
      const problem = validatorFileProblem(file);
      if (problem !== null) {
        patchState(store, { file, report: null, error: problem });
        return { ok: false, errorKey: problem, detail: null, errors: {} };
      }
      patchState(store, { file, report: null, error: null, validating: true });
      try {
        const report = (await firstValueFrom(api.validateFile(file))).data;
        patchState(store, { report, validating: false });
        return ESIG_OK;
      } catch (error) {
        const outcome = await failureOf(error);
        patchState(store, { validating: false, error: outcome.errorKey });
        return outcome;
      }
    },

    reset(): void {
      patchState(store, { file: null, report: null, error: null, validating: false });
    },

    /** Refreshes the trust lists on the server (administrators). */
    async syncTrustLists(): Promise<EsigOutcome> {
      patchState(store, { syncing: true, trustError: null });
      try {
        patchState(store, {
          trustLists: (await firstValueFrom(api.syncTrustLists())).data,
          syncing: false,
        });
        return ESIG_OK;
      } catch (error) {
        const outcome = await failureOf(error);
        patchState(store, { syncing: false, trustError: outcome.errorKey });
        return outcome;
      }
    },
  })),
);
