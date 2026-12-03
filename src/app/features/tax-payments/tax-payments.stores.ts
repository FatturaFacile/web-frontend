import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  F24CompilePayload,
  F24CompileResult,
  TaxF24Delegation,
  F24Filters,
  F24QuietanzaPayload,
  TaxF24Section,
  RavvedimentoInput,
  RavvedimentoSimulation,
  SwissAuthorityLevel,
  SwissPaymentPayload,
  SwissSchedule,
  SwissScheduleFilters,
  SwissSyncPayload,
  TaxCode,
  TaxCredit,
  TaxCreditDrawer,
  TaxCreditPayload,
  TaxF24Line,
  TaxPain001Export,
  TaxPain001Payload,
  TaxPaymentIssue,
  TaxPaymentsApiService,
  TaxPaymentsPageMeta,
  TaxpayerProfile,
  TransmissionChannel,
} from '@core';
import {
  channelFor,
  emptyLine,
  F24Totals,
  isoDate,
  problemOf,
  saveBlob,
  TaxPaymentProblem,
  totalsOf,
} from './tax-payments.util';

/** Outcome of a write: the screens show the localised refusal of the API instead of throwing into the template. */
export interface TaxPaymentOutcome<T = null> {
  ok: boolean;
  problem: TaxPaymentProblem | null;
  value: T | null;
}

async function attempt<T>(work: () => Promise<T>): Promise<TaxPaymentOutcome<T>> {
  try {
    return { ok: true, problem: null, value: await work() };
  } catch (error) {
    return { ok: false, problem: problemOf(error), value: null };
  }
}

function upsert<T extends { id: string }>(items: readonly T[], item: T): T[] {
  return items.some((current) => current.id === item.id)
    ? items.map((current) => (current.id === item.id ? item : current))
    : [item, ...items];
}

// --- F24 list ---

export interface F24ListState {
  items: TaxF24Delegation[];
  meta: TaxPaymentsPageMeta | null;
  loading: boolean;
  error: TaxPaymentProblem | null;
}

/** The F24 delegations with the compile-from-ERP action. */
export const F24ListStore = signalStore(
  withState<F24ListState>({ items: [], meta: null, loading: false, error: null }),
  withComputed((store) => ({
    totalDue: computed(() =>
      store
        .items()
        .filter((item) => item.status !== 'paid_reconciled')
        .reduce((sum, item) => sum + Number(item.final_net_balance), 0),
    ),
    overdueCount: computed(() => {
      const today = isoDate(new Date());
      return store
        .items()
        .filter((item) => item.status !== 'paid_reconciled' && item.payment_due_date < today)
        .length;
    }),
  })),
  withMethods((store, api = inject(TaxPaymentsApiService)) => ({
    async load(filters: F24Filters = {}): Promise<void> {
      patchState(store, { loading: true, error: null });
      try {
        const response = await firstValueFrom(api.listF24(filters));
        patchState(store, { items: response.data, meta: response.meta ?? null, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: problemOf(error) });
      }
    },
    async compile(payload: F24CompilePayload): Promise<TaxPaymentOutcome<F24CompileResult>> {
      const outcome = await attempt(
        async () => (await firstValueFrom(api.compileF24(payload))).data,
      );
      if (outcome.value) {
        patchState(store, { items: upsert(store.items(), outcome.value.f24) });
      }
      return outcome;
    },
    async remove(id: string): Promise<TaxPaymentOutcome> {
      const outcome = await attempt(async () => {
        await firstValueFrom(api.deleteF24(id));
        return null;
      });
      if (outcome.ok) {
        patchState(store, { items: store.items().filter((item) => item.id !== id) });
      }
      return outcome;
    },
  })),
);

// --- F24 editor ---

export interface F24EditorState {
  f24: TaxF24Delegation | null;
  lines: TaxF24Line[];
  paymentDueDate: string;
  modelType: TaxF24Delegation['model_type'];
  requestedChannel: TransmissionChannel;
  catalog: TaxCode[];
  issues: TaxPaymentIssue[];
  dirty: boolean;
  loading: boolean;
  busy: boolean;
  error: TaxPaymentProblem | null;
}

