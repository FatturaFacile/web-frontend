import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  IntellectualPropertyApiService,
  IpCoverageCountry,
  IpCoverageFiling,
  IpDashboard,
  IpTraceabilityRow,
} from '@core';
import { failureOf } from './intellectual-property.util';

export interface IpDashboardState {
  dashboard: IpDashboard | null;
  coverage: IpCoverageCountry[];
  traceability: IpTraceabilityRow[];
  /** Country (or region) code the map filters the filings table by. */
  selectedCountry: string | null;
  loading: boolean;
  error: string | null;
}

/** A filing of the coverage map with the country it belongs to. */
export interface IpCoverageFilingRow extends IpCoverageFiling {
  country_code: string;
}

/** Countries and regions drawn as tiles on the map; any other code falls back to the list under it. */
export const MAP_TILE_CODES = [
  'CH',
  'IT',
  'EP',
  'EM',
  'WO',
  'US',
  'CN',
  'DE',
  'FR',
  'GB',
  'JP',
] as const;

export const IpDashboardStore = signalStore(
  withState<IpDashboardState>({
    dashboard: null,
    coverage: [],
    traceability: [],
    selectedCountry: null,
    loading: false,
    error: null,
  }),
  withComputed(({ coverage, selectedCountry }) => ({
    /** Countries that have no tile on the map. */
    otherCountries: computed(() =>
      coverage().filter(
        (entry) => !(MAP_TILE_CODES as readonly string[]).includes(entry.country_code),
      ),
    ),
    /** The filings of the selected country, or every filing when none is selected. */
    filings: computed((): IpCoverageFilingRow[] =>
      coverage()
        .filter((entry) => selectedCountry() === null || entry.country_code === selectedCountry())
        .flatMap((entry) =>
          entry.filings.map((filing) => ({ ...filing, country_code: entry.country_code })),
        ),
    ),
    hasData: computed(() => coverage().length > 0),
  })),
  withMethods((store, api = inject(IntellectualPropertyApiService)) => ({
    async load(): Promise<void> {
      patchState(store, { loading: true, error: null });
      const [dashboard, coverage, traceability] = await Promise.allSettled([
        firstValueFrom(api.getDashboard()),
        firstValueFrom(api.getCoverageMap()),
        firstValueFrom(api.getTraceability()),
      ]);
      const failed = [dashboard, coverage, traceability].find(
        (entry): entry is PromiseRejectedResult => entry.status === 'rejected',
      );
      patchState(store, {
        dashboard: dashboard.status === 'fulfilled' ? dashboard.value.data : null,
        coverage: coverage.status === 'fulfilled' ? coverage.value.data : [],
        traceability: traceability.status === 'fulfilled' ? traceability.value.data : [],
        loading: false,
        error: failed ? (await failureOf(failed.reason)).errorKey : null,
      });
    },
    /** Selecting the selected country again clears the filter. */
    selectCountry(code: string | null): void {
      patchState(store, { selectedCountry: code === store.selectedCountry() ? null : code });
    },
  })),
);
