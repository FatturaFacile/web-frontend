import { computed, inject, Service, signal } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  AccountingApiService,
  BankAccountResource,
  BankImportApiService,
  BsiBatch,
  BsiBatchFilters,
  BsiBatchLine,
  BsiBatchLineFilters,
  BsiCommitRequest,
  BsiFileFormat,
  BsiInspectResult,
  BsiMeta,
  BsiNumberFormat,
  BsiOverride,
  BsiPageMeta,
  BsiParserConfig,
  BsiPreview,
  BsiPreviewRequest,
  BsiProfile,
  BsiProfileClonePayload,
  BsiProfileDocument,
  BsiProfileFilters,
  BsiProfilePayload,
  BsiRule,
  BsiRuleFilters,
  BsiRulePayload,
  ChartOfAccount,
  TreasuryApiService,
} from '@core';
import { downloadBlob } from '@shared';
import {
  applySuggested,
  attempt,
  BSI_OK,
  BsiOutcome,
  cleanParserConfig,
  defaultParserConfig,
  exportFileName,
  failureOf,
  FALLBACK_NUMBER_FORMATS,
  fileRefusal,
  formatOfFileName,
  isTabularFile,
  missingMappingFields,
  MAX_FILE_BYTES,
  overridesList,
  mergeOverride,
  withDefaults,
} from './bank-import.util';

// --- Lookups ---

/** Cached lookups shared by the pages: the meta of the engine, the bank accounts and the chart of accounts. */
@Service()
export class BankImportLookup {
  private readonly bankImportApi = inject(BankImportApiService);
  private readonly treasuryApi = inject(TreasuryApiService);
  private readonly accountingApi = inject(AccountingApiService);

  readonly meta = signal<BsiMeta | null>(null);
  readonly bankAccounts = signal<BankAccountResource[]>([]);
  readonly glAccounts = signal<ChartOfAccount[]>([]);
  readonly numberFormats = computed<readonly BsiNumberFormat[]>(() => {
    const formats = this.meta()?.number_formats ?? [];
    return formats.length > 0 ? formats : FALLBACK_NUMBER_FORMATS;
  });
  readonly maxFileBytes = computed(() => {
    const kb = this.meta()?.max_file_kb;
    return kb ? kb * 1024 : MAX_FILE_BYTES;
  });
  readonly maxSamples = computed(() => this.meta()?.regex?.max_samples ?? 500);

  private metaLoaded = false;
  private accountsLoaded = false;
  private glLoaded = false;

  loadMeta(force = false): void {
    if (this.metaLoaded && !force) {
      return;
    }
    this.metaLoaded = true;
    this.bankImportApi.getMeta().subscribe({
      next: (res) => this.meta.set(res.data),
      error: () => (this.metaLoaded = false),
    });
  }

  loadBankAccounts(force = false): void {
    if (this.accountsLoaded && !force) {
      return;
    }
    this.accountsLoaded = true;
    this.treasuryApi.getBankAccounts().subscribe({
      next: (res) => this.bankAccounts.set(res.data ?? []),
      error: () => (this.accountsLoaded = false),
    });
  }

  loadGlAccounts(force = false): void {
    if (this.glLoaded && !force) {
      return;
    }
    this.glLoaded = true;
    this.accountingApi.getAccounts({ per_page: 500 }).subscribe({
      next: (res) => this.glAccounts.set(res.data ?? []),
      error: () => (this.glLoaded = false),
    });
  }

  loadAll(): void {
    this.loadMeta();
    this.loadBankAccounts();
    this.loadGlAccounts();
  }

  bankAccountLabel(id: string | null | undefined): string {
    const account = this.bankAccounts().find((candidate) => candidate.id === id);
    return account ? `${account.bank_name} ${account.iban}` : (id ?? '');
  }

  glAccountLabel(id: string | null | undefined): string {
    const account = this.glAccounts().find((candidate) => candidate.id === id);
    return account ? `${account.account_code} ${account.name}` : '';
  }
}

// --- Wizard ---

export const WIZARD_STEPS = ['source', 'mapper', 'rules', 'preview'] as const;
export type WizardStep = (typeof WIZARD_STEPS)[number];

