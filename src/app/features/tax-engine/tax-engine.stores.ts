import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  I18nService,
  TaxEngineApiService,
  TeCatalogs,
  TeCrossBorderSummary,
  TeDictionary,
  TeOssRegimeType,
  TeOssReturn,
  TeRule,
  TeSettingsPayload,
  TeVatCode,
  TeVatRateFilters,
  TeIntervalPayload,
} from '@core';
import { attempt, downloadBlob, TeOutcome } from './tax-engine.util';

export interface TeDictionaryState {
  dictionary: TeDictionary | null;
  /** Language the dictionary was loaded for: the labels of the catalogues follow the language of the request. */
  language: string | null;
  loading: boolean;
}

/**
 * Catalogues of the module (enumeration labels, countries, Natura and ESTV ciphers) served by the dictionary endpoint, cached for the session and
 * reloaded when the language changes. The screen texts come from the translation service (`TAXENG.*`); the dictionary only carries the catalogues.
 */
export const TaxEngineDictionaryStore = signalStore(
  { providedIn: 'root' },
  withState<TeDictionaryState>({ dictionary: null, language: null, loading: false }),
  withComputed((store) => ({
    catalogs: computed<TeCatalogs | null>(() => store.dictionary()?.catalogs ?? null),
    euMembers: computed<string[]>(() => store.dictionary()?.eu_members ?? []),
  })),
  withMethods((store, api = inject(TaxEngineApiService), i18n = inject(I18nService)) => ({
    load: async (force = false): Promise<void> => {
      const language = i18n.currentLanguage();
      if (store.loading() || (!force && store.dictionary() !== null && store.language() === language)) {
        return;
      }
      patchState(store, { loading: true });
      try {
        const response = await firstValueFrom(api.getDictionary());
        patchState(store, { dictionary: response.data, language, loading: false });
      } catch {
        patchState(store, { loading: false });
      }
    },
    /** Label of a catalogue value, the value itself when the catalogue does not know it. */
    labelOf: (catalog: keyof TeCatalogs, value: string | null | undefined): string => {
      if (!value) {
        return '';
      }
      return store.dictionary()?.catalogs[catalog].find((option) => option.value === value)?.label ?? value;
    },
  })),
);

// --- Feedback ---

/** Outcome of the last write: the screens show the dictionary text of its key, or the refusal of the API. */
export interface TeFeedback {
  type: 'success' | 'error';
  key: string;
  outcome: TeOutcome;
}

function feedbackOf(outcome: TeOutcome, successKey: string): TeFeedback {
  return { type: outcome.ok ? 'success' : 'error', key: successKey, outcome };
}

// --- Cross-border dashboard ---

export interface TeCrossBorderState {
  year: number;
  quarter: number | null;
  summary: TeCrossBorderSummary | null;
  returns: TeOssReturn[];
  selectedReturn: TeOssReturn | null;
  loading: boolean;
  busy: boolean;
  loadError: TeOutcome | null;
  feedback: TeFeedback | null;
}