/** The visual Modello F24: editable lines per section, live totals, channel switch to Entratel, validation, export, quietanza. */
export const F24EditorStore = signalStore(
  withState<F24EditorState>({
    f24: null,
    lines: [],
    paymentDueDate: isoDate(new Date()),
    modelType: 'ordinario',
    requestedChannel: 'cbi_home_banking',
    catalog: [],
    issues: [],
    dirty: false,
    loading: false,
    busy: false,
    error: null,
  }),
  withComputed((store) => ({
    totals: computed<F24Totals>(() => totalsOf(store.lines())),
    channel: computed(() => channelFor(store.lines(), store.requestedChannel())),
    entratelForced: computed(() => store.lines().some((line) => Number(line.credit_amount) > 0)),
    editable: computed(() => {
      const status = store.f24()?.status ?? 'draft';
      return status === 'draft' || status === 'validated';
    }),
    catalogByCode: computed(() => new Map(store.catalog().map((entry) => [entry.code, entry]))),
  })),
  withMethods((store, api = inject(TaxPaymentsApiService)) => {
    const adopt = (f24: TaxF24Delegation, issues: TaxPaymentIssue[] = store.issues()): void =>
      patchState(store, {
        f24,
        lines: f24.lines.map((line) => ({ ...line })),
        paymentDueDate: f24.payment_due_date,
        modelType: f24.model_type,
        requestedChannel: f24.transmission_channel,
        issues,
        dirty: false,
      });

    const payload = () => ({
      model_type: store.modelType(),
      payment_due_date: store.paymentDueDate(),
      transmission_channel: store.channel(),
      lines: store.lines().map((line, index) => ({ ...line, position: index })),
    });

    return {
      async loadCatalog(): Promise<void> {
        if (store.catalog().length > 0) {
          return;
        }
        try {
          patchState(store, { catalog: (await firstValueFrom(api.listTaxCodes())).data });
        } catch (error) {
          patchState(store, { error: problemOf(error) });
        }
      },
      async load(id: string): Promise<void> {
        patchState(store, { loading: true, error: null });
        try {
          const detail = (await firstValueFrom(api.getF24(id))).data;
          adopt(detail.f24, detail.issues);
          patchState(store, { loading: false });
        } catch (error) {
          patchState(store, { loading: false, error: problemOf(error) });
        }
      },
      startNew(): void {
        patchState(store, {
          f24: null,
          lines: [emptyLine('erario')],
          issues: [],
          dirty: false,
          paymentDueDate: isoDate(new Date()),
        });
      },
      setHeader(
        patch: Partial<Pick<F24EditorState, 'paymentDueDate' | 'modelType' | 'requestedChannel'>>,
      ): void {
        patchState(store, { ...patch, dirty: true });
      },
      addLine(section: TaxF24Section): void {
        patchState(store, { lines: [...store.lines(), emptyLine(section)], dirty: true });
      },
      updateLine(index: number, patch: Partial<TaxF24Line>): void {
        patchState(store, {
          lines: store
            .lines()
            .map((line, position) => (position === index ? { ...line, ...patch } : line)),
          dirty: true,
        });
      },
      removeLine(index: number): void {
        patchState(store, {
          lines: store.lines().filter((_, position) => position !== index),
          dirty: true,
        });
      },
      /** Moves a credit of the drawer into the F24 as an offset row of the given amount. */
      applyCredit(credit: TaxCredit, amount: string, section: TaxF24Section): void {
        const row: TaxF24Line = {
          ...emptyLine(section),
          tax_code: credit.tax_code,
          reference_year: String(credit.credit_year),
          credit_amount: amount,
          tax_credit_id: credit.id,
          source: 'credit',
        };
        patchState(store, { lines: [...store.lines(), row], dirty: true });
      },
      async save(): Promise<TaxPaymentOutcome<TaxF24Delegation>> {
        patchState(store, { busy: true });
        const current = store.f24();
        const outcome = await attempt(
          async () =>
            (
              await firstValueFrom(
                current ? api.updateF24(current.id, payload()) : api.createF24(payload()),
              )
            ).data,
        );
        if (outcome.value) {
          adopt(outcome.value, []);
        }
        patchState(store, { busy: false });
        return outcome;
      },
      async validate(): Promise<TaxPaymentOutcome<{ valid: boolean }>> {
        const current = store.f24();
        if (!current) {
          return { ok: false, problem: null, value: null };
        }
        patchState(store, { busy: true });
        const outcome = await attempt(
          async () => (await firstValueFrom(api.validateF24(current.id))).data,
        );
        if (outcome.value) {
          adopt(outcome.value.f24, outcome.value.issues);
        }
        patchState(store, { busy: false });
        return {
          ok: outcome.ok,
          problem: outcome.problem,
          value: outcome.value ? { valid: outcome.value.valid } : null,
        };
      },
      async export(): Promise<TaxPaymentOutcome<TaxF24Delegation>> {
        const current = store.f24();
        if (!current) {
          return { ok: false, problem: null, value: null };
        }
        patchState(store, { busy: true });
        const outcome = await attempt(
          async () => (await firstValueFrom(api.exportF24(current.id))).data,
        );
        if (outcome.value) {
          adopt(outcome.value);
        } else if (outcome.problem) {
          patchState(store, { issues: outcome.problem.issues });
        }
        patchState(store, { busy: false });
        return outcome;
      },
      async download(kind: 'pdf' | 'telematic' | 'quietanza'): Promise<TaxPaymentOutcome> {
        const current = store.f24();
        if (!current) {
          return { ok: false, problem: null, value: null };
        }
        return attempt(async () => {
          const blob = await firstValueFrom(api.downloadF24(current.id, kind));
          const names = {
            pdf: `${current.reference}.pdf`,
            quietanza: `${current.reference}-quietanza.pdf`,
          };
          saveBlob(
            blob,
            kind === 'telematic' ? (current.telematic_file_name ?? current.reference) : names[kind],
          );
          return null;
        });
      },
      async reconcile(data: F24QuietanzaPayload): Promise<TaxPaymentOutcome<TaxF24Delegation>> {
        const current = store.f24();
        if (!current) {
          return { ok: false, problem: null, value: null };
        }
        patchState(store, { busy: true });
        const outcome = await attempt(
          async () => (await firstValueFrom(api.reconcileF24(current.id, data))).data,
        );
        if (outcome.value) {
          adopt(outcome.value);
        }
        patchState(store, { busy: false });
        return outcome;
      },
      /** The F24 changed on the server (for instance a ravvedimento was appended): reload its lines. */
      replace(f24: TaxF24Delegation): void {
        adopt(f24, []);
      },
    };
  }),
);

