import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import {
  CmmsApiService,
  CmmsAsset,
  CmmsEnvelope,
  CmmsReorderRequest,
  CmmsSparePart,
  CmmsWorkOrder,
} from '@core';
import { Observable, of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CmmsAssetsStore,
  CmmsPlansStore,
  CmmsReliabilityStore,
  CmmsSparePartsStore,
  CmmsWorkOrderDetailStore,
  CmmsWorkOrdersStore,
} from './cmms.stores';

const envelope = <T>(data: T, meta?: CmmsEnvelope<T>['meta']): Observable<CmmsEnvelope<T>> =>
  of({ success: true, message: 'ok', data, meta });

const asset = (id: string, overrides: Partial<CmmsAsset> = {}): CmmsAsset =>
  ({
    id,
    parent_id: null,
    path: `/${id}/`,
    depth: 0,
    asset_level: 'machine',
    code: `M-${id}`,
    name: `Machine ${id}`,
    criticality: 'medium',
    operational_status: 'active',
    ...overrides,
  }) as CmmsAsset;

const order = (id: string, overrides: Partial<CmmsWorkOrder> = {}): CmmsWorkOrder =>
  ({
    id,
    number: `WO-${id}`,
    type: 'corrective',
    status: 'open',
    priority: 'normal',
    asset_id: 'a1',
    title: 'Fix',
    ...overrides,
  }) as CmmsWorkOrder;

const part = (id: string, health: CmmsSparePart['health']): CmmsSparePart =>
  ({ id, health }) as CmmsSparePart;

const reorder = (id: string, status: CmmsReorderRequest['status']): CmmsReorderRequest =>
  ({ id, status }) as CmmsReorderRequest;

const refusal = (detail: string): Observable<never> =>
  throwError(() => new HttpErrorResponse({ status: 422, error: { detail } }));

