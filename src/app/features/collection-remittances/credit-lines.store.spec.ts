import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CollectionRemittancesApiService, TreasuryApiService } from '@core';
import { CreditLinesStore } from './credit-lines.store';

describe('CreditLinesStore', () => {
  const api = {
    getCreditLinesDashboard: vi.fn(),
    listCreditLines: vi.fn(),
    createCreditLine: vi.fn(),
    updateCreditLine: vi.fn(),
  };
  const treasury = { getBankAccounts: vi.fn() };

  beforeEach(() => {
    vi.resetAllMocks();
    treasury.getBankAccounts.mockReturnValue(of({ data: [{ id: 'b1' }] }));
    api.getCreditLinesDashboard.mockReturnValue(of({ data: [{ bank: 'b1' }] }));
    api.listCreditLines.mockReturnValue(of({ data: [{ id: 'l1' }] }));
    TestBed.configureTestingModule({
      providers: [
        CreditLinesStore,
        { provide: CollectionRemittancesApiService, useValue: api },
        { provide: TreasuryApiService, useValue: treasury },
      ],
    });
  });

  it('loads banks, dashboard and lines together', async () => {
    const store = TestBed.inject(CreditLinesStore);

    await store.load();

    expect(store.banks()).toHaveLength(1);
    expect(store.dashboard()).toHaveLength(1);
    expect(store.lines()).toHaveLength(1);
    expect(store.loading()).toBe(false);
    expect(store.error()).toBeNull();
  });

  it('keeps the translation key of a failed load', async () => {
    api.listCreditLines.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 500, error: { code: 'credit_line_unavailable' } })),
    );
    const store = TestBed.inject(CreditLinesStore);

    await store.load();

    expect(store.loading()).toBe(false);
    expect(store.error()).toBe('collections.error.credit_line_unavailable');
  });

  it('creates without an id, updates with one and reloads afterwards', async () => {
    api.createCreditLine.mockReturnValue(of({}));
    api.updateCreditLine.mockReturnValue(of({}));
    const store = TestBed.inject(CreditLinesStore);
    const payload = {} as never;

    expect((await store.save(null, payload)).ok).toBe(true);
    expect((await store.save('l1', payload)).ok).toBe(true);

    expect(api.createCreditLine).toHaveBeenCalledOnce();
    expect(api.updateCreditLine).toHaveBeenCalledWith('l1', payload);
    expect(api.listCreditLines).toHaveBeenCalledTimes(2);
    expect(store.saving()).toBe(false);
  });

  it('returns the field errors of a refused save and clears them on demand', async () => {
    api.createCreditLine.mockReturnValue(
      throwError(
        () => new HttpErrorResponse({ status: 422, error: { code: 'validation', errors: { limit: ['Too high'] } } }),
      ),
    );
    const store = TestBed.inject(CreditLinesStore);

    const outcome = await store.save(null, {} as never);

    expect(outcome.ok).toBe(false);
    expect(outcome.errors).toEqual({ limit: ['Too high'] });
    expect(outcome.detail).toBe('Too high');
    expect(store.error()).toBe('collections.error.validation');
    expect(store.saving()).toBe(false);

    store.clearError();
    expect(store.error()).toBeNull();
  });
});
