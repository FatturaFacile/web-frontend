import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MasterDataApiService } from '@core';
import { MdmAuditsStore, MdmCandidatesStore, MdmWizardStore } from './master-data.stores';
import { audit, candidate, pageOf, previewPartner } from './master-data.testing';

const refusal = (detail: string) =>
  throwError(() => new HttpErrorResponse({ status: 422, error: { status: 422, detail } }));

describe('master data stores', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;

  beforeEach(() => {
    api = {
      listCandidates: vi.fn(() => of(pageOf([candidate('c-1'), candidate('c-2')]))),
      resolveCandidate: vi.fn((id: string) => of(candidate(id, { resolution_action: 'KeepBoth' }))),
      startBatch: vi.fn(() => of({ enrich: true, scan_duplicates: true })),
      listMergeAudits: vi.fn(() => of(pageOf([audit('a-1')]))),
      mergePreview: vi.fn(() =>
        of([
          previewPartner('p-1', { email: null }, { invoices: 4 }),
          previewPartner('p-2', { email: 'a@rossi.it' }, { invoices: 2, orders: 1, ledger_entries: 7 }),
        ]),
      ),
      merge: vi.fn(() => of([audit('a-9')])),
    };
    TestBed.configureTestingModule({ providers: [{ provide: MasterDataApiService, useValue: api }] });
  });

  describe('candidates', () => {
    it('loads the pending candidates and removes a resolved one from the pending list', async () => {
      const store = TestBed.runInInjectionContext(() => new MdmCandidatesStore());
      await store.load();

      expect(api['listCandidates']).toHaveBeenCalledWith(expect.objectContaining({ resolution_action: 'Pending', page: 1 }));
      expect(store.items()).toHaveLength(2);

      const outcome = await store.resolve('c-1', { action: 'KeepBoth' });

      expect(outcome.ok).toBe(true);
      expect(store.items().map((item) => item.id)).toEqual(['c-2']);
      expect(store.busyId()).toBeNull();
    });

    it('keeps the resolved candidate in a list that shows every state', async () => {
      const store = TestBed.runInInjectionContext(() => new MdmCandidatesStore());
      await store.setFilters({ resolution_action: null });
      await store.resolve('c-1', { action: 'KeepBoth' });

      expect(store.items().find((item) => item.id === 'c-1')?.resolution_action).toBe('KeepBoth');
    });

    it('reloads after a merge: other candidates change too', async () => {
      const store = TestBed.runInInjectionContext(() => new MdmCandidatesStore());
      await store.load();
      api['listCandidates'].mockClear();

      await store.resolve('c-1', { action: 'Merge', survivor_partner_id: 'p-1' });

      expect(api['listCandidates']).toHaveBeenCalledTimes(1);
    });

    it('returns the refusal of the API and keeps the list', async () => {
      api['resolveCandidate'].mockReturnValue(refusal('Already resolved'));
      const store = TestBed.runInInjectionContext(() => new MdmCandidatesStore());
      await store.load();

      const outcome = await store.resolve('c-1', { action: 'Discard' });

      expect(outcome).toEqual({ ok: false, message: 'Already resolved', status: 422 });
      expect(store.items()).toHaveLength(2);
    });

    it('goes back to the first page when a filter changes and reports a failed load', async () => {
      const store = TestBed.runInInjectionContext(() => new MdmCandidatesStore());
      await store.setFilters({ page: 3 });
      await store.setFilters({ min_score: 90 });

      expect(store.filters()).toMatchObject({ page: 1, min_score: 90 });

      api['listCandidates'].mockReturnValue(refusal('boom'));
      await store.load();
      expect(store.error()?.message).toBe('boom');
      expect(store.loading()).toBe(false);
    });

    it('starts the batch', async () => {
      const store = TestBed.runInInjectionContext(() => new MdmCandidatesStore());

      expect((await store.startBatch({ enrich: true })).ok).toBe(true);
      expect(api['startBatch']).toHaveBeenCalledWith({ enrich: true });
      expect(store.batchBusy()).toBe(false);
    });
  });

  it('loads the merge history', async () => {
    const store = TestBed.runInInjectionContext(() => new MdmAuditsStore());
    await store.load(2);

    expect(api['listMergeAudits']).toHaveBeenCalledWith({ page: 2, per_page: 25 });
    expect(store.items()).toHaveLength(1);
    expect(store.page()).toBe(2);
  });

  describe('wizard', () => {
    it('makes the first partner the master and defaults every conflict to its value', async () => {
      const store = TestBed.runInInjectionContext(() => new MdmWizardStore());
      await store.load(['p-1', 'p-2']);

      expect(store.survivorId()).toBe('p-1');
      expect(store.canMerge()).toBe(true);
      expect(store.choices()['company_name']).toBe('p-1');
      expect(store.movedTotals()).toEqual({ invoices: 2, orders: 1, ledger_entries: 7, other: 0 });
      expect(store.resolutions()).toEqual({});
    });

    it('re-chooses the defaults when another master is picked and ignores a stranger', async () => {
      const store = TestBed.runInInjectionContext(() => new MdmWizardStore());
      await store.load(['p-1', 'p-2']);

      store.selectSurvivor('p-2');
      expect(store.survivorId()).toBe('p-2');
      expect(store.movedTotals().invoices).toBe(4);

      store.selectSurvivor('nobody');
      expect(store.survivorId()).toBe('p-2');
    });

    it('turns the user choices into field resolutions', async () => {
      const store = TestBed.runInInjectionContext(() => new MdmWizardStore());
      await store.load(['p-1', 'p-2']);

      store.choose('company_name', 'p-2');
      expect(store.resolutions()).toEqual({ company_name: 'p-2' });

      store.choose('company_name', 'p-1');
      expect(store.resolutions()).toEqual({});

      store.takeAll('p-2');
      expect(store.resolutions()).toEqual({ company_name: 'p-2' });
    });

    it('executes the atomic merge with the absorbed partners and the resolutions', async () => {
      const store = TestBed.runInInjectionContext(() => new MdmWizardStore());
      await store.load(['p-1', 'p-2']);
      store.takeAll('p-2');

      const outcome = await store.execute();

      expect(outcome.ok).toBe(true);
      expect(api['merge']).toHaveBeenCalledWith({
        survivor_partner_id: 'p-1',
        absorbed_partner_ids: ['p-2'],
        field_resolutions: { company_name: 'p-2' },
      });
      expect(store.result()?.[0].id).toBe('a-9');
      expect(store.merging()).toBe(false);
    });

    it('shows the refusal of a failed merge and keeps the wizard open', async () => {
      api['merge'].mockReturnValue(refusal('Reference blocked'));
      const store = TestBed.runInInjectionContext(() => new MdmWizardStore());
      await store.load(['p-1', 'p-2']);

      const outcome = await store.execute();

      expect(outcome.ok).toBe(false);
      expect(store.error()?.message).toBe('Reference blocked');
      expect(store.result()).toBeNull();
    });

    it('does not merge fewer than two partners and reports a failed preview', async () => {
      const store = TestBed.runInInjectionContext(() => new MdmWizardStore());

      expect((await store.execute()).ok).toBe(false);
      expect(api['merge']).not.toHaveBeenCalled();

      api['mergePreview'].mockReturnValue(refusal('Not found'));
      await store.load(['p-1', 'nope']);
      expect(store.error()?.message).toBe('Not found');
      expect(store.canMerge()).toBe(false);
    });

    it('moves between the steps and resets', async () => {
      const store = TestBed.runInInjectionContext(() => new MdmWizardStore());
      await store.load(['p-1', 'p-2']);

      store.goTo(2);
      store.setAcknowledged(true);
      expect(store.step()).toBe(2);
      expect(store.acknowledged()).toBe(true);

      store.reset();
      expect(store.step()).toBe(0);
      expect(store.partners()).toEqual([]);
    });
  });
});