export interface WizardState {
  step: number;
  file: File | null;
  bankAccountId: string | null;
  profile: BsiProfile | null;
  format: BsiFileFormat | 'auto';
  /** Reader settings edited in the mapper; null while the settings of the profile apply untouched. */
  parserConfig: BsiParserConfig | null;
  inspect: BsiInspectResult | null;
  inspectBusy: boolean;
  preview: BsiPreview | null;
  previewBusy: boolean;
  /** The preview was computed before the last change of the file, settings or overrides. */
  previewStale: boolean;
  /** Manual changes of the lines, keyed by line number. */
  overrides: Record<number, BsiOverride>;
  balanceTolerance: string | null;
  allowBalanceDiscrepancy: boolean;
  allowAccountMismatch: boolean;
  commitBusy: boolean;
  committed: BsiBatch | null;
  /** Refusal of the last inspect, preview or commit. */
  problem: BsiOutcome | null;
}

export const INITIAL_WIZARD_STATE: WizardState = {
  step: 0,
  file: null,
  bankAccountId: null,
  profile: null,
  format: 'auto',
  parserConfig: null,
  inspect: null,
  inspectBusy: false,
  preview: null,
  previewBusy: false,
  previewStale: false,
  overrides: {},
  balanceTolerance: null,
  allowBalanceDiscrepancy: false,
  allowAccountMismatch: false,
  commitBusy: false,
  committed: null,
  problem: null,
};

