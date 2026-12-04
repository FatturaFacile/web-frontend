import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  AI_CAPABILITIES,
  AiBudgetPayload,
  AiCapability,
  AiConnectivityPayload,
  AiConnectivityResult,
  AiConsumption,
  AiOrchestratorApiService,
  AiPolicyPayload,
  AiProviderCatalogEntry,
  AiResidencyMode,
  AiRoutingMeta,
  AiRoutingPolicy,
} from '@core';
import { problemText } from './ai-orchestrator.util';

export interface AiFeedback {
  type: 'success' | 'error' | 'warning';
  /** Dictionary key of the message (the toast family of the dictionary). */
  key: string;
  /** Text of the API (already translated by the server), preferred over the key when present. */
  text?: string;
}

/** The result of a test: the handshake, or the refusal of the API (a stricter residency mode, a missing key). */
export type AiTestOutcome =
  { kind: 'result'; result: AiConnectivityResult } | { kind: 'refused'; text: string | null };

export interface AiControlPlaneState {
  policies: AiRoutingPolicy[];
  meta: AiRoutingMeta | null;
  consumption: AiConsumption | null;
  loading: boolean;
  loadingTelemetry: boolean;
  /** What is being saved: a capability, or the company-wide residency / budget settings. */
  saving: AiCapability | 'residency' | 'budget' | null;
  testing: AiCapability | null;
  tests: Partial<Record<AiCapability, AiTestOutcome>>;
  feedback: AiFeedback | null;
}

const initialState: AiControlPlaneState = {
  policies: [],
  meta: null,
  consumption: null,
  loading: false,
  loadingTelemetry: false,
  saving: null,
  testing: null,
  tests: {},
  feedback: null,
};

const success = (key: string): AiFeedback => ({ type: 'success', key });

const failed = (error: unknown, key: string): AiFeedback => {
  const text = problemText(error);

  return text === null ? { type: 'error', key } : { type: 'error', key, text };
};

/** Replaces the policy of the same capability, or adds it. */
function upsert(policies: readonly AiRoutingPolicy[], policy: AiRoutingPolicy): AiRoutingPolicy[] {
  return policies.some((current) => current.task_capability === policy.task_capability)
    ? policies.map((current) =>
        current.task_capability === policy.task_capability ? policy : current,
      )
    : [...policies, policy];
}

/** The AI control plane: routing policies of every capability, company-wide residency and budget, and the consumption telemetry. */
export const AiControlPlaneStore = signalStore(
  withState<AiControlPlaneState>(initialState),
  withComputed((store) => ({
    capabilities: computed<readonly AiCapability[]>(
      () => store.meta()?.capabilities ?? AI_CAPABILITIES,
    ),
    providers: computed<AiProviderCatalogEntry[]>(() => store.meta()?.providers ?? []),
    byCapability: computed(() => {
      const map = new Map<AiCapability, AiRoutingPolicy>();
      for (const policy of store.policies()) {
        map.set(policy.task_capability, policy);
      }

      return map;
    }),
    /** The mode of the company: the policies carry the same one. */
    residencyMode: computed<AiResidencyMode>(
      () =>
        store.consumption()?.budget.data_residency_mode ??
        store.policies()[0]?.data_residency_mode ??
        'CloudAllowed',
    ),
    budgetCap: computed(() => store.policies()[0]?.monthly_token_budget_cap_amount ?? null),
    budgetCurrency: computed(() => store.policies()[0]?.budget_currency ?? 'CHF'),
    degradeToLocal: computed(
      () => store.policies()[0]?.degrade_to_local_on_budget_exceeded ?? true,
    ),
  })),
  withMethods((store, api = inject(AiOrchestratorApiService)) => {
    const loadTelemetry = async (): Promise<void> => {
      patchState(store, { loadingTelemetry: true });

      try {
        const response = await firstValueFrom(api.getConsumption());
        patchState(store, { consumption: response.data, loadingTelemetry: false });
      } catch (error) {
        patchState(store, {
          loadingTelemetry: false,
          feedback: failed(error, 'AI_ORCH.UI.toast.telemetryFailed'),
        });
      }
    };

    return {
      loadTelemetry,

      dismissFeedback(): void {
        patchState(store, { feedback: null });
      },

      async loadPolicies(): Promise<void> {
        patchState(store, { loading: true });

        try {
          const response = await firstValueFrom(api.listPolicies());
          patchState(store, {
            policies: response.data,
            meta: response.meta ?? null,
            loading: false,
          });
        } catch (error) {
          patchState(store, {
            loading: false,
            feedback: failed(error, 'AI_ORCH.UI.toast.loadFailed'),
          });
        }
      },

      /** Saves the routing of a capability; resolves true when the API accepted it. */
      async savePolicy(capability: AiCapability, payload: AiPolicyPayload): Promise<boolean> {
        patchState(store, { saving: capability, feedback: null });

        try {
          const response = await firstValueFrom(api.savePolicy(capability, payload));
          const { [capability]: _stale, ...tests } = store.tests();
          patchState(store, {
            policies: upsert(store.policies(), response.data),
            tests,
            saving: null,
            feedback: success('AI_ORCH.UI.toast.policySaved'),
          });

          return true;
        } catch (error) {
          patchState(store, {
            saving: null,
            feedback: failed(error, 'AI_ORCH.UI.toast.policyFailed'),
          });

          return false;
        }
      },

      async setResidency(mode: AiResidencyMode): Promise<boolean> {
        patchState(store, { saving: 'residency', feedback: null });

        try {
          const response = await firstValueFrom(api.setResidency(mode));
          patchState(store, {
            policies: response.data,
            saving: null,
            feedback: success('AI_ORCH.UI.toast.residencySaved'),
          });

          return true;
        } catch (error) {
          patchState(store, {
            saving: null,
            feedback: failed(error, 'AI_ORCH.UI.toast.residencyFailed'),
          });

          return false;
        }
      },

      async setBudget(payload: AiBudgetPayload): Promise<boolean> {
        patchState(store, { saving: 'budget', feedback: null });

        try {
          const response = await firstValueFrom(api.setBudgetCap(payload));
          patchState(store, {
            policies: response.data,
            saving: null,
            feedback: success('AI_ORCH.UI.toast.budgetSaved'),
          });
          await loadTelemetry();

          return true;
        } catch (error) {
          patchState(store, {
            saving: null,
            feedback: failed(error, 'AI_ORCH.UI.toast.budgetFailed'),
          });

          return false;
        }
      },

      /** Handshake with the provider of a capability; the outcome is kept per capability for the matrix. */
      async testConnection(payload: AiConnectivityPayload): Promise<AiTestOutcome> {
        const capability = payload.task_capability;
        patchState(store, { testing: capability });

        let outcome: AiTestOutcome;

        try {
          const response = await firstValueFrom(api.testConnectivity(payload));
          outcome = { kind: 'result', result: response.data };
        } catch (error) {
          outcome = { kind: 'refused', text: problemText(error) };
        }

        patchState(store, { testing: null, tests: { ...store.tests(), [capability]: outcome } });

        return outcome;
      },
    };
  }),
);
