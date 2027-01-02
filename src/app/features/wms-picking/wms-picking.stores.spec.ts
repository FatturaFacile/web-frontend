import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { AdminApiService, InventoryApiService, WavePickingApiService } from '@core';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  PackingWorkbenchStore,
  PickExecutionStore,
  PickingSettingsStore,
  WaveDetailStore,
  WavePickingLookupStore,
  WavePlanningStore,
} from './wms-picking.stores';

const refused = (message: string) =>
  throwError(() => new HttpErrorResponse({ status: 422, error: { message } }));

const envelope = <T>(data: T) => of({ success: true, message: '', data });

const wave = { id: 'w1', wave_number: 'WV-1' };

const lineOne = {
  id: 'l1',
  route_sequence: 1,
  status: 'pending',
  target_cart_slot_id: null,
  allocations: [],
  quantity_requested: '4',
  quantity_picked: '1',
};
const lineTwo = { ...lineOne, id: 'l2', route_sequence: 2, quantity_picked: '0' };
const task = { id: 't1', status: 'in_progress', lines: [lineOne, lineTwo] };

const session = {
  id: 's1',
  picking_wave_id: 'w1',
  parcels: [
    { id: 'p1', status: 'closed' },
    { id: 'p2', status: 'open' },
  ],
};