/** State of the four step import wizard. The file stays in the store: nothing is sent until an API call is made. */
export const BankImportWizardStore = signalStore(
  { providedIn: 'root' },
  withState<WizardState>(INITIAL_WIZARD_STATE),
  withComputed((store) => ({
    isTabular: computed(() => {
      const file = store.file();
      return file ? isTabularFile(file.name, store.profile()?.file_format ?? null) : false;
    }),
    /** The reader settings the mapper shows: the edited ones, the ones of the profile or the defaults. */
    effectiveConfig: computed<BsiParserConfig>(
      () => store.parserConfig() ?? withDefaults(store.profile()?.parser_config),
    ),
    profileId: computed(() => store.profile()?.id ?? null),
    overridesCount: computed(() => Object.keys(store.overrides()).length),
    sourceReady: computed(() => {
      const file = store.file();
      return !!file && !!store.bankAccountId() && fileRefusal(file) === null;
    }),
    lines: computed(() => store.preview()?.lines ?? []),
    importable: computed(() => store.preview()?.totals.importable ?? 0),
  })),
  withComputed((store) => ({
    mappingMissing: computed(() =>
      store.isTabular() ? missingMappingFields(store.effectiveConfig()) : [],
    ),
  })),
  withMethods((store, api = inject(BankImportApiService)) => {
    /** What the reader settings should be when the API is asked: sent only when the user touched them. */
    const configToSend = (): BsiParserConfig | null => {
      const config = store.parserConfig();
      return config ? cleanParserConfig(config) : null;
    };

    const requestOf = (): BsiPreviewRequest | null => {
      const file = store.file();
      const accountId = store.bankAccountId();
      if (!file || !accountId) {
        return null;
      }
      return {
        file,
        bank_account_id: accountId,
        profile_id: store.profile()?.id ?? null,
        format: store.format(),
        parser_config: configToSend(),
        balance_tolerance: store.balanceTolerance(),
        overrides: overridesList(store.overrides()),
      };
    };

    const commitOf = (): BsiCommitRequest | null => {
      const request = requestOf();
      return request
        ? {
            ...request,
            allow_balance_discrepancy: store.allowBalanceDiscrepancy(),
            allow_account_mismatch: store.allowAccountMismatch(),
          }
        : null;
    };

    const invalidatePreview = (): Partial<WizardState> => ({
      previewStale: store.preview() !== null,
    });

    return {
      goTo: (step: number): void => {
        patchState(store, { step: Math.max(0, Math.min(step, WIZARD_STEPS.length - 1)) });
      },

      next: (): void => {
        patchState(store, { step: Math.min(store.step() + 1, WIZARD_STEPS.length - 1) });
      },

      back: (): void => {
        patchState(store, { step: Math.max(store.step() - 1, 0) });
      },

      reset: (): void => {
        patchState(store, { ...INITIAL_WIZARD_STATE, overrides: {} });
      },

      setFile: (file: File | null): void => {
        patchState(store, {
          file,
          format: file ? formatOfFileName(file.name) : 'auto',
          inspect: null,
          preview: null,
          previewStale: false,
          overrides: {},
          committed: null,
          problem: null,
          allowBalanceDiscrepancy: false,
          allowAccountMismatch: false,
        });
      },

      setBankAccount: (id: string | null): void => {
        patchState(store, { bankAccountId: id, ...invalidatePreview(), problem: null });
      },

      /** Chooses a saved profile or a system preset; null is "auto-detect / custom". */
      selectProfile: (profile: BsiProfile | null): void => {
        patchState(store, {
          profile,
          parserConfig: null,
          inspect: null,
          overrides: {},
          ...invalidatePreview(),
          problem: null,
        });
      },

      setFormat: (format: BsiFileFormat | 'auto'): void => {
        patchState(store, { format, ...invalidatePreview() });
      },

      /** The rules changed: the preview shown does not reflect them. */
      markStale: (): void => {
        patchState(store, invalidatePreview());
      },

      setBalanceTolerance: (tolerance: string | null): void => {
        patchState(store, { balanceTolerance: tolerance, ...invalidatePreview() });
      },

      /** Changes some reader settings; the other ones stay as they are. */
      patchConfig: (patch: Partial<BsiParserConfig>): void => {
        patchState(store, {
          parserConfig: { ...store.effectiveConfig(), ...patch },
          ...invalidatePreview(),
        });
      },

      setConfig: (config: BsiParserConfig): void => {
        patchState(store, { parserConfig: config, ...invalidatePreview() });
      },

      /** Applies the mapping the API suggested for the inspected file. */
      autoMap: (): void => {
        const inspect = store.inspect();
        if (!inspect) {
          return;
        }
        patchState(store, {
          parserConfig: applySuggested(store.effectiveConfig(), inspect.suggested),
          ...invalidatePreview(),
        });
      },

      /** Reads the first rows of the file with the current reader settings (spreadsheets and delimited text). */
      runInspect: async (): Promise<BsiOutcome> => {
        const file = store.file();
        if (!file) {
          return BSI_OK;
        }
        patchState(store, { inspectBusy: true, problem: null });
        const config = configToSend() ?? store.profile()?.parser_config ?? null;
        try {
          const res = await firstValueFrom(api.inspect(file, config));
          const firstTime = store.parserConfig() === null && store.profile() === null;
          patchState(store, {
            inspect: res.data,
            inspectBusy: false,
            // Without a profile the suggested mapping is the starting point of the mapper.
            ...(firstTime
              ? {
                  parserConfig: applySuggested(
                    { ...defaultParserConfig(), delimiter: 'auto', encoding: 'auto' },
                    res.data.suggested,
                  ),
                }
              : {}),
          });
          return BSI_OK;
        } catch (error) {
          const outcome = failureOf(error);
          patchState(store, { inspectBusy: false, inspect: null, problem: outcome });
          return outcome;
        }
      },

      runPreview: async (): Promise<BsiOutcome> => {
        const request = requestOf();
        if (!request) {
          return BSI_OK;
        }
        patchState(store, { previewBusy: true, problem: null });
        try {
          const res = await firstValueFrom(api.preview(request));
          patchState(store, { preview: res.data, previewBusy: false, previewStale: false });
          return BSI_OK;
        } catch (error) {
          const outcome = failureOf(error);
          patchState(store, { previewBusy: false, problem: outcome });
          return outcome;
        }
      },

      /** Changes the way one line is handled; the preview is refreshed by the caller (`runPreview`). */
      setOverride: (patch: BsiOverride): void => {
        patchState(store, {
          overrides: mergeOverride(store.overrides(), patch),
          previewStale: true,
        });
      },

      clearOverride: (lineNumber: number): void => {
        const next = { ...store.overrides() };
        delete next[lineNumber];
        patchState(store, { overrides: next, previewStale: true });
      },

      clearOverrides: (): void => {
        patchState(store, { overrides: {}, previewStale: store.preview() !== null });
      },

      setAllowBalanceDiscrepancy: (allow: boolean): void => {
        patchState(store, { allowBalanceDiscrepancy: allow });
      },

      setAllowAccountMismatch: (allow: boolean): void => {
        patchState(store, { allowAccountMismatch: allow });
      },

      /** Body of the commit call: the preview request plus the confirmations. */
      commitRequest: commitOf,

      previewRequest: requestOf,

      commit: async (): Promise<BsiOutcome> => {
        const request = commitOf();
        if (!request) {
          return BSI_OK;
        }
        patchState(store, { commitBusy: true, problem: null });
        try {
          const res = await firstValueFrom(api.commit(request));
          patchState(store, { committed: res.data, commitBusy: false });
          return BSI_OK;
        } catch (error) {
          const outcome = failureOf(error);
          patchState(store, { commitBusy: false, problem: outcome });
          return outcome;
        }
      },

      clearProblem: (): void => {
        patchState(store, { problem: null });
      },
    };
  }),
);

// --- Profiles ---

export interface ProfilesState {
  profiles: BsiProfile[];
  loading: boolean;
  busy: boolean;
  problem: BsiOutcome | null;
}

