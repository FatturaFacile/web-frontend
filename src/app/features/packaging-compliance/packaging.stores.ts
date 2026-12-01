import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { rxMethod } from '@ngrx/signals/rxjs-interop';
import { debounceTime, firstValueFrom, from, pipe, switchMap, tap } from 'rxjs';
import {
  PackagingComplianceApiService,
  PkgBalance,
  PkgContainer,
  PkgContainerSuggestion,
  PkgDdtPackaging,
  PkgDeclaration,
  PkgDeclarationFilters,
  PkgDeclarationPayload,
  PkgEstimate,
  PkgExportFormat,
  PkgInvoicePackaging,
  PkgLedgerFilters,
  PkgMovementPayload,
  PkgOptions,
  PkgPageMeta,
  PkgPartnerStatement,
  PkgReconcilePayload,
  PkgReconcileResult,
  PkgTariff,
  PkgTariffFilters,
} from '@core';
import {
  containerPayloadOf,
  isoDate,
  isRowActive,
  optionsOf,
  PkgContainerForm,
  PkgProblem,
  PkgProfileForm,
  PkgSpecRow,
  PkgTariffForm,
  problemOf,
  profileFormOf,
  profilePayloadOf,
  rowsOf,
  specsOf,
  tariffPayloadOf,
  weightPreview,
} from './packaging.util';

/** Outcome of a write: the screens show the localised refusal of the API instead of throwing into the template. */
export interface PkgOutcome {
  ok: boolean;
  problem: PkgProblem | null;
}

export const PKG_OK: PkgOutcome = { ok: true, problem: null };

async function attempt(work: () => Promise<unknown>): Promise<PkgOutcome> {
  try {
    await work();
    return PKG_OK;
  } catch (error) {
    return { ok: false, problem: problemOf(error) };
  }
}

/** Debounce of the live estimate while the user types in the configurator. */
export const ESTIMATE_DEBOUNCE_MS = 400;

// --- Options (shared by every screen of the module) ---

export interface PkgOptionsState {
  options: PkgOptions | null;
  loading: boolean;
  error: PkgProblem | null;
}

/** `GET packaging/options` is loaded once: country, enumeration values, tariff codes and the container master. */
export const PackagingOptionsStore = signalStore(
  { providedIn: 'root' },
  withState<PkgOptionsState>({ options: null, loading: false, error: null }),
  withComputed((store) => ({
    country: computed(() => store.options()?.country ?? null),
    currency: computed(() => store.options()?.currency ?? 'EUR'),
    activeContainers: computed(() =>
      (store.options()?.containers ?? []).filter((container) => container.is_active),
    ),
  })),
  withMethods((store, api = inject(PackagingComplianceApiService)) => ({
    load: async (force = false): Promise<void> => {
      if ((store.options() !== null && !force) || store.loading()) {
        return;
      }
      patchState(store, { loading: true, error: null });
      try {
        const response = await firstValueFrom(api.getOptions());
        patchState(store, { options: optionsOf(response.data), loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: problemOf(error) });
      }
    },
    /** Keeps the container list of the options in step with the container master after a write. */
    syncContainers: (containers: PkgContainer[]): void => {
      const current = store.options();
      if (current !== null) {
        patchState(store, { options: { ...current, containers } });
      }
    },
  })),
);

// --- Packaging specification of a product ---

export interface PkgSpecState {
  productId: string | null;
  rows: PkgSpecRow[];
  quantity: number;
  estimate: PkgEstimate | null;
  estimating: boolean;
  estimateError: PkgProblem | null;
  loading: boolean;
  saving: boolean;
  dirty: boolean;
  error: PkgProblem | null;
}

