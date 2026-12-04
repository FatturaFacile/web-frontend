import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CollectionRemittancesApiService } from '@core';
import { UnpaidsStore } from './unpaids.store';

describe('UnpaidsStore', () => {
  const api = {
    getUnpaidDashboard: vi.fn(),
    getDictionary: vi.fn(),
    processUnpaids: vi.fn(),
    issuePenaltyNote: vi.fn(),
    markPenaltyNotePaid: vi.fn(),
  };

  beforeEach(() => {
    vi.resetAllMocks();
    api.getUnpaidDashboard.mockReturnValue(
      of({
        data: { kpis: { total: 2 }, reasons: [{ code: 'AC01' }], returns: [{ id: 'r1' }] },
        meta: { current_page: 1 },
      }),
    );
    api.getDictionary.mockReturnValue(of({ data: { reasons: [] } }));
    TestBed.configureTestingModule({
      providers: [UnpaidsStore, { provide: CollectionRemittancesApiService, useValue: api }],
    });
  });

  it('spreads the dashboard answer over kpis, reasons and returns', async () => {
    const store = TestBed.inject(UnpaidsStore);

    await store.load();

    expect(store.kpis()).toEqual({ total: 2 });
    expect(store.reasons()).toHaveLength(1);
    expect(store.rows()).toHaveLength(1);
    expect(store.loading()).toBe(false);
  });

  it('loads the dictionary and the dashboard on init, and still loads when the dictionary fails', async () => {
    const store = TestBed.inject(UnpaidsStore);
    await store.init();
    expect(store.dictionary()).not.toBeNull();

    api.getDictionary.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 500, error: { code: 'dictionary_down' } })));
    const failing = TestBed.inject(UnpaidsStore);
    await failing.init();
    expect(failing.error()).toBe('collections.error.dictionary_down');
    expect(api.getUnpaidDashboard).toHaveBeenCalledTimes(2);
  });

  it('only keeps the matches of a preview and does not reload', async () => {
    api.processUnpaids.mockReturnValue(of({ data: { matched: 4 } }));
    const store = TestBed.inject(UnpaidsStore);

    const outcome = await store.process({ preview: true } as never);

    expect(outcome.ok).toBe(true);
    expect(store.preview()).toEqual({ matched: 4 });
    expect(store.processing()).toBe(false);
    expect(api.getUnpaidDashboard).not.toHaveBeenCalled();

    store.clearPreview();
    expect(store.preview()).toBeNull();
  });

  it('books a confirmed run, drops the preview and refreshes the dashboard', async () => {
    api.processUnpaids.mockReturnValue(of({ data: { matched: 4 } }));
    const store = TestBed.inject(UnpaidsStore);

    await store.process({ preview: false } as never);

    expect(store.preview()).toBeNull();
    expect(api.getUnpaidDashboard).toHaveBeenCalledOnce();
  });

  it('reports a refused processing', async () => {
    api.processUnpaids.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 422, error: { code: 'file_unreadable' } })));
    const store = TestBed.inject(UnpaidsStore);

    const outcome = await store.process({ preview: true } as never);

    expect(outcome.ok).toBe(false);
    expect(store.error()).toBe('collections.error.file_unreadable');
    expect(store.processing()).toBe(false);
  });

  it('issues and settles a penalty note, then reloads', async () => {
    api.issuePenaltyNote.mockReturnValue(of({}));
    api.markPenaltyNotePaid.mockReturnValue(of({}));
    const store = TestBed.inject(UnpaidsStore);

    expect((await store.issueNote('n1')).ok).toBe(true);
    expect((await store.markNotePaid('n1')).ok).toBe(true);

    expect(api.issuePenaltyNote).toHaveBeenCalledWith('n1');
    expect(api.markPenaltyNotePaid).toHaveBeenCalledWith('n1');
    expect(api.getUnpaidDashboard).toHaveBeenCalledTimes(2);
  });

  it('resets the page on a filter change', async () => {
    const store = TestBed.inject(UnpaidsStore);

    await store.setPage(3);
    await store.setFilters({ per_page: 10 });

    expect(store.filters()).toMatchObject({ page: 1, per_page: 10 });
  });
});
