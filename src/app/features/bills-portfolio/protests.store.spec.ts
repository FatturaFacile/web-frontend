import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BillsPortfolioApiService, TreasuryApiService } from '@core';
import { ProtestsStore } from './protests.store';

describe('ProtestsStore', () => {
  const api = {
    listDossiers: vi.fn(),
    getDashboard: vi.fn(),
    listEffects: vi.fn(),
    previewReturn: vi.fn(),
    registerReturn: vi.fn(),
    updateDossier: vi.fn(),
    rechargeDossier: vi.fn(),
  };
  const treasury = { getBankAccounts: vi.fn() };

  beforeEach(() => {
    vi.resetAllMocks();
    api.listDossiers.mockReturnValue(of({ data: [{ id: 'd1' }], meta: { total: 41 } }));
    api.getDashboard.mockReturnValue(of({ data: { cases: { open: 3 } } }));
    treasury.getBankAccounts.mockReturnValue(of({ data: [{ id: 'b1' }] }));
    TestBed.configureTestingModule({
      providers: [
        ProtestsStore,
        { provide: BillsPortfolioApiService, useValue: api },
        { provide: TreasuryApiService, useValue: treasury },
      ],
    });
  });

  it('loads the banks, the dossiers and the case summary on init', async () => {
    const store = TestBed.inject(ProtestsStore);

    await store.init();

    expect(store.banks()).toHaveLength(1);
    expect(store.dossiers()).toHaveLength(1);
    expect(store.total()).toBe(41);
    expect(store.summary()).toEqual({ open: 3 });
    expect(store.loading()).toBe(false);
  });

  it('merges the filters, goes back to page one and sends the paging to the API', async () => {
    const store = TestBed.inject(ProtestsStore);

    await store.setPage(3, 50);
    await store.setFilters({ status: 'open' } as never);

    expect(store.page()).toBe(1);
    expect(api.listDossiers).toHaveBeenLastCalledWith(expect.objectContaining({ status: 'open', page: 1, per_page: 50 }));
  });

  it('keeps only the effects that can still be recalled, found unpaid or protested', async () => {
    api.listEffects.mockReturnValue(
      of({
        data: [
          { id: 'e1', allowed_transitions: ['RICHIAMATO'] },
          { id: 'e2', allowed_transitions: ['INCASSATO'] },
          { id: 'e3', allowed_transitions: ['PROTESTATO', 'INCASSATO'] },
        ],
      }),
    );
    const store = TestBed.inject(ProtestsStore);

    await store.loadCandidates();

    expect(store.candidates().map((effect) => effect.id)).toEqual(['e1', 'e3']);
  });

  it('empties the candidates and keeps the key when they cannot be read', async () => {
    api.listEffects.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 500, error: { code: 'effects_down' } })));
    const store = TestBed.inject(ProtestsStore);

    await store.loadCandidates();

    expect(store.candidates()).toEqual([]);
    expect(store.error()).toContain('effects_down');
  });

  it('keeps the preview of a return and drops it on request or after registering', async () => {
    api.previewReturn.mockReturnValue(of({ data: { fees: '12.00' } }));
    api.registerReturn.mockReturnValue(of({}));
    const store = TestBed.inject(ProtestsStore);

    expect((await store.previewReturn('e1', {} as never)).ok).toBe(true);
    expect(store.preview()).toEqual({ fees: '12.00' });

    store.clearPreview();
    expect(store.preview()).toBeNull();

    await store.previewReturn('e1', {} as never);
    expect((await store.registerReturn('e1', {} as never)).ok).toBe(true);
    expect(store.preview()).toBeNull();
    expect(api.listDossiers).toHaveBeenCalledOnce();
  });

  it('drops the preview and reports a refused preview', async () => {
    api.previewReturn.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 422, error: { code: 'not_returnable' } })));
    const store = TestBed.inject(ProtestsStore);

    const outcome = await store.previewReturn('e1', {} as never);

    expect(outcome.ok).toBe(false);
    expect(store.preview()).toBeNull();
    expect(store.error()).toBe(outcome.errorKey);
  });

  it('keeps the preview when the registration is refused', async () => {
    api.previewReturn.mockReturnValue(of({ data: { fees: '12.00' } }));
    api.registerReturn.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 409, error: { code: 'already_returned' } })));
    const store = TestBed.inject(ProtestsStore);
    await store.previewReturn('e1', {} as never);

    const outcome = await store.registerReturn('e1', {} as never);

    expect(outcome.ok).toBe(false);
    expect(store.preview()).toEqual({ fees: '12.00' });
    expect(store.saving()).toBe(false);
  });

  it('updates and recharges a recovery dossier, then reloads', async () => {
    api.updateDossier.mockReturnValue(of({}));
    api.rechargeDossier.mockReturnValue(of({}));
    const store = TestBed.inject(ProtestsStore);

    expect((await store.updateRecovery('d1', {} as never)).ok).toBe(true);
    expect((await store.recharge('d1')).ok).toBe(true);

    expect(api.rechargeDossier).toHaveBeenCalledWith('d1');
    expect(api.listDossiers).toHaveBeenCalledTimes(2);
  });
});
