import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  CiAppraisePayload,
  CiAttachmentKind,
  CiClaim,
  CiClaimCostPayload,
  CiSettleIndemnityPayload,
  CiSettlementBreakdown,
  CorporateInsuranceApiService,
} from '@core';
import { attempt, CiOutcome, failureOf, saveBlob } from './corporate-insurance.util';

export interface ClaimDossierState {
  claim: CiClaim | null;
  breakdown: CiSettlementBreakdown | null;
  loading: boolean;
  busy: boolean;
  error: string | null;
}

const initialState: ClaimDossierState = {
  claim: null,
  breakdown: null,
  loading: false,
  busy: false,
  error: null,
};

/** One claim dossier: the financials, the deductible breakdown, the cost ledger, the documents and the lifecycle actions. */
export const ClaimDossierStore = signalStore(
  withState(initialState),
  withMethods((store, api = inject(CorporateInsuranceApiService)) => {
    const refresh = async (id: string): Promise<void> => {
      const response = await firstValueFrom(api.getClaim(id));
      patchState(store, { claim: response.data, breakdown: null });
      if (response.data.appraisal_recognized_amount !== null) {
        const { value } = await attempt(() => firstValueFrom(api.getSettlementBreakdown(id)));
        patchState(store, { breakdown: value?.data ?? null });
      }
    };

    /** Runs a write on the open dossier, then reloads it so the totals, the status and the ledger are the ones of the API. */
    const act = async (call: (id: string) => Promise<unknown>): Promise<CiOutcome> => {
      const id = store.claim()?.id;
      if (!id) {
        return { ok: false, errorKey: null, detail: null, errors: {}, context: {} };
      }
      patchState(store, { busy: true, error: null });
      const { outcome } = await attempt(async () => {
        await call(id);
        await refresh(id);
      });
      patchState(store, { busy: false, error: outcome.ok ? null : outcome.errorKey });
      return outcome;
    };

    return {
      async open(id: string): Promise<void> {
        patchState(store, { loading: true, error: null, claim: null, breakdown: null });
        try {
          await refresh(id);
          patchState(store, { loading: false });
        } catch (error) {
          patchState(store, { loading: false, error: (await failureOf(error)).errorKey });
        }
      },
      close(): void {
        patchState(store, { claim: null, breakdown: null, error: null });
      },
      reload(): Promise<CiOutcome> {
        return act(() => Promise.resolve());
      },
      appraise(payload: CiAppraisePayload): Promise<CiOutcome> {
        return act((id) => firstValueFrom(api.appraiseClaim(id, payload)));
      },
      approve(approvedOn: string | null): Promise<CiOutcome> {
        return act((id) => firstValueFrom(api.approveClaim(id, { approved_on: approvedOn })));
      },
      reject(reason: string): Promise<CiOutcome> {
        return act((id) => firstValueFrom(api.rejectClaim(id, { rejection_reason: reason })));
      },
      settle(payload: CiSettleIndemnityPayload): Promise<CiOutcome> {
        return act((id) => firstValueFrom(api.settleIndemnity(id, payload)));
      },
      addCost(payload: CiClaimCostPayload): Promise<CiOutcome> {
        return act((id) => firstValueFrom(api.addClaimCost(id, payload)));
      },
      removeCost(costId: string): Promise<CiOutcome> {
        return act((id) => firstValueFrom(api.removeClaimCost(id, costId)));
      },
      upload(file: File, kind: CiAttachmentKind): Promise<CiOutcome> {
        return act((id) => firstValueFrom(api.uploadClaimAttachment(id, file, kind)));
      },
      removeAttachment(attachmentId: string): Promise<CiOutcome> {
        return act((id) => firstValueFrom(api.removeClaimAttachment(id, attachmentId)));
      },
      async download(attachmentId: string, fileName: string): Promise<CiOutcome> {
        const id = store.claim()?.id;
        if (!id) {
          return { ok: false, errorKey: null, detail: null, errors: {}, context: {} };
        }
        patchState(store, { busy: true, error: null });
        const { outcome, value } = await attempt(() =>
          firstValueFrom(api.downloadClaimAttachment(id, attachmentId)),
        );
        if (value !== null) {
          saveBlob(value, fileName);
        }
        patchState(store, { busy: false, error: outcome.ok ? null : outcome.errorKey });
        return outcome;
      },
      clearError(): void {
        patchState(store, { error: null });
      },
    };
  }),
);
