import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, Subject, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CollectionRemittancesApiService, TreasuryApiService } from '@core';
import { MandatesStore } from './mandates.store';

describe('MandatesStore', () => {
  const api = {
    listMandates: vi.fn(),
    activateMandate: vi.fn(),
    revokeMandate: vi.fn(),
  };

  beforeEach(() => {
    vi.resetAllMocks();
    api.listMandates.mockReturnValue(of({ data: [{ id: 'm1' }], meta: { current_page: 1 } }));
    TestBed.configureTestingModule({
      providers: [
        MandatesStore,
        { provide: CollectionRemittancesApiService, useValue: api },
        { provide: TreasuryApiService, useValue: { getBankAccounts: vi.fn() } },
      ],
    });
  });

  it('loads the archive with the current filters', async () => {
    const store = TestBed.inject(MandatesStore);

    await store.load();

    expect(api.listMandates).toHaveBeenCalledWith({ page: 1, per_page: 20 });
    expect(store.rows()).toHaveLength(1);
    expect(store.loading()).toBe(false);
  });

  it('resets to the first page when a filter changes but keeps the page on paging', async () => {
    const store = TestBed.inject(MandatesStore);

    await store.setPage(3);
    expect(store.filters().page).toBe(3);

    await store.setFilters({ per_page: 50 });
    expect(store.filters()).toMatchObject({ page: 1, per_page: 50 });
  });

  it('reloads the archive after a lifecycle action', async () => {
    api.activateMandate.mockReturnValue(of({}));
    const store = TestBed.inject(MandatesStore);

    const outcome = await store.activate('m1');

    expect(outcome.ok).toBe(true);
    expect(api.activateMandate).toHaveBeenCalledWith('m1');
    expect(api.listMandates).toHaveBeenCalledOnce();
  });

  it('reports a refused action without reloading', async () => {
    api.revokeMandate.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 409, error: { code: 'mandate_in_use' } })),
    );
    const store = TestBed.inject(MandatesStore);

    const outcome = await store.revoke('m1', 'duplicate');

    expect(outcome.ok).toBe(false);
    expect(outcome.errorKey).toBe('collections.error.mandate_in_use');
    expect(store.error()).toBe('collections.error.mandate_in_use');
    expect(store.saving()).toBe(false);
    expect(api.listMandates).not.toHaveBeenCalled();
  });

  it('ignores the answer of a superseded load', async () => {
    const slow = new Subject<{ data: { id: string }[]; meta: null }>();
    api.listMandates.mockReturnValueOnce(slow).mockReturnValueOnce(of({ data: [{ id: 'new' }], meta: null }));
    const store = TestBed.inject(MandatesStore);

    const first = store.load();
    await store.load();
    slow.next({ data: [{ id: 'old' }], meta: null });
    slow.complete();
    await first;

    expect(store.rows()[0]?.id).toBe('new');
  });
});
