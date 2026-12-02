import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  CiAssetLinkPayload,
  CiClaim,
  CiCoveredAsset,
  CiDeferralPlan,
  CiGenerateDeferralPayload,
  CiPolicy,
  CiPostDeferralsResult,
  CiTaxPresets,
  CorporateInsuranceApiService,
} from '@core';
import { attempt, CiOutcome, failureOf } from './corporate-insurance.util';

export interface PolicyDetailState {
  policy: CiPolicy | null;
  assets: CiCoveredAsset[];
  plan: CiDeferralPlan | null;
  claims: CiClaim[];
  presets: CiTaxPresets | null;
  loading: boolean;
  busy: boolean;
  error: string | null;
}

const initialState: PolicyDetailState = {
  policy: null,
  assets: [],
  plan: null,
  claims: [],
  presets: null,
  loading: false,
  busy: false,
  error: null,
};

/** One policy with its covered assets, its competence plan and its claims. */
export const PolicyDetailStore = signalStore(
  withState(initialState),
  withMethods((store, api = inject(CorporateInsuranceApiService)) => {
    const policyId = (): string | null => store.policy()?.id ?? null;

    const loadAssets = async (id: string): Promise<void> => {
      const { value } = await attempt(() => firstValueFrom(api.listPolicyAssets(id)));
      if (value !== null) {
        patchState(store, { assets: value.data });
      }
    };

    const loadPlan = async (id: string): Promise<void> => {
      const { value } = await attempt(() => firstValueFrom(api.listDeferrals(id)));
      if (value !== null) {
        patchState(store, { plan: value.data });
      }
    };

    const act = async <T>(
      call: (id: string) => Promise<T>,
      reload: (id: string) => Promise<void>,
    ): Promise<{ outcome: CiOutcome; value: T | null }> => {
      const id = policyId();
      if (id === null) {
        return {
          outcome: { ok: false, errorKey: null, detail: null, errors: {}, context: {} },
          value: null,
        };
      }
      patchState(store, { busy: true, error: null });
      const result = await attempt(() => call(id));
      if (result.outcome.ok) {
        await reload(id);
      }
      patchState(store, { busy: false, error: result.outcome.ok ? null : result.outcome.errorKey });
      return result;
    };

    return {
      async load(id: string): Promise<void> {
        patchState(store, { loading: true, error: null });
        try {
          const response = await firstValueFrom(api.getPolicy(id));
          patchState(store, { policy: response.data });
          const [claims, dictionaries] = await Promise.all([
            attempt(() => firstValueFrom(api.listClaims({ policy_id: id, per_page: 100 }))),
            attempt(() => firstValueFrom(api.getDictionaries())),
            loadAssets(id),
            loadPlan(id),
          ]);
          patchState(store, {
            claims: claims.value?.data ?? [],
            presets: dictionaries.value?.data.catalogs.tax_presets ?? null,
            loading: false,
          });
        } catch (error) {
          patchState(store, { loading: false, error: (await failureOf(error)).errorKey });
        }
      },
      async reloadPolicy(): Promise<void> {
        const id = policyId();
        if (id !== null) {
          const { value } = await attempt(() => firstValueFrom(api.getPolicy(id)));
          if (value !== null) {
            patchState(store, { policy: value.data });
          }
        }
      },
      async attach(asset: CiAssetLinkPayload): Promise<CiOutcome> {
        const { outcome } = await act(
          (id) => firstValueFrom(api.attachAssets(id, { assets: [asset] })),
          loadAssets,
        );
        return outcome;
      },
      async detach(linkId: string): Promise<CiOutcome> {
        const { outcome } = await act(
          (id) => firstValueFrom(api.detachAsset(id, linkId)),
          loadAssets,
        );
        return outcome;
      },
      async refreshAssets(): Promise<void> {
        const id = policyId();
        if (id !== null) {
          await loadAssets(id);
        }
      },
      async generate(payload: CiGenerateDeferralPayload): Promise<CiOutcome> {
        const { outcome, value } = await act(
          (id) => firstValueFrom(api.generateDeferrals(id, payload)),
          loadPlan,
        );
        if (value !== null) {
          patchState(store, { plan: value.data });
        }
        return outcome;
      },
      async postPending(
        asOf: string | null,
      ): Promise<{ outcome: CiOutcome; result: CiPostDeferralsResult | null }> {
        const { outcome, value } = await act(
          (id) => firstValueFrom(api.postDeferrals({ policy_id: id, as_of: asOf })),
          loadPlan,
        );
        return { outcome, result: value?.data ?? null };
      },
      clearError(): void {
        patchState(store, { error: null });
      },
    };
  }),
);
