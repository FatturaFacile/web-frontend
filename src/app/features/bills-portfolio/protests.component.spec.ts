import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { NzMessageService } from 'ng-zorro-antd/message';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nService, TranslateService } from '@core';
import { icons } from '../../icons-provider';
import { BP_OK } from './bills-portfolio.util';
import { ProtestsComponent } from './protests.component';
import { ProtestsStore } from './protests.store';

interface FormLike {
  invalid: boolean;
  controls: { effect_id: { setValue: (value: string) => void }; kind: { value: string } };
  getRawValue: () => Record<string, unknown>;
  patchValue: (value: Record<string, unknown>) => void;
}

interface Internals {
  form: FormLike;
  caseOpen: () => boolean;
  managed: { (): { id: string } | null; set: (value: null) => void };
  availableKinds: () => string[];
  recoveryChoice: string;
  notesText: string;
  openCase: (effectId: string | null) => Promise<void>;
  closeCase: () => void;
  preview: () => Promise<void>;
  register: () => Promise<void>;
  openManage: (dossier: unknown) => void;
  saveRecovery: (dossier: unknown) => Promise<void>;
  recharge: (dossier: unknown) => Promise<void>;
}

const flush = (): Promise<void> => new Promise((resolve) => setTimeout(resolve));
const refusal = { ok: false, errorKey: 'portfolio.error.not_returnable', detail: null, errors: {}, context: {} };

