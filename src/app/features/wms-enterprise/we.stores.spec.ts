import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { InventoryApiService, WeLoadUnit, WeShipment, WmsEnterpriseApiService } from '@core';
import { WeDispatchStore, WeLoadUnitStore, WeLookupStore, WeMapStore } from './we.stores';

const unit = (overrides: Partial<WeLoadUnit> = {}): WeLoadUnit =>
  ({
    id: 'u-1',
    warehouse_id: 'w-1',
    bin_id: 'b-1',
    parent_load_unit_id: null,
    lpn: 'LPN-000001',
    sscc: '300000000000000013',
    container_type: 'euro_pallet',
    status: 'created',
    ...overrides,
  }) as WeLoadUnit;

const shipment = (overrides: Partial<WeShipment> = {}): WeShipment =>
  ({ id: 's-1', status: 'draft', manifest_id: null, ...overrides }) as WeShipment;

const meta = { current_page: 1, last_page: 1, per_page: 25, total: 1 };

describe('enterprise WMS stores', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;

  beforeEach(() => {
    api = {};
    for (const method of [
      'getOverview',
      'getMap',
      'generateBins',
      'updateBin',
      'listLoadUnits',
      'getLoadUnitTree',
      'createLoadUnit',
      'packLoadUnit',
      'moveLoadUnit',
      'deleteLoadUnit',
      'getPutawaySuggestions',
      'listCarrierServices',
      'listShipments',
      'listManifests',
      'createShipment',
      'dispatchShipment',
      'cancelShipment',
      'closeManifest',
      'listCarriers',
    ]) {
      api[method] = vi.fn();
    }
    TestBed.configureTestingModule({
      providers: [
        { provide: WmsEnterpriseApiService, useValue: api },
        {
          provide: InventoryApiService,
          useValue: {
            getWarehouses: () => of({ data: [{ id: 'w-1', code: 'WH', name: 'Main' }] }),
          },
        },
      ],
    });
  });

  describe('lookups', () => {
    it('loads warehouses and carriers once and the bins of a warehouse from the map', async () => {
      api['listCarriers'].mockReturnValue(of({ data: [{ id: 'c-1', code: 'DHL', name: 'DHL' }] }));
      api['getMap'].mockReturnValue(
        of({
          data: {
            zones: [
              {
                aisles: [
                  {
                    racks: [
                      {
                        levels: [
                          {
                            bins: [
                              {
                                id: 'b-1',
                                code: 'B01',
                                full_path_code: 'WH-B01',
                                barcode: 'BAR',
                                bin_type: 'storage',
                                is_locked: false,
                              },
                            ],
                          },
                        ],
                      },
                    ],
                  },
                ],
              },
            ],
          },
        }),
      );
      const store = TestBed.inject(WeLookupStore);

      await store.load();
      await store.load();
      await store.loadBins('w-1');
      await store.loadBins('w-1');

      expect(store.warehouses()).toEqual([{ id: 'w-1', label: 'WH · Main' }]);
      expect(store.carriers()).toEqual([{ id: 'c-1', label: 'DHL · DHL' }]);
      expect(store.bins()).toEqual([
        { id: 'b-1', label: 'WH-B01', barcode: 'BAR', bin_type: 'storage', is_locked: false },
      ]);
      expect(api['listCarriers']).toHaveBeenCalledTimes(1);
      expect(api['getMap']).toHaveBeenCalledTimes(1);
    });
  });

  describe('map', () => {
    it('reloads the map when the lens changes and flattens its bins', async () => {
      api['getMap'].mockReturnValue(
        of({
          data: {
            metric: 'occupancy',
            zones: [
              { aisles: [{ racks: [{ levels: [{ bins: [{ id: 'b-1' }, { id: 'b-2' }] }] }] }] },
            ],
          },
        }),
      );
      const store = TestBed.inject(WeMapStore);

      await store.select('w-1');
      await store.setMetric('abc');

      expect(api['getMap']).toHaveBeenNthCalledWith(1, 'w-1', 'occupancy');
      expect(api['getMap']).toHaveBeenNthCalledWith(2, 'w-1', 'abc');
      expect(store.bins().map((bin) => bin.id)).toEqual(['b-1', 'b-2']);
    });

    it('refreshes the map after a bulk generation and keeps the refusal of a bad layout', async () => {
      api['getMap'].mockReturnValue(of({ data: { zones: [] } }));
      api['generateBins'].mockReturnValueOnce(
        throwError(
          () => new HttpErrorResponse({ status: 422, error: { message: 'Too many bins' } }),
        ),
      );
      api['generateBins'].mockReturnValueOnce(of({}));
      const store = TestBed.inject(WeMapStore);
      await store.select('w-1');

      expect(
        await store.generate({ zone_code: 'Z', aisles: 1, racks: 1, shelves: 1, bins: 1 }),
      ).toBe(false);
      expect(store.feedback()).toMatchObject({ type: 'error', text: 'Too many bins' });

      expect(
        await store.generate({ zone_code: 'Z', aisles: 1, racks: 1, shelves: 1, bins: 1 }),
      ).toBe(true);
      expect(store.feedback()).toMatchObject({ type: 'success', key: 'WMSENT.UI.map.generated' });
      expect(api['getMap']).toHaveBeenCalledTimes(2);
    });
  });

  describe('load units', () => {
    it('lists the units, selects one and loads its tree', async () => {
      api['listLoadUnits'].mockReturnValue(of({ data: [unit()], meta }));
      api['getLoadUnitTree'].mockReturnValue(of({ data: { id: 'u-1', children: [] } }));
      const store = TestBed.inject(WeLoadUnitStore);

      await store.list({ status: 'created' });
      await store.select(store.units()[0]);

      expect(store.units()).toHaveLength(1);
      expect(store.meta().total).toBe(1);
      expect(store.tree()).toMatchObject({ id: 'u-1' });
    });

    it('merges the answer of an action into the list and reloads the tree of the selection', async () => {
      api['listLoadUnits'].mockReturnValue(of({ data: [unit()], meta }));
      api['getLoadUnitTree'].mockReturnValue(of({ data: { id: 'u-1', children: [] } }));
      api['packLoadUnit'].mockReturnValue(of({ data: unit({ status: 'open' }) }));
      const store = TestBed.inject(WeLoadUnitStore);
      await store.list({});
      await store.select(store.units()[0]);

      const packed = await store.pack('u-1', { stock_item_id: 'i-1', quantity: 2 });

      expect(packed?.status).toBe('open');
      expect(store.units()[0].status).toBe('open');
      expect(store.selected()?.status).toBe('open');
      expect(store.feedback()).toMatchObject({ type: 'success', key: 'WMSENT.UI.units.packed' });
      expect(api['getLoadUnitTree']).toHaveBeenCalledTimes(2);
    });

    it('shows the refusal of the API and keeps the list untouched', async () => {
      api['listLoadUnits'].mockReturnValue(of({ data: [unit()], meta }));
      api['moveLoadUnit'].mockReturnValue(
        throwError(
          () => new HttpErrorResponse({ status: 422, error: { message: 'The bin is locked.' } }),
        ),
      );
      const store = TestBed.inject(WeLoadUnitStore);
      await store.list({});

      expect(await store.move('u-1', 'b-9')).toBeNull();
      expect(store.feedback()).toMatchObject({ type: 'error', text: 'The bin is locked.' });
      expect(store.busy()).toBe(false);
      expect(store.units()[0].status).toBe('created');
    });

    it('removes a deleted unit and clears the selection', async () => {
      api['listLoadUnits'].mockReturnValue(of({ data: [unit()], meta }));
      api['getLoadUnitTree'].mockReturnValue(of({ data: { id: 'u-1', children: [] } }));
      api['deleteLoadUnit'].mockReturnValue(of(undefined));
      const store = TestBed.inject(WeLoadUnitStore);
      await store.list({});
      await store.select(store.units()[0]);

      expect(await store.remove('u-1')).toBe(true);
      expect(store.units()).toEqual([]);
      expect(store.selected()).toBeNull();
      expect(store.tree()).toBeNull();
    });

    it('warns when no bin can take the unit', async () => {
      api['getPutawaySuggestions'].mockReturnValue(of({ data: [], meta: { weights: {} } }));
      const store = TestBed.inject(WeLoadUnitStore);

      await store.loadSuggestions('u-1');

      expect(store.suggestions()).toEqual([]);
      expect(store.feedback()).toEqual({ type: 'warning', key: 'WMSENT.UI.putaway.noSuggestion' });
    });
  });

  describe('dispatch', () => {
    const loaded = () => {
      api['listCarrierServices'].mockReturnValue(
        of({
          data: [
            { id: 'sv-1', is_active: true },
            { id: 'sv-2', is_active: false },
          ],
          meta,
        }),
      );
      api['listShipments'].mockReturnValue(
        of({ data: [shipment(), shipment({ id: 's-2', status: 'dispatched' })], meta }),
      );
      api['listManifests'].mockReturnValue(of({ data: [], meta }));
      api['listLoadUnits'].mockReturnValue(
        of({
          data: [
            unit({ status: 'staged' }),
            unit({ id: 'u-2', status: 'staged', parent_load_unit_id: 'u-1' }),
          ],
          meta,
        }),
      );
    };

    it('loads everything of a warehouse, keeping only the top level staged units', async () => {
      loaded();
      const store = TestBed.inject(WeDispatchStore);

      await store.loadAll('w-1');

      expect(store.activeServices().map((service) => service.id)).toEqual(['sv-1']);
      expect(store.openShipments().map((row) => row.id)).toEqual(['s-1']);
      expect(store.stagedUnits().map((row) => row.id)).toEqual(['u-1']);
      expect(store.feedback()).toBeNull();
    });

    it('flags a partial load', async () => {
      loaded();
      api['listManifests'].mockReturnValue(throwError(() => new Error('down')));
      const store = TestBed.inject(WeDispatchStore);

      await store.loadAll();

      expect(store.feedback()).toEqual({ type: 'error', key: 'WMSENT.UI.error.load' });
      expect(store.shipments()).toHaveLength(2);
    });

    it('takes the shipped units off the staged list when a shipment is created', async () => {
      loaded();
      api['createShipment'].mockReturnValue(of({ data: shipment({ id: 's-3' }) }));
      const store = TestBed.inject(WeDispatchStore);
      await store.loadAll('w-1');

      await store.createShipment({
        warehouse_id: 'w-1',
        carrier_service_id: 'sv-1',
        load_unit_ids: ['u-1'],
        recipient: { name: 'A', address: 'B', postal_code: '6900', city: 'Lugano' },
        destination_country: 'CH',
      });

      expect(store.shipments()[0].id).toBe('s-3');
      expect(store.stagedUnits()).toEqual([]);
      expect(store.feedback()).toMatchObject({
        type: 'success',
        key: 'WMSENT.UI.dispatch.shipmentCreated',
      });
    });

    it('updates the shipment in place when it is dispatched or cancelled', async () => {
      loaded();
      api['dispatchShipment'].mockReturnValue(of({ data: shipment({ status: 'dispatched' }) }));
      api['cancelShipment'].mockReturnValue(
        of({ data: shipment({ id: 's-2', status: 'cancelled' }) }),
      );
      const store = TestBed.inject(WeDispatchStore);
      await store.loadAll();

      await store.dispatchShipment('s-1');
      await store.cancelShipment('s-2');

      expect(store.shipments().find((row) => row.id === 's-1')?.status).toBe('dispatched');
      expect(store.shipments().find((row) => row.id === 's-2')?.status).toBe('cancelled');
    });

    it('puts a closed manifest first and shows the refusal of an empty one', async () => {
      loaded();
      api['closeManifest'].mockReturnValueOnce(
        throwError(
          () => new HttpErrorResponse({ status: 422, error: { message: 'No labelled shipment.' } }),
        ),
      );
      api['closeManifest'].mockReturnValueOnce(
        of({ data: { id: 'm-1', manifest_number: 'MAN-1' } }),
      );
      const store = TestBed.inject(WeDispatchStore);
      await store.loadAll();

      expect(await store.closeManifest('w-1', 'c-1')).toBeNull();
      expect(store.feedback()).toMatchObject({ type: 'error', text: 'No labelled shipment.' });

      await store.closeManifest('w-1', 'c-1');
      expect(store.manifests()[0].id).toBe('m-1');
    });
  });
});
