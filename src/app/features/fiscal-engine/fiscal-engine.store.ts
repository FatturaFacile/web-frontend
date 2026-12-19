import { HttpErrorResponse } from '@angular/common/http';
import { computed, inject } from '@angular/core';
import {
  CreateFiscalRulePayload,
  FiscalEngineApiService,
  FiscalEngineLookupParams,
  FiscalRule,
  FiscalRuleFilters,
  FiscalStampDuty,
  FiscalVatRates,
  FiscalWithholding,
  PaginationMeta,
  UpdateFiscalRulePayload,
  XmlPreflightReport,
  XmlPreflightRequest,
  XmlSchema,
} from '@core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';

export const FISCAL_ENGINE_MODULE = 'fiscal_engine';

export interface FiscalEngineState {
  countries: string[];
  selectedCountry: string;
  vatRates: FiscalVatRates | null;
  stampDuty: FiscalStampDuty | null;
  withholding: FiscalWithholding | null;
  xmlSchemas: XmlSchema[];
  preflightReport: XmlPreflightReport | null;
  rules: FiscalRule[];
  rulesMeta: PaginationMeta | null;
  ruleFilters: FiscalRuleFilters;
  loading: boolean;
  saving: boolean;
  error: string | null;
}

const DEFAULT_PAGE_SIZE = 50;

const initialState: FiscalEngineState = {
  countries: [],
  selectedCountry: '',
  vatRates: null,
  stampDuty: null,
  withholding: null,
  xmlSchemas: [],
  preflightReport: null,
  rules: [],
  rulesMeta: null,
  ruleFilters: { page: 1, per_page: DEFAULT_PAGE_SIZE },
  loading: false,
  saving: false,
  error: null,
};

/** Extracts a human-readable message from an RFC 7807 / RFC 9457 ProblemDetails error response. */
export function extractFiscalEngineError(error: unknown): string {
  if (error instanceof HttpErrorResponse) {
    const body: unknown = error.error;
    if (body && typeof body === 'object') {
      const record = body as Record<string, unknown>;
      if (typeof record['detail'] === 'string' && record['detail'].length > 0) {
        return record['detail'];
      }
      if (typeof record['message'] === 'string' && record['message'].length > 0) {
        return record['message'];
      }
      if (typeof record['title'] === 'string' && record['title'].length > 0) {
        return record['title'];
      }
    }
    if (typeof error.message === 'string' && error.message.length > 0) {
      return error.message;
    }
  }
  return 'FISCAL_ENGINE.ERRORS.GENERIC';
}

/** Reactive store for country fiscal engines, XML preflight validation, and effective-dated fiscal rules. */
export const FiscalEngineStore = signalStore(
  withState(initialState),
  withComputed(({ rules, rulesMeta, vatRates }) => ({
    totalRules: computed(() => rulesMeta()?.total ?? rules().length),
    page: computed(() => rulesMeta()?.current_page ?? 1),
    pageSize: computed(() => rulesMeta()?.per_page ?? DEFAULT_PAGE_SIZE),
    vatRateEntries: computed(() =>
      vatRates() ? Object.entries(vatRates()!.rates).map(([code, rate]) => ({ code, rate })) : [],
    ),
    companyRulesCount: computed(() => rules().filter((rule) => rule.scope === 'company').length),
    globalRulesCount: computed(() => rules().filter((rule) => rule.scope === 'global').length),
  })),
  withMethods((store, api = inject(FiscalEngineApiService)) => {
    const loadCountries = async (): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        const response = await firstValueFrom(api.listCountries());
        const countries = response.data;
        const selectedCountry = store.selectedCountry() || countries[0] || '';
        patchState(store, { countries, selectedCountry, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: extractFiscalEngineError(error) });
      }
    };

    const selectCountry = (country: string): void => {
      patchState(store, { selectedCountry: country, vatRates: null, stampDuty: null, withholding: null });
    };

    const loadVatRates = async (
      country: string,
      params?: FiscalEngineLookupParams,
    ): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        const response = await firstValueFrom(api.getVatRates(country, params));
        patchState(store, { vatRates: response.data, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: extractFiscalEngineError(error) });
      }
    };

    const calculateStampDuty = async (
      country: string,
      params?: FiscalEngineLookupParams,
    ): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        const response = await firstValueFrom(api.getStampDuty(country, params));
        patchState(store, { stampDuty: response.data, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: extractFiscalEngineError(error) });
      }
    };

    const calculateWithholding = async (
      country: string,
      params?: FiscalEngineLookupParams,
    ): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        const response = await firstValueFrom(api.getWithholding(country, params));
        patchState(store, { withholding: response.data, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: extractFiscalEngineError(error) });
      }
    };

    const loadXmlSchemas = async (): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        const response = await firstValueFrom(api.listXmlSchemas());
        patchState(store, { xmlSchemas: response.data, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: extractFiscalEngineError(error) });
      }
    };

    const runXmlPreflight = async (payload: XmlPreflightRequest): Promise<void> => {
      patchState(store, { saving: true, error: null, preflightReport: null });
      try {
        const response = await firstValueFrom(api.preflightXml(payload));
        patchState(store, { preflightReport: response.data, saving: false });
      } catch (error) {
        patchState(store, { saving: false, error: extractFiscalEngineError(error) });
      }
    };

    const loadRules = async (filters?: FiscalRuleFilters): Promise<void> => {
      const merged: FiscalRuleFilters = filters ?? store.ruleFilters();
      patchState(store, { ruleFilters: merged, loading: true, error: null });
      try {
        const response = await firstValueFrom(api.listRules(merged));
        patchState(store, { rules: response.data, rulesMeta: response.meta, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: extractFiscalEngineError(error) });
      }
    };

    const createRule = async (payload: CreateFiscalRulePayload): Promise<boolean> => {
      patchState(store, { saving: true, error: null });
      try {
        await firstValueFrom(api.createRule(payload));
        patchState(store, { saving: false });
        await loadRules();
        return true;
      } catch (error) {
        patchState(store, { saving: false, error: extractFiscalEngineError(error) });
        return false;
      }
    };

    const updateRule = async (id: string, payload: UpdateFiscalRulePayload): Promise<boolean> => {
      patchState(store, { saving: true, error: null });
      try {
        await firstValueFrom(api.updateRule(id, payload));
        patchState(store, { saving: false });
        await loadRules();
        return true;
      } catch (error) {
        patchState(store, { saving: false, error: extractFiscalEngineError(error) });
        return false;
      }
    };

    const deleteRule = async (id: string): Promise<boolean> => {
      patchState(store, { saving: true, error: null });
      try {
        await firstValueFrom(api.deleteRule(id));
        patchState(store, { saving: false });
        await loadRules();
        return true;
      } catch (error) {
        patchState(store, { saving: false, error: extractFiscalEngineError(error) });
        return false;
      }
    };

    const clearError = (): void => {
      patchState(store, { error: null });
    };

    return {
      loadCountries,
      selectCountry,
      loadVatRates,
      calculateStampDuty,
      calculateWithholding,
      loadXmlSchemas,
      runXmlPreflight,
      loadRules,
      createRule,
      updateRule,
      deleteRule,
      clearError,
    };
  }),
);