describe('ProtestsComponent', () => {
  const store = {
    error: signal<string | null>(null),
    summary: signal<unknown>(null),
    filters: signal<Record<string, unknown>>({}),
    dossiers: signal<unknown[]>([]),
    loading: signal(false),
    total: signal(0),
    page: signal(1),
    pageSize: signal(20),
    candidates: signal<unknown[]>([]),
    banks: signal<unknown[]>([]),
    preview: signal<unknown>(null),
    saving: signal(false),
    init: vi.fn(),
    loadCandidates: vi.fn(),
    clearPreview: vi.fn(),
    clearError: vi.fn(),
    setFilters: vi.fn(),
    setPage: vi.fn(),
    previewReturn: vi.fn(),
    registerReturn: vi.fn(),
    updateRecovery: vi.fn(),
    recharge: vi.fn(),
  };
  const message = { success: vi.fn(), error: vi.fn() };
  const i18n = { translate: vi.fn((key: string) => key), currentLanguage: signal('en') };
  const translate = { instant: vi.fn((key: string) => key) };
  const protestable = { id: 'e1', protocol_number: 'P-1', effect_number: 'E-1', amount: '100.00', currency: 'EUR', allowed_transitions: ['PROTESTATO'] };
  const recallable = { id: 'e2', protocol_number: 'P-2', effect_number: 'E-2', amount: '50.00', currency: 'EUR', allowed_transitions: ['RICHIAMATO', 'INSOLUTO'] };
  const dossier = { id: 'd1', case_number: 'C-1', kind: 'INSOLUTO', recovery_status: 'IN_RECUPERO', notes: 'called', nominal_amount: '100.00', bank_fees_amount: '5.00', protest_fees_amount: '0.00', default_interest_amount: '0.00', total_recharged_amount: '5.00', event_date: '2027-03-01', credit_block_applied: false };

  const create = async (query: Record<string, string> = {}) => {
    TestBed.overrideProvider(ActivatedRoute, { useValue: { snapshot: { queryParamMap: convertToParamMap(query) } } });
    const fixture = TestBed.createComponent(ProtestsComponent);
    fixture.detectChanges();
    await flush();
    return { fixture, component: fixture.componentInstance as unknown as Internals };
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    store.error.set(null);
    store.candidates.set([protestable, recallable]);
    store.preview.set(null);
    store.init.mockResolvedValue(undefined);
    store.loadCandidates.mockResolvedValue(undefined);
    store.previewReturn.mockResolvedValue(BP_OK);
    store.registerReturn.mockResolvedValue(BP_OK);
    store.updateRecovery.mockResolvedValue(BP_OK);
    store.recharge.mockResolvedValue(BP_OK);
    await TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideNzIcons(icons),
        { provide: NzMessageService, useValue: message },
        { provide: I18nService, useValue: i18n },
        { provide: TranslateService, useValue: translate },
      ],
    })
      .overrideComponent(ProtestsComponent, { set: { providers: [{ provide: ProtestsStore, useValue: store }] } })
      .compileComponents();
  });

  it('initialises the store and does not open a case by itself', async () => {
    const { component } = await create();

    expect(store.init).toHaveBeenCalledOnce();
    expect(component.caseOpen()).toBe(false);
  });

  it('opens the case drawer for the effect named in the query string', async () => {
    const { component } = await create({ effect: 'e1' });

    expect(store.loadCandidates).toHaveBeenCalled();
    expect(component.caseOpen()).toBe(true);
    expect(component.form.getRawValue()['effect_id']).toBe('e1');
  });

  it('opens an empty case, clears the preview and closes it again', async () => {
    const { component } = await create();

    await component.openCase(null);
    expect(component.caseOpen()).toBe(true);
    expect(component.form.getRawValue()).toMatchObject({ effect_id: '', kind: 'INSOLUTO', bank_fees_amount: 0 });
    expect(component.form.invalid).toBe(true);

    store.clearPreview.mockClear();
    component.closeCase();
    expect(component.caseOpen()).toBe(false);
    expect(store.clearPreview).toHaveBeenCalled();
  });

  it('offers every kind until an effect is chosen, then only what the effect allows', async () => {
    const { component } = await create();
    await component.openCase(null);

    expect(component.availableKinds()).toEqual(['RICHIAMO', 'INSOLUTO', 'PROTESTATO']);

    component.form.controls.effect_id.setValue('e1');
    expect(component.availableKinds()).toEqual(['PROTESTATO']);
    expect(component.form.controls.kind.value).toBe('PROTESTATO');

    component.form.controls.effect_id.setValue('e2');
    expect(component.availableKinds()).toEqual(['RICHIAMO', 'INSOLUTO']);
    expect(component.form.controls.kind.value).toBe('RICHIAMO');
  });

  it('drops the preview whenever the form changes', async () => {
    const { component } = await create();
    await component.openCase(null);
    store.clearPreview.mockClear();

    component.form.patchValue({ reason: 'bank refused' });

    expect(store.clearPreview).toHaveBeenCalled();
  });

  it('previews a protest with the notary and the protest fees', async () => {
    const { component } = await create();
    await component.openCase('e1');
    component.form.patchValue({ notary_name: ' Notaio Rossi ', protest_fees_amount: 12, bank_fees_amount: 4, default_interest_amount: 2, reason_code: '', bank_account_id: 'b1' });

    await component.preview();

    expect(store.previewReturn).toHaveBeenCalledWith('e1', {
      kind: 'PROTESTATO',
      event_date: component.form.getRawValue()['event_date'],
      reason_code: null,
      reason: null,
      notary_name: 'Notaio Rossi',
      bank_fees_amount: 4,
      protest_fees_amount: 12,
      default_interest_amount: 2,
      bank_account_id: 'b1',
    });
  });

  it('sends no fees, interest or notary for a recall and no protest fees for an unpaid', async () => {
    const { component } = await create();
    await component.openCase('e2');
    component.form.patchValue({ kind: 'RICHIAMO', bank_fees_amount: 4, protest_fees_amount: 12, default_interest_amount: 2, notary_name: 'X' });

    await component.preview();
    expect(store.previewReturn).toHaveBeenLastCalledWith('e2', expect.objectContaining({ bank_fees_amount: 0, protest_fees_amount: 0, default_interest_amount: 0, notary_name: null }));

    component.form.patchValue({ kind: 'INSOLUTO', bank_fees_amount: 4, protest_fees_amount: 12 });
    await component.preview();
    expect(store.previewReturn).toHaveBeenLastCalledWith('e2', expect.objectContaining({ bank_fees_amount: 4, protest_fees_amount: 0, notary_name: null }));
  });

  it('reports a refused preview and stays silent on a good one', async () => {
    const { component } = await create();
    await component.openCase('e1');

    await component.preview();
    expect(message.error).not.toHaveBeenCalled();

    store.previewReturn.mockResolvedValue(refusal);
    await component.preview();
    expect(message.error).toHaveBeenCalledWith('portfolio.error.not_returnable');
  });

  it('registers the case, reports it and closes the drawer', async () => {
    const { component } = await create();
    await component.openCase('e1');

    await component.register();

    expect(store.registerReturn).toHaveBeenCalledWith('e1', expect.objectContaining({ kind: 'PROTESTATO' }));
    expect(message.success).toHaveBeenCalledWith('portfolio.message.caseRegistered');
    expect(component.caseOpen()).toBe(false);
  });

  it('keeps the drawer open when the registration is refused', async () => {
    store.registerReturn.mockResolvedValue(refusal);
    const { component } = await create();
    await component.openCase('e1');

    await component.register();

    expect(message.error).toHaveBeenCalledWith('portfolio.error.not_returnable');
    expect(component.caseOpen()).toBe(true);
  });

  it('opens a dossier with its recovery status and notes', async () => {
    const { component } = await create();

    component.openManage(dossier);

    expect(component.managed()).toEqual(dossier);
    expect(component.recoveryChoice).toBe('IN_RECUPERO');
    expect(component.notesText).toBe('called');
  });

  it('saves the recovery status with blank notes as null and closes the drawer', async () => {
    const { component } = await create();
    component.openManage(dossier);
    component.recoveryChoice = 'CHIUSO';
    component.notesText = '  ';

    await component.saveRecovery(dossier);

    expect(store.updateRecovery).toHaveBeenCalledWith('d1', { recovery_status: 'CHIUSO', notes: null });
    expect(message.success).toHaveBeenCalledWith('portfolio.message.recoverySaved');
    expect(component.managed()).toBeNull();
  });

  it('recharges the costs to the customer and keeps the dossier open on a refusal', async () => {
    const { component } = await create();
    component.openManage(dossier);

    store.recharge.mockResolvedValue(refusal);
    await component.recharge(dossier);
    expect(component.managed()).toEqual(dossier);
    expect(message.error).toHaveBeenCalledWith('portfolio.error.not_returnable');

    store.recharge.mockResolvedValue(BP_OK);
    await component.recharge(dossier);
    expect(store.recharge).toHaveBeenLastCalledWith('d1');
    expect(message.success).toHaveBeenCalledWith('portfolio.message.recharged');
    expect(component.managed()).toBeNull();
  });
});
