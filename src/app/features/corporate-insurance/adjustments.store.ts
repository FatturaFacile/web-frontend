import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  CiAdjustment,
  CiAdjustmentFilters,
  CiAdjustmentPayload,
  CiAdjustmentPreview,
  CiPageMeta,
  CiPolicy,
  CorporateInsuranceApiService,
} from '@core';
import {
  adjustmentBases,
  adjustmentActions,
  applyOverrides,
  attempt,
  CI_OK,
  CiOutcome,
  cleanOverrides,
  computeAdjustment,
  failureOf,
  toNumber,
} from './corporate-insurance.util';

export interface AdjustmentsState {
  /** The adjustable policies the wizard offers. */
  policies: CiPolicy[];
  rows: CiAdjustment[];
  meta: CiPageMeta | null;
  filters: CiAdjustmentFilters;
  step: number;
  policyId: string | null;
  fiscalYear: number | null;
  provisionalPaid: number | null;
  preview: CiAdjustmentPreview | null;
  overrides: Record<string, number | null>;
  notes: string;
  /** The saved adjustment of the wizard (a draft or a later status). */
  current: CiAdjustment | null;
  loading: boolean;
  extracting: boolean;
  busy: boolean;
  error: string | null;
}

const initialState: AdjustmentsState = {
  policies: [],
  rows: [],
  meta: null,
  filters: { page: 1, per_page: 10 },
  step: 0,
  policyId: null,
  fiscalYear: new Date().getFullYear() - 1,
  provisionalPaid: null,
  preview: null,
  overrides: {},
  notes: '',
  current: null,
  loading: false,
  extracting: false,
  busy: false,
  error: null,
};