describe('wave picking stores', () => {
  const createApi = () => ({
    getLookups: vi.fn(() =>
      envelope({
        carriers: [{ id: 'c1', name: 'Carrier' }],
        categories: [{ id: 'k1', name: 'Category' }],
      }),
    ),
    listCarts: vi.fn(() =>
      envelope([
        { id: 'cart1', status: 'available' },
        { id: 'cart2', status: 'in_use' },
      ]),
    ),
    listStations: vi.fn(() =>
      envelope([
        { id: 'st1', is_active: true },
        { id: 'st2', is_active: false },
      ]),
    ),
    listRules: vi.fn(() =>
      envelope([
        { id: 'r1', is_active: true },
        { id: 'r2', is_active: false },
      ]),
    ),
    listWaves: vi.fn(() => envelope([wave])),
    previewRule: vi.fn(() => envelope({ orders: 1 })),
    previewWave: vi.fn(() => envelope({ orders: 2 })),
    generateWave: vi.fn(() => envelope(wave)),
    releaseWave: vi.fn(() => envelope(wave)),
    cancelWave: vi.fn(() => envelope(wave)),
    deleteWave: vi.fn(() => of(undefined)),
    assignWave: vi.fn(() => envelope(wave)),
    recalculateRoute: vi.fn(() => envelope(wave)),
    getWave: vi.fn(() => envelope({ ...wave, tasks: [task] })),
    downloadPickList: vi.fn(() => of(new Blob(['pdf']))),
    listTasks: vi.fn(() =>
      envelope([
        { id: 'a', status: 'pending' },
        { id: 'b', status: 'in_progress' },
      ]),
    ),
    startTask: vi.fn(() => envelope(task)),
    getTask: vi.fn(() => envelope(task)),
    scanLine: vi.fn(() => envelope({ valid: true, next_step: 'item' })),
    confirmLine: vi.fn(() => envelope(lineOne)),
    skipLine: vi.fn(() => envelope(lineOne)),
    previewShort: vi.fn(() => envelope({ missing: '1' })),
    shortLine: vi.fn(() => of({ reconciliation: { released: '1' } })),
    scanPacking: vi.fn(() => of({ data: session })),
    getSession: vi.fn(() => envelope(session)),
    addParcel: vi.fn(() => envelope({ id: 'p1' })),
    updateParcel: vi.fn(() => envelope({ id: 'p2' })),
    deleteParcel: vi.fn(() => of(undefined)),
    recordWeight: vi.fn(() => envelope({ id: 'p2' })),
    closeParcel: vi.fn(() => envelope({ id: 'p2', status: 'closed' })),
    closeOrder: vi.fn(() => envelope({ session: { ...session, status: 'closed' } })),
    cancelSession: vi.fn(() => envelope(session)),
    ventilate: vi.fn(() => envelope({ order_id: 'o1' })),
    readScale: vi.fn(() => envelope({ weight_kg: 2 })),
    downloadLabel: vi.fn(() => of(new Blob(['zpl']))),
    downloadPackingList: vi.fn(() => of(new Blob(['pdf']))),
    saveRule: vi.fn(() => envelope({ id: 'r3', is_active: true })),
    deleteRule: vi.fn(() => of(undefined)),
    saveCart: vi.fn(() => envelope({ id: 'cart1', status: 'maintenance' })),
    deleteCart: vi.fn(() => of(undefined)),
    saveStation: vi.fn(() => envelope({ id: 'st3', is_active: true })),
    deleteStation: vi.fn(() => of(undefined)),
  });

  let api: ReturnType<typeof createApi>;
  const inventory = {
    getWarehouses: vi.fn(() => envelope([{ id: 'wh1', code: 'MAG', name: 'Main' }])),
  };
  const admin = {
    listUsers: vi.fn(() =>
      envelope([
        { id: 'u1', name: 'Active', is_active: true },
        { id: 'u2', name: 'Gone', is_active: false },
      ]),
    ),
  };

  beforeEach(() => {
    api = createApi();
    inventory.getWarehouses.mockClear();
    admin.listUsers.mockClear();
    TestBed.configureTestingModule({
      providers: [
        WavePlanningStore,
        WaveDetailStore,
        PickExecutionStore,
        PackingWorkbenchStore,
        PickingSettingsStore,
        { provide: WavePickingApiService, useValue: api },
        { provide: InventoryApiService, useValue: inventory },
        { provide: AdminApiService, useValue: admin },
      ],
    });
  });

  describe('lookups', () => {
    it('loads the selects once and keeps only what can be used', async () => {
      const store = TestBed.inject(WavePickingLookupStore);

      await store.load();
      await store.load();

      expect(inventory.getWarehouses).toHaveBeenCalledTimes(1);
      expect(store.warehouses()).toEqual([{ id: 'wh1', label: 'MAG · Main' }]);
      expect(store.operators()).toEqual([{ id: 'u1', label: 'Active' }]);
      expect(store.activeRules().map((rule) => rule.id)).toEqual(['r1']);
      expect(store.availableCarts().map((cart) => cart.id)).toEqual(['cart1']);
      expect(store.activeStations().map((station) => station.id)).toEqual(['st1']);
      expect(store.carriers().length).toBe(1);

      await store.load(true);
      expect(inventory.getWarehouses).toHaveBeenCalledTimes(2);
    });

    it('leaves a select empty when its request is refused', async () => {
      admin.listUsers.mockReturnValueOnce(refused('no'));
      api.getLookups.mockReturnValueOnce(refused('no'));
      const store = TestBed.inject(WavePickingLookupStore);

      await store.load();

      expect(store.operators()).toEqual([]);
      expect(store.carriers()).toEqual([]);
      expect(store.categories()).toEqual([]);
      expect(store.loaded()).toBe(true);

      api.listCarts.mockReturnValueOnce(refused('no'));
      await store.reloadCarts();
      expect(store.carts()).toEqual([]);
    });
  });

  describe('planning', () => {
    it('loads the waves and keeps the refusal of the API as feedback', async () => {
      const store = TestBed.inject(WavePlanningStore);

      await store.load({ page: 2 });
      expect(store.waves().length).toBe(1);
      expect(store.filters()).toEqual({ page: 2 });
      expect(store.meta()).toBeNull();

      api.listWaves.mockReturnValueOnce(refused('not allowed'));
      await store.load();
      expect(store.loading()).toBe(false);
      expect(store.feedback()?.text).toBe('not allowed');

      store.dismiss();
      expect(store.feedback()).toBeNull();
    });

    it('previews a saved rule or an ad hoc request', async () => {
      const store = TestBed.inject(WavePlanningStore);

      await store.requestPreview({ rule_id: 'r1' });
      expect(api.previewRule).toHaveBeenCalledWith('r1', { rule_id: 'r1' });

      await store.requestPreview({ warehouse_id: 'wh1' });
      expect(api.previewWave).toHaveBeenCalledWith({ warehouse_id: 'wh1' });
      expect(store.preview()).not.toBeNull();

      store.clearPreview();
      expect(store.preview()).toBeNull();

      api.previewWave.mockReturnValueOnce(refused('empty'));
      await store.requestPreview({});
      expect(store.previewing()).toBe(false);
      expect(store.feedback()?.text).toBe('empty');
    });

    it('opens the task in progress first, then a pending one', async () => {
      const store = TestBed.inject(WavePlanningStore);

      expect(await store.firstOpenTaskId(wave as never)).toBe('b');

      api.listTasks.mockReturnValueOnce(envelope([{ id: 'a', status: 'pending' }]));
      expect(await store.firstOpenTaskId(wave as never)).toBe('a');

      api.listTasks.mockReturnValueOnce(envelope([]));
      expect(await store.firstOpenTaskId(wave as never)).toBeNull();

      api.listTasks.mockReturnValueOnce(refused('no'));
      expect(await store.firstOpenTaskId(wave as never)).toBeNull();
      expect(store.feedback()?.type).toBe('error');
    });

    it('generates a wave and reports a refusal', async () => {
      const store = TestBed.inject(WavePlanningStore);

      expect(await store.generate({ warehouse_id: 'wh1' })).toEqual(wave);
      expect(store.feedback()?.key).toBe('WMSPICK.UI.waves.generated');
      expect(store.feedback()?.params).toEqual({ number: 'WV-1' });
      expect(api.listCarts).toHaveBeenCalled();

      api.generateWave.mockReturnValueOnce(refused('no orders'));
      expect(await store.generate({})).toBeNull();
      expect(store.generating()).toBe(false);
    });

    it('releases, assigns, cancels and deletes a wave', async () => {
      const store = TestBed.inject(WavePlanningStore);

      expect(await store.release(wave as never)).toBe(true);
      expect(store.feedback()?.key).toBe('WMSPICK.UI.waves.released');
      expect(await store.assign(wave as never, 'u1')).toBe(true);
      expect(api.assignWave).toHaveBeenCalledWith('w1', { user_id: 'u1' });
      expect(await store.cancel(wave as never)).toBe(true);
      expect(store.feedback()?.key).toBe('WMSPICK.UI.waves.cancelled');
      expect(await store.remove(wave as never)).toBe(true);
      expect(api.deleteWave).toHaveBeenCalledWith('w1');

      api.releaseWave.mockReturnValueOnce(refused('already released'));
      expect(await store.release(wave as never)).toBe(false);
      expect(store.feedback()?.text).toBe('already released');
    });

    it('returns no blob when the pick list cannot be downloaded', async () => {
      const store = TestBed.inject(WavePlanningStore);

      expect(await store.downloadPickList(wave as never)).toBeInstanceOf(Blob);

      api.downloadPickList.mockReturnValueOnce(refused('no'));
      expect(await store.downloadPickList(wave as never)).toBeNull();
      expect(store.feedback()?.text).toBe('no');
    });
  });

  describe('wave detail', () => {
    it('sums the picked units of every line', async () => {
      const store = TestBed.inject(WaveDetailStore);
      expect(store.lines()).toEqual([]);

      await store.load('w1');

      expect(store.lines().length).toBe(2);
      expect(store.progress()).toEqual({ total: 8, picked: 1 });

      api.getWave.mockReturnValueOnce(refused('gone'));
      await store.load('w1');
      expect(store.wave()).toBeNull();
      expect(store.progress()).toEqual({ total: 0, picked: 0 });
    });

    it('runs the actions of the wave and reports their refusal', async () => {
      const store = TestBed.inject(WaveDetailStore);

      expect(await store.release('w1')).toBe(true);
      expect(store.feedback()?.key).toBe('WMSPICK.UI.detail.releasedDone');
      expect(await store.recalculate('w1')).toBe(true);
      expect(await store.cancel('w1')).toBe(true);
      expect(await store.assignUser('w1', 'u1')).toBe(true);
      expect(await store.assignCart('w1', 'cart1')).toBe(true);
      expect(api.assignWave).toHaveBeenLastCalledWith('w1', { cart_id: 'cart1' });

      api.cancelWave.mockReturnValueOnce(refused('picked'));
      expect(await store.cancel('w1')).toBe(false);
      expect(store.loading()).toBe(false);

      expect(await store.downloadPickList('w1')).toBeInstanceOf(Blob);
      api.downloadPickList.mockReturnValueOnce(refused('no'));
      expect(await store.downloadPickList('w1')).toBeNull();
    });
  });

  describe('guided execution', () => {
    it('does nothing without a task', async () => {
      const store = TestBed.inject(PickExecutionStore);

      expect(store.current()).toBeNull();
      expect(store.finished()).toBe(false);
      expect(await store.scan('A1')).toBeNull();
      expect(store.scansComplete()).toBe(false);
      expect(await store.confirm()).toBe(false);
      expect(await store.skip()).toBe(false);
      expect(await store.previewShort('1')).toBeNull();
      expect(await store.short('1', 'damaged' as never)).toBe(false);
    });

    it('walks through the scans of a stop', async () => {
      const store = TestBed.inject(PickExecutionStore);
      await store.load('t1');
      expect(store.current()?.id).toBe('l1');
      expect(await store.scan('   ')).toBeNull();

      await store.scan(' BIN-1 ');
      expect(api.scanLine).toHaveBeenCalledWith('l1', 'location', 'BIN-1');
      expect(store.step()).toBe('item');
      expect(store.scansComplete()).toBe(false);

      api.scanLine.mockReturnValueOnce(envelope({ valid: false, reason: 'wrong_item' }) as never);
      await store.scan('X');
      expect(store.feedback()?.key).toBe('WMSPICK.UI.exec.scan.wrong_item');

      api.scanLine.mockReturnValueOnce(envelope({ valid: true, next_step: null }) as never);
      await store.scan('ITEM-1');
      expect(store.scansComplete()).toBe(true);

      api.scanLine.mockReturnValueOnce(refused('offline'));
      expect(await store.scan('Y')).toBeNull();
      expect(store.busy()).toBe(false);

      store.dismiss();
      expect(store.feedback()).toBeNull();
    });

    it('confirms and skips a stop', async () => {
      const store = TestBed.inject(PickExecutionStore);
      await store.load('t1');

      expect(await store.confirm()).toBe(true);
      expect(store.feedback()?.key).toBe('WMSPICK.UI.exec.confirmed');
      expect(await store.skip()).toBe(true);
      expect(store.current()?.id).toBe('l2');

      api.confirmLine.mockReturnValueOnce(refused('short'));
      expect(await store.confirm()).toBe(false);
      api.skipLine.mockReturnValueOnce(refused('last'));
      expect(await store.skip()).toBe(false);
      expect(store.feedback()?.text).toBe('last');
    });

    it('previews and declares a short pick', async () => {
      const store = TestBed.inject(PickExecutionStore);
      await store.load('t1');

      expect(await store.previewShort('1')).not.toBeNull();
      expect(store.shortPreview()).not.toBeNull();
      store.clearShortPreview();
      expect(store.shortPreview()).toBeNull();

      expect(await store.short('1', 'damaged' as never)).toBe(true);
      expect(store.reconciliation()).not.toBeNull();

      api.previewShort.mockReturnValueOnce(refused('no'));
      expect(await store.previewShort('9')).toBeNull();
      api.shortLine.mockReturnValueOnce(refused('no'));
      expect(await store.short('9', 'damaged' as never)).toBe(false);
    });

    it('is finished when no stop is left', async () => {
      api.startTask.mockReturnValueOnce(envelope({ id: 't1', lines: [] }) as never);
      const store = TestBed.inject(PickExecutionStore);

      await store.load('t1');
      expect(store.finished()).toBe(true);

      api.startTask.mockReturnValueOnce(refused('taken'));
      await store.load('t1');
      expect(store.loading()).toBe(false);
      expect(store.feedback()?.text).toBe('taken');
    });
  });

  describe('packing workbench', () => {
    it('ignores the actions that need a station or an order', async () => {
      const store = TestBed.inject(PackingWorkbenchStore);

      expect(await store.scan('A')).toBe(false);
      await store.addParcel(null);
      expect(await store.closeOrder('ZPL')).toBeNull();
      await store.cancelSession();
      expect(await store.ventilate('A')).toBe(false);
      await store.pollScale();
      await store.refreshSession();

      expect(api.addParcel).not.toHaveBeenCalled();
      expect(api.readScale).not.toHaveBeenCalled();
      expect(api.getSession).not.toHaveBeenCalled();
      expect(store.parcels()).toEqual([]);
    });

    it('opens an order at a station and works on its parcels', async () => {
      const store = TestBed.inject(PackingWorkbenchStore);
      store.selectStation('st1');

      expect(await store.scan(' SO-1 ')).toBe(true);
      expect(api.scanPacking).toHaveBeenCalledWith('st1', 'SO-1');
      expect(store.selectedParcel()?.id).toBe('p2');

      await store.addParcel('BOX');
      expect(store.selectedParcelId()).toBe('p1');

      expect(await store.updateParcel('p2', {} as never)).toBe(true);
      expect(store.selectedParcelId()).toBe('p2');
      expect(await store.recordWeight('p2', 'manual' as never, 2)).toBe(true);
      expect((await store.closeParcel('p2', 'ZPL'))?.id).toBe('p2');
      expect(store.feedback()?.key).toBe('WMSPICK.UI.pack.parcelClosed');

      store.selectParcel('p1');
      await store.deleteParcel('p1');
      expect(store.selectedParcelId()).toBe('p2');

      expect(await store.ventilate('ITEM')).toBe(true);
      expect(store.ventilation()).not.toBeNull();
      store.clearVentilation();
      expect(store.ventilation()).toBeNull();

      await store.pollScale();
      expect(store.scale()).not.toBeNull();
      api.readScale.mockReturnValueOnce(refused('no scale'));
      await store.pollScale();
      expect(store.scale()).toBeNull();

      expect(await store.closeOrder('PDF')).not.toBeNull();
      expect(store.lastClose()).not.toBeNull();
      expect(store.selectedParcelId()).toBeNull();

      await store.cancelSession();
      expect(store.session()).toBeNull();
    });

    it('keeps the refusal of each action', async () => {
      const store = TestBed.inject(PackingWorkbenchStore);
      store.selectStation('st1');
      api.scanPacking.mockReturnValueOnce(refused('unknown order'));
      expect(await store.scan('Z')).toBe(false);
      expect(store.feedback()?.text).toBe('unknown order');

      await store.scan('SO-1');
      api.updateParcel.mockReturnValueOnce(refused('closed'));
      expect(await store.updateParcel('p2', {} as never)).toBe(false);
      api.recordWeight.mockReturnValueOnce(refused('closed'));
      expect(await store.recordWeight('p2', 'manual' as never)).toBe(false);
      api.closeParcel.mockReturnValueOnce(refused('empty'));
      expect(await store.closeParcel('p2', 'ZPL')).toBeNull();
      api.closeOrder.mockReturnValueOnce(refused('open parcels'));
      expect(await store.closeOrder('ZPL')).toBeNull();
      expect(store.feedback()?.text).toBe('open parcels');

      expect(await store.downloadLabel('p2', 'zpl')).toBeInstanceOf(Blob);
      expect(await store.downloadPackingList('s1')).toBeInstanceOf(Blob);
      api.downloadLabel.mockReturnValueOnce(refused('no label'));
      expect(await store.downloadLabel('p2', 'pdf')).toBeNull();
      api.downloadPackingList.mockReturnValueOnce(refused('no list'));
      expect(await store.downloadPackingList('s1')).toBeNull();

      store.reset();
      expect(store.session()).toBeNull();
      store.dismiss();
      expect(store.feedback()).toBeNull();
    });
  });

  describe('settings', () => {
    it('loads the three lists, or reports why not', async () => {
      const store = TestBed.inject(PickingSettingsStore);

      await store.load();
      expect(store.rules().length).toBe(2);
      expect(store.carts().length).toBe(2);
      expect(store.stations().length).toBe(2);

      api.listCarts.mockReturnValueOnce(refused('forbidden'));
      await store.load();
      expect(store.loading()).toBe(false);
      expect(store.feedback()?.text).toBe('forbidden');
      store.dismiss();
      expect(store.feedback()).toBeNull();
    });

    it('puts a new item first, replaces a changed one and removes a deleted one', async () => {
      const store = TestBed.inject(PickingSettingsStore);
      await store.load();

      expect(await store.saveRule({} as never)).toBe(true);
      expect(store.rules().map((rule) => rule.id)).toEqual(['r3', 'r1', 'r2']);
      expect(await store.saveCart({} as never, 'cart1')).toBe(true);
      expect(store.carts().map((cart) => cart.status)).toEqual(['maintenance', 'in_use']);
      expect(await store.saveStation({} as never)).toBe(true);
      expect(store.stations()[0].id).toBe('st3');

      expect(await store.deleteRule('r3')).toBe(true);
      expect(await store.deleteCart('cart1')).toBe(true);
      expect(await store.deleteStation('st3')).toBe(true);
      expect(store.rules().map((rule) => rule.id)).toEqual(['r1', 'r2']);
      expect(store.carts().map((cart) => cart.id)).toEqual(['cart2']);
      expect(store.stations().map((station) => station.id)).toEqual(['st1', 'st2']);
      expect(store.feedback()?.key).toBe('WMSPICK.UI.settings.deleted');

      api.deleteRule.mockReturnValueOnce(refused('in use'));
      expect(await store.deleteRule('r1')).toBe(false);
      expect(store.saving()).toBe(false);
      expect(store.feedback()?.text).toBe('in use');
    });
  });
});