// --- Credits drawer ---

export interface CreditsState {
  drawer: TaxCreditDrawer | null;
  loading: boolean;
  error: TaxPaymentProblem | null;
}

export const TaxCreditsStore = signalStore(
  withState<CreditsState>({ drawer: null, loading: false, error: null }),
  withComputed((store) => ({
    credits: computed(() => store.drawer()?.credits ?? []),
    available: computed(() =>
      (store.drawer()?.credits ?? []).filter((credit) => Number(credit.residual_amount) > 0),
    ),
  })),
  withMethods((store, api = inject(TaxPaymentsApiService)) => {
    const load = async (): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        patchState(store, {
          drawer: (await firstValueFrom(api.getCreditsDrawer())).data,
          loading: false,
        });
      } catch (error) {
        patchState(store, { loading: false, error: problemOf(error) });
      }
    };

    return {
      load,
      async create(payload: TaxCreditPayload): Promise<TaxPaymentOutcome<TaxCredit>> {
        const outcome = await attempt(
          async () => (await firstValueFrom(api.createCredit(payload))).data,
        );
        if (outcome.ok) {
          await load();
        }
        return outcome;
      },
      async remove(id: string): Promise<TaxPaymentOutcome> {
        const outcome = await attempt(async () => {
          await firstValueFrom(api.deleteCredit(id));
          return null;
        });
        if (outcome.ok) {
          await load();
        }
        return outcome;
      },
    };
  }),
);

// --- Ravvedimento ---

export interface RavvedimentoState {
  simulation: RavvedimentoSimulation | null;
  simulating: boolean;
  error: TaxPaymentProblem | null;
  catalog: TaxCode[];
}

export const RavvedimentoStore = signalStore(
  withState<RavvedimentoState>({ simulation: null, simulating: false, error: null, catalog: [] }),
  withComputed((store) => ({
    years: computed(() => store.simulation()?.interest_breakdown_by_year ?? []),
    segments: computed(() =>
      (store.simulation()?.interest_breakdown_by_year ?? []).flatMap((year) => year.segments),
    ),
    payableCodes: computed(() =>
      store.catalog().filter((entry) => entry.allowed_debit && !entry.is_ravvedimento_code),
    ),
  })),
  withMethods((store, api = inject(TaxPaymentsApiService)) => ({
    async loadCatalog(): Promise<void> {
      if (store.catalog().length === 0) {
        try {
          patchState(store, { catalog: (await firstValueFrom(api.listTaxCodes())).data });
        } catch (error) {
          patchState(store, { error: problemOf(error) });
        }
      }
    },
    async simulate(input: RavvedimentoInput): Promise<TaxPaymentOutcome<RavvedimentoSimulation>> {
      patchState(store, { simulating: true, error: null });
      const outcome = await attempt(
        async () => (await firstValueFrom(api.simulateRavvedimento(input))).data,
      );
      patchState(store, {
        simulating: false,
        simulation: outcome.value ?? null,
        error: outcome.problem,
      });
      return outcome;
    },
    async apply(
      f24Id: string,
      input: RavvedimentoInput,
    ): Promise<TaxPaymentOutcome<TaxF24Delegation>> {
      return attempt(
        async () => (await firstValueFrom(api.applyRavvedimentoToF24(f24Id, input))).data,
      );
    },
    reset(): void {
      patchState(store, { simulation: null, error: null });
    },
  })),
);