/** Configurator of the packaging levels of a product with the live weight and contribution estimate. */
export const PackagingSpecStore = signalStore(
  withState<PkgSpecState>({
    productId: null,
    rows: [],
    quantity: 1,
    estimate: null,
    estimating: false,
    estimateError: null,
    loading: false,
    saving: false,
    dirty: false,
    error: null,
  }),
  withComputed((store) => ({
    /** Local weight while the server estimate is on its way; the estimate of the server replaces it. */
    preview: computed(() => weightPreview(store.rows(), store.quantity())),
    activeRows: computed(() => store.rows().filter(isRowActive)),
  })),
  withMethods(
    (
      store,
      api = inject(PackagingComplianceApiService),
      options = inject(PackagingOptionsStore),
    ) => {
      const runEstimate = async (): Promise<void> => {
        const productId = store.productId();
        if (productId === null || store.quantity() <= 0) {
          patchState(store, { estimate: null, estimating: false });
          return;
        }
        patchState(store, { estimating: true, estimateError: null });
        try {
          const response = await firstValueFrom(
            api.estimate({
              product_id: productId,
              quantity: store.quantity(),
              date: isoDate(new Date()),
              levels: specsOf(store.rows()),
            }),
          );
          patchState(store, { estimate: response.data, estimating: false });
        } catch (error) {
          patchState(store, { estimating: false, estimateError: problemOf(error) });
        }
      };

      const scheduleEstimate = rxMethod<void>(
        pipe(
          debounceTime(ESTIMATE_DEBOUNCE_MS),
          tap(() => patchState(store, { estimating: true })),
          switchMap(() => from(runEstimate())),
        ),
      );

      return {
        load: async (productId: string): Promise<void> => {
          patchState(store, {
            productId,
            loading: true,
            error: null,
            estimate: null,
            dirty: false,
          });
          try {
            await options.load();
            const response = await firstValueFrom(api.getSpec(productId));
            patchState(store, {
              rows: rowsOf(options.options()?.levels ?? [], response.data.levels),
              loading: false,
            });
            await runEstimate();
          } catch (error) {
            patchState(store, { loading: false, error: problemOf(error) });
          }
        },
        patchRow: (level: string, changes: Partial<PkgSpecRow>): void => {
          patchState(store, {
            rows: store.rows().map((row) => (row.level === level ? { ...row, ...changes } : row)),
            dirty: true,
          });
          scheduleEstimate();
        },
        setQuantity: (quantity: number | null): void => {
          patchState(store, { quantity: quantity ?? 0 });
          scheduleEstimate();
        },
        runEstimate,
        save: async (): Promise<PkgOutcome> => {
          const productId = store.productId();
          if (productId === null) {
            return PKG_OK;
          }
          patchState(store, { saving: true });
          const outcome = await attempt(async () => {
            const response = await firstValueFrom(api.saveSpec(productId, specsOf(store.rows())));
            patchState(store, {
              rows: rowsOf(options.options()?.levels ?? [], response.data.levels),
              dirty: false,
            });
          });
          patchState(store, { saving: false });
          if (outcome.ok) {
            await runEstimate();
          }
          return outcome;
        },
      };
    },
  ),
);

// --- Environmental profile of a partner ---

export interface PkgProfileState {
  contactId: string | null;
  form: PkgProfileForm;
  loading: boolean;
  saving: boolean;
  error: PkgProblem | null;
}

export const PackagingProfileStore = signalStore(
  withState<PkgProfileState>({
    contactId: null,
    form: profileFormOf(null),
    loading: false,
    saving: false,
    error: null,
  }),
  withMethods((store, api = inject(PackagingComplianceApiService)) => ({
    load: async (contactId: string): Promise<void> => {
      patchState(store, { contactId, loading: true, error: null });
      try {
        const response = await firstValueFrom(api.getProfile(contactId));
        patchState(store, { form: profileFormOf(response.data), loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: problemOf(error) });
      }
    },
    patchForm: (changes: Partial<PkgProfileForm>): void =>
      patchState(store, { form: { ...store.form(), ...changes } }),
    save: async (): Promise<PkgOutcome> => {
      const contactId = store.contactId();
      if (contactId === null) {
        return PKG_OK;
      }
      patchState(store, { saving: true });
      const outcome = await attempt(async () => {
        const response = await firstValueFrom(
          api.saveProfile(contactId, profilePayloadOf(store.form())),
        );
        patchState(store, { form: profileFormOf(response.data) });
      });
      patchState(store, { saving: false });
      return outcome;
    },
  })),
);

// --- Packaging panel of a delivery note ---

export interface PkgDdtState {
  deliveryNoteId: string | null;
  panel: PkgDdtPackaging | null;
  suggestions: PkgContainerSuggestion[];
  loading: boolean;
  saving: boolean;
  error: PkgProblem | null;
}

