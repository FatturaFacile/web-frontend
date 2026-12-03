import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  TpAgreement,
  TpCostClassification,
  TpDictionary,
  TpOverride,
  TpPeriodKind,
  TpRunDetail,
  TpRunPayload,
  TpRunPreview,
  TransferPricingApiService,
} from '@core';
import { periodBounds, TP_OK, TpOutcome, tpFailureOf } from './transfer-pricing.util';

export interface WizardForm {
  period_kind: TpPeriodKind;
  period_start: string;
  period_end: string;
  agreement_ids: string[];
  exchange_rate: number;
  currency: string | null;
}

export interface WizardState {
  step: number;
  dictionary: TpDictionary | null;
  agreements: TpAgreement[];
  form: WizardForm;
  overrides: TpOverride[];
  preview: TpRunPreview | null;
  run: TpRunDetail | null;
  loading: boolean;
  saving: boolean;
  error: string | null;
}

function initialForm(): WizardForm {
  const period = periodBounds(
    'MONTHLY',
    new Date(new Date().getFullYear(), new Date().getMonth() - 1, 1),
  );
  return {
    period_kind: 'MONTHLY',
    period_start: period.start,
    period_end: period.end,
    agreement_ids: [],
    exchange_rate: 1,
    currency: null,
  };
}

const initialState: WizardState = {
  step: 0,
  dictionary: null,
  agreements: [],
  form: initialForm(),
  overrides: [],
  preview: null,
  run: null,
  loading: false,
  saving: false,
  error: null,
};

/**
 * State of the cost plus run wizard: period and scope (step 1), cost base waterfall with the reclassification overrides (step 2), driver distribution and
 * mark-up simulation with the mirrored invoice preview (step 3), save the simulation and approve it (step 4).
 */
export const RunWizardStore = signalStore(
  withState(initialState),
  withComputed((store) => ({
    selectedAgreements: computed(() =>
      store.agreements().filter((agreement) => store.form().agreement_ids.includes(agreement.id)),
    ),
    payload: computed<TpRunPayload>(() => {
      const form = store.form();
      return {
        period_start: form.period_start,
        period_end: form.period_end,
        period_kind: form.period_kind,
        agreement_ids: form.agreement_ids,
        exchange_rate: form.exchange_rate,
        currency: form.currency,
        overrides: store.overrides(),
      };
    }),
  })),
  withMethods((store, api = inject(TransferPricingApiService)) => {
    const fail = async (error: unknown): Promise<TpOutcome> => {
      const outcome = await tpFailureOf(error);
      patchState(store, { error: outcome.errorKey });
      return outcome;
    };

    const runPreview = async (): Promise<TpOutcome> => {
      patchState(store, { loading: true, error: null });
      try {
        const response = await firstValueFrom(api.previewRun(store.payload()));
        patchState(store, { preview: response.data, loading: false });
        return TP_OK;
      } catch (error) {
        patchState(store, { loading: false });
        return fail(error);
      }
    };

    return {
      runPreview,
      async init(): Promise<void> {
        try {
          const [dictionary, agreements] = await Promise.all([
            firstValueFrom(api.getDictionary()),
            firstValueFrom(api.listAgreements({ status: 'ACTIVE', per_page: 100 })),
          ]);
          patchState(store, { dictionary: dictionary.data, agreements: agreements.data });
        } catch (error) {
          await fail(error);
        }
      },
      patchForm(change: Partial<WizardForm>): void {
        patchState(store, { form: { ...store.form(), ...change }, preview: null });
      },
      setPeriodKind(kind: TpPeriodKind): void {
        const bounds = periodBounds(kind, new Date(`${store.form().period_start}T00:00:00`));
        patchState(store, {
          form: {
            ...store.form(),
            period_kind: kind,
            period_start: bounds.start,
            period_end: bounds.end,
          },
          preview: null,
        });
      },
      toggleAgreement(id: string, selected: boolean): void {
        const current = store.form().agreement_ids.filter((candidate) => candidate !== id);
        const next = selected ? [...current, id] : current;
        const first = store.agreements().find((agreement) => agreement.id === next[0]);
        patchState(store, {
          form: { ...store.form(), agreement_ids: next, currency: first?.currency ?? null },
          preview: null,
        });
      },
      goTo(step: number): void {
        patchState(store, { step });
      },
      /** Records (or replaces) the manual reclassification of a cost; the audit note is mandatory. */
      setOverride(sourceId: string, classification: TpCostClassification, note: string): void {
        const others = store
          .overrides()
          .filter((override) => override.source_reference_id !== sourceId);
        patchState(store, {
          overrides: [
            ...others,
            { source_reference_id: sourceId, classification, note: note.trim() },
          ],
        });
      },
      removeOverride(sourceId: string): void {
        patchState(store, {
          overrides: store
            .overrides()
            .filter((override) => override.source_reference_id !== sourceId),
        });
      },
      /** Persists the simulation as a run (status SIMULATED). */
      async saveSimulation(): Promise<TpOutcome> {
        patchState(store, { saving: true, error: null });
        try {
          const response = await firstValueFrom(api.createRun(store.payload()));
          patchState(store, { run: response.data, saving: false });
          return TP_OK;
        } catch (error) {
          patchState(store, { saving: false });
          return fail(error);
        }
      },
      /** Approves the saved run: the mirrored active / passive invoices are issued and the benefit test dossier is locked. */
      async approve(): Promise<TpOutcome> {
        const run = store.run();
        if (run === null) {
          return fail(null);
        }
        patchState(store, { saving: true, error: null });
        try {
          const response = await firstValueFrom(api.approveRun(run.id));
          patchState(store, { run: response.data, saving: false });
          return TP_OK;
        } catch (error) {
          patchState(store, { saving: false });
          return fail(error);
        }
      },
      reset(): void {
        patchState(store, {
          ...initialState,
          form: initialForm(),
          dictionary: store.dictionary(),
          agreements: store.agreements(),
        });
      },
      clearError(): void {
        patchState(store, { error: null });
      },
    };
  }),
);
