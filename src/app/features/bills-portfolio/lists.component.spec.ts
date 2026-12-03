import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { NzMessageService } from 'ng-zorro-antd/message';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nService, TranslateService } from '@core';
import { icons } from '../../icons-provider';
import { BP_OK } from './bills-portfolio.util';
import { ListsComponent } from './lists.component';
import { ListsStore } from './lists.store';

interface FormLike {
  valid: boolean;
  controls: { list_type: { setValue: (value: string) => void }; company_bank_account_id: { setValue: (value: string) => void } };
  getRawValue: () => Record<string, unknown>;
  patchValue: (value: Record<string, unknown>) => void;
}

interface Internals {
  form: FormLike;
  builderOpen: () => boolean;
  depositMode: () => boolean;
  step: () => number;
  stepKey: () => string;
  isLast: () => boolean;
  selected: { (): ReadonlySet<string>; set: (value: ReadonlySet<string>) => void };
  candidates: () => { id: string }[];
  bankLine: () => unknown;
  selectedTotal: () => string;
  openBuilder: (deposit: boolean) => Promise<void>;
  closeBuilder: () => void;
  toggle: (id: string) => void;
  canAdvance: () => boolean;
  canConfirm: () => boolean;
  next: () => void;
  back: () => void;
  simulate: () => Promise<void>;
  confirm: (present: boolean) => Promise<void>;
  run: (call: Promise<unknown>, key: string) => Promise<void>;
  download: (list: unknown, kind: 'pdf' | 'csv') => Promise<void>;
}

const flush = (): Promise<void> => new Promise((resolve) => setTimeout(resolve));
const refusal = { ok: false, errorKey: 'portfolio.error.castelletto_exceeded', detail: null, errors: {}, context: {} };