export const PackagingDdtStore = signalStore(
  withState<PkgDdtState>({
    deliveryNoteId: null,
    panel: null,
    suggestions: [],
    loading: false,
    saving: false,
    error: null,
  }),
  withMethods((store, api = inject(PackagingComplianceApiService)) => {
    const reload = async (): Promise<void> => {
      const id = store.deliveryNoteId();
      if (id === null) {
        return;
      }
      const response = await firstValueFrom(api.getDdtPackaging(id));
      patchState(store, { panel: response.data });
    };
    return {
      load: async (deliveryNoteId: string): Promise<void> => {
        patchState(store, { deliveryNoteId, loading: true, error: null });
        try {
          await reload();
          patchState(store, { loading: false });
        } catch (error) {
          patchState(store, { loading: false, error: problemOf(error) });
        }
      },
      loadSuggestions: (): Promise<PkgOutcome> =>
        attempt(async () => {
          const id = store.deliveryNoteId();
          if (id !== null) {
            const response = await firstValueFrom(api.getDdtSuggestions(id));
            patchState(store, { suggestions: response.data.containers });
          }
        }),
      recordMovement: async (payload: PkgMovementPayload): Promise<PkgOutcome> => {
        patchState(store, { saving: true });
        const outcome = await attempt(async () => {
          await firstValueFrom(api.recordMovement(payload));
          await reload();
        });
        patchState(store, { saving: false });
        return outcome;
      },
    };
  }),
);

// --- Packaging panel of an invoice ---

export interface PkgInvoiceState {
  invoiceId: string | null;
  panel: PkgInvoicePackaging | null;
  loading: boolean;
  recalculating: boolean;
  error: PkgProblem | null;
}

export const PackagingInvoiceStore = signalStore(
  withState<PkgInvoiceState>({
    invoiceId: null,
    panel: null,
    loading: false,
    recalculating: false,
    error: null,
  }),
  withComputed((store) => ({
    canRecalculate: computed(() => store.panel()?.can_recalculate === true),
    isEmpty: computed(() => {
      const panel = store.panel();
      return (
        panel === null || (panel.contributions.length === 0 && panel.deposit_lines.length === 0)
      );
    }),
  })),
  withMethods((store, api = inject(PackagingComplianceApiService)) => ({
    load: async (invoiceId: string): Promise<void> => {
      patchState(store, { invoiceId, loading: true, error: null });
      try {
        const response = await firstValueFrom(api.getInvoicePackaging(invoiceId));
        patchState(store, { panel: response.data, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: problemOf(error) });
      }
    },
    recalculate: async (): Promise<PkgOutcome> => {
      const id = store.invoiceId();
      if (id === null || !store.canRecalculate()) {
        return PKG_OK;
      }
      patchState(store, { recalculating: true });
      const outcome = await attempt(async () => {
        const response = await firstValueFrom(api.recalculateInvoice(id));
        patchState(store, { panel: response.data });
      });
      patchState(store, { recalculating: false });
      return outcome;
    },
  })),
);

// --- Returnable packaging dashboard ---

export interface PkgReturnablesFilters {
  partnerRole: string | null;
  containerKind: string | null;
  containerTypeId: string | null;
  overdueOnly: boolean;
  search: string;
}

export const DEFAULT_RETURNABLES_FILTERS: PkgReturnablesFilters = {
  partnerRole: null,
  containerKind: null,
  containerTypeId: null,
  overdueOnly: false,
  search: '',
};

export interface PkgReturnablesState {
  filters: PkgReturnablesFilters;
  balances: PkgBalance[];
  meta: PkgPageMeta | null;
  loading: boolean;
  error: PkgProblem | null;
  statement: PkgPartnerStatement | null;
  statementOpen: boolean;
  loadingStatement: boolean;
  saving: boolean;
  reconciling: boolean;
  reconcileResult: PkgReconcileResult | null;
}

/** Page size of the balances: the dashboard shows every partner balance and filters the text search in the browser. */
export const BALANCES_PAGE_SIZE = 500;

/** Server filters of the balances and ledger from the filters of the dashboard (the text search stays in the browser). */
export function ledgerFiltersOf(filters: PkgReturnablesFilters): PkgLedgerFilters {
  return {
    partner_role: filters.partnerRole ?? undefined,
    container_kind: filters.containerKind ?? undefined,
    container_type_id: filters.containerTypeId ?? undefined,
    overdue: filters.overdueOnly ? 1 : undefined,
    per_page: BALANCES_PAGE_SIZE,
  };
}

