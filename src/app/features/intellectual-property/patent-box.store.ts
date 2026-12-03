import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  IntellectualPropertyApiService,
  IpDictionaryParameters,
  IpFamily,
  IpLedger,
  IpPatentBoxCompute,
  IpPatentBoxPayload,
  IpTaxRegime,
  IpVerifyResult,
} from '@core';
import { IpFeedbackService } from './ip-feedback.service';
import { failureOf, nexusRatio } from './intellectual-property.util';

/** Pause after the last keystroke before the computation runs. */
export const PATENT_BOX_DEBOUNCE_MS = 350;

/** Manual figures; an empty one takes the automatic value (timesheets, fixed assets, royalty statements). */
export interface PatentBoxOverrides {
  qualifying_rd_internal_costs: number | null;
  qualifying_rd_unrelated_outsourced_costs: number | null;
  non_qualifying_related_party_rd_costs: number | null;
  ip_acquisition_costs: number | null;
  eligible_ip_gross_income: number | null;
  eligible_ip_net_profit: number | null;
  ch_cantonal_relief_percentage: number | null;
}

export interface PatentBoxState {
  families: IpFamily[];
  familyId: string | null;
  fiscalYear: number;
  regime: IpTaxRegime;
  overrides: PatentBoxOverrides;
  result: IpPatentBoxCompute | null;
  ledgers: IpLedger[];
  ledger: IpLedger | null;
  verification: IpVerifyResult | null;
  parameters: IpDictionaryParameters | null;
  loading: boolean;
  saving: boolean;
  error: string | null;
}

export const emptyOverrides = (): PatentBoxOverrides => ({
  qualifying_rd_internal_costs: null,
  qualifying_rd_unrelated_outsourced_costs: null,
  non_qualifying_related_party_rd_costs: null,
  ip_acquisition_costs: null,
  eligible_ip_gross_income: null,
  eligible_ip_net_profit: null,
  ch_cantonal_relief_percentage: null,
});

export function patentBoxPayloadOf(state: {
  familyId: string;
  fiscalYear: number;
  regime: IpTaxRegime;
  overrides: PatentBoxOverrides;
}): IpPatentBoxPayload {
  return {
    ip_family_id: state.familyId,
    fiscal_year: state.fiscalYear,
    tax_regime: state.regime,
    ...state.overrides,
  };
}

