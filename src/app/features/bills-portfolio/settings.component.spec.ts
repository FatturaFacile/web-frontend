import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { NzMessageService } from 'ng-zorro-antd/message';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nService, TranslateService } from '@core';
import { icons } from '../../icons-provider';
import { BP_OK } from './bills-portfolio.util';
import { SettingsComponent } from './settings.component';
import { SettingsStore } from './settings.store';

interface Internals {
  ceilings: () => Record<string, number>;
  ruleOpen: () => boolean;
  accountOpen: () => boolean;
  accountRole: () => string | null;
  ruleForm: { invalid: boolean; getRawValue: () => Record<string, unknown>; patchValue: (value: Record<string, unknown>) => void };
  accountForm: { invalid: boolean; getRawValue: () => Record<string, unknown>; patchValue: (value: Record<string, unknown>) => void };
  ceilingOf: (bank: unknown) => number;
  setCeilingInput: (bankId: string, value: number | null) => void;
  saveCeiling: (bank: unknown) => Promise<void>;
  openRule: (rule: unknown) => void;
  saveRule: () => Promise<void>;
  openAccount: (account: unknown) => void;
  saveAccount: () => Promise<void>;
}

const flush = (): Promise<void> => new Promise((resolve) => setTimeout(resolve));
const refusal = { ok: false, errorKey: 'portfolio.error.invalid_rule', detail: null, errors: {}, context: {} };