export const ReturnablesStore = signalStore(
  withState<PkgReturnablesState>({
    filters: { ...DEFAULT_RETURNABLES_FILTERS },
    balances: [],
    meta: null,
    loading: false,
    error: null,
    statement: null,
    statementOpen: false,
    loadingStatement: false,
    saving: false,
    reconciling: false,
    reconcileResult: null,
  }),
  withComputed((store) => ({
    rows: computed(() => {
      const term = store.filters().search.trim().toLowerCase();
      return term === ''
        ? store.balances()
        : store.balances().filter((row) => row.partner_name.toLowerCase().includes(term));
    }),
  })),
  withComputed((store) => ({
    totals: computed(() => {
      const rows = store.rows();
      return {
        openQty: rows.reduce((sum, row) => sum + row.open_qty, 0),
        depositHeld: rows.reduce((sum, row) => sum + row.deposit_held, 0),
        overdueQty: rows.reduce((sum, row) => sum + row.overdue_qty, 0),
        overduePartners: new Set(
          rows.filter((row) => row.overdue_qty > 0).map((row) => row.partner_id),
        ).size,
      };
    }),
  })),
  withMethods((store, api = inject(PackagingComplianceApiService)) => {
    const load = async (): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        const response = await firstValueFrom(api.listBalances(ledgerFiltersOf(store.filters())));
        patchState(store, { balances: response.data, meta: response.meta ?? null, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: problemOf(error) });
      }
    };
    const loadStatement = async (partnerId: string): Promise<void> => {
      const response = await firstValueFrom(api.getStatement(partnerId));
      patchState(store, { statement: response.data });
    };

    return {
      load,
      setFilters: (changes: Partial<PkgReturnablesFilters>): void =>
        patchState(store, { filters: { ...store.filters(), ...changes } }),
      resetFilters: (): void => patchState(store, { filters: { ...DEFAULT_RETURNABLES_FILTERS } }),
      openStatement: async (partnerId: string): Promise<void> => {
        patchState(store, { statementOpen: true, loadingStatement: true, statement: null });
        try {
          await loadStatement(partnerId);
        } catch (error) {
          patchState(store, { error: problemOf(error) });
        }
        patchState(store, { loadingStatement: false });
      },
      closeStatement: (): void => patchState(store, { statementOpen: false, statement: null }),
      recordMovement: async (payload: PkgMovementPayload): Promise<PkgOutcome> => {
        patchState(store, { saving: true });
        const outcome = await attempt(async () => {
          await firstValueFrom(api.recordMovement(payload));
          await load();
          if (store.statementOpen() && store.statement()?.partner.id === payload.partner_id) {
            await loadStatement(payload.partner_id);
          }
        });
        patchState(store, { saving: false });
        return outcome;
      },
      reconcile: async (payload: PkgReconcilePayload): Promise<PkgOutcome> => {
        patchState(store, { reconciling: true, reconcileResult: null });
        const outcome = await attempt(async () => {
          const response = await firstValueFrom(api.reconcile(payload));
          patchState(store, { reconcileResult: response.data });
          await load();
        });
        patchState(store, { reconciling: false });
        return outcome;
      },
      clearReconcileResult: (): void => patchState(store, { reconcileResult: null }),
    };
  }),
);

// --- Periodic declarations ---

export interface PkgDeclarationsState {
  filters: PkgDeclarationFilters;
  items: PkgDeclaration[];
  meta: PkgPageMeta | null;
  preview: PkgDeclaration | null;
  loading: boolean;
  previewing: boolean;
  saving: boolean;
  error: PkgProblem | null;
}

