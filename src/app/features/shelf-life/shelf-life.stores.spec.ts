import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ShelfLifeApiService, ShelfLifeDashboard, ShelfLifeRow } from '@core';
import {
  FefoAllocationStore,
  OverrideLogStore,
  PickConfirmStore,
  ShelfLifeDashboardStore,
  ShelfLifeRulesStore,
} from './shelf-life.stores';

const KPIS: ShelfLifeDashboard['kpis'] = {
  buckets: {
    green: { lots: 1, quantity: '10', value: '100' },
    yellow: { lots: 0, quantity: '0', value: '0' },
    red: { lots: 2, quantity: '5', value: '50' },
    black: { lots: 1, quantity: '1', value: '10' },
  },
  expiring_soon_value: '50',
  quarantine_value: '10',
  total_value: '160',
  as_of: '2027-01-01',
};

const ROW = { lot_id: 'lot-1', lot_number: 'L1', quant_id: 'q-1' } as ShelfLifeRow;

describe('shelf-life stores', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;

  beforeEach(() => {
    api = {
      getDashboard: vi.fn(() =>
        of({ kpis: KPIS, data: [ROW], meta: { current_page: 1, last_page: 1, per_page: 20, total: 1 } }),
      ),
      getLot: vi.fn(() => of({ id: 'lot-1' })),
      quarantineLot: vi.fn(() => of({ id: 'lot-1' })),
      runQuarantineCheck: vi.fn(() =>
        of({ lots: 2, quantity_moved: '9', reservations_released: 1, pick_lines_released: 3 }),
      ),
      listRules: vi.fn(() => of({ data: [], meta: { current_page: 1, last_page: 1, per_page: 20, total: 0 } })),
      saveRule: vi.fn(() => of({ id: 'r-1' })),
      deleteRule: vi.fn(() => of(undefined)),
      allocate: vi.fn(() => of({ mode: 'simulate', warehouse_id: 'w-1', warnings: [], items: [] })),
      getPickList: vi.fn(() => of({ id: 'pl-1', pick_list_number: 'PL-1' })),
      confirmPick: vi.fn(),
      listOverrideLogs: vi.fn(() =>
        of({
          data: [{ id: 'g-1', authorized_by_user_id: 'u-1', authorized_by_name: 'Anna' }],
          meta: { current_page: 1, last_page: 1, per_page: 20, total: 1 },
        }),
      ),
    };
    TestBed.configureTestingModule({
      providers: [{ provide: ShelfLifeApiService, useValue: api }],
    });
  });

  describe('dashboard', () => {
    it('loads the rows and the KPIs', async () => {
      const store = TestBed.runInInjectionContext(() => new ShelfLifeDashboardStore());
      await store.load();

      expect(store.rows()).toEqual([ROW]);
      expect(store.kpis()?.buckets.red.lots).toBe(2);
      expect(store.meta()?.total).toBe(1);
      expect(store.failed()).toBe(false);
    });

    it('toggles a traffic-light card: a second click clears the filter, and each change goes back to page 1', async () => {
      const store = TestBed.runInInjectionContext(() => new ShelfLifeDashboardStore());
      await store.setPage(3);
      expect(store.filters().page).toBe(3);

      await store.toggleTrafficLight('red');
      expect(store.filters().traffic_light).toBe('red');
      expect(store.filters().page).toBe(1);
      expect(api['getDashboard']).toHaveBeenLastCalledWith(expect.objectContaining({ traffic_light: 'red' }));

      await store.toggleTrafficLight('red');
      expect(store.filters().traffic_light).toBeNull();
    });

    it('filters by warehouse and clears every filter', async () => {
      const store = TestBed.runInInjectionContext(() => new ShelfLifeDashboardStore());
      await store.setFilter('warehouse_id', 'w-1');
      expect(store.filters().warehouse_id).toBe('w-1');

      await store.clearFilters();
      expect(store.filters().warehouse_id).toBeUndefined();
      expect(store.filters().page).toBe(1);
    });

    it('marks a failed load', async () => {
      api['getDashboard'].mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 500 })));
      const store = TestBed.runInInjectionContext(() => new ShelfLifeDashboardStore());
      await store.load();
      expect(store.failed()).toBe(true);
      expect(store.loading()).toBe(false);
    });

    it('opens a lot with its detail and closes it', async () => {
      const store = TestBed.runInInjectionContext(() => new ShelfLifeDashboardStore());
      await store.openLot(ROW);
      expect(store.selected()).toEqual(ROW);
      expect(store.lot()?.id).toBe('lot-1');

      store.closeLot();
      expect(store.selected()).toBeNull();
    });

    it('quarantines a lot and reloads; a 403 comes back as an outcome', async () => {
      const store = TestBed.runInInjectionContext(() => new ShelfLifeDashboardStore());
      const ok = await store.quarantine('lot-1', 'Recall');
      expect(ok.ok).toBe(true);
      expect(api['quarantineLot']).toHaveBeenCalledWith('lot-1', 'Recall');
      expect(api['getDashboard']).toHaveBeenCalledTimes(1);

      api['quarantineLot'].mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 403 })));
      const refused = await store.quarantine('lot-1', 'Recall');
      expect(refused).toMatchObject({ ok: false, status: 403 });
      expect(store.busy()).toBe(false);
    });

    it('keeps the counts of the quarantine sweep', async () => {
      const store = TestBed.runInInjectionContext(() => new ShelfLifeDashboardStore());
      const outcome = await store.runSweep();

      expect(outcome.ok).toBe(true);
      expect(store.sweep()).toEqual({
        lots: 2,
        quantity_moved: '9',
        reservations_released: 1,
        pick_lines_released: 3,
      });
      store.clearSweep();
      expect(store.sweep()).toBeNull();
    });
  });

  describe('rules', () => {
    it('limits the list to the customer of the detail view', async () => {
      const store = TestBed.runInInjectionContext(() => new ShelfLifeRulesStore());
      await store.setCustomer('c-1');

      expect(api['listRules']).toHaveBeenLastCalledWith(expect.objectContaining({ customer_id: 'c-1' }));
    });

    it('saves and reloads, and reports the field errors of a 422', async () => {
      const store = TestBed.runInInjectionContext(() => new ShelfLifeRulesStore());
      const payload = { customer_id: 'c-1' } as never;

      expect((await store.save(payload, 'r-1')).ok).toBe(true);
      expect(api['saveRule']).toHaveBeenCalledWith(payload, 'r-1');

      api['saveRule'].mockReturnValueOnce(
        throwError(
          () => new HttpErrorResponse({ status: 422, error: { errors: { min_residual_days: ['Required'] } } }),
        ),
      );
      const refused = await store.save(payload);
      expect(refused).toMatchObject({ ok: false, status: 422, errors: { min_residual_days: ['Required'] } });
    });

    it('deletes a rule and reloads', async () => {
      const store = TestBed.runInInjectionContext(() => new ShelfLifeRulesStore());
      expect((await store.remove('r-1')).ok).toBe(true);
      expect(api['deleteRule']).toHaveBeenCalledWith('r-1');
      expect(api['listRules']).toHaveBeenCalled();
    });
  });

  describe('allocation', () => {
    it('keeps the plan of a simulation and the pick list it names', async () => {
      const store = TestBed.runInInjectionContext(() => new FefoAllocationStore());
      const outcome = await store.allocate({ warehouse_id: 'w-1', mode: 'simulate' });

      expect(outcome.ok).toBe(true);
      expect(store.result()?.mode).toBe('simulate');
      expect(await store.loadPickList('pl-1')).toBe(true);
      expect(store.pickList()?.pick_list_number).toBe('PL-1');
    });

    it('reports a refused allocation', async () => {
      api['allocate'].mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 403 })));
      const store = TestBed.runInInjectionContext(() => new FefoAllocationStore());
      const outcome = await store.allocate({ warehouse_id: 'w-1', mode: 'execute' });

      expect(outcome.status).toBe(403);
      expect(store.failed()).toBe(true);
    });
  });

  describe('pick confirmation', () => {
    it('keeps the hard block and then confirms with the override', async () => {
      const store = TestBed.runInInjectionContext(() => new PickConfirmStore());
      const problem = { code: 'shelf_life.hard_block', requires_override: true };
      api['confirmPick'].mockReturnValueOnce(of({ kind: 'hard_block', problem }));

      const first = await store.confirm('pl-1', 'line-1', { quantity: 5 });
      expect(first.kind).toBe('hard_block');
      expect(store.refusal()?.kind).toBe('hard_block');

      const override = { reason_code: 'customer_agreement' as const, justification_notes: 'Agreed' };
      api['confirmPick'].mockReturnValueOnce(
        of({ kind: 'confirmed', line: { id: 'line-1' }, withOverride: true }),
      );
      const second = await store.confirm('pl-1', 'line-1', { quantity: 5, override });

      expect(second.kind).toBe('confirmed');
      expect(api['confirmPick']).toHaveBeenLastCalledWith('pl-1', 'line-1', { quantity: 5, override });
      expect(store.refusal()).toBeNull();
    });

    it('keeps the warning variant for a 409', async () => {
      const store = TestBed.runInInjectionContext(() => new PickConfirmStore());
      api['confirmPick'].mockReturnValueOnce(of({ kind: 'confirmation_required', problem: {} }));
      await store.confirm('pl-1', 'line-1', { quantity: 5 });
      expect(store.refusal()?.kind).toBe('confirmation_required');
    });

    it('keeps the refusal visible when the override is not authorized', async () => {
      const store = TestBed.runInInjectionContext(() => new PickConfirmStore());
      api['confirmPick'].mockReturnValueOnce(of({ kind: 'hard_block', problem: {} }));
      await store.confirm('pl-1', 'line-1', { quantity: 5 });

      api['confirmPick'].mockReturnValueOnce(of({ kind: 'not_authorized', problem: null }));
      const outcome = await store.confirm('pl-1', 'line-1', { quantity: 5 });

      expect(outcome.kind).toBe('not_authorized');
      expect(store.refusal()?.kind).toBe('hard_block');
    });

    it('stores field errors and resets', async () => {
      const store = TestBed.runInInjectionContext(() => new PickConfirmStore());
      api['confirmPick'].mockReturnValueOnce(of({ kind: 'invalid', errors: { quantity: ['Bad'] } }));
      await store.confirm('pl-1', 'line-1', { quantity: 0 });
      expect(store.errors()).toEqual({ quantity: ['Bad'] });

      store.reset();
      expect(store.errors()).toEqual({});
      expect(store.refusal()).toBeNull();
    });

    it('reports an unexpected failure with its status', async () => {
      const store = TestBed.runInInjectionContext(() => new PickConfirmStore());
      api['confirmPick'].mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 500 })));
      const outcome = await store.confirm('pl-1', 'line-1', { quantity: 1 });

      expect(outcome).toEqual({ kind: 'failed', status: 500 });
      expect(store.failedStatus()).toBe(500);
    });
  });

  describe('override log', () => {
    it('collects the managers seen as options of the authorizer filter', async () => {
      const store = TestBed.runInInjectionContext(() => new OverrideLogStore());
      await store.load();
      expect(store.authorizers()).toEqual([{ id: 'u-1', name: 'Anna' }]);

      await store.setRange('2027-01-01', '2027-01-31');
      expect(api['listOverrideLogs']).toHaveBeenLastCalledWith(
        expect.objectContaining({ from: '2027-01-01', to: '2027-01-31', page: 1 }),
      );
      await store.setFilter('violation_type', 'shelf_life');
      expect(store.filters().violation_type).toBe('shelf_life');
      await store.clearFilters();
      expect(store.filters().violation_type).toBeUndefined();
    });
  });
});
