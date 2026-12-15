import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CompanyBranch,
  GeoPriceList,
  InternalTransfer,
  MultiBranchApiService,
  SectionalSequence,
  VatActivity,
} from '@core';
import {
  Art36Store,
  BranchesStore,
  BranchPnlStore,
  GeoPriceListsStore,
  SequencesStore,
  upsert,
} from './multi-branch.stores';

const apiError = (code: string, detail = 'Refused') =>
  throwError(() => new HttpErrorResponse({ status: 422, error: { code, detail } }));

const makeBranch = (id: string, isHq = false): CompanyBranch =>
  ({ id, code: `B-${id}`, name: `Branch ${id}`, is_headquarters: isHq }) as unknown as CompanyBranch;

const makeActivity = (id: string, isMain = false, isActive = true): VatActivity =>
  ({ id, code: `ACT-${id}`, name: `Activity ${id}`, is_main_activity: isMain, is_active: isActive }) as unknown as VatActivity;

const makeSequence = (id: string): SectionalSequence =>
  ({ id, code: `SEQ-${id}`, current_last_number: 0 }) as unknown as SectionalSequence;

const makePriceList = (id: string): GeoPriceList =>
  ({ id, name: `List ${id}` }) as unknown as GeoPriceList;

describe('multi-branch.stores', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;

  beforeEach(() => {
    api = {
      listBranches: vi.fn(() => of({ data: [makeBranch('b1', true), makeBranch('b2', false)] })),
      listActivities: vi.fn(() => of({ data: [makeActivity('a1', true, true), makeActivity('a2', false, false)] })),
      saveBranch: vi.fn((payload: { is_headquarters?: boolean }, id?: string) =>
        of({ data: makeBranch(id ?? 'b3', payload.is_headquarters ?? false) }),
      ),
      deleteBranch: vi.fn(() => of({ data: null })),
      listSequences: vi.fn(() => of({ data: [makeSequence('s1')] })),
      saveSequence: vi.fn((_payload: unknown, id?: string) => of({ data: makeSequence(id ?? 's2') })),
      deleteSequence: vi.fn(() => of({ data: null })),
      previewSequence: vi.fn(() => of({ data: { sample: '2026/B1/0001' } })),
      allocateNumber: vi.fn(() =>
        of({
          data: {
            sequence_id: 's1',
            number: 42,
            document_date: '2026-05-01',
            formatted_number: '2026/B1/0042',
          },
        }),
      ),
      listGeoPriceLists: vi.fn(() => of({ data: [makePriceList('pl1')] })),
      getGeoPriceList: vi.fn((id: string) => of({ data: makePriceList(id) })),
      saveGeoPriceList: vi.fn((_payload: unknown, id?: string) => of({ data: makePriceList(id ?? 'pl2') })),
      syncOverrides: vi.fn((id: string) => of({ data: makePriceList(id) })),
      deleteGeoPriceList: vi.fn(() => of({ data: null })),
      resolvePrice: vi.fn(() => of({ data: { unit_price: '12.50' } })),
      listTransfers: vi.fn(() => of({ data: [{ id: 'tr1' } as unknown as InternalTransfer] })),
      saveActivity: vi.fn((payload: { is_main_activity?: boolean }, id?: string) =>
        of({ data: makeActivity(id ?? 'a3', payload.is_main_activity ?? false, true) }),
      ),
      deleteActivity: vi.fn(() => of({ data: null })),
      issueTransfer: vi.fn(() => of({ data: { id: 'tr2' } })),
      getSettlement: vi.fn(() => of({ data: { net_vat: '100.00' } })),
      getProfitAndLoss: vi.fn(() => of({ data: { rows: [{ revenue: 100 }, { revenue: 250 }] } })),
    };

    TestBed.configureTestingModule({
      providers: [
        BranchesStore,
        SequencesStore,
        GeoPriceListsStore,
        Art36Store,
        BranchPnlStore,
        { provide: MultiBranchApiService, useValue: api },
      ],
    });
  });

  it('upsert replaces matching item or prepends new item', () => {
    expect(upsert([{ id: '1', v: 1 }], { id: '1', v: 2 })).toEqual([{ id: '1', v: 2 }]);
    expect(upsert([{ id: '1', v: 1 }], { id: '2', v: 2 }).map((x) => x.id)).toEqual(['2', '1']);
  });

  describe('BranchesStore', () => {
    it('loads branches and activities, computes headquarters, saves and removes', async () => {
      const store = TestBed.inject(BranchesStore);
      await store.load();
      await store.loadActivities();

      expect(store.items()).toHaveLength(2);
      expect(store.headquarters()?.id).toBe('b1');
      expect(store.activities()).toHaveLength(2);

      // Saving new HQ clears is_headquarters on existing branches
      const hqOutcome = await store.save({ is_headquarters: true } as never);
      expect(hqOutcome.ok).toBe(true);
      expect(store.headquarters()?.id).toBe('b3');
      expect(store.items().find((b) => b.id === 'b1')?.is_headquarters).toBe(false);

      // Updating existing HQ keeps it as HQ
      expect((await store.save({ is_headquarters: true } as never, 'b3')).ok).toBe(true);

      // Saving non-HQ preserves existing flags
      const nonHq = await store.save({ is_headquarters: false } as never, 'b2');
      expect(nonHq.ok).toBe(true);

      expect((await store.remove('b3')).ok).toBe(true);
      expect(store.headquarters()).toBeNull();
      expect((await store.remove('b2')).ok).toBe(true);
      expect(store.items().some((b) => b.id === 'b2')).toBe(false);
    });

    it('handles load, activity, save and remove errors', async () => {
      api['listBranches'].mockReturnValueOnce(apiError('load_err'));
      api['listActivities'].mockReturnValueOnce(apiError('act_err'));
      api['saveBranch'].mockReturnValueOnce(apiError('dup_code'));
      const store = TestBed.inject(BranchesStore);

      await store.load();
      expect(store.error()?.code).toBe('load_err');

      await store.loadActivities();
      expect(store.activities()).toEqual([]);

      const saveErr = await store.save({} as never);
      expect(saveErr.ok).toBe(false);
      expect(saveErr.problem?.code).toBe('dup_code');
    });
  });

  describe('SequencesStore', () => {
    it('loads sequences, lookups, saves, removes, previews and allocates', async () => {
      const store = TestBed.inject(SequencesStore);
      await store.load();
      await store.loadLookups();
      expect(store.items()).toHaveLength(1);
      expect(store.branches()).toHaveLength(2);
      expect(store.activities()).toHaveLength(2);

      expect((await store.save({} as never)).ok).toBe(true);
      expect(store.items()).toHaveLength(2);

      await store.previewPattern({ pattern: '{YYYY}' } as never);
      expect(store.preview()).toEqual({ sample: '2026/B1/0001' });

      const alloc = await store.allocate({ sequence_id: 's1' } as never);
      expect(alloc.ok).toBe(true);
      expect(store.items().find((s) => s.id === 's1')?.current_last_number).toBe(42);

      expect((await store.remove('s2')).ok).toBe(true);
      expect(store.items().some((s) => s.id === 's2')).toBe(false);
    });

    it('handles errors in load, lookups, and preview', async () => {
      api['listSequences'].mockReturnValueOnce(apiError('seq_err'));
      api['listBranches'].mockReturnValueOnce(apiError('br_err'));
      api['listActivities'].mockReturnValueOnce(apiError('act_err'));
      api['previewSequence'].mockReturnValueOnce(apiError('prev_err'));
      const store = TestBed.inject(SequencesStore);

      await store.load();
      expect(store.error()?.code).toBe('seq_err');
      await store.loadLookups();
      expect(store.branches()).toEqual([]);
      expect(store.activities()).toEqual([]);
      await store.previewPattern({} as never);
      expect(store.preview()).toBeNull();
    });
  });

  describe('GeoPriceListsStore', () => {
    it('loads lists, branches, gets, saves, syncs overrides, simulates and removes', async () => {
      const store = TestBed.inject(GeoPriceListsStore);
      await store.load();
      await store.loadBranches();
      expect(store.items()).toHaveLength(1);
      expect(store.branches()).toHaveLength(2);

      expect((await store.get('pl1')).value?.id).toBe('pl1');
      expect((await store.save({} as never)).ok).toBe(true);
      expect((await store.saveOverrides('pl1', [])).ok).toBe(true);

      await store.simulate({} as never);
      expect(store.simulation()).toEqual({ unit_price: '12.50' });

      expect((await store.remove('pl2')).ok).toBe(true);
    });

    it('handles errors on load, branches, and simulate', async () => {
      api['listGeoPriceLists'].mockReturnValueOnce(apiError('pl_err'));
      api['listBranches'].mockReturnValueOnce(apiError('br_err'));
      api['resolvePrice'].mockReturnValueOnce(apiError('sim_err'));
      const store = TestBed.inject(GeoPriceListsStore);

      await store.load();
      expect(store.error()?.code).toBe('pl_err');
      await store.loadBranches();
      expect(store.branches()).toEqual([]);
      await store.simulate({} as never);
      expect(store.simulationError()?.code).toBe('sim_err');
    });
  });

  describe('Art36Store', () => {
    it('loads activities/transfers, computes activeActivities, saves, removes, issues transfer, loads settlement', async () => {
      const store = TestBed.inject(Art36Store);
      await store.load();
      expect(store.activities()).toHaveLength(2);
      expect(store.activeActivities()).toHaveLength(1);
      expect(store.transfers()).toHaveLength(1);

      expect((await store.saveActivity({ is_main_activity: true })).ok).toBe(true);
      expect(store.activities().find((a) => a.id === 'a1')?.is_main_activity).toBe(false);
      expect((await store.saveActivity({ is_main_activity: true }, 'a3')).ok).toBe(true);

      expect((await store.saveActivity({ is_main_activity: false }, 'a2')).ok).toBe(true);
      expect((await store.removeActivity('a2')).ok).toBe(true);

      expect((await store.issueTransfer({} as never)).ok).toBe(true);
      expect(store.transfers()).toHaveLength(2);

      await store.loadSettlement({} as never);
      expect(store.settlement()).toEqual({ net_vat: '100.00' });
    });

    it('handles load and settlement errors', async () => {
      api['listActivities'].mockReturnValueOnce(apiError('art_err'));
      api['getSettlement'].mockReturnValueOnce(apiError('set_err'));
      const store = TestBed.inject(Art36Store);

      await store.load();
      expect(store.error()?.code).toBe('art_err');
      await store.loadSettlement({} as never);
      expect(store.settlement()).toBeNull();
      expect(store.error()?.code).toBe('set_err');
    });
  });

  describe('BranchPnlStore', () => {
    it('loads branches and P&L, computes revenueSeries, handles errors', async () => {
      const store = TestBed.inject(BranchPnlStore);
      expect(store.revenueSeries()).toEqual([]);
      await store.loadBranches();
      expect(store.branches()).toHaveLength(2);

      await store.load({} as never);
      expect(store.revenueSeries()).toEqual([100, 250]);

      api['listBranches'].mockReturnValueOnce(apiError('br_err'));
      api['getProfitAndLoss'].mockReturnValueOnce(apiError('pnl_err'));
      await store.loadBranches();
      expect(store.branches()).toEqual([]);
      await store.load({} as never);
      expect(store.pnl()).toBeNull();
      expect(store.error()?.code).toBe('pnl_err');
    });
  });
});
