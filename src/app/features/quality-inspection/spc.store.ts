import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import { QiControlPlan, QiSpcChart, QiSpcQuery, QualityInspectionApiService } from '@core';
import { cpkColor, failureOf } from './quality-inspection.util';

/** A quantitative parameter of a control plan that the SPC chart can be drawn for. */
export interface SpcParameterOption {
  id: string;
  name: string;
  unit: string | null;
  planId: string;
  planCode: string;
  planVersion: number;
  productId: string | null;
  nominal: number | null;
  lsl: number | null;
  usl: number | null;
}

export interface SpcState {
  parameters: SpcParameterOption[];
  chart: QiSpcChart | null;
  query: QiSpcQuery | null;
  loadingParameters: boolean;
  loading: boolean;
  error: string | null;
}

/** Flattens the plans into the quantitative parameters, active plans first. */
export function quantitativeParameters(plans: readonly QiControlPlan[]): SpcParameterOption[] {
  return plans
    .filter((plan) => plan.is_active)
    .flatMap((plan) =>
      (plan.parameters ?? [])
        .filter((parameter) => parameter.check_type === 'quantitative_measurement')
        .map((parameter) => ({
          id: parameter.id,
          name: parameter.name,
          unit: parameter.unit,
          planId: plan.id,
          planCode: plan.code,
          planVersion: plan.version,
          productId: plan.product_id,
          nominal: parameter.nominal_value,
          lsl: parameter.lower_limit,
          usl: parameter.upper_limit,
        })),
    );
}

/** The SPC dashboard: the quantitative parameters of the control plans and the X-bar / R chart of the chosen one. */
export const SpcStore = signalStore(
  withState<SpcState>({
    parameters: [],
    chart: null,
    query: null,
    loadingParameters: false,
    loading: false,
    error: null,
  }),
  withComputed((store) => ({
    capabilityColor: computed(() => cpkColor(store.chart()?.cpk ?? null)),
  })),
  withMethods((store, api = inject(QualityInspectionApiService)) => ({
    async loadParameters(): Promise<void> {
      patchState(store, { loadingParameters: true, error: null });
      try {
        const response = await firstValueFrom(
          api.listControlPlans({ active: true, per_page: 100 }),
        );
        patchState(store, {
          parameters: quantitativeParameters(response.data),
          loadingParameters: false,
        });
      } catch (error) {
        patchState(store, { loadingParameters: false, error: failureOf(error).errorKey });
      }
    },

    async loadChart(query: QiSpcQuery): Promise<void> {
      patchState(store, { query, loading: true, error: null });
      try {
        patchState(store, {
          chart: (await firstValueFrom(api.getSpcChart(query))).data,
          loading: false,
        });
      } catch (error) {
        patchState(store, { chart: null, loading: false, error: failureOf(error).errorKey });
      }
    },

    clearChart(): void {
      patchState(store, { chart: null, query: null });
    },
  })),
);