describe('cmms stores', () => {
  const api = {
    getAssetTree: vi.fn(),
    getAsset: vi.fn(),
    getAssetSummary: vi.fn(),
    listMeterReadings: vi.fn(),
    listAssetSpareParts: vi.fn(),
    listPlans: vi.fn(),
    listWorkOrders: vi.fn(),
    listAssets: vi.fn(),
    saveAsset: vi.fn(),
    deleteAsset: vi.fn(),
    moveAsset: vi.fn(),
    addMeterReading: vi.fn(),
    getPlanCalendar: vi.fn(),
    savePlan: vi.fn(),
    generateFromPlan: vi.fn(),
    evaluatePlans: vi.fn(),
    reportBreakdown: vi.fn(),
    saveWorkOrder: vi.fn(),
    getWorkOrder: vi.fn(),
    transitionWorkOrder: vi.fn(),
    startTimer: vi.fn(),
    saveTaskResult: vi.fn(),
    consumeWorkOrderPart: vi.fn(),
    listSpareParts: vi.fn(),
    listReorderRequests: vi.fn(),
    createReorderRequest: vi.fn(),
    approveReorder: vi.fn(),
    rejectReorder: vi.fn(),
    evaluateReorders: vi.fn(),
    getDashboard: vi.fn(),
    getReliability: vi.fn(),
    getPareto: vi.fn(),
    getCosts: vi.fn(),
  };

  beforeEach(() => {
    vi.resetAllMocks();
    TestBed.configureTestingModule({
      providers: [
        { provide: CmmsApiService, useValue: api },
        CmmsAssetsStore,
        CmmsPlansStore,
        CmmsReliabilityStore,
        CmmsSparePartsStore,
        CmmsWorkOrderDetailStore,
        CmmsWorkOrdersStore,
      ],
    });
  });

  describe('CmmsAssetsStore', () => {
    const wire = (): void => {
      api.getAsset.mockReturnValue(envelope(asset('a1')));
      api.getAssetSummary.mockReturnValue(
        envelope({
          open_work_orders: 2,
          total_maintenance_cost: 10,
          availability_percentage: 98,
          mtbf_hours: 100,
          mttr_hours: 2,
          failures_count: 1,
          downtime_minutes: 120,
          children_count: 0,
          breadcrumb: [{ id: 'a1', code: 'M-a1', name: 'x', asset_level: 'machine' }],
        }),
      );
      api.listMeterReadings.mockReturnValue(envelope([]));
      api.listAssetSpareParts.mockReturnValue(envelope([part('s1', 'ok')]));
      api.listPlans.mockReturnValue(envelope([]));
      api.listWorkOrders.mockReturnValue(envelope([order('w1')]));
      api.listAssets.mockReturnValue(envelope([asset('c1', { parent_id: 'a1' })]));
    };

    it('loads the tree', async () => {
      api.getAssetTree.mockReturnValue(envelope([{ id: 'a1', children: [] }]));
      const store = TestBed.inject(CmmsAssetsStore);

      await store.loadTree();

      expect(store.tree()).toHaveLength(1);
      expect(store.isEmpty()).toBe(false);
      expect(store.loading()).toBe(false);
    });

    it('keeps the error of a failed tree load', async () => {
      api.getAssetTree.mockReturnValue(refusal('Forbidden'));
      const store = TestBed.inject(CmmsAssetsStore);

      await store.loadTree();

      expect(store.error()?.detail).toBe('Forbidden');
    });

    it('loads the whole detail of the selected asset', async () => {
      wire();
      const store = TestBed.inject(CmmsAssetsStore);

      await store.select('a1');

      expect(store.selectedId()).toBe('a1');
      expect(store.selected()?.id).toBe('a1');
      expect(store.summary()?.open_work_orders).toBe(2);
      expect(store.breadcrumb()).toHaveLength(1);
      expect(store.spareParts()).toHaveLength(1);
      expect(store.workOrders()).toHaveLength(1);
      expect(store.children()).toHaveLength(1);
      expect(api.listPlans).toHaveBeenCalledWith({ asset_id: 'a1', per_page: 50 });
    });

    it('saves an asset then reloads the tree and the detail', async () => {
      wire();
      api.saveAsset.mockReturnValue(envelope(asset('a1')));
      api.getAssetTree.mockReturnValue(envelope([]));
      const store = TestBed.inject(CmmsAssetsStore);

      const outcome = await store.save({ code: 'M-1' }, null);

      expect(outcome.ok).toBe(true);
      expect(api.getAssetTree).toHaveBeenCalledTimes(1);
      expect(store.selectedId()).toBe('a1');
    });

    it('returns the refusal of a failed save instead of throwing', async () => {
      api.saveAsset.mockReturnValue(refusal('Code already used'));
      const store = TestBed.inject(CmmsAssetsStore);

      const outcome = await store.save({ code: 'M-1' }, null);

      expect(outcome.ok).toBe(false);
      expect(outcome.problem?.detail).toBe('Code already used');
    });

    it('clears the selection when the asset is deleted', async () => {
      wire();
      api.deleteAsset.mockReturnValue(envelope(null));
      api.getAssetTree.mockReturnValue(envelope([]));
      const store = TestBed.inject(CmmsAssetsStore);
      await store.select('a1');

      const outcome = await store.remove('a1');

      expect(outcome.ok).toBe(true);
      expect(store.selected()).toBeNull();
    });

    it('records a manual reading and reloads the detail', async () => {
      wire();
      api.addMeterReading.mockReturnValue(envelope({ id: 'r1', reading_value: 10 }));
      const store = TestBed.inject(CmmsAssetsStore);

      const outcome = await store.addReading('a1', { reading_value: 10 });

      expect(outcome.ok).toBe(true);
      expect(api.getAsset).toHaveBeenCalledWith('a1');
    });
  });

  describe('CmmsPlansStore', () => {
    it('loads the list with the filters and the pagination meta', async () => {
      api.listPlans.mockReturnValue(
        envelope([{ id: 'p1' }], { current_page: 2, per_page: 25, total: 30, last_page: 2 }),
      );
      const store = TestBed.inject(CmmsPlansStore);

      await store.load({ trigger_type: 'time', page: 2 });

      expect(api.listPlans).toHaveBeenCalledWith({ per_page: 25, trigger_type: 'time', page: 2 });
      expect(store.items()).toHaveLength(1);
      expect(store.meta()?.total).toBe(30);
    });

    it('counts the overdue and due entries of the calendar', async () => {
      api.getPlanCalendar.mockReturnValue(
        envelope([{ state: 'overdue' }, { state: 'due' }, { state: 'due' }, { state: 'upcoming' }]),
      );
      const store = TestBed.inject(CmmsPlansStore);

      await store.loadCalendar({ from: '2026-01-01' });

      expect(store.overdueCount()).toBe(1);
      expect(store.dueCount()).toBe(2);
    });

    it('generates a work order and reports the evaluation result', async () => {
      api.generateFromPlan.mockReturnValue(envelope(order('w9')));
      api.evaluatePlans.mockReturnValue(envelope({ generated: [order('w1')], count: 1 }));
      const store = TestBed.inject(CmmsPlansStore);

      expect((await store.generate('p1')).value?.id).toBe('w9');
      expect((await store.evaluate()).value?.count).toBe(1);
    });
  });

  describe('CmmsWorkOrdersStore', () => {
    it('groups the orders by status for the board', async () => {
      api.listWorkOrders.mockReturnValue(
        envelope([
          order('1'),
          order('2', { status: 'in_progress', priority: 'emergency' }),
          order('3'),
        ]),
      );
      const store = TestBed.inject(CmmsWorkOrdersStore);

      await store.load();

      expect(store.byStatus().open).toHaveLength(2);
      expect(store.byStatus().in_progress).toHaveLength(1);
      expect(store.emergencyCount()).toBe(1);
    });

    it('adds a reported breakdown at the head of the list', async () => {
      api.listWorkOrders.mockReturnValue(envelope([order('1')]));
      api.reportBreakdown.mockReturnValue(envelope(order('2', { type: 'corrective' })));
      const store = TestBed.inject(CmmsWorkOrdersStore);
      await store.load();

      const outcome = await store.reportBreakdown({ asset_id: 'a1', title: 'Stop' });

      expect(outcome.ok).toBe(true);
      expect(store.items().map((item) => item.id)).toEqual(['2', '1']);
    });
  });

  describe('CmmsWorkOrderDetailStore', () => {
    it('offers the transitions of the API and applies the result of one', async () => {
      api.getWorkOrder.mockReturnValue(
        envelope(order('w1', { allowed_transitions: ['in_progress', 'cancelled'] })),
      );
      api.transitionWorkOrder.mockReturnValue(
        envelope(order('w1', { status: 'in_progress', allowed_transitions: ['completed'] })),
      );
      const store = TestBed.inject(CmmsWorkOrderDetailStore);

      await store.load('w1');
      expect(store.transitions()).toEqual(['in_progress', 'cancelled']);

      const outcome = await store.transition('w1', { to: 'in_progress' });

      expect(outcome.ok).toBe(true);
      expect(store.order()?.status).toBe('in_progress');
      expect(store.transitions()).toEqual(['completed']);
    });

    it('counts the checklist progress', async () => {
      api.getWorkOrder.mockReturnValue(
        envelope(
          order('w1', {
            tasks: [
              { id: 't1', completed_at: '2026-01-01' },
              { id: 't2', completed_at: null },
            ] as CmmsWorkOrder['tasks'],
          }),
        ),
      );
      const store = TestBed.inject(CmmsWorkOrderDetailStore);

      await store.load('w1');

      expect(store.checklistDone()).toBe(1);
      expect(store.checklistTotal()).toBe(2);
    });

    it('keeps the order when a transition is refused', async () => {
      api.getWorkOrder.mockReturnValue(envelope(order('w1')));
      api.transitionWorkOrder.mockReturnValue(refusal('Required checklist items are open'));
      const store = TestBed.inject(CmmsWorkOrderDetailStore);
      await store.load('w1');

      const outcome = await store.transition('w1', { to: 'completed' });

      expect(outcome.ok).toBe(false);
      expect(outcome.problem?.detail).toBe('Required checklist items are open');
      expect(store.order()?.status).toBe('open');
    });
  });

  describe('CmmsSparePartsStore', () => {
    it('counts the parts by health and the pending requests', async () => {
      api.listSpareParts.mockReturnValue(
        envelope([part('1', 'critical'), part('2', 'low'), part('3', 'ok'), part('4', 'critical')]),
      );
      api.listReorderRequests.mockReturnValue(
        envelope([reorder('1', 'pending'), reorder('2', 'converted')]),
      );
      const store = TestBed.inject(CmmsSparePartsStore);

      await store.load();
      await store.loadReorders();

      expect(store.criticalCount()).toBe(2);
      expect(store.lowCount()).toBe(1);
      expect(store.pendingCount()).toBe(1);
    });

    it('approves with conversion and rejects with a reason', async () => {
      api.listReorderRequests.mockReturnValue(
        envelope([reorder('1', 'pending'), reorder('2', 'pending')]),
      );
      api.approveReorder.mockReturnValue(envelope(reorder('1', 'converted')));
      api.rejectReorder.mockReturnValue(envelope(reorder('2', 'rejected')));
      const store = TestBed.inject(CmmsSparePartsStore);
      await store.loadReorders();

      await store.approve('1');
      await store.reject('2', 'duplicate');

      expect(api.approveReorder).toHaveBeenCalledWith('1', true);
      expect(api.rejectReorder).toHaveBeenCalledWith('2', 'duplicate');
      expect(store.reorders().map((request) => request.status)).toEqual(['converted', 'rejected']);
      expect(store.pendingCount()).toBe(0);
    });

    it('evaluates the thresholds and returns the number of new requests', async () => {
      api.evaluateReorders.mockReturnValue(
        envelope({ created: [reorder('3', 'pending')], count: 1 }),
      );
      api.listReorderRequests.mockReturnValue(envelope([reorder('3', 'pending')]));
      const store = TestBed.inject(CmmsSparePartsStore);

      const outcome = await store.evaluate();

      expect(outcome.value).toBe(1);
      expect(store.reorders()).toHaveLength(1);
    });
  });

  describe('CmmsReliabilityStore', () => {
    it('loads the dashboard, the rows, the Pareto and the costs together', async () => {
      api.getDashboard.mockReturnValue(envelope({ mtbf_hours: 120 }));
      api.getReliability.mockReturnValue(
        envelope([
          { asset_id: 'a', failures_count: 2, downtime_minutes: 60 },
          { asset_id: 'b', failures_count: 0, downtime_minutes: 0 },
          { asset_id: 'c', failures_count: 1, downtime_minutes: 300 },
        ]),
      );
      api.getPareto.mockReturnValue(
        envelope([
          { id: 'a', label: 'A', count: 2, downtime_minutes: 60, cumulative_percentage: 100 },
        ]),
      );
      api.getCosts.mockReturnValue(envelope({ by_asset: [], by_month: [] }));
      const store = TestBed.inject(CmmsReliabilityStore);

      await store.load({ from: '2026-01-01' });

      expect(store.dashboard()?.mtbf_hours).toBe(120);
      expect(store.worstAssets().map((row) => row.asset_id)).toEqual(['c', 'a']);
      expect(api.getPareto).toHaveBeenCalledWith({ from: '2026-01-01' }, 'asset');
    });

    it('reloads only the Pareto when its mode changes', async () => {
      api.getPareto.mockReturnValue(envelope([]));
      const store = TestBed.inject(CmmsReliabilityStore);

      await store.setParetoMode('cause');

      expect(store.paretoMode()).toBe('cause');
      expect(api.getPareto).toHaveBeenCalledWith({}, 'cause');
      expect(api.getDashboard).not.toHaveBeenCalled();
    });
  });
});