export const DeclarationsStore = signalStore(
  withState<PkgDeclarationsState>({
    filters: { per_page: 15, page: 1 },
    items: [],
    meta: null,
    preview: null,
    loading: false,
    previewing: false,
    saving: false,
    error: null,
  }),
  withMethods((store, api = inject(PackagingComplianceApiService)) => {
    const load = async (): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        const response = await firstValueFrom(api.listDeclarations(store.filters()));
        patchState(store, { items: response.data, meta: response.meta ?? null, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: problemOf(error) });
      }
    };
    return {
      load,
      setFilters: (changes: PkgDeclarationFilters): Promise<void> => {
        patchState(store, { filters: { ...store.filters(), page: 1, ...changes } });
        return load();
      },
      goToPage: (page: number): Promise<void> => {
        patchState(store, { filters: { ...store.filters(), page } });
        return load();
      },
      previewDeclaration: async (payload: PkgDeclarationPayload): Promise<PkgOutcome> => {
        patchState(store, { previewing: true, preview: null });
        const outcome = await attempt(async () => {
          const response = await firstValueFrom(api.previewDeclaration(payload));
          patchState(store, { preview: response.data });
        });
        patchState(store, { previewing: false });
        return outcome;
      },
      clearPreview: (): void => patchState(store, { preview: null }),
      saveDraft: async (payload: PkgDeclarationPayload): Promise<PkgOutcome> => {
        patchState(store, { saving: true });
        const outcome = await attempt(async () => {
          await firstValueFrom(api.createDeclaration(payload));
          await load();
        });
        patchState(store, { saving: false });
        return outcome;
      },
      finalize: (id: string): Promise<PkgOutcome> =>
        attempt(async () => {
          await firstValueFrom(api.finalizeDeclaration(id));
          await load();
        }),
      /** The file of an export; the declaration turns EXPORTED on the server, so the list is read again. */
      exportFile: async (
        id: string,
        format: PkgExportFormat,
      ): Promise<{ outcome: PkgOutcome; blob: Blob | null }> => {
        try {
          const blob = await firstValueFrom(api.exportDeclaration(id, format));
          await load();
          return { outcome: PKG_OK, blob };
        } catch (error) {
          return { outcome: { ok: false, problem: problemOf(error) }, blob: null };
        }
      },
    };
  }),
);

// --- Tariff tables ---

export interface PkgTariffsState {
  filters: PkgTariffFilters;
  items: PkgTariff[];
  meta: PkgPageMeta | null;
  loading: boolean;
  saving: boolean;
  error: PkgProblem | null;
}

export const TariffsStore = signalStore(
  withState<PkgTariffsState>({
    filters: { per_page: 20, page: 1 },
    items: [],
    meta: null,
    loading: false,
    saving: false,
    error: null,
  }),
  withMethods((store, api = inject(PackagingComplianceApiService)) => {
    const load = async (): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        const response = await firstValueFrom(api.listTariffs(store.filters()));
        patchState(store, { items: response.data, meta: response.meta ?? null, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: problemOf(error) });
      }
    };
    return {
      load,
      setFilters: (changes: PkgTariffFilters): Promise<void> => {
        patchState(store, { filters: { ...store.filters(), page: 1, ...changes } });
        return load();
      },
      goToPage: (page: number): Promise<void> => {
        patchState(store, { filters: { ...store.filters(), page } });
        return load();
      },
      save: async (form: PkgTariffForm, id: string | null): Promise<PkgOutcome> => {
        patchState(store, { saving: true });
        const outcome = await attempt(async () => {
          await firstValueFrom(api.saveTariff(tariffPayloadOf(form), id));
          await load();
        });
        patchState(store, { saving: false });
        return outcome;
      },
      remove: (id: string): Promise<PkgOutcome> =>
        attempt(async () => {
          await firstValueFrom(api.deleteTariff(id));
          await load();
        }),
    };
  }),
);

// --- Returnable container master ---

export interface PkgContainersState {
  items: PkgContainer[];
  loading: boolean;
  saving: boolean;
  error: PkgProblem | null;
}

export const ContainersStore = signalStore(
  withState<PkgContainersState>({ items: [], loading: false, saving: false, error: null }),
  withMethods(
    (
      store,
      api = inject(PackagingComplianceApiService),
      options = inject(PackagingOptionsStore),
    ) => {
      const load = async (): Promise<void> => {
        patchState(store, { loading: true, error: null });
        try {
          const response = await firstValueFrom(api.listContainers());
          patchState(store, { items: response.data, loading: false });
          options.syncContainers(response.data);
        } catch (error) {
          patchState(store, { loading: false, error: problemOf(error) });
        }
      };
      return {
        load,
        save: async (form: PkgContainerForm, id: string | null): Promise<PkgOutcome> => {
          patchState(store, { saving: true });
          const outcome = await attempt(async () => {
            await firstValueFrom(api.saveContainer(containerPayloadOf(form), id));
            await load();
          });
          patchState(store, { saving: false });
          return outcome;
        },
        remove: (id: string): Promise<PkgOutcome> =>
          attempt(async () => {
            await firstValueFrom(api.deleteContainer(id));
            await load();
          }),
      };
    },
  ),
);