describe('ListsComponent', () => {
  const store = {
    error: signal<string | null>(null),
    banks: signal<unknown[]>([{ id: 'b1', bank_name: 'Bank', iban: 'IT60X0542811101000000123456' }]),
    castelletto: signal<unknown[]>([{ bank_account_id: 'b1', bank_name: 'Bank', iban: 'IT60X', ceiling_amount: '1000.00', used_amount: '0.00', available_amount: '1000.00', utilization_percentage: 0, traffic_light: 'GREEN', currency: 'EUR' }]),
    lists: signal<unknown[]>([]),
    loading: signal(false),
    saving: signal(false),
    total: signal(0),
    page: signal(1),
    pageSize: signal(20),
    filters: signal<Record<string, unknown>>({}),
    detail: signal<unknown>(null),
    vault: signal<unknown[]>([]),
    quote: signal<unknown>(null),
    requestQuote: vi.fn(),
    init: vi.fn(),
    loadVault: vi.fn(),
    clearQuote: vi.fn(),
    clearError: vi.fn(),
    setFilters: vi.fn(),
    setPage: vi.fn(),
    openDetail: vi.fn(),
    closeDetail: vi.fn(),
    create: vi.fn(),
    deposit: vi.fn(),
    present: vi.fn(),
    credit: vi.fn(),
    settle: vi.fn(),
    remove: vi.fn(),
    downloadPdf: vi.fn(),
    downloadCsv: vi.fn(),
  };
  const message = { success: vi.fn(), error: vi.fn() };
  const i18n = { translate: vi.fn((key: string) => key), currentLanguage: signal('en') };
  const translate = { instant: vi.fn((key: string) => key) };
  const bill = { id: 'e1', effect_type: 'PAGHERO', amount: '100.10' };
  const bill2 = { id: 'e2', effect_type: 'TRATTA_ACCETTATA', amount: '50.20' };
  const check = { id: 'c1', effect_type: 'ASSEGNO_BANCARIO', amount: '70.00' };

  const create = async (query: Record<string, string> = {}) => {
    TestBed.overrideProvider(ActivatedRoute, { useValue: { snapshot: { queryParamMap: convertToParamMap(query) } } });
    const fixture = TestBed.createComponent(ListsComponent);
    fixture.detectChanges();
    await flush();
    return { fixture, component: fixture.componentInstance as unknown as Internals };
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    store.error.set(null);
    store.quote.set(null);
    store.vault.set([bill, bill2, check]);
    store.init.mockResolvedValue(undefined);
    store.loadVault.mockResolvedValue(undefined);
    store.requestQuote.mockResolvedValue(BP_OK);
    store.create.mockResolvedValue(BP_OK);
    store.deposit.mockResolvedValue(BP_OK);
    store.downloadPdf.mockResolvedValue(BP_OK);
    store.downloadCsv.mockResolvedValue(BP_OK);
    await TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideNzIcons(icons),
        { provide: NzMessageService, useValue: message },
        { provide: I18nService, useValue: i18n },
        { provide: TranslateService, useValue: translate },
      ],
    })
      .overrideComponent(ListsComponent, { set: { providers: [{ provide: ListsStore, useValue: store }] } })
      .compileComponents();
  });

  it('initialises the store and keeps the builder closed by default', async () => {
    const { component } = await create();

    expect(store.init).toHaveBeenCalledOnce();
    expect(component.builderOpen()).toBe(false);
  });

  it('opens the deposit builder when the query asks for it', async () => {
    const { component } = await create({ mode: 'deposit' });

    expect(component.builderOpen()).toBe(true);
    expect(component.depositMode()).toBe(true);
    expect(component.form.getRawValue()['list_type']).toBe('DISTINTA_VERSAMENTO_ASSEGNI');
  });

  it('opens the discount builder with the effect of the query already selected', async () => {
    const { component } = await create({ effect: 'e1' });

    expect(component.builderOpen()).toBe(true);
    expect(component.depositMode()).toBe(false);
    expect([...component.selected()]).toEqual(['e1']);
  });

  it('starts the builder on the first bank with the usual terms and loads the vault', async () => {
    const { component } = await create();

    await component.openBuilder(false);

    expect(component.form.getRawValue()).toMatchObject({ list_type: 'DISTINTA_SCONTO', company_bank_account_id: 'b1', advance_percentage: 80, discount_rate_percentage: 0 });
    expect(component.step()).toBe(0);
    expect(store.loadVault).toHaveBeenCalled();
    expect(component.bankLine()).toMatchObject({ bank_account_id: 'b1' });
  });

  it('proposes bills for a discount and only checks for a deposit', async () => {
    const { component } = await create();

    await component.openBuilder(false);
    expect(component.candidates().map((effect) => effect.id)).toEqual(['e1', 'e2']);

    await component.openBuilder(true);
    expect(component.candidates().map((effect) => effect.id)).toEqual(['c1']);
  });

  it('totals the selected effects in cents and clears the selection when the list type changes', async () => {
    const { component } = await create();
    await component.openBuilder(false);

    component.toggle('e1');
    component.toggle('e2');
    expect(component.selectedTotal()).toBe('150.30');

    component.toggle('e1');
    expect(component.selectedTotal()).toBe('50.20');

    component.form.controls.list_type.setValue('DISTINTA_SBF');
    expect(component.selected().size).toBe(0);
  });

  it('walks the discount steps bank, effects, terms and confirm, simulating on reaching the terms', async () => {
    const { component } = await create();
    await component.openBuilder(false);

    expect(component.stepKey()).toBe('bank');
    expect(component.canAdvance()).toBe(true);

    component.next();
    expect(component.stepKey()).toBe('effects');
    expect(component.canAdvance()).toBe(false);

    component.toggle('e1');
    expect(component.canAdvance()).toBe(true);

    component.next();
    expect(component.stepKey()).toBe('terms');
    expect(store.requestQuote).toHaveBeenCalledOnce();
    expect(component.canAdvance()).toBe(false);

    store.quote.set({ castelletto: { fits: true } });
    expect(component.canAdvance()).toBe(true);

    component.next();
    expect(component.stepKey()).toBe('confirm');
    expect(component.isLast()).toBe(true);
    expect(component.canAdvance()).toBe(false);
  });

  it('skips the terms for a cheque deposit', async () => {
    const { component } = await create();
    await component.openBuilder(true);

    component.next();
    expect(component.stepKey()).toBe('effects');
    component.next();
    expect(component.stepKey()).toBe('confirm');
    expect(component.isLast()).toBe(true);
  });

  it('cannot go back before the first step', async () => {
    const { component } = await create();
    await component.openBuilder(false);

    component.back();
    expect(component.step()).toBe(0);

    component.next();
    component.back();
    expect(component.step()).toBe(0);
  });

  it('needs a bank to leave the first step', async () => {
    const { component } = await create();
    await component.openBuilder(false);

    component.form.controls.company_bank_account_id.setValue('');

    expect(component.canAdvance()).toBe(false);
  });

  it('confirms a deposit only with a selection and without needing a quote', async () => {
    const { component } = await create();
    await component.openBuilder(true);

    expect(component.canConfirm()).toBe(false);

    component.toggle('c1');
    expect(component.canConfirm()).toBe(true);
  });

  it('refuses to confirm a discount without a quote that fits the castelletto', async () => {
    const { component } = await create();
    await component.openBuilder(false);

    expect(component.canConfirm()).toBe(false);

    store.quote.set({ castelletto: { fits: false } });
    expect(component.canConfirm()).toBe(false);

    store.quote.set({ castelletto: { fits: true } });
    expect(component.canConfirm()).toBe(true);
  });

  it('simulates with the discount terms and the advance only for an SBF list', async () => {
    const { component } = await create();
    await component.openBuilder(false);
    component.toggle('e1');
    component.form.patchValue({ discount_rate_percentage: 3, commission_percentage: 0.5, commission_fixed_per_effect: 1, value_days: 2, notes: ' hi ' });

    await component.simulate();
    expect(store.requestQuote).toHaveBeenLastCalledWith(expect.objectContaining({ list_type: 'DISTINTA_SCONTO', discount_rate_percentage: 3, advance_percentage: null, commission_percentage: 0.5, commission_fixed_per_effect: 1, value_days: 2, notes: 'hi', effect_ids: ['e1'] }));

    component.form.controls.list_type.setValue('DISTINTA_SBF');
    component.toggle('e1');
    await component.simulate();
    expect(store.requestQuote).toHaveBeenLastCalledWith(expect.objectContaining({ list_type: 'DISTINTA_SBF', advance_percentage: 80 }));
  });

  it('reports a refused quote and stays silent on a good one', async () => {
    const { component } = await create();
    await component.openBuilder(false);

    await component.simulate();
    expect(message.error).not.toHaveBeenCalled();

    store.requestQuote.mockResolvedValue(refusal);
    await component.simulate();
    expect(message.error).toHaveBeenCalledWith('portfolio.error.castelletto_exceeded');
  });

  it('closes the builder and drops the quote', async () => {
    const { component } = await create();
    await component.openBuilder(false);
    store.clearQuote.mockClear();

    component.closeBuilder();

    expect(component.builderOpen()).toBe(false);
    expect(store.clearQuote).toHaveBeenCalled();
  });

  it('saves a draft or presents the list and closes the builder on success', async () => {
    const { component } = await create();
    await component.openBuilder(false);
    component.toggle('e1');

    await component.confirm(false);
    expect(store.create).toHaveBeenLastCalledWith(expect.objectContaining({ list_type: 'DISTINTA_SCONTO', company_bank_account_id: 'b1', effect_ids: ['e1'], notes: null, advance_percentage: null }), false);
    expect(message.success).toHaveBeenLastCalledWith('portfolio.message.listSaved');
    expect(component.builderOpen()).toBe(false);

    await component.openBuilder(false);
    component.toggle('e1');
    await component.confirm(true);
    expect(store.create).toHaveBeenLastCalledWith(expect.anything(), true);
    expect(message.success).toHaveBeenLastCalledWith('portfolio.message.listPresented');
  });

  it('deposits the checks of a deposit list without the discount terms', async () => {
    const { component } = await create();
    await component.openBuilder(true);
    component.toggle('c1');

    await component.confirm(true);

    const payload = store.deposit.mock.calls[0][0] as Record<string, unknown>;
    expect(payload).toMatchObject({ list_type: 'DISTINTA_VERSAMENTO_ASSEGNI', effect_ids: ['c1'] });
    expect(payload).not.toHaveProperty('discount_rate_percentage');
    expect(message.success).toHaveBeenCalledWith('portfolio.message.checksDeposited');
    expect(store.create).not.toHaveBeenCalled();
  });

  it('keeps the builder open when the list is refused', async () => {
    store.create.mockResolvedValue(refusal);
    const { component } = await create();
    await component.openBuilder(false);
    component.toggle('e1');

    await component.confirm(true);

    expect(message.error).toHaveBeenCalledWith('portfolio.error.castelletto_exceeded');
    expect(component.builderOpen()).toBe(true);
  });

  it('reports the outcome of a list operation', async () => {
    const { component } = await create();

    await component.run(Promise.resolve(BP_OK), 'portfolio.message.listCredited');
    expect(message.success).toHaveBeenCalledWith('portfolio.message.listCredited');

    await component.run(Promise.resolve(refusal), 'portfolio.message.listCredited');
    expect(message.error).toHaveBeenCalledWith('portfolio.error.castelletto_exceeded');
  });

  it('downloads the PDF or the CSV and only reports a failure', async () => {
    const { component } = await create();
    const list = { id: 'l1', list_number: 'D-1' };

    await component.download(list, 'pdf');
    expect(store.downloadPdf).toHaveBeenCalledWith(list, null);

    await component.download(list, 'csv');
    expect(store.downloadCsv).toHaveBeenCalledWith(list);
    expect(message.error).not.toHaveBeenCalled();

    store.downloadCsv.mockResolvedValue(refusal);
    await component.download(list, 'csv');
    expect(message.error).toHaveBeenCalledWith('portfolio.error.castelletto_exceeded');
  });
});
