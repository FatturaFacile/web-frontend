import { HttpErrorResponse, HttpHeaders, HttpResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Observable, of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { EamApiService } from './eam-api.service';
import {
  asset,
  calendarItem,
  entry,
  envelope,
  node,
  order,
  plan,
  schedule,
  spare,
} from './eam.testing';
import {
  EamAssetsStore,
  EamCalendarStore,
  EamDashboardStore,
  EamPlansStore,
  EamSafetyStore,
  EamSparesStore,
  EamWorkOrderDetailStore,
  EamWorkOrdersStore,
  weekStart,
} from './eam.stores';

const refusal = (detail: string, title = 'business_rule'): Observable<never> =>
  throwError(() => new HttpErrorResponse({ status: 422, error: { title, detail } }));

describe('eam stores', () => {
  const api = {
    getDashboard: vi.fn(),
    getAssetTree: vi.fn(),
    getAsset: vi.fn(),
    getAssetKpis: vi.fn(),
    saveAsset: vi.fn(),
    deleteAsset: vi.fn(),
    recordCounters: vi.fn(),
    listPlans: vi.fn(),
    savePlan: vi.fn(),
    deletePlan: vi.fn(),
    evaluatePlans: vi.fn(),
    listWorkOrders: vi.fn(),
    saveWorkOrder: vi.fn(),
    getWorkOrder: vi.fn(),
    assignWorkOrder: vi.fn(),
    signLoto: vi.fn(),
    startWorkOrder: vi.fn(),
    markPendingParts: vi.fn(),
    consumeParts: vi.fn(),
    completeWorkOrder: vi.fn(),
    verifyClose: vi.fn(),
    cancelWorkOrder: vi.fn(),
    getCalendar: vi.fn(),
    listSpares: vi.fn(),
    saveSpare: vi.fn(),
    deleteSpare: vi.fn(),
    listRegister: vi.fn(),
    listDueInspections: vi.fn(),
    listSchedules: vi.fn(),
    recordInspection: vi.fn(),
    saveSchedule: vi.fn(),
    deleteSchedule: vi.fn(),
    exportRegisterPdf: vi.fn(),
  };

  beforeEach(() => {
    vi.resetAllMocks();
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        { provide: EamApiService, useValue: api },
        EamDashboardStore,
        EamAssetsStore,
        EamPlansStore,
        EamWorkOrdersStore,
        EamWorkOrderDetailStore,
        EamCalendarStore,
        EamSparesStore,
        EamSafetyStore,
      ],
    });
  });

  describe('EamDashboardStore', () => {
    it('loads the cockpit', async () => {
      api.getDashboard.mockReturnValue(
        envelope({
          fleet_availability_percentage: 96.5,
          cost_ratio_alerts: [{ asset_id: 'a1' }],
          recent_breakdowns: [],
        }),
      );
      const store = TestBed.inject(EamDashboardStore);

      await store.load();

      expect(store.dashboard()?.fleet_availability_percentage).toBe(96.5);
      expect(store.hasAlerts()).toBe(true);
      expect(store.hasBreakdowns()).toBe(false);
      expect(store.loading()).toBe(false);
    });

    it('keeps the refusal of the API', async () => {
      api.getDashboard.mockReturnValue(refusal('Forbidden'));
      const store = TestBed.inject(EamDashboardStore);

      await store.load();

      expect(store.error()?.detail).toBe('Forbidden');
      expect(store.dashboard()).toBeNull();
    });

    it('ignores an empty list answer', async () => {
      api.getDashboard.mockReturnValue(envelope([]));
      const store = TestBed.inject(EamDashboardStore);

      await store.load();

      expect(store.dashboard()).toBeNull();
    });
  });

  describe('EamAssetsStore', () => {
    const wire = (): void => {
      api.getAsset.mockReturnValue(envelope(asset('a1')));
      api.getAssetKpis.mockReturnValue(envelope({ asset_id: 'a1', breakdown_count: 2 }));
      api.getAssetTree.mockReturnValue(envelope([node('a1', [node('c1')])]));
    };

    it('loads the tree and exposes it flat', async () => {
      wire();
      const store = TestBed.inject(EamAssetsStore);

      await store.loadTree();

      expect(store.tree()).toHaveLength(1);
      expect(store.flat().map((entry) => entry.id)).toEqual(['a1', 'c1']);
      expect(store.isEmpty()).toBe(false);
    });

    it('loads the detail of the selected asset and its path', async () => {
      wire();
      const store = TestBed.inject(EamAssetsStore);
      await store.loadTree();

      await store.select('c1');

      expect(store.selectedId()).toBe('c1');
      expect(store.selected()?.id).toBe('a1');
      expect(store.kpis()?.breakdown_count).toBe(2);
      expect(store.path().map((entry) => entry.id)).toEqual(['a1', 'c1']);
    });

    it('keeps the error of a failed tree load', async () => {
      api.getAssetTree.mockReturnValue(refusal('Forbidden'));
      const store = TestBed.inject(EamAssetsStore);

      await store.loadTree();

      expect(store.error()?.detail).toBe('Forbidden');
      expect(store.loading()).toBe(false);
    });

    it('treats a non-array tree as empty', async () => {
      api.getAssetTree.mockReturnValue(envelope({}));
      const store = TestBed.inject(EamAssetsStore);

      await store.loadTree();

      expect(store.isEmpty()).toBe(true);
    });

    it('reloads the selected asset only when there is one', async () => {
      wire();
      const store = TestBed.inject(EamAssetsStore);

      await store.reloadSelected();
      expect(api.getAsset).not.toHaveBeenCalled();

      await store.select('a1');
      await store.reloadSelected();
      expect(api.getAsset).toHaveBeenCalledTimes(2);
    });

    it('saves an asset, reloads the tree and selects it', async () => {
      wire();
      api.saveAsset.mockReturnValue(envelope(asset('a1')));
      const store = TestBed.inject(EamAssetsStore);

      const outcome = await store.save({} as never, null);

      expect(outcome.ok).toBe(true);
      expect(api.getAssetTree).toHaveBeenCalled();
      expect(store.selectedId()).toBe('a1');
    });

    it('reports the refusal of a save', async () => {
      api.saveAsset.mockReturnValue(refusal('Duplicate code', 'duplicate_asset_code'));
      const store = TestBed.inject(EamAssetsStore);

      const outcome = await store.save({} as never, null);

      expect(outcome.ok).toBe(false);
      expect(outcome.problem).toMatchObject({
        code: 'duplicate_asset_code',
        detail: 'Duplicate code',
      });
    });

    it('clears the selection when the asset is deleted', async () => {
      wire();
      api.deleteAsset.mockReturnValue(of({ success: true, message: '', data: null }));
      const store = TestBed.inject(EamAssetsStore);
      await store.select('a1');

      const outcome = await store.remove('a1');

      expect(outcome.ok).toBe(true);
      expect(store.selected()).toBeNull();
      expect(store.selectedId()).toBeNull();
    });

    it('records the counters and refreshes the detail', async () => {
      wire();
      api.recordCounters.mockReturnValue(envelope(asset('a1', { running_hours_counter: 120 })));
      const store = TestBed.inject(EamAssetsStore);

      const outcome = await store.recordCounters('a1', { running_hours: 120, source: 'manual' });

      expect(api.recordCounters).toHaveBeenCalledWith('a1', {
        running_hours: 120,
        source: 'manual',
      });
      expect(outcome.value?.running_hours_counter).toBe(120);
      expect(store.selectedId()).toBe('a1');
    });
  });

  describe('EamPlansStore', () => {
    it('loads a page with the filters', async () => {
      api.listPlans.mockReturnValue(
        envelope([plan('1', { is_overdue: true }), plan('2')], {
          current_page: 1,
          per_page: 25,
          total: 2,
          last_page: 1,
        }),
      );
      const store = TestBed.inject(EamPlansStore);

      await store.load({ overdue: 1 });

      expect(api.listPlans).toHaveBeenCalledWith({ per_page: 25, overdue: 1 });
      expect(store.items()).toHaveLength(2);
      expect(store.overdueCount()).toBe(1);
      expect(store.meta()?.total).toBe(2);
    });

    it('upserts on save and removes on delete', async () => {
      api.listPlans.mockReturnValue(envelope([plan('1')]));
      api.savePlan.mockReturnValue(envelope(plan('1', { title: 'Renamed' })));
      api.deletePlan.mockReturnValue(of({ success: true, message: '', data: null }));
      const store = TestBed.inject(EamPlansStore);
      await store.load();

      await store.save({} as never, '1');
      expect(store.items()[0]?.title).toBe('Renamed');

      await store.remove('1');
      expect(store.items()).toEqual([]);
    });

    it('evaluates the plans and returns the generated work orders', async () => {
      api.evaluatePlans.mockReturnValue(
        envelope({ evaluated: 4, generated: [{ id: 'w1' }], skipped: 3 }),
      );
      const store = TestBed.inject(EamPlansStore);

      const outcome = await store.evaluate();

      expect(outcome.value).toMatchObject({ evaluated: 4, skipped: 3 });
      expect(outcome.value?.generated).toHaveLength(1);
    });

    it('reports a refusal of the evaluation', async () => {
      api.evaluatePlans.mockReturnValue(refusal('Not allowed'));
      const store = TestBed.inject(EamPlansStore);

      const outcome = await store.evaluate();

      expect(outcome.ok).toBe(false);
      expect(outcome.problem?.detail).toBe('Not allowed');
    });
  });

  describe('EamWorkOrdersStore', () => {
    it('loads the table page and groups the board by status', async () => {
      api.listWorkOrders.mockReturnValue(
        envelope([
          order('1', { status: 'Open' }),
          order('2', { status: 'InProgress' }),
          order('3', { status: 'Open' }),
        ]),
      );
      const store = TestBed.inject(EamWorkOrdersStore);

      await store.load({ status: 'Open' });

      expect(api.listWorkOrders).toHaveBeenCalledWith({ per_page: 25, status: 'Open' });
      expect(store.byStatus().Open).toHaveLength(2);
      expect(store.byStatus().InProgress).toHaveLength(1);
    });

    it('asks for a bigger page on the board', async () => {
      api.listWorkOrders.mockReturnValue(envelope([]));
      const store = TestBed.inject(EamWorkOrdersStore);

      store.setView('board');
      await store.load({});

      expect(store.view()).toBe('board');
      expect(api.listWorkOrders).toHaveBeenCalledWith({ per_page: 100 });
    });

    it('counts the machines that are stopped', async () => {
      api.listWorkOrders.mockReturnValue(
        envelope([
          order('1', { machine_stopped_at: '2026-03-02T08:00:00Z' }),
          order('2', {
            machine_stopped_at: '2026-03-02T08:00:00Z',
            machine_restarted_at: '2026-03-02T09:00:00Z',
          }),
          order('3'),
        ]),
      );
      const store = TestBed.inject(EamWorkOrdersStore);

      await store.load();

      expect(store.stoppedCount()).toBe(1);
    });

    it('creates a work order and puts it first', async () => {
      api.listWorkOrders.mockReturnValue(envelope([order('1')]));
      api.saveWorkOrder.mockReturnValue(envelope(order('2')));
      const store = TestBed.inject(EamWorkOrdersStore);
      await store.load();

      const outcome = await store.create({ asset_id: 'a1' });

      expect(outcome.ok).toBe(true);
      expect(store.items().map((entry) => entry.id)).toEqual(['2', '1']);
    });

    it('replaces a work order changed in the drawer', async () => {
      api.listWorkOrders.mockReturnValue(envelope([order('1')]));
      const store = TestBed.inject(EamWorkOrdersStore);
      await store.load();

      store.replace(order('1', { status: 'Completed' }));

      expect(store.items()[0]?.status).toBe('Completed');
    });

    it('keeps the error of a failed load', async () => {
      api.listWorkOrders.mockReturnValue(refusal('Forbidden'));
      const store = TestBed.inject(EamWorkOrdersStore);

      await store.load();

      expect(store.error()?.detail).toBe('Forbidden');
      expect(store.loading()).toBe(false);
    });
  });

  describe('EamWorkOrderDetailStore', () => {
    it('loads one work order', async () => {
      api.getWorkOrder.mockReturnValue(envelope(order('1')));
      const store = TestBed.inject(EamWorkOrderDetailStore);

      await store.load('1');

      expect(store.order()?.id).toBe('1');
      expect(store.loading()).toBe(false);
    });

    it('runs the LOTO sign-off and keeps the updated order', async () => {
      api.signLoto.mockReturnValue(
        envelope(
          order('1', { status: 'LotoLocked', requires_loto: true, safety_permit_signed: true }),
        ),
      );
      const store = TestBed.inject(EamWorkOrderDetailStore);

      const outcome = await store.signLoto('1', { completed_steps: [1, 2], signature: 'J. Doe' });

      expect(api.signLoto).toHaveBeenCalledWith('1', {
        completed_steps: [1, 2],
        signature: 'J. Doe',
      });
      expect(outcome.ok).toBe(true);
      expect(store.order()?.status).toBe('LotoLocked');
      expect(store.order()?.safety_permit_signed).toBe(true);
      expect(store.busy()).toBe(false);
    });

    it('shows the localised refusal when the start needs the LOTO permit', async () => {
      api.startWorkOrder.mockReturnValue(
        refusal('Sign the LOTO permit first', 'loto_permit_required'),
      );
      const store = TestBed.inject(EamWorkOrderDetailStore);

      const outcome = await store.start('1');

      expect(outcome.ok).toBe(false);
      expect(outcome.problem).toMatchObject({
        code: 'loto_permit_required',
        detail: 'Sign the LOTO permit first',
      });
      expect(store.error()?.code).toBe('loto_permit_required');
      expect(store.busy()).toBe(false);
    });

    it('walks the happy path of the state machine', async () => {
      const store = TestBed.inject(EamWorkOrderDetailStore);
      api.assignWorkOrder.mockReturnValue(envelope(order('1', { status: 'Assigned' })));
      api.startWorkOrder.mockReturnValue(envelope(order('1', { status: 'InProgress' })));
      api.markPendingParts.mockReturnValue(envelope(order('1', { status: 'PendingParts' })));
      api.consumeParts.mockReturnValue(envelope(order('1', { status: 'PendingParts' })));
      api.completeWorkOrder.mockReturnValue(envelope(order('1', { status: 'Completed' })));
      api.verifyClose.mockReturnValue(envelope(order('1', { status: 'VerifiedClosed' })));
      api.cancelWorkOrder.mockReturnValue(envelope(order('1', { status: 'Cancelled' })));

      await store.assign('1', { assigned_technician_id: 'u1' });
      expect(store.order()?.status).toBe('Assigned');
      await store.start('1');
      expect(store.order()?.status).toBe('InProgress');
      await store.pendingParts('1');
      expect(store.order()?.status).toBe('PendingParts');
      await store.consumeParts('1', { parts: [{ warehouse_item_id: 'i1', consumed_qty: 1 }] });
      expect(api.consumeParts).toHaveBeenCalledWith('1', {
        parts: [{ warehouse_item_id: 'i1', consumed_qty: 1 }],
      });
      await store.complete('1', {
        internal_labor_hours: 2,
        operator_signature: 'Op',
        technician_signature: 'Tech',
      });
      expect(store.order()?.status).toBe('Completed');
      await store.verifyClose('1');
      expect(store.order()?.status).toBe('VerifiedClosed');
      await store.cancel('1', 'Duplicate');
      expect(api.cancelWorkOrder).toHaveBeenCalledWith('1', 'Duplicate');
    });

    it('updates the editable fields and clears the order', async () => {
      api.saveWorkOrder.mockReturnValue(envelope(order('1', { priority: 'Low' })));
      const store = TestBed.inject(EamWorkOrderDetailStore);

      await store.update('1', { priority: 'Low' });
      expect(store.order()?.priority).toBe('Low');

      store.clear();
      expect(store.order()).toBeNull();
    });

    it('keeps the order when the API refuses an action', async () => {
      api.getWorkOrder.mockReturnValue(envelope(order('1', { status: 'Open' })));
      api.completeWorkOrder.mockReturnValue(refusal('Not in progress', 'invalid_transition'));
      const store = TestBed.inject(EamWorkOrderDetailStore);
      await store.load('1');

      const outcome = await store.complete('1', {
        internal_labor_hours: 1,
        operator_signature: 'a',
        technician_signature: 'b',
      });

      expect(outcome.ok).toBe(false);
      expect(store.order()?.status).toBe('Open');
    });
  });

  describe('EamCalendarStore', () => {
    it('starts on the monday of the current week', () => {
      expect(weekStart(new Date(2026, 2, 5))).toBe('2026-03-02');
      expect(weekStart(new Date(2026, 2, 8))).toBe('2026-03-02');
      expect(weekStart(new Date(2026, 2, 2))).toBe('2026-03-02');
    });

    it('loads the window and the work centre filter', async () => {
      api.getCalendar.mockReturnValue(envelope({ from: '', to: '', items: [calendarItem('a')] }));
      const store = TestBed.inject(EamCalendarStore);

      await store.setWorkCenter('wc1');

      expect(api.getCalendar).toHaveBeenCalledWith(store.from(), store.to(), 'wc1');
      expect(store.items()).toHaveLength(1);
    });

    it('shifts the window by days and goes back to today', async () => {
      api.getCalendar.mockReturnValue(envelope({ from: '', to: '', items: [] }));
      const store = TestBed.inject(EamCalendarStore);
      const start = store.from();

      await store.shift(7);
      expect(store.from()).not.toBe(start);
      expect(api.getCalendar).toHaveBeenCalledTimes(1);

      await store.goToday();
      expect(store.from()).toBe(start);
    });

    it('changes the span', async () => {
      api.getCalendar.mockReturnValue(envelope({ from: '', to: '', items: [] }));
      const store = TestBed.inject(EamCalendarStore);

      await store.setDayCount(28);

      expect(store.dayCount()).toBe(28);
      expect(store.to()).not.toBe(store.from());
    });

    it('keeps the error of a failed load', async () => {
      api.getCalendar.mockReturnValue(refusal('Forbidden'));
      const store = TestBed.inject(EamCalendarStore);

      await store.load();

      expect(store.error()?.detail).toBe('Forbidden');
    });
  });

  describe('EamSparesStore', () => {
    it('loads the spares and counts the health', async () => {
      api.listSpares.mockReturnValue(
        envelope([spare('1', { health: 'out' }), spare('2', { health: 'low' }), spare('3')]),
      );
      const store = TestBed.inject(EamSparesStore);

      await store.load({ only_low: 1 });

      expect(api.listSpares).toHaveBeenCalledWith({ per_page: 25, only_low: 1 });
      expect(store.outCount()).toBe(1);
      expect(store.lowCount()).toBe(1);
    });

    it('saves and deletes a spare', async () => {
      api.listSpares.mockReturnValue(envelope([spare('1')]));
      api.saveSpare.mockReturnValue(envelope(spare('1', { min_stock_threshold: 9 })));
      api.deleteSpare.mockReturnValue(of({ success: true, message: '', data: null }));
      const store = TestBed.inject(EamSparesStore);
      await store.load();

      await store.save({} as never, '1');
      expect(store.items()[0]?.min_stock_threshold).toBe(9);

      await store.remove('1');
      expect(store.items()).toEqual([]);
    });
  });

  describe('EamSafetyStore', () => {
    const wire = (): void => {
      api.listRegister.mockReturnValue(
        envelope([entry('e1')], { current_page: 1, per_page: 15, total: 1, last_page: 1 }),
      );
      api.listDueInspections.mockReturnValue(
        envelope([schedule('s1', { status: 'overdue' }), schedule('s2')]),
      );
      api.listSchedules.mockReturnValue(envelope([schedule('s1')]));
    };

    it('loads the register, the due list and the schedules of the jurisdiction', async () => {
      wire();
      const store = TestBed.inject(EamSafetyStore);

      await store.loadAll();

      expect(api.listRegister).toHaveBeenCalledWith({
        jurisdiction: 'CH_SUVA',
        page: 1,
        per_page: 15,
      });
      expect(api.listDueInspections).toHaveBeenCalledWith('CH_SUVA', 60);
      expect(store.entries()).toHaveLength(1);
      expect(store.overdueCount()).toBe(1);
      expect(store.schedules()).toHaveLength(1);
    });

    it('switches the jurisdiction and reloads', async () => {
      wire();
      const store = TestBed.inject(EamSafetyStore);

      await store.setJurisdiction('IT_DLGS81');

      expect(store.jurisdiction()).toBe('IT_DLGS81');
      expect(api.listRegister).toHaveBeenCalledWith({
        jurisdiction: 'IT_DLGS81',
        page: 1,
        per_page: 15,
      });
    });

    it('records an inspection and reloads', async () => {
      wire();
      api.recordInspection.mockReturnValue(envelope(entry('e2')));
      const store = TestBed.inject(EamSafetyStore);

      const outcome = await store.recordInspection({} as never);

      expect(outcome.ok).toBe(true);
      expect(api.listRegister).toHaveBeenCalled();
    });

    it('saves and deletes a schedule', async () => {
      wire();
      api.saveSchedule.mockReturnValue(envelope(schedule('s1')));
      api.deleteSchedule.mockReturnValue(of({ success: true, message: '', data: null }));
      const store = TestBed.inject(EamSafetyStore);

      expect((await store.saveSchedule({} as never, null)).ok).toBe(true);
      expect((await store.deleteSchedule('s1')).ok).toBe(true);
      expect(api.listSchedules).toHaveBeenCalledTimes(2);
    });

    it('keeps the error of a failed load', async () => {
      api.listRegister.mockReturnValue(refusal('Forbidden'));
      api.listDueInspections.mockReturnValue(envelope([]));
      api.listSchedules.mockReturnValue(envelope([]));
      const store = TestBed.inject(EamSafetyStore);

      await store.loadAll();

      expect(store.error()?.detail).toBe('Forbidden');
    });

    it('exports the PDF with the file name of the API', async () => {
      const blob = new Blob(['%PDF']);
      api.exportRegisterPdf.mockReturnValue(
        of(
          new HttpResponse({
            body: blob,
            headers: new HttpHeaders({
              'Content-Disposition': 'attachment; filename="register-ch.pdf"',
            }),
          }),
        ),
      );
      const store = TestBed.inject(EamSafetyStore);

      const outcome = await store.exportPdf();

      expect(api.exportRegisterPdf).toHaveBeenCalledWith('CH_SUVA');
      expect(outcome.value?.filename).toBe('register-ch.pdf');
      expect(outcome.value?.blob).toBe(blob);
    });

    it('falls back to a generated file name', async () => {
      api.exportRegisterPdf.mockReturnValue(of(new HttpResponse({ body: new Blob(['%PDF']) })));
      const store = TestBed.inject(EamSafetyStore);

      const outcome = await store.exportPdf();

      expect(outcome.value?.filename).toBe('safety-register-CH_SUVA.pdf');
    });

    it('reports an export without a body', async () => {
      api.exportRegisterPdf.mockReturnValue(of(new HttpResponse<Blob>({ body: null })));
      const store = TestBed.inject(EamSafetyStore);

      const outcome = await store.exportPdf();

      expect(outcome.ok).toBe(false);
    });
  });
});
