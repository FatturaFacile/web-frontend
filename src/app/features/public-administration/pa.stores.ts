import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { rxMethod } from '@ngrx/signals/rxjs-interop';
import {
  catchError,
  debounceTime,
  distinctUntilChanged,
  firstValueFrom,
  map,
  of,
  pipe,
  switchMap,
  tap,
} from 'rxjs';
import {
  IpaOffice,
  IpaVerifyResult,
  NsoImportPayload,
  NsoOrder,
  NsoOrderFilters,
  NsoRespondPayload,
  NsoResolvePayload,
  NsoSummary,
  PaCatalogs,
  PaIpaStatus,
  PaPageMeta,
  PublicAdministrationApiService,
  SplitPreviewRequest,
  SplitPreviewResult,
} from '@core';
import { normalizeCode } from './pa-codes';
import { refusalText } from './nso.util';

/** What a write answers: the API message (already localised) or the reason of the refusal. */
export interface PaOutcome {
  ok: boolean;
  message: string | null;
  error: string | null;
}

const FAILED: PaOutcome = { ok: false, message: null, error: null };

function refused(error: unknown): PaOutcome {
  return { ...FAILED, error: refusalText(error) };
}

// --- Catalogues of the dictionary ---

export interface PaDictionaryState {
  catalogs: PaCatalogs | null;
  loaded: boolean;
}

/** Catalogues of codes (exemption reasons, reference blocks, statuses, cycles), loaded once. The texts come from the translation service. */
export const PaDictionaryStore = signalStore(
  { providedIn: 'root' },
  withState<PaDictionaryState>({ catalogs: null, loaded: false }),
  withMethods((store, api = inject(PublicAdministrationApiService)) => ({
    load: async (force = false): Promise<void> => {
      if (store.loaded() && !force) {
        return;
      }
      try {
        const response = await firstValueFrom(api.getDictionary());
        patchState(store, { catalogs: response.data.catalogs, loaded: true });
      } catch {
        patchState(store, { loaded: false });
      }
    },
  })),
);

// --- IPA lookup and split payment preview of the forms ---

export interface PaIpaState {
  status: PaIpaStatus | null;
  office: IpaOffice | null;
  verifiedAt: string | null;
  loading: boolean;
}

export interface PaFormState {
  ipa: PaIpaState;
  suggestions: IpaOffice[];
  split: SplitPreviewResult | null;
  splitLoading: boolean;
  splitError: string | null;
}

const NO_IPA: PaIpaState = { status: null, office: null, verifiedAt: null, loading: false };

/** The customer being verified: its id and the code stored with it, null for a customer not saved yet. */
export interface IpaVerifyTarget {
  contactId: string | null;
  savedCode: string | null;
}

/** IPA lookup, office search and split payment preview of the customer and invoice forms (one instance per form). */
export const PaFormStore = signalStore(
  withState<PaFormState>({
    ipa: NO_IPA,
    suggestions: [],
    split: null,
    splitLoading: false,
    splitError: null,
  }),
  withMethods((store, api = inject(PublicAdministrationApiService)) => ({
    /** Forgets the result of a verification (the code changed). */
    resetIpa: (): void => patchState(store, { ipa: NO_IPA }),

    /** Shows the status of a customer as the API stored it. */
    showIpa: (
      status: PaIpaStatus | null,
      office: IpaOffice | null,
      verifiedAt: string | null,
    ): void => patchState(store, { ipa: { status, office, verifiedAt, loading: false } }),

    /**
     * Checks the code on IPA. A saved customer whose code did not change is verified through its own endpoint (the
     * result is stored with it); an unsaved or edited code is only looked up.
     */
    verify: async (code: string, target: IpaVerifyTarget): Promise<PaOutcome> => {
      const normalized = normalizeCode(code);
      if (!normalized) {
        return FAILED;
      }
      patchState(store, { ipa: { ...store.ipa(), loading: true } });
      try {
        if (target.contactId && normalizeCode(target.savedCode) === normalized) {
          const response = await firstValueFrom(api.verifyContactIpa(target.contactId));
          const result: IpaVerifyResult = response.data;
          const verifiedAt =
            (result.contact['ipa_verified_at'] as string | null | undefined) ?? null;
          patchState(store, {
            ipa: { status: result.status, office: result.office, verifiedAt, loading: false },
          });
          return { ok: true, message: response.message, error: null };
        }
        const response = await firstValueFrom(api.lookupIpa(normalized, true));
        patchState(store, {
          ipa: {
            status: response.data.status,
            office: response.data.office,
            verifiedAt: null,
            loading: false,
          },
        });
        return { ok: true, message: response.message, error: null };
      } catch (error) {
        patchState(store, { ipa: { ...store.ipa(), loading: false } });
        return refused(error);
      }
    },

    /** Autocomplete of the offices by code or name (at least two characters). */
    search: rxMethod<string>(
      pipe(
        debounceTime(250),
        distinctUntilChanged(),
        switchMap((text) =>
          text.trim().length < 2
            ? of<IpaOffice[]>([])
            : api.searchIpa(text.trim()).pipe(
                map((response) => response.data),
                catchError(() => of<IpaOffice[]>([])),
              ),
        ),
        tap((suggestions) => patchState(store, { suggestions })),
      ),
    ),

    clearSuggestions: (): void => patchState(store, { suggestions: [] }),

    /** Live summary of the amounts: debounced, a null request clears it. */
    previewSplit: rxMethod<SplitPreviewRequest | null>(
      pipe(
        distinctUntilChanged((a, b) => JSON.stringify(a) === JSON.stringify(b)),
        tap((request) =>
          patchState(
            store,
            request ? { splitLoading: true } : { split: null, splitLoading: false },
          ),
        ),
        debounceTime(300),
        switchMap((request) =>
          request
            ? api.previewSplitPayment(request).pipe(
                tap((response) =>
                  patchState(store, {
                    split: response.data,
                    splitLoading: false,
                    splitError: null,
                  }),
                ),
                catchError((error: unknown) => {
                  patchState(store, { splitLoading: false, splitError: refusalText(error) });
                  return of(null);
                }),
              )
            : of(null),
        ),
      ),
    ),
  })),
);