/** Profiles of the engine: the system presets and the profiles of the company. Provide it per page. */
export const BankImportProfilesStore = signalStore(
  withState<ProfilesState>({ profiles: [], loading: false, busy: false, problem: null }),
  withComputed((store) => ({
    presets: computed(() => store.profiles().filter((profile) => profile.is_system_preset)),
    own: computed(() => store.profiles().filter((profile) => !profile.is_system_preset)),
  })),
  withMethods((store, api = inject(BankImportApiService)) => {
    const write = async (work: () => Promise<unknown>): Promise<BsiOutcome> => {
      patchState(store, { busy: true, problem: null });
      const outcome = await attempt(work);
      patchState(store, { busy: false, problem: outcome.ok ? null : outcome });
      return outcome;
    };

    const load = async (filters: BsiProfileFilters = {}): Promise<void> => {
      patchState(store, { loading: true });
      try {
        const res = await firstValueFrom(api.listProfiles(filters));
        patchState(store, { profiles: res.data ?? [], loading: false });
      } catch (error) {
        patchState(store, { loading: false, problem: failureOf(error) });
      }
    };

    return {
      load,

      save: async (payload: BsiProfilePayload, id: string | null = null): Promise<BsiOutcome> => {
        let saved: BsiProfile | null = null;
        const outcome = await write(async () => {
          const res = await firstValueFrom(
            id ? api.updateProfile(id, payload) : api.createProfile(payload),
          );
          saved = res.data;
        });
        if (outcome.ok && saved) {
          const profile: BsiProfile = saved;
          patchState(store, {
            profiles: id
              ? store.profiles().map((candidate) => (candidate.id === id ? profile : candidate))
              : [...store.profiles(), profile],
          });
        }
        return outcome;
      },

      remove: async (id: string): Promise<BsiOutcome> => {
        const outcome = await write(() => firstValueFrom(api.deleteProfile(id)));
        if (outcome.ok) {
          patchState(store, { profiles: store.profiles().filter((profile) => profile.id !== id) });
        }
        return outcome;
      },

      clone: async (id: string, payload: BsiProfileClonePayload = {}): Promise<BsiOutcome> => {
        let cloned: BsiProfile | null = null;
        const outcome = await write(async () => {
          cloned = (await firstValueFrom(api.cloneProfile(id, payload))).data;
        });
        if (outcome.ok && cloned) {
          patchState(store, { profiles: [...store.profiles(), cloned] });
        }
        return outcome;
      },

      /** Downloads the portable document of a profile as a JSON file. */
      exportToFile: async (id: string): Promise<BsiOutcome> =>
        write(async () => {
          const res = await firstValueFrom(api.exportProfile(id));
          const blob = new Blob([JSON.stringify(res.data, null, 2)], {
            type: 'application/json',
          });
          downloadBlob(blob, exportFileName(res.data));
        }),

      importDocument: async (document: BsiProfileDocument): Promise<BsiOutcome> => {
        let imported: BsiProfile | null = null;
        const outcome = await write(async () => {
          imported = (await firstValueFrom(api.importProfile(document))).data;
        });
        if (outcome.ok && imported) {
          patchState(store, { profiles: [...store.profiles(), imported] });
        }
        return outcome;
      },

      clearProblem: (): void => patchState(store, { problem: null }),
    };
  }),
);

// --- Rules ---

export interface RulesState {
  rules: BsiRule[];
  profileId: string | null;
  loading: boolean;
  busy: boolean;
  problem: BsiOutcome | null;
}