/** State of the cross-border dashboard: the revenue by country with the threshold gauges, the elections and the OSS / IOSS returns of the year. */
export const CrossBorderStore = signalStore(
  withState<TeCrossBorderState>({
    year: new Date().getFullYear(),
    quarter: null,
    summary: null,
    returns: [],
    selectedReturn: null,
    loading: false,
    busy: false,
    loadError: null,
    feedback: null,
  }),
  withMethods((store, api = inject(TaxEngineApiService)) => {
    const reload = async (): Promise<TeOutcome> => {
      patchState(store, { loading: true, loadError: null });
      const outcome = await attempt(async () => {
        const [summary, returns] = await Promise.all([
          firstValueFrom(api.getSummary(store.year(), store.quarter())),
          firstValueFrom(api.listReturns(store.year())),
        ]);
        patchState(store, { summary: summary.data, returns: returns.data });
      });
      patchState(store, { loading: false, loadError: outcome.ok ? null : outcome });
      return outcome;
    };

    /** Runs a write, reloads on success and records the feedback. */
    const write = async (work: () => Promise<unknown>, successKey: string): Promise<TeOutcome> => {
      patchState(store, { busy: true, feedback: null });
      const outcome = await attempt(work);
      if (outcome.ok) {
        await reload();
      }
      patchState(store, { busy: false, feedback: feedbackOf(outcome, successKey) });
      return outcome;
    };

    return {
      load: reload,
      setPeriod: async (year: number, quarter: number | null): Promise<void> => {
        patchState(store, { year, quarter });
        await reload();
      },
      saveSettings: (payload: TeSettingsPayload): Promise<TeOutcome> =>
        write(() => firstValueFrom(api.saveSettings(payload)), 'TAXENG.FEEDBACK.settingsSaved'),
      compile: (regime: TeOssRegimeType, quarterPeriod: string): Promise<TeOutcome> =>
        write(async () => {
          const response = await firstValueFrom(api.compileReturn(regime, quarterPeriod));
          patchState(store, { selectedReturn: response.data });
        }, 'TAXENG.FEEDBACK.returnCompiled'),
      openReturn: async (id: string): Promise<TeOutcome> => {
        const outcome = await attempt(async () => {
          const response = await firstValueFrom(api.getReturn(id));
          patchState(store, { selectedReturn: response.data });
        });
        if (!outcome.ok) {
          patchState(store, { feedback: feedbackOf(outcome, '') });
        }
        return outcome;
      },
      closeReturn: (): void => patchState(store, { selectedReturn: null }),
      exportXml: (id: string): Promise<TeOutcome> =>
        write(async () => {
          await firstValueFrom(api.exportReturnXml(id));
          const response = await firstValueFrom(api.getReturn(id));
          patchState(store, { selectedReturn: response.data });
        }, 'TAXENG.FEEDBACK.xmlExported'),
      downloadXml: async (id: string, fileName: string): Promise<TeOutcome> => {
        const outcome = await attempt(async () => downloadBlob(await firstValueFrom(api.downloadReturnXml(id)), fileName));
        if (!outcome.ok) {
          patchState(store, { feedback: feedbackOf(outcome, '') });
        }
        return outcome;
      },
      submit: (id: string): Promise<TeOutcome> =>
        write(async () => {
          const response = await firstValueFrom(api.submitReturn(id));
          patchState(store, { selectedReturn: response.data });
        }, 'TAXENG.FEEDBACK.returnSubmitted'),
      dismissFeedback: (): void => patchState(store, { feedback: null }),
    };
  }),
);

// --- Rates and decision matrix administration ---

export interface TeRatesState {
  codes: TeVatCode[];
  rules: TeRule[];
  filters: TeVatRateFilters;
  loading: boolean;
  loadError: TeOutcome | null;
  feedback: TeFeedback | null;
}

/** State of the administration view: the VAT codes with their intervals (filtered), the interval writes and the decision matrix. */
export const RatesAdminStore = signalStore(
  withState<TeRatesState>({ codes: [], rules: [], filters: {}, loading: false, loadError: null, feedback: null }),
  withMethods((store, api = inject(TaxEngineApiService)) => {
    const loadCodes = async (): Promise<TeOutcome> => {
      patchState(store, { loading: true, loadError: null });
      const outcome = await attempt(async () => {
        const response = await firstValueFrom(api.listVatRates(store.filters()));
        patchState(store, { codes: response.data });
      });
      patchState(store, { loading: false, loadError: outcome.ok ? null : outcome });
      return outcome;
    };

    const write = async (work: () => Promise<unknown>, successKey: string): Promise<TeOutcome> => {
      patchState(store, { feedback: null });
      const outcome = await attempt(work);
      if (outcome.ok) {
        await loadCodes();
      }
      patchState(store, { feedback: feedbackOf(outcome, successKey) });
      return outcome;
    };

    return {
      loadCodes,
      loadRules: async (): Promise<TeOutcome> => {
        const outcome = await attempt(async () => {
          const response = await firstValueFrom(api.listRules());
          patchState(store, { rules: response.data });
        });
        if (!outcome.ok) {
          patchState(store, { loadError: outcome });
        }
        return outcome;
      },
      setFilters: async (filters: TeVatRateFilters): Promise<void> => {
        patchState(store, { filters });
        await loadCodes();
      },
      saveInterval: (vatCodeId: string, payload: TeIntervalPayload, intervalId?: string): Promise<TeOutcome> =>
        write(() => firstValueFrom(api.saveInterval(vatCodeId, payload, intervalId)), 'TAXENG.FEEDBACK.intervalSaved'),
      deleteInterval: (intervalId: string): Promise<TeOutcome> =>
        write(() => firstValueFrom(api.deleteInterval(intervalId)), 'TAXENG.FEEDBACK.intervalDeleted'),
      dismissFeedback: (): void => patchState(store, { feedback: null }),
    };
  }),
);
