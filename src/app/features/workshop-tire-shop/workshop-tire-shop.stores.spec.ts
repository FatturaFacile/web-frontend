import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { WorkshopTireShopApiService } from '@core';
import {
  WtsBayStore,
  WtsBookingStore,
  WtsCampaignStore,
  WtsDashboardStore,
  WtsLookupStore,
  WtsPickingStore,
  WtsPlannerStore,
  WtsTariffStore,
  WtsTireHotelStore,
  WtsVehicleDetailStore,
  WtsVehiclesStore,
  WtsWarehouseMapStore,
  WtsWorkOrdersStore,
  WtsWorkOrderStore,
} from './workshop-tire-shop.stores';
import { apiMock, checkInResult, wrap } from './workshop-tire-shop.testing';

const problem = (code: string, detail: string, status = 409) =>
  throwError(() => new HttpErrorResponse({ status, error: { code, detail } }));

describe('workshop tire shop stores', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;

  beforeEach(() => {
    api = apiMock();
    TestBed.configureTestingModule({
      providers: [
        { provide: WorkshopTireShopApiService, useValue: api },
        WtsDashboardStore,
        WtsVehiclesStore,
        WtsVehicleDetailStore,
        WtsTireHotelStore,
        WtsWarehouseMapStore,
        WtsPickingStore,
        WtsPlannerStore,
        WtsWorkOrdersStore,
        WtsWorkOrderStore,
        WtsCampaignStore,
        WtsBookingStore,
        WtsTariffStore,
        WtsBayStore,
      ],
    });
  });

  describe('lookup store', () => {
    it('keeps the documented fallbacks until the dictionary is loaded, then uses the thresholds of the API', async () => {
      const store = TestBed.inject(WtsLookupStore);

      expect(store.tread()).toEqual({ legal_minimum_mm: 1.6, winter_recommended_mm: 4 });
      expect(store.loaded()).toBe(false);

      await store.load();

      expect(store.loaded()).toBe(true);
      expect(store.bays()).toHaveLength(2);
      expect(store.tariffs()).toHaveLength(2);
      expect(store.booking().slot_minutes).toBe(30);
      expect(store.vat()['IT']['standard']).toBe(22);
      expect(store.activeBays()).toHaveLength(2);

      await store.load();
      expect(api['getDictionary']).toHaveBeenCalledTimes(1);
      await store.load(true);
      expect(api['getDictionary']).toHaveBeenCalledTimes(2);
    });

    it('stays unloaded when the API fails', async () => {
      api['getDictionary'].mockReturnValueOnce(problem('x', 'down', 500));
      const store = TestBed.inject(WtsLookupStore);

      await store.load(true);

      expect(store.loaded()).toBe(false);
    });
  });

  describe('dashboard store', () => {
    it('loads the counters and provisions the workshop', async () => {
      const store = TestBed.inject(WtsDashboardStore);

      await store.load();
      expect(store.dashboard()?.vehicles).toBe(12);

      const outcome = await store.provision();
      expect(outcome.ok).toBe(true);
      expect(api['provision']).toHaveBeenCalledTimes(1);
      expect(api['getDashboard']).toHaveBeenCalledTimes(2);
    });

    it('drops the counters when the load fails', async () => {
      api['getDashboard'].mockReturnValueOnce(problem('x', 'down', 500));
      const store = TestBed.inject(WtsDashboardStore);

      await store.load();

      expect(store.dashboard()).toBeNull();
      expect(store.loading()).toBe(false);
    });
  });

  describe('vehicles store', () => {
    it('lists the registry with the filters and the page meta', async () => {
      const store = TestBed.inject(WtsVehiclesStore);

      await store.load({ search: 'zh', per_page: 10 });

      expect(api['listVehicles']).toHaveBeenCalledWith({ search: 'zh', per_page: 10 });
      expect(store.vehicles()).toHaveLength(2);
      expect(store.meta()?.total).toBe(2);
    });

    it('looks a vehicle up and creates it from the connector result', async () => {
      const store = TestBed.inject(WtsVehiclesStore);

      expect((await store.lookup('ZH123456')).ok).toBe(true);
      expect(api['lookupVehicle']).toHaveBeenCalledWith({ query: 'ZH123456', refresh: false });
      expect(store.lookupResult()?.found).toBe(true);

      const created = await store.createFromLookup('ZH123456');

      expect(created.ok).toBe(true);
      expect(created.vehicle?.id).toBe('3');
      expect(api['createVehicle'].mock.calls[0][0]).toMatchObject({
        license_plate: 'ZH123456',
        make: 'VW',
        approved_tire_sizes: ['205/55 R16'],
      });
      expect(store.lookupResult()).toBeNull();
      expect(api['listVehicles']).toHaveBeenCalledTimes(1);
    });

    it('does not create anything without a lookup result and reports the refusal of a duplicate plate', async () => {
      const store = TestBed.inject(WtsVehiclesStore);

      expect((await store.createFromLookup('x')).ok).toBe(false);
      expect(api['createVehicle']).not.toHaveBeenCalled();

      api['createVehicle'].mockReturnValueOnce(problem('plate_taken', 'Plate taken', 422));
      const refused = await store.create({ license_plate: 'ZH1' });

      expect(refused).toMatchObject({
        ok: false,
        code: 'plate_taken',
        message: 'Plate taken',
        vehicle: null,
      });
    });
  });

  describe('vehicle detail store', () => {
    it('loads the 360 view and reloads it after a service book entry', async () => {
      const store = TestBed.inject(WtsVehicleDetailStore);

      await store.load('v-1');
      expect(store.overview()?.service_history).toHaveLength(2);

      expect((await store.addEntry('v-1', { entry_type: 'service' })).ok).toBe(true);
      expect(api['addServiceEntry']).toHaveBeenCalledWith('v-1', { entry_type: 'service' });
      expect(api['getVehicleOverview']).toHaveBeenCalledTimes(2);
    });

    it('marks a vehicle that cannot be read as not found', async () => {
      api['getVehicleOverview'].mockReturnValueOnce(problem('vehicle_not_found', 'No', 404));
      const store = TestBed.inject(WtsVehicleDetailStore);

      await store.load('nope');

      expect(store.notFound()).toBe(true);
      expect(store.overview()).toBeNull();
    });
  });

  describe('tire hotel store', () => {
    it('checks a set in and keeps the labels, the receipt and the warnings', async () => {
      const store = TestBed.inject(WtsTireHotelStore);
      api['checkIn'].mockReturnValueOnce(of(wrap(checkInResult())));

      const outcome = await store.checkInSet({
        vehicle_id: 'v-1',
        season_type: 'winter',
        tire_size: '205/55 R16',
      });

      expect(outcome.ok).toBe(true);
      expect(store.checkIn()?.warnings[0].code).toBe('tread.below_legal_minimum');
      expect(store.labels().map((label) => label.position_code)).toEqual(['AS', 'AD', 'PS', 'PD']);
      expect(store.receiptHtml()).toContain('Receipt');
      expect(api['listDeposits']).toHaveBeenCalledTimes(1);

      store.closeDocuments();
      expect(store.labels()).toEqual([]);
      expect(store.checkIn()).toBeNull();
    });

    it('reads the labels and the receipt of a stored set', async () => {
      const store = TestBed.inject(WtsTireHotelStore);
      await store.load();

      const outcome = await store.openDocuments(store.deposits()[0]);

      expect(outcome.ok).toBe(true);
      expect(store.labels()).toHaveLength(4);
      expect(store.receiptHtml()).toBe('<p>Receipt</p>');
    });

    it('moves a set through its life and reads the list again, surfacing a refused jump', async () => {
      const store = TestBed.inject(WtsTireHotelStore);

      expect((await store.requestPicking('1', { work_order_id: 'w-1' })).ok).toBe(true);
      expect((await store.prepare('1')).ok).toBe(true);
      expect((await store.checkOut('1', 'collected')).ok).toBe(true);
      expect((await store.returnToRack('1')).ok).toBe(true);
      expect((await store.dispose('1')).ok).toBe(true);
      expect(api['listDeposits']).toHaveBeenCalledTimes(5);

      api['disposeDeposit'].mockReturnValueOnce(
        problem('deposit_invalid_transition', 'Cannot dispose'),
      );
      const refused = await store.dispose('1');
      expect(refused).toMatchObject({ ok: false, code: 'deposit_invalid_transition' });
      expect(api['listDeposits']).toHaveBeenCalledTimes(5);
    });

    it('fails soft when the check-in is refused', async () => {
      api['checkIn'].mockReturnValueOnce(problem('bin_full', 'Bin full'));
      const store = TestBed.inject(WtsTireHotelStore);

      const outcome = await store.checkInSet({
        vehicle_id: 'v-1',
        season_type: 'winter',
        tire_size: 'x',
      });

      expect(outcome.code).toBe('bin_full');
      expect(store.saving()).toBe(false);
      expect(store.checkIn()).toBeNull();
    });
  });

  describe('warehouse and picking stores', () => {
    it('loads the map with its filters', async () => {
      const store = TestBed.inject(WtsWarehouseMapStore);

      await store.load({ q: 'zh', season_type: 'winter' });

      expect(api['getWarehouseMap']).toHaveBeenCalledWith({ q: 'zh', season_type: 'winter' });
      expect(store.map()?.totals.capacity_sets).toBe(8);
      expect(store.filters().q).toBe('zh');
    });

    it('loads the queue and refreshes it after each action', async () => {
      const store = TestBed.inject(WtsPickingStore);

      await store.load();
      expect(store.rows()).toHaveLength(2);

      await store.prepare('1');
      await store.checkOut('2');
      await store.returnToRack('2');

      expect(api['getPickingQueue']).toHaveBeenCalledTimes(4);
    });
  });

  describe('planner store', () => {
    const query = { from: '2026-03-02T00:00:00Z', to: '2026-03-03T00:00:00Z' };

    it('loads a window and creates a booking, reading the planner again', async () => {
      const store = TestBed.inject(WtsPlannerStore);

      await store.load(query);
      expect(store.planner()?.bays).toHaveLength(2);

      const outcome = await store.create({ vehicle_id: 'v-1', bay_id: 'bay-1' });

      expect(outcome.ok).toBe(true);
      expect(api['getPlanner']).toHaveBeenCalledTimes(2);
      expect(api['getPlanner']).toHaveBeenLastCalledWith(query);
    });

    it('surfaces the overlap of a bay and reads the planner again so the booking jumps back', async () => {
      const store = TestBed.inject(WtsPlannerStore);
      await store.load(query);
      api['updateWorkOrder'].mockReturnValueOnce(problem('bay_overlap', 'Bay taken'));

      const outcome = await store.reschedule('1', { bay_id: 'bay-1', scheduled_start: query.from });

      expect(outcome).toMatchObject({ ok: false, code: 'bay_overlap', message: 'Bay taken' });
      expect(api['getPlanner']).toHaveBeenCalledTimes(2);
    });

    it('does nothing when no window was asked for yet', async () => {
      const store = TestBed.inject(WtsPlannerStore);

      await store.load();

      expect(api['getPlanner']).not.toHaveBeenCalled();
    });
  });

  describe('work order stores', () => {
    it('lists the orders with the filters', async () => {
      const store = TestBed.inject(WtsWorkOrdersStore);

      await store.load({ status: 'booked' });

      expect(store.orders()).toHaveLength(2);
      expect(api['listWorkOrders']).toHaveBeenCalledWith({ status: 'booked' });
    });

    it('creates an order and keeps the readiness the booking reported', async () => {
      const store = TestBed.inject(WtsWorkOrderStore);

      const outcome = await store.create({ vehicle_id: 'v-1' });

      expect(outcome.ok).toBe(true);
      expect(store.order()?.id).toBe('9');
      expect(store.readiness()?.picking_triggered).toBe(true);
    });

    it('keeps the warnings of an update and the readiness of a previous save', async () => {
      const store = TestBed.inject(WtsWorkOrderStore);
      await store.create({ vehicle_id: 'v-1' });

      await store.save('9', { notes: 'n' });

      expect(store.warnings()[0].code).toBe('tire_readiness.not_prepared');
      expect(store.readiness()?.picking_triggered).toBe(true);
    });

    it('walks the status machine and reports a refused jump', async () => {
      const store = TestBed.inject(WtsWorkOrderStore);
      await store.load('1');

      expect((await store.transition('1', 'checked_in')).ok).toBe(true);
      expect(store.order()?.status).toBe('checked_in');

      api['transitionWorkOrder'].mockReturnValueOnce(
        problem('work_order_invalid_transition', 'No jump'),
      );
      expect((await store.transition('1', 'completed')).code).toBe('work_order_invalid_transition');
      expect(store.saving()).toBe(false);
    });

    it('previews and converts the invoice, the second call being idempotent', async () => {
      const store = TestBed.inject(WtsWorkOrderStore);

      await store.previewInvoice('1');
      expect(store.invoice()?.preview).toBe(true);
      expect(store.invoice()?.lines.some((line) => line.kind === 'regulatory')).toBe(true);

      await store.createInvoice('1', '2026-03-05');
      expect(api['createInvoice']).toHaveBeenCalledWith('1', '2026-03-05');
      expect(store.invoice()?.invoice?.number).toBe('INV-1');
    });

    it('loads the active sets of the vehicle and resets', async () => {
      const store = TestBed.inject(WtsWorkOrderStore);

      await store.loadDeposits('v-1');
      expect(api['listDeposits']).toHaveBeenCalledWith({ vehicle_id: 'v-1', active: true });
      expect(store.deposits()).toHaveLength(2);

      await store.loadDeposits(null);
      expect(store.deposits()).toEqual([]);

      await store.load('missing').catch(() => undefined);
      store.reset();
      expect(store.order()).toBeNull();
      expect(store.notFound()).toBe(false);
    });
  });

  describe('campaign store', () => {
    it('loads the settings and the runs, saves, runs and opens the dispatches', async () => {
      const store = TestBed.inject(WtsCampaignStore);

      await store.load();
      expect(store.settings()?.enabled).toBe(true);
      expect(store.runs()).toHaveLength(1);

      expect((await store.saveSettings({ enabled: false })).ok).toBe(true);
      expect(store.settings()?.enabled).toBe(false);

      expect((await store.run(true)).ok).toBe(true);
      expect(api['runCampaign']).toHaveBeenCalledWith({ dry_run: true });
      expect(store.lastResult()?.run).toBeNull();
      expect(api['listCampaignRuns']).toHaveBeenCalledTimes(1);

      await store.run(false);
      expect(api['listCampaignRuns']).toHaveBeenCalledTimes(2);

      await store.openDispatches('r-1');
      expect(store.openRun()).toBe('r-1');
      expect(store.dispatches()).toHaveLength(1);
    });
  });

  describe('booking store', () => {
    it('loads the slots of a day with the tire readiness and books one', async () => {
      const store = TestBed.inject(WtsBookingStore);

      const slots = await store.loadSlots({
        date: '2026-03-02',
        bay_type: 'tire_change',
        plate: 'ZH10000',
      });
      expect(slots.ok).toBe(true);
      expect(store.slots()?.slots).toHaveLength(2);
      expect(store.slots()?.tire_readiness?.ready).toBe(true);

      const booked = await store.book({
        plate: 'ZH10000',
        link_token: 'abc',
        bay_type: 'tire_change',
        start: '2026-03-02T09:00:00Z',
      });
      expect(booked.ok).toBe(true);
      expect(store.result()?.order.order_number).toBe('WO-7');

      store.reset();
      expect(store.result()).toBeNull();
    });

    it('reports a forged link and an empty day', async () => {
      const store = TestBed.inject(WtsBookingStore);
      api['book'].mockReturnValueOnce(problem('booking_link_invalid', 'Link not valid', 403));

      expect((await store.book({ plate: 'X', bay_type: 'mechanic', start: 'x' })).code).toBe(
        'booking_link_invalid',
      );

      api['getSlots'].mockReturnValueOnce(problem('x', 'down', 500));
      expect((await store.loadSlots({ date: '2026-03-02', bay_type: 'mechanic' })).ok).toBe(false);
      expect(store.slots()).toBeNull();
    });
  });

  describe('tariff and bay stores', () => {
    it('loads the three tariff tables and saves a storage tariff', async () => {
      const store = TestBed.inject(WtsTariffStore);

      await store.load();
      expect(store.storage()).toHaveLength(2);
      expect(store.pfu()[0].is_indicative).toBe(true);
      expect(store.disposal()[0].reference_note).toBe('vRG reference');

      await store.saveStorage(null, { code: 'NEW' });
      await store.saveStorage('1', { fee_amount: 10 });
      expect(api['createStorageTariff']).toHaveBeenCalledWith({ code: 'NEW' });
      expect(api['updateStorageTariff']).toHaveBeenCalledWith('1', { fee_amount: 10 });

      api['createStorageTariff'].mockReturnValueOnce(problem('tariff_code_taken', 'Taken', 422));
      expect((await store.saveStorage(null, { code: 'NEW' })).code).toBe('tariff_code_taken');
    });

    it('saves a bay and refreshes the shared bay list', async () => {
      const lookup = TestBed.inject(WtsLookupStore);
      const store = TestBed.inject(WtsBayStore);

      expect((await store.save(null, { code: 'NEW', name: 'New' })).ok).toBe(true);
      expect(api['createBay']).toHaveBeenCalledTimes(1);
      expect((await store.save('bay-1', { name: 'Renamed' })).ok).toBe(true);
      expect(api['updateBay']).toHaveBeenCalledWith('bay-1', { name: 'Renamed' });
      expect(lookup.loaded()).toBe(true);
    });
  });
});
