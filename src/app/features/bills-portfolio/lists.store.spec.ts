import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BillsPortfolioApiService, TreasuryApiService } from '@core';
import { ListsStore } from './lists.store';

describe('ListsStore', () => {
  const api = {
    getCastelletto: vi.fn(),
    listLists: vi.fn(),
    getList: vi.fn(),
    listEffects: vi.fn(),
    quoteList: vi.fn(),
    createList: vi.fn(),
    presentList: vi.fn(),
    depositChecks: vi.fn(),
    creditList: vi.fn(),
    settleList: vi.fn(),
    deleteList: vi.fn(),
  };
  const treasury = { getBankAccounts: vi.fn() };

  beforeEach(() => {
    vi.resetAllMocks();
    api.getCastelletto.mockReturnValue(of({ data: [{ bank_account_id: 'b1' }] }));
    api.listLists.mockReturnValue(of({ data: [{ id: 'l1' }], meta: { total: 12 } }));
    api.getList.mockReturnValue(of({ data: { id: 'l1', status: 'fresh' } }));
    treasury.getBankAccounts.mockReturnValue(of({ data: [{ id: 'b1' }] }));
    TestBed.configureTestingModule({
      providers: [
        ListsStore,
        { provide: BillsPortfolioApiService, useValue: api },
        { provide: TreasuryApiService, useValue: treasury },
      ],
    });
  });

  it('loads the banks, the castelletto and the lists on init', async () => {
    const store = TestBed.inject(ListsStore);

    await store.init();

    expect(store.banks()).toHaveLength(1);
    expect(store.castelletto()).toHaveLength(1);
    expect(store.lists()).toHaveLength(1);
    expect(store.total()).toBe(12);
    expect(store.loading()).toBe(false);
  });

  it('still loads the lists when the banks cannot be read', async () => {
    treasury.getBankAccounts.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 403, error: { code: 'forbidden' } })));
    const store = TestBed.inject(ListsStore);

    await store.init();

    expect(store.lists()).toHaveLength(1);
    expect(store.banks()).toEqual([]);
  });

  it('keeps the error key when the lists cannot be refreshed', async () => {
    api.listLists.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 500, error: { code: 'lists_down' } })));
    const store = TestBed.inject(ListsStore);

    await store.refresh();

    expect(store.loading()).toBe(false);
    expect(store.error()).toContain('lists_down');
  });

  it('merges the filters, goes back to page one and sends the paging', async () => {
    const store = TestBed.inject(ListsStore);

    await store.setPage(2, 50);
    await store.setFilters({ status: 'PRESENTATA' } as never);

    expect(store.page()).toBe(1);
    expect(api.listLists).toHaveBeenLastCalledWith(expect.objectContaining({ status: 'PRESENTATA', page: 1, per_page: 50 }));
  });

  it('loads the vault with the active effects in portfolio and empties it on failure', async () => {
    api.listEffects.mockReturnValueOnce(of({ data: [{ id: 'e1' }] })).mockReturnValueOnce(
      throwError(() => new HttpErrorResponse({ status: 500, error: { code: 'vault_down' } })),
    );
    const store = TestBed.inject(ListsStore);

    await store.loadVault();
    expect(api.listEffects).toHaveBeenCalledWith({ status: 'IN_PORTAFOGLIO', direction: 'ATTIVO', per_page: 200 });
    expect(store.vault()).toHaveLength(1);

    await store.loadVault();
    expect(store.vault()).toEqual([]);
    expect(store.error()).toContain('vault_down');
  });

  it('opens and closes the detail, and refreshes it with the lists', async () => {
    const store = TestBed.inject(ListsStore);

    await store.openDetail('l1');
    api.getList.mockReturnValue(of({ data: { id: 'l1', status: 'refreshed' } }));
    await store.refresh();
    expect((store.detail() as unknown as { status: string }).status).toBe('refreshed');

    store.closeDetail();
    expect(store.detail()).toBeNull();
  });

  it('keeps the quote of a list and drops it on request', async () => {
    api.quoteList.mockReturnValue(of({ data: { net: '99.00' } }));
    const store = TestBed.inject(ListsStore);

    expect((await store.requestQuote({} as never)).ok).toBe(true);
    expect(store.quote()).toEqual({ net: '99.00' });

    store.clearQuote();
    expect(store.quote()).toBeNull();
  });

  it('drops the quote when it is refused', async () => {
    api.quoteList.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 422, error: { code: 'ceiling_exceeded' } })));
    const store = TestBed.inject(ListsStore);

    const outcome = await store.requestQuote({} as never);

    expect(outcome.ok).toBe(false);
    expect(store.quote()).toBeNull();
    expect(store.error()).toBe(outcome.errorKey);
  });

  it('creates a list and presents it right away only when asked to', async () => {
    api.createList.mockReturnValue(of({ data: { id: 'new' } }));
    api.presentList.mockReturnValue(of({ data: { id: 'new' } }));
    const store = TestBed.inject(ListsStore);

    expect((await store.create({} as never, false)).ok).toBe(true);
    expect(api.presentList).not.toHaveBeenCalled();

    expect((await store.create({} as never, true)).ok).toBe(true);
    expect(api.presentList).toHaveBeenCalledWith('new');
    expect(store.quote()).toBeNull();
  });

  it('keeps the quote when the creation fails', async () => {
    api.quoteList.mockReturnValue(of({ data: { net: '99.00' } }));
    api.createList.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 409, error: { code: 'effect_taken' } })));
    const store = TestBed.inject(ListsStore);
    await store.requestQuote({} as never);

    const outcome = await store.create({} as never, false);

    expect(outcome.ok).toBe(false);
    expect(store.quote()).toEqual({ net: '99.00' });
    expect(store.saving()).toBe(false);
  });

  it('runs the lifecycle actions through the write path and reloads each time', async () => {
    api.depositChecks.mockReturnValue(of({ data: {} }));
    api.presentList.mockReturnValue(of({}));
    api.creditList.mockReturnValue(of({}));
    api.settleList.mockReturnValue(of({}));
    const store = TestBed.inject(ListsStore);

    expect((await store.deposit({} as never)).ok).toBe(true);
    expect((await store.present('l1')).ok).toBe(true);
    expect((await store.credit('l1', '2027-01-10')).ok).toBe(true);
    expect((await store.settle('l1', null)).ok).toBe(true);

    expect(api.creditList).toHaveBeenCalledWith('l1', '2027-01-10');
    expect(api.settleList).toHaveBeenCalledWith('l1', null);
    expect(api.listLists).toHaveBeenCalledTimes(4);
  });

  it('closes the detail before deleting a list', async () => {
    api.deleteList.mockReturnValue(of({}));
    const store = TestBed.inject(ListsStore);
    await store.openDetail('l1');

    const outcome = await store.remove('l1');

    expect(outcome.ok).toBe(true);
    expect(store.detail()).toBeNull();
    expect(api.deleteList).toHaveBeenCalledWith('l1');
  });
});