export const PatentBoxStore = signalStore(
  withState<PatentBoxState>({
    families: [],
    familyId: null,
    fiscalYear: new Date().getFullYear() - 1,
    regime: 'IT_DL_146_2021_SUPER_DEDUCTION_110',
    overrides: emptyOverrides(),
    result: null,
    ledgers: [],
    ledger: null,
    verification: null,
    parameters: null,
    loading: false,
    saving: false,
    error: null,
  }),
  withComputed(({ result, overrides }) => ({
    /** Nexus ratio recomputed from the typed buckets as the user types; the API result is the authority once it answers. */
    liveNexus: computed(() => {
      const costs = result()?.costs;
      const value = overrides();
      return nexusRatio(
        value.qualifying_rd_internal_costs ?? costs?.qualifying_rd_internal_costs ?? 0,
        value.qualifying_rd_unrelated_outsourced_costs ??
          costs?.qualifying_rd_unrelated_outsourced_costs ??
          0,
        value.non_qualifying_related_party_rd_costs ??
          costs?.non_qualifying_related_party_rd_costs ??
          0,
        value.ip_acquisition_costs ?? costs?.ip_acquisition_costs ?? 0,
      );
    }),
    isSwiss: computed(() => result()?.tax_regime === 'CH_LAID_ART_24A_CANTONAL'),
  })),
  withMethods(
    (store, api = inject(IntellectualPropertyApiService), feedback = inject(IpFeedbackService)) => {
      let sequence = 0;
      let timer: ReturnType<typeof setTimeout> | null = null;

      const cancelTimer = (): void => {
        if (timer !== null) {
          clearTimeout(timer);
          timer = null;
        }
      };

      const compute = async (): Promise<void> => {
        cancelTimer();
        const ticket = ++sequence;
        const familyId = store.familyId();
        if (familyId === null) {
          patchState(store, { result: null, loading: false, error: null });
          return;
        }
        patchState(store, { loading: true, error: null });
        try {
          const response = await firstValueFrom(
            api.computePatentBox(
              patentBoxPayloadOf({
                familyId,
                fiscalYear: store.fiscalYear(),
                regime: store.regime(),
                overrides: store.overrides(),
              }),
            ),
          );
          if (ticket === sequence) {
            patchState(store, { result: response.data, loading: false });
          }
        } catch (error) {
          if (ticket === sequence) {
            patchState(store, {
              result: null,
              loading: false,
              error: (await failureOf(error)).errorKey,
            });
          }
        }
      };

      const schedule = (): void => {
        cancelTimer();
        timer = setTimeout(() => {
          timer = null;
          void compute();
        }, PATENT_BOX_DEBOUNCE_MS);
      };

      const loadLedgers = async (): Promise<void> => {
        try {
          patchState(store, { ledgers: (await firstValueFrom(api.listLedgers())).data });
        } catch (error) {
          patchState(store, { error: (await failureOf(error)).errorKey });
        }
      };

      const replaceLedger = (ledger: IpLedger): void => {
        patchState(store, {
          ledger,
          ledgers: store
            .ledgers()
            .map((entry) => (entry.id === ledger.id ? { ...entry, ...ledger } : entry)),
        });
      };

      return {
        compute,
        loadLedgers,
        async init(): Promise<void> {
          const [families, dictionary] = await Promise.allSettled([
            firstValueFrom(api.listFamilies({ per_page: 100 })),
            firstValueFrom(api.getDictionary()),
          ]);
          patchState(store, {
            families: families.status === 'fulfilled' ? families.value.data : [],
            parameters: dictionary.status === 'fulfilled' ? dictionary.value.data.parameters : null,
          });
          await loadLedgers();
        },
        /** Changes the family, the year or the regime (a different ledger) and schedules the computation. */
        setScope(
          change: Partial<Pick<PatentBoxState, 'familyId' | 'fiscalYear' | 'regime'>>,
        ): void {
          patchState(store, change);
          schedule();
        },
        setOverride(change: Partial<PatentBoxOverrides>): void {
          patchState(store, { overrides: { ...store.overrides(), ...change } });
          schedule();
        },
        clearOverrides(): void {
          patchState(store, { overrides: emptyOverrides() });
          schedule();
        },
        async saveLedger(): Promise<boolean> {
          const familyId = store.familyId();
          if (familyId === null) {
            return false;
          }
          patchState(store, { saving: true });
          const result = await feedback.attempt(
            api.saveLedger(
              patentBoxPayloadOf({
                familyId,
                fiscalYear: store.fiscalYear(),
                regime: store.regime(),
                overrides: store.overrides(),
              }),
            ),
            'intellectualProperty.message.ledgerSaved',
          );
          patchState(store, { saving: false });
          if (result.data) {
            await loadLedgers();
            patchState(store, { ledger: result.data, verification: null });
          }
          return result.outcome.ok;
        },
        async openLedger(id: string): Promise<void> {
          try {
            patchState(store, {
              ledger: (await firstValueFrom(api.getLedger(id))).data,
              verification: null,
            });
          } catch (error) {
            patchState(store, { error: (await failureOf(error)).errorKey });
          }
        },
        closeLedger(): void {
          patchState(store, { ledger: null, verification: null });
        },
        async generateDossier(seal: boolean): Promise<void> {
          const ledger = store.ledger();
          if (ledger === null) {
            return;
          }
          patchState(store, { saving: true });
          const result = await feedback.attempt(
            api.generateDossier(ledger.id, seal),
            seal
              ? 'intellectualProperty.message.dossierSealed'
              : 'intellectualProperty.message.dossierGenerated',
          );
          patchState(store, { saving: false });
          if (result.data) {
            replaceLedger(result.data);
          }
        },
        async sealDossier(): Promise<void> {
          const ledger = store.ledger();
          if (ledger === null) {
            return;
          }
          patchState(store, { saving: true });
          const result = await feedback.attempt(
            api.sealDossier(ledger.id),
            'intellectualProperty.message.dossierSealed',
          );
          patchState(store, { saving: false });
          if (result.data) {
            replaceLedger(result.data);
          }
        },
        async verifyDossier(): Promise<void> {
          const ledger = store.ledger();
          if (ledger === null) {
            return;
          }
          const result = await feedback.attempt(api.verifyDossier(ledger.id), null);
          patchState(store, { verification: result.data });
        },
        dispose(): void {
          cancelTimer();
          sequence++;
        },
      };
    },
  ),
);