/** Rules of one profile (or the rules without a profile). Provide it per page. */
export const BankImportRulesStore = signalStore(
  withState<RulesState>({
    rules: [],
    profileId: null,
    loading: false,
    busy: false,
    problem: null,
  }),
  withMethods((store, api = inject(BankImportApiService)) => {
    const write = async (work: () => Promise<unknown>): Promise<BsiOutcome> => {
      patchState(store, { busy: true, problem: null });
      const outcome = await attempt(work);
      patchState(store, { busy: false, problem: outcome.ok ? null : outcome });
      return outcome;
    };

    const load = async (profileId: string | null = store.profileId()): Promise<void> => {
      const filters: BsiRuleFilters = { profile_id: profileId ?? 'none' };
      patchState(store, { profileId, loading: true });
      try {
        const res = await firstValueFrom(api.listRules(filters));
        patchState(store, {
          rules: [...(res.data ?? [])].sort((left, right) => left.priority - right.priority),
          loading: false,
        });
      } catch (error) {
        patchState(store, { loading: false, problem: failureOf(error) });
      }
    };

    return {
      load,

      save: async (payload: BsiRulePayload, id: string | null = null): Promise<BsiOutcome> => {
        const outcome = await write(() =>
          firstValueFrom(id ? api.updateRule(id, payload) : api.createRule(payload)),
        );
        if (outcome.ok) {
          await load();
        }
        return outcome;
      },

      toggle: async (rule: BsiRule, active: boolean): Promise<BsiOutcome> => {
        const outcome = await write(() =>
          firstValueFrom(api.updateRule(rule.id, { is_active: active })),
        );
        if (outcome.ok) {
          patchState(store, {
            rules: store
              .rules()
              .map((candidate) =>
                candidate.id === rule.id ? { ...candidate, is_active: active } : candidate,
              ),
          });
        }
        return outcome;
      },

      remove: async (id: string): Promise<BsiOutcome> => {
        const outcome = await write(() => firstValueFrom(api.deleteRule(id)));
        if (outcome.ok) {
          patchState(store, { rules: store.rules().filter((rule) => rule.id !== id) });
        }
        return outcome;
      },

      /** Persists a new order: the list changes at once and is restored when the API refuses. */
      reorder: async (ids: string[]): Promise<BsiOutcome> => {
        const previous = store.rules();
        const byId = new Map(previous.map((rule) => [rule.id, rule] as const));
        const reordered = ids
          .map((id) => byId.get(id))
          .filter((rule): rule is BsiRule => rule !== undefined);
        patchState(store, { rules: reordered });
        const outcome = await write(() => firstValueFrom(api.reorderRules(ids)));
        if (!outcome.ok) {
          patchState(store, { rules: previous });
        } else {
          await load();
        }
        return outcome;
      },

      clearProblem: (): void => patchState(store, { problem: null }),
    };
  }),
);

// --- Batches (history) ---

export interface BatchesState {
  batches: BsiBatch[];
  meta: BsiPageMeta | null;
  filters: BsiBatchFilters;
  loading: boolean;
  selected: BsiBatch | null;
  lines: BsiBatchLine[];
  linesMeta: BsiPageMeta | null;
  lineFilters: BsiBatchLineFilters;
  linesLoading: boolean;
  problem: BsiOutcome | null;
}

export const BATCH_PAGE_SIZE = 20;

/** Import history: the batches and the lines of the selected one. Provide it per page. */
export const BankImportBatchesStore = signalStore(
  withState<BatchesState>({
    batches: [],
    meta: null,
    filters: { page: 1, per_page: BATCH_PAGE_SIZE },
    loading: false,
    selected: null,
    lines: [],
    linesMeta: null,
    lineFilters: { page: 1, per_page: BATCH_PAGE_SIZE },
    linesLoading: false,
    problem: null,
  }),
  withMethods((store, api = inject(BankImportApiService)) => {
    const load = async (patch: Partial<BsiBatchFilters> = {}): Promise<void> => {
      const filters = { ...store.filters(), ...patch };
      patchState(store, { filters, loading: true, problem: null });
      try {
        const res = await firstValueFrom(api.listBatches(filters));
        patchState(store, { batches: res.data ?? [], meta: res.meta, loading: false });
      } catch (error) {
        patchState(store, { loading: false, problem: failureOf(error) });
      }
    };

    const loadLines = async (patch: Partial<BsiBatchLineFilters> = {}): Promise<void> => {
      const batch = store.selected();
      if (!batch) {
        return;
      }
      const lineFilters = { ...store.lineFilters(), ...patch };
      patchState(store, { lineFilters, linesLoading: true });
      try {
        const res = await firstValueFrom(api.listBatchLines(batch.id, lineFilters));
        patchState(store, { lines: res.data ?? [], linesMeta: res.meta, linesLoading: false });
      } catch (error) {
        patchState(store, { linesLoading: false, problem: failureOf(error) });
      }
    };

    return {
      load,
      loadLines,

      /** Changes a filter and goes back to the first page. */
      filter: (patch: Partial<BsiBatchFilters>): Promise<void> => load({ ...patch, page: 1 }),

      select: async (batch: BsiBatch | null): Promise<void> => {
        patchState(store, {
          selected: batch,
          lines: [],
          linesMeta: null,
          lineFilters: { page: 1, per_page: BATCH_PAGE_SIZE },
        });
        if (batch) {
          await loadLines();
        }
      },

      filterLines: (patch: Partial<BsiBatchLineFilters>): Promise<void> =>
        loadLines({ ...patch, page: 1 }),
    };
  }),
);