/** The year-end premium adjustment: the history, and the wizard state from the policy to the posted accrual. */
export const AdjustmentsStore = signalStore(
  withState(initialState),
  withComputed((store) => {
    const policy = computed(
      () => store.policies().find((item) => item.id === store.policyId()) ?? null,
    );
    const bases = computed(() => {
      const current = policy();
      return adjustmentBases(
        current?.adjustment_basis ?? null,
        store.preview()?.extraction ?? null,
      );
    });
    /** The calculation of the preview with the overrides typed so far (the API recomputes it on save). */
    const calculation = computed(() => {
      const current = policy();
      if (current === null || store.preview() === null) {
        return null;
      }
      return computeAdjustment({
        components: applyOverrides(bases(), store.overrides()),
        defaultRate: current.adjustment_rate_per_mille ?? 0,
        rateOverrides: current.adjustment_rate_overrides,
        minimumPremium: current.minimum_guaranteed_premium ?? 0,
        provisionalPaid: store.provisionalPaid() ?? current.provisional_premium,
        taxRate: current.tax_rate,
      });
    });
    return {
      policy,
      bases,
      calculation,
      actions: computed(() =>
        adjustmentActions(
          store.current()?.status ?? null,
          (store.current()?.accrual_journal_entry_id ?? null) !== null,
          toNumber(store.current()?.adjustment_delta ?? calculation()?.delta ?? 0) ?? 0,
        ),
      ),
    };
  }),
  withMethods((store, api = inject(CorporateInsuranceApiService)) => {
    let sequence = 0;

    const loadHistory = async (): Promise<void> => {
      const ticket = ++sequence;
      patchState(store, { loading: true, error: null });
      try {
        const response = await firstValueFrom(api.listAdjustments(store.filters()));
        if (ticket === sequence) {
          patchState(store, { rows: response.data, meta: response.meta, loading: false });
        }
      } catch (error) {
        if (ticket === sequence) {
          patchState(store, { loading: false, error: (await failureOf(error)).errorKey });
        }
      }
    };

    const payloadOf = (): CiAdjustmentPayload => ({
      manual_overrides: cleanOverrides(store.overrides()),
      override_notes: store.notes().trim() === '' ? null : store.notes().trim(),
      provisional_premium_paid: store.provisionalPaid(),
    });

    const runStep = async (call: () => Promise<CiAdjustment>): Promise<CiOutcome> => {
      patchState(store, { busy: true, error: null });
      const { outcome, value } = await attempt(call);
      patchState(store, { busy: false, error: outcome.ok ? null : outcome.errorKey });
      if (value !== null) {
        patchState(store, { current: value });
        await loadHistory();
      }
      return outcome;
    };

    return {
      loadHistory,
      async init(): Promise<void> {
        const policies = attempt(() =>
          firstValueFrom(api.listPolicies({ status: 'ACTIVE', per_page: 100 })),
        );
        await loadHistory();
        const { value } = await policies;
        patchState(store, { policies: (value?.data ?? []).filter((item) => item.is_adjustable) });
      },
      async setFilters(change: Partial<CiAdjustmentFilters>): Promise<void> {
        patchState(store, { filters: { ...store.filters(), page: 1, ...change } });
        await loadHistory();
      },
      async setPage(page: number): Promise<void> {
        patchState(store, { filters: { ...store.filters(), page } });
        await loadHistory();
      },
      selectPolicy(policyId: string | null): void {
        const policy = store.policies().find((item) => item.id === policyId) ?? null;
        patchState(store, {
          policyId,
          provisionalPaid: policy?.provisional_premium ?? null,
          preview: null,
          overrides: {},
          notes: '',
          current: null,
        });
      },
      setFiscalYear(fiscalYear: number | null): void {
        patchState(store, { fiscalYear, preview: null, current: null });
      },
      setProvisionalPaid(value: number | null): void {
        patchState(store, { provisionalPaid: value });
      },
      setOverride(key: string, value: number | null): void {
        patchState(store, { overrides: { ...store.overrides(), [key]: value } });
      },
      setNotes(notes: string): void {
        patchState(store, { notes });
      },
      goTo(target: number): void {
        patchState(store, { step: Math.max(0, Math.min(2, target)) });
      },
      reset(): void {
        patchState(store, {
          step: 0,
          policyId: null,
          provisionalPaid: null,
          preview: null,
          overrides: {},
          notes: '',
          current: null,
          error: null,
        });
      },
      /** Step 2: extracts the certified data of the year; nothing is stored. */
      async extract(): Promise<CiOutcome> {
        const policyId = store.policyId();
        const fiscalYear = store.fiscalYear();
        if (policyId === null || fiscalYear === null) {
          return CI_OK;
        }
        patchState(store, { extracting: true, error: null });
        const { outcome, value } = await attempt(() =>
          firstValueFrom(
            api.extractCertifiedData({
              policy_id: policyId,
              fiscal_year: fiscalYear,
              provisional_premium_paid: store.provisionalPaid(),
            }),
          ),
        );
        patchState(store, { extracting: false, error: outcome.ok ? null : outcome.errorKey });
        if (value !== null) {
          patchState(store, { preview: value.data, overrides: {} });
        }
        return outcome;
      },
      /** Opens an existing adjustment in the wizard at the review step. */
      async reopen(adjustment: CiAdjustment): Promise<void> {
        let policies = store.policies();
        if (!policies.some((item) => item.id === adjustment.policy_id)) {
          const { value } = await attempt(() =>
            firstValueFrom(api.getPolicy(adjustment.policy_id)),
          );
          policies = value === null ? policies : [...policies, value.data];
        }
        const overrides: Record<string, number | null> = {};
        for (const [key, value] of Object.entries(adjustment.manual_overrides)) {
          overrides[key] = toNumber(value);
        }
        patchState(store, {
          policyId: adjustment.policy_id,
          fiscalYear: adjustment.fiscal_year,
          provisionalPaid: toNumber(adjustment.provisional_premium_paid),
          preview:
            adjustment.extracted_data === null
              ? null
              : {
                  policy_id: adjustment.policy_id,
                  extraction: adjustment.extracted_data,
                  calculation: adjustment,
                },
          overrides,
          notes: adjustment.override_notes ?? '',
          current: adjustment,
          step: adjustment.extracted_data === null ? 0 : 2,
          policies,
        });
      },
      /** Saves the draft: creates it, or updates the one that is open (the API extracts again on a new draft). */
      saveDraft(): Promise<CiOutcome> {
        const current = store.current();
        const policyId = store.policyId();
        const fiscalYear = store.fiscalYear();
        return runStep(() =>
          current === null
            ? firstValueFrom(
                api.createAdjustment({
                  ...payloadOf(),
                  policy_id: policyId ?? undefined,
                  fiscal_year: fiscalYear ?? undefined,
                }),
              ).then((response) => response.data)
            : firstValueFrom(api.updateAdjustment(current.id, payloadOf())).then(
                (response) => response.data,
              ),
        );
      },
      certify(): Promise<CiOutcome> {
        const id = store.current()?.id;
        return runStep(() =>
          id
            ? firstValueFrom(api.certifyAdjustment(id)).then((r) => r.data)
            : Promise.reject(new Error('no adjustment')),
        );
      },
      submit(): Promise<CiOutcome> {
        const id = store.current()?.id;
        return runStep(() =>
          id
            ? firstValueFrom(api.submitAdjustment(id)).then((r) => r.data)
            : Promise.reject(new Error('no adjustment')),
        );
      },
      settle(reference: string | null): Promise<CiOutcome> {
        const id = store.current()?.id;
        return runStep(() =>
          id
            ? firstValueFrom(api.settleAdjustment(id, { settlement_reference: reference })).then(
                (r) => r.data,
              )
            : Promise.reject(new Error('no adjustment')),
        );
      },
      postAccrual(postingDate: string | null): Promise<CiOutcome> {
        const id = store.current()?.id;
        return runStep(() =>
          id
            ? firstValueFrom(api.postAdjustmentAccrual(id, { posting_date: postingDate })).then(
                (r) => r.data,
              )
            : Promise.reject(new Error('no adjustment')),
        );
      },
      async remove(id: string): Promise<CiOutcome> {
        const { outcome } = await attempt(() => firstValueFrom(api.deleteAdjustment(id)));
        if (outcome.ok) {
          if (store.current()?.id === id) {
            patchState(store, { current: null });
          }
          await loadHistory();
        } else {
          patchState(store, { error: outcome.errorKey });
        }
        return outcome;
      },
      clearError(): void {
        patchState(store, { error: null });
      },
    };
  }),
);