describe('Bills portfolio SettingsComponent', () => {
  const store = {
    error: signal<string | null>(null),
    loading: signal(false),
    saving: signal(false),
    castelletto: signal<unknown[]>([]),
    stampRules: signal<unknown[]>([]),
    accounts: signal<unknown[]>([]),
    load: vi.fn(),
    clearError: vi.fn(),
    setCeiling: vi.fn(),
    saveStampRule: vi.fn(),
    saveAccount: vi.fn(),
  };
  const message = { success: vi.fn(), error: vi.fn() };
  const i18n = { translate: vi.fn((key: string) => key), currentLanguage: signal('en') };
  const translate = { instant: vi.fn((key: string) => key) };
  const bank = { bank_account_id: 'b1', bank_name: 'Bank', iban: 'IT60X0542811101000000123456', ceiling_amount: '5000.00', used_amount: '1000.00', available_amount: '4000.00', utilization_percentage: 20, traffic_light: 'GREEN', currency: 'EUR' };
  const globalRule = { id: 'g1', is_global: true, country: 'IT', effect_type: 'PAGHERO', rate_per_mille: '12', rounding_unit: '100', valid_from: '2020-01-01', valid_to: null, legal_reference: 'DPR 642/72', is_active: true };
  const ownRule = { ...globalRule, id: 'r1', is_global: false };
  const account = { role: 'bills_receivable', account_code: '1150', account_name: 'Bills receivable', account_type: 'asset', normal_balance: 'debit' };

  const create = async () => {
    const fixture = TestBed.createComponent(SettingsComponent);
    fixture.detectChanges();
    await flush();
    return { fixture, component: fixture.componentInstance as unknown as Internals };
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    store.error.set(null);
    store.load.mockResolvedValue(undefined);
    store.setCeiling.mockResolvedValue(BP_OK);
    store.saveStampRule.mockResolvedValue(BP_OK);
    store.saveAccount.mockResolvedValue(BP_OK);
    await TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideNzIcons(icons),
        { provide: NzMessageService, useValue: message },
        { provide: I18nService, useValue: i18n },
        { provide: TranslateService, useValue: translate },
      ],
    })
      .overrideComponent(SettingsComponent, { set: { providers: [{ provide: SettingsStore, useValue: store }] } })
      .compileComponents();
  });

  it('loads the configuration when it opens', async () => {
    await create();

    expect(store.load).toHaveBeenCalledOnce();
  });

  it('shows the stored ceiling until it is edited, then the edited one', async () => {
    const { component } = await create();

    expect(component.ceilingOf(bank)).toBe(5000);

    component.setCeilingInput('b1', 7500);
    expect(component.ceilingOf(bank)).toBe(7500);

    component.setCeilingInput('b1', null);
    expect(component.ceilingOf(bank)).toBe(0);
  });

  it('saves the ceiling of a bank and reports the result', async () => {
    const { component } = await create();
    component.setCeilingInput('b1', 9000);

    await component.saveCeiling(bank);

    expect(store.setCeiling).toHaveBeenCalledWith('b1', 9000);
    expect(message.success).toHaveBeenCalledWith('portfolio.message.ceilingSaved');

    store.setCeiling.mockResolvedValue(refusal);
    await component.saveCeiling(bank);
    expect(message.error).toHaveBeenCalledWith('portfolio.error.invalid_rule');
  });

  it('starts a new rule from the Italian defaults', async () => {
    const { component } = await create();

    component.openRule(null);

    expect(component.ruleOpen()).toBe(true);
    expect(component.ruleForm.getRawValue()).toMatchObject({ country: 'IT', effect_type: 'PAGHERO', rate_per_mille: 0, rounding_unit: 100, is_active: true });
  });

  it('creates a company rule that overrides a global one instead of editing it', async () => {
    const { component } = await create();

    component.openRule(globalRule);
    component.ruleForm.patchValue({ rate_per_mille: 15 });
    await component.saveRule();

    expect(store.saveStampRule).toHaveBeenCalledWith(null, expect.objectContaining({ country: 'IT', rate_per_mille: 15, valid_to: null, legal_reference: 'DPR 642/72' }));
  });

  it('updates a rule of the company in place, uppercases the country and sends blank dates as null', async () => {
    const { component } = await create();

    component.openRule(ownRule);
    component.ruleForm.patchValue({ country: 'ch', valid_from: '', legal_reference: ' ' });
    await component.saveRule();

    expect(store.saveStampRule).toHaveBeenCalledWith('r1', expect.objectContaining({ country: 'CH', valid_from: null, legal_reference: null }));
    expect(component.ruleOpen()).toBe(false);
    expect(message.success).toHaveBeenCalledWith('portfolio.message.ruleSaved');
  });

  it('needs a two-letter country to save a rule', async () => {
    const { component } = await create();

    component.openRule(null);
    component.ruleForm.patchValue({ country: 'I' });

    expect(component.ruleForm.invalid).toBe(true);
  });

  it('keeps the rule drawer open when the rule is refused', async () => {
    store.saveStampRule.mockResolvedValue(refusal);
    const { component } = await create();
    component.openRule(null);

    await component.saveRule();

    expect(component.ruleOpen()).toBe(true);
    expect(message.error).toHaveBeenCalledWith('portfolio.error.invalid_rule');
  });

  it('opens an account default with its values and saves it under its role', async () => {
    const { component } = await create();

    component.openAccount(account);
    expect(component.accountOpen()).toBe(true);
    expect(component.accountRole()).toBe('bills_receivable');
    expect(component.accountForm.getRawValue()).toEqual({ account_code: '1150', account_name: 'Bills receivable', account_type: 'asset', normal_balance: 'debit' });

    component.accountForm.patchValue({ account_code: '1155' });
    await component.saveAccount();

    expect(store.saveAccount).toHaveBeenCalledWith('bills_receivable', expect.objectContaining({ account_code: '1155' }));
    expect(component.accountOpen()).toBe(false);
    expect(message.success).toHaveBeenCalledWith('portfolio.message.accountSaved');
  });

  it('does not save an account before one is opened and needs code and name', async () => {
    const { component } = await create();

    await component.saveAccount();
    expect(store.saveAccount).not.toHaveBeenCalled();

    component.openAccount(account);
    component.accountForm.patchValue({ account_code: '' });
    expect(component.accountForm.invalid).toBe(true);
  });
});