// --- NSO orders ---

export interface NsoOrdersState {
  orders: NsoOrder[];
  meta: PaPageMeta | null;
  filters: NsoOrderFilters;
  summary: NsoSummary | null;
  loading: boolean;
  error: string | null;
  detail: NsoOrder | null;
  detailLoading: boolean;
  busy: boolean;
}

export const NsoOrdersStore = signalStore(
  withState<NsoOrdersState>({
    orders: [],
    meta: null,
    filters: {},
    summary: null,
    loading: false,
    error: null,
    detail: null,
    detailLoading: false,
    busy: false,
  }),
  withMethods((store, api = inject(PublicAdministrationApiService)) => {
    const reload = async (): Promise<void> => {
      const [list, summary] = await Promise.all([
        firstValueFrom(api.listNsoOrders(store.filters())),
        firstValueFrom(api.getNsoSummary()),
      ]);
      patchState(store, { orders: list.data, meta: list.meta, summary: summary.data });
    };

    /** Runs a write of one order: the detail is read again (the answers do not carry lines), then the list and the counters. */
    const write = async (
      id: string,
      call: () => Promise<{ message: string }>,
    ): Promise<PaOutcome> => {
      patchState(store, { busy: true });
      try {
        const response = await call();
        const detail = await firstValueFrom(api.getNsoOrder(id));
        patchState(store, { detail: detail.data, busy: false });
        await reload();
        return { ok: true, message: response.message, error: null };
      } catch (error) {
        patchState(store, { busy: false });
        return refused(error);
      }
    };

    return {
      load: async (filters: NsoOrderFilters = store.filters()): Promise<void> => {
        patchState(store, { loading: true, error: null, filters });
        try {
          await reload();
          patchState(store, { loading: false });
        } catch (error) {
          patchState(store, { loading: false, error: refusalText(error) });
        }
      },

      loadSummary: async (): Promise<void> => {
        try {
          const summary = await firstValueFrom(api.getNsoSummary());
          patchState(store, { summary: summary.data });
        } catch {
          // The counters are an extra: the list still works.
        }
      },

      open: async (id: string): Promise<void> => {
        patchState(store, { detailLoading: true, error: null });
        try {
          const response = await firstValueFrom(api.getNsoOrder(id));
          patchState(store, { detail: response.data, detailLoading: false });
        } catch (error) {
          patchState(store, { detailLoading: false, error: refusalText(error) });
        }
      },

      closeDetail: (): void => patchState(store, { detail: null }),

      importOrder: async (
        payload: NsoImportPayload,
      ): Promise<PaOutcome & { order: NsoOrder | null }> => {
        patchState(store, { busy: true });
        try {
          const response = await firstValueFrom(api.importNsoOrder(payload));
          patchState(store, { detail: response.data, busy: false });
          await reload();
          return { ok: true, message: response.message, error: null, order: response.data };
        } catch (error) {
          patchState(store, { busy: false });
          return { ...refused(error), order: null };
        }
      },

      resolve: (id: string, payload: NsoResolvePayload): Promise<PaOutcome> =>
        write(id, () => firstValueFrom(api.resolveNsoOrder(id, payload))),

      respond: (id: string, payload: NsoRespondPayload): Promise<PaOutcome> =>
        write(id, () => firstValueFrom(api.respondNsoOrder(id, payload))),

      /** Generates the PA invoice of an accepted order; the id of the invoice is returned to navigate to it. */
      generateInvoice: async (id: string): Promise<PaOutcome & { invoiceId: string | null }> => {
        patchState(store, { busy: true });
        try {
          const response = await firstValueFrom(api.invoiceNsoOrder(id));
          patchState(store, { detail: null, busy: false });
          await reload();
          return {
            ok: true,
            message: response.message,
            error: null,
            invoiceId: response.data.invoice.id,
          };
        } catch (error) {
          patchState(store, { busy: false });
          return { ...refused(error), invoiceId: null };
        }
      },
    };
  }),
);
