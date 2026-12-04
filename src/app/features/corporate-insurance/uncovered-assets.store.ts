import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import { CiGapRow, CorporateInsuranceApiService } from '@core';
import {
  attempt,
  CiOutcome,
  commonSuggestedPolicyIds,
  failureOf,
  gapAssignmentPayload,
  gapKey,
} from './corporate-insurance.util';

export interface UncoveredAssetsState {
  rows: CiGapRow[];
  selected: string[];
  includeSites: boolean;
  loading: boolean;
  busy: boolean;
  error: string | null;
}

const initialState: UncoveredAssetsState = {
  rows: [],
  selected: [],
  includeSites: false,
  loading: false,
  busy: false,
  error: null,
};

/** The assets and vehicles without a cover in force, with the selection to assign to a policy. */
export const UncoveredAssetsStore = signalStore(
  withState(initialState),
  withComputed((store) => ({
    selectedSet: computed(() => new Set(store.selected())),
    allSelected: computed(
      () => store.rows().length > 0 && store.selected().length === store.rows().length,
    ),
    suggestedPolicyIds: computed(() =>
      commonSuggestedPolicyIds(store.rows(), new Set(store.selected())),
    ),
  })),
  withMethods((store, api = inject(CorporateInsuranceApiService)) => {
    const load = async (): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        const response = await firstValueFrom(api.getUncoveredAssets(store.includeSites()));
        const known = new Set(response.data.map((row) => gapKey(row)));
        patchState(store, {
          rows: response.data,
          selected: store.selected().filter((key) => known.has(key)),
          loading: false,
        });
      } catch (error) {
        patchState(store, { loading: false, error: (await failureOf(error)).errorKey });
      }
    };

    return {
      load,
      async setIncludeSites(includeSites: boolean): Promise<void> {
        patchState(store, { includeSites });
        await load();
      },
      toggle(row: CiGapRow, checked: boolean): void {
        const key = gapKey(row);
        const rest = store.selected().filter((item) => item !== key);
        patchState(store, { selected: checked ? [...rest, key] : rest });
      },
      toggleAll(checked: boolean): void {
        patchState(store, { selected: checked ? store.rows().map((row) => gapKey(row)) : [] });
      },
      /** Assigns the selected rows to the policy; the declared value is the suggested one. */
      async assign(policyId: string, coverageStart: string | null = null): Promise<CiOutcome> {
        const payload = gapAssignmentPayload(
          store.rows(),
          new Set(store.selected()),
          coverageStart,
        );
        if (payload.assets.length === 0) {
          return { ok: false, errorKey: null, detail: null, errors: {}, context: {} };
        }
        patchState(store, { busy: true, error: null });
        const { outcome } = await attempt(() =>
          firstValueFrom(api.attachAssets(policyId, payload)),
        );
        patchState(store, { busy: false, error: outcome.ok ? null : outcome.errorKey });
        if (outcome.ok) {
          patchState(store, { selected: [] });
          await load();
        }
        return outcome;
      },
    };
  }),
);