// --- Swiss installments ---

export interface SwissState {
  schedules: SwissSchedule[];
  loading: boolean;
  busy: boolean;
  error: TaxPaymentProblem | null;
  lastExport: TaxPain001Export | null;
}

export const SwissTaxStore = signalStore(
  withState<SwissState>({
    schedules: [],
    loading: false,
    busy: false,
    error: null,
    lastExport: null,
  }),
  withComputed((store) => ({
    byAuthority: computed(
      () => (level: SwissAuthorityLevel) =>
        store.schedules().filter((schedule) => schedule.authority_level === level),
    ),
  })),
  withMethods((store, api = inject(TaxPaymentsApiService)) => {
    const replace = (schedule: SwissSchedule): void =>
      patchState(store, { schedules: upsert(store.schedules(), schedule) });

    return {
      async load(filters: SwissScheduleFilters = {}): Promise<void> {
        patchState(store, { loading: true, error: null });
        try {
          patchState(store, {
            schedules: (await firstValueFrom(api.listSwissSchedules(filters))).data,
            loading: false,
          });
        } catch (error) {
          patchState(store, { loading: false, error: problemOf(error) });
        }
      },
      async sync(payload: SwissSyncPayload): Promise<TaxPaymentOutcome<SwissSchedule>> {
        patchState(store, { busy: true });
        const outcome = await attempt(
          async () => (await firstValueFrom(api.syncSwissSchedule(payload))).data,
        );
        if (outcome.value) {
          replace(outcome.value);
        }
        patchState(store, { busy: false });
        return outcome;
      },
      async pay(
        scheduleId: string,
        payload: SwissPaymentPayload,
      ): Promise<TaxPaymentOutcome<SwissSchedule>> {
        patchState(store, { busy: true });
        const outcome = await attempt(
          async () => (await firstValueFrom(api.recordSwissPayment(scheduleId, payload))).data,
        );
        if (outcome.value) {
          replace(outcome.value);
        }
        patchState(store, { busy: false });
        return outcome;
      },
      async attachQrBill(
        scheduleId: string,
        installmentId: string,
        payload: string,
      ): Promise<TaxPaymentOutcome<SwissSchedule>> {
        patchState(store, { busy: true });
        const outcome = await attempt(
          async () =>
            (await firstValueFrom(api.attachQrBill(scheduleId, installmentId, payload))).data,
        );
        if (outcome.value) {
          replace(outcome.value);
        }
        patchState(store, { busy: false });
        return outcome;
      },
      async generatePain001(
        scheduleId: string,
        payload: TaxPain001Payload,
      ): Promise<TaxPaymentOutcome<TaxPain001Export>> {
        patchState(store, { busy: true });
        const outcome = await attempt(async () => {
          const created = (await firstValueFrom(api.generatePain001(scheduleId, payload))).data;
          saveBlob(
            await firstValueFrom(api.downloadPain001(created.id)),
            `${created.message_id}.xml`,
          );
          return created;
        });
        patchState(store, { busy: false, lastExport: outcome.value ?? store.lastExport() });
        return outcome;
      },
    };
  }),
);

// --- Profile ---

export interface ProfileState {
  profile: TaxpayerProfile | null;
  loading: boolean;
  error: TaxPaymentProblem | null;
}

export const TaxpayerProfileStore = signalStore(
  withState<ProfileState>({ profile: null, loading: false, error: null }),
  withMethods((store, api = inject(TaxPaymentsApiService)) => ({
    async load(): Promise<void> {
      patchState(store, { loading: true, error: null });
      try {
        patchState(store, {
          profile: (await firstValueFrom(api.getProfile())).data,
          loading: false,
        });
      } catch (error) {
        patchState(store, { loading: false, error: problemOf(error) });
      }
    },
    async save(payload: Partial<TaxpayerProfile>): Promise<TaxPaymentOutcome<TaxpayerProfile>> {
      const outcome = await attempt(
        async () => (await firstValueFrom(api.saveProfile(payload))).data,
      );
      if (outcome.value) {
        patchState(store, { profile: outcome.value });
      }
      return outcome;
    },
  })),
);
