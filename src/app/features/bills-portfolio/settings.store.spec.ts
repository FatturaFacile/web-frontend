import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BillsPortfolioApiService } from '@core';
import { SettingsStore } from './settings.store';

describe('Bills portfolio SettingsStore', () => {
  const api = {
    getCastelletto: vi.fn(),
    getStampRules: vi.fn(),
    getAccountDefaults: vi.fn(),
    setCeiling: vi.fn(),
    saveStampRule: vi.fn(),
    saveAccountDefault: vi.fn(),
  };

  beforeEach(() => {
    vi.resetAllMocks();
    api.getCastelletto.mockReturnValue(of({ data: [{ bank_account_id: 'b1' }] }));
    api.getStampRules.mockReturnValue(of({ data: [{ id: 's1' }, { id: 's2' }] }));
    api.getAccountDefaults.mockReturnValue(of({ data: [{ role: 'bills_receivable' }] }));
    TestBed.configureTestingModule({
      providers: [SettingsStore, { provide: BillsPortfolioApiService, useValue: api }],
    });
  });

  it('loads the castelletto, the stamp rules and the account defaults together', async () => {
    const store = TestBed.inject(SettingsStore);

    await store.load();

    expect(store.castelletto()).toHaveLength(1);
    expect(store.stampRules()).toHaveLength(2);
    expect(store.accounts()).toHaveLength(1);
    expect(store.loading()).toBe(false);
    expect(store.error()).toBeNull();
  });

  it('keeps the error key of a failed load', async () => {
    api.getStampRules.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 500, error: { code: 'rules_unavailable' } })));
    const store = TestBed.inject(SettingsStore);

    await store.load();

    expect(store.loading()).toBe(false);
    expect(store.error()).toContain('rules_unavailable');
  });

  it('writes the ceiling, a stamp rule and an account default, reloading after each', async () => {
    api.setCeiling.mockReturnValue(of({}));
    api.saveStampRule.mockReturnValue(of({}));
    api.saveAccountDefault.mockReturnValue(of({}));
    const store = TestBed.inject(SettingsStore);

    expect((await store.setCeiling('b1', 5000)).ok).toBe(true);
    expect((await store.saveStampRule(null, {} as never)).ok).toBe(true);
    expect((await store.saveAccount('bills_receivable', {} as never)).ok).toBe(true);

    expect(api.setCeiling).toHaveBeenCalledWith('b1', 5000);
    expect(api.saveStampRule).toHaveBeenCalledWith(null, {});
    expect(api.saveAccountDefault).toHaveBeenCalledWith('bills_receivable', {});
    expect(api.getCastelletto).toHaveBeenCalledTimes(3);
    expect(store.saving()).toBe(false);
  });

  it('returns the refusal of a write and clears it on demand', async () => {
    api.setCeiling.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 422, error: { code: 'validation', errors: { amount: ['Negative'] } } })),
    );
    const store = TestBed.inject(SettingsStore);

    const outcome = await store.setCeiling('b1', -1);

    expect(outcome.ok).toBe(false);
    expect(outcome.errors).toEqual({ amount: ['Negative'] });
    expect(store.error()).toBe(outcome.errorKey);
    expect(api.getCastelletto).not.toHaveBeenCalled();

    store.clearError();
    expect(store.error()).toBeNull();
  });
});
