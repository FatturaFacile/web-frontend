import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  InventoryApiService,
  WeBulkRequest,
  WeCarrierService,
  WeCarrierServicePayload,
  WeContentPayload,
  WeLoadUnit,
  WeLoadUnitFilters,
  WeLoadUnitPayload,
  WeManifest,
  WeMap,
  WeMapMetric,
  WeOverview,
  WePageMeta,
  WePutawaySuggestion,
  WeShipment,
  WeShipmentPayload,
  WeSplitPayload,
  WeTreeNode,
  WmsEnterpriseApiService,
} from '@core';
import { failure, success, WeFeedback } from './we.util';

/** Replaces the item with the same id, or puts the new one first. */
function upsert<T extends { id: string }>(items: readonly T[], item: T): T[] {
  return items.some((current) => current.id === item.id)
    ? items.map((current) => (current.id === item.id ? item : current))
    : [item, ...items];
}

const EMPTY_META: WePageMeta = { current_page: 1, last_page: 1, per_page: 25, total: 0 };

// --- Lookups ---

export interface WeOption {
  id: string;
  label: string;
}

export interface WeBinOption extends WeOption {
  barcode: string;
  bin_type: string;
  is_locked: boolean;
}

export interface WeLookupState {
  warehouses: WeOption[];
  carriers: WeOption[];
  bins: WeBinOption[];
  binsWarehouseId: string | null;
  loaded: boolean;
}

/** Warehouses and carriers of the selects of the enterprise WMS screens, loaded once. */
export const WeLookupStore = signalStore(
  { providedIn: 'root' },
  withState<WeLookupState>({
    warehouses: [],
    carriers: [],
    bins: [],
    binsWarehouseId: null,
    loaded: false,
  }),
  withMethods(
    (store, inventory = inject(InventoryApiService), api = inject(WmsEnterpriseApiService)) => ({
      load: async (force = false): Promise<void> => {
        if (store.loaded() && !force) {
          return;
        }
        const [warehouses, carriers] = await Promise.allSettled([
          firstValueFrom(inventory.getWarehouses({ is_active: true })),
          firstValueFrom(api.listCarriers()),
        ]);
        patchState(store, {
          warehouses:
            warehouses.status === 'fulfilled'
              ? warehouses.value.data.map((warehouse) => ({
                  id: warehouse.id,
                  label: `${warehouse.code} · ${warehouse.name}`,
                }))
              : [],
          carriers:
            carriers.status === 'fulfilled'
              ? carriers.value.data.map((carrier) => ({
                  id: carrier.id,
                  label: `${carrier.code} · ${carrier.name}`,
                }))
              : [],
          loaded: true,
        });
      },
      /** The bins of a warehouse (path, barcode, type) for the destination selects, read from the map endpoint. */
      loadBins: async (warehouseId: string): Promise<void> => {
        if (store.binsWarehouseId() === warehouseId) {
          return;
        }
        try {
          const response = await firstValueFrom(api.getMap(warehouseId, 'blocked'));
          const bins = response.data.zones.flatMap((zone) =>
            zone.aisles.flatMap((aisle) =>
              aisle.racks.flatMap((rack) =>
                rack.levels.flatMap((level) =>
                  level.bins.map((bin) => ({
                    id: bin.id,
                    label: bin.full_path_code ?? bin.code,
                    barcode: bin.barcode,
                    bin_type: bin.bin_type,
                    is_locked: bin.is_locked,
                  })),
                ),
              ),
            ),
          );
          patchState(store, { bins, binsWarehouseId: warehouseId });
        } catch {
          patchState(store, { bins: [], binsWarehouseId: null });
        }
      },
    }),
  ),
);

// --- Command center ---

export interface WeOverviewState {
  overview: WeOverview | null;
  loading: boolean;
  feedback: WeFeedback | null;
}

export const WeOverviewStore = signalStore(
  { providedIn: 'root' },
  withState<WeOverviewState>({ overview: null, loading: false, feedback: null }),
  withMethods((store, api = inject(WmsEnterpriseApiService)) => ({
    load: async (warehouseId?: string, days = 7): Promise<void> => {
      patchState(store, { loading: true, feedback: null });
      try {
        const response = await firstValueFrom(api.getOverview({ warehouse_id: warehouseId, days }));
        patchState(store, { overview: response.data, loading: false });
      } catch (error) {
        patchState(store, { loading: false, feedback: failure(error, 'WMSENT.UI.error.load') });
      }
    },
  })),
);

// --- Map ---

export interface WeMapState {
  map: WeMap | null;
  metric: WeMapMetric;
  warehouseId: string | null;
  loading: boolean;
  feedback: WeFeedback | null;
}

export const WeMapStore = signalStore(
  { providedIn: 'root' },
  withState<WeMapState>({
    map: null,
    metric: 'occupancy',
    warehouseId: null,
    loading: false,
    feedback: null,
  }),
  withComputed((store) => ({
    bins: computed(() =>
      (store.map()?.zones ?? []).flatMap((zone) =>
        zone.aisles.flatMap((aisle) =>
          aisle.racks.flatMap((rack) => rack.levels.flatMap((level) => level.bins)),
        ),
      ),
    ),
  })),
  withMethods((store, api = inject(WmsEnterpriseApiService)) => {
    /** Reads the map again; a feedback just set by a write is kept so the user sees its outcome. */
    const fetch = async (keepFeedback = false): Promise<void> => {
      const warehouseId = store.warehouseId();
      if (warehouseId === null) {
        return;
      }
      patchState(store, keepFeedback ? { loading: true } : { loading: true, feedback: null });
      try {
        const response = await firstValueFrom(api.getMap(warehouseId, store.metric()));
        patchState(store, { map: response.data, loading: false });
      } catch (error) {
        patchState(store, { loading: false, feedback: failure(error, 'WMSENT.UI.error.load') });
      }
    };

    return {
      select: async (warehouseId: string): Promise<void> => {
        patchState(store, { warehouseId, map: null });
        await fetch();
      },
      setMetric: async (metric: WeMapMetric): Promise<void> => {
        patchState(store, { metric });
        await fetch();
      },
      refresh: (): Promise<void> => fetch(),
      generate: async (request: WeBulkRequest): Promise<boolean> => {
        const warehouseId = store.warehouseId();
        if (warehouseId === null) {
          return false;
        }
        try {
          await firstValueFrom(api.generateBins(warehouseId, request));
          patchState(store, { feedback: success('WMSENT.UI.map.generated') });
          await fetch(true);
          return true;
        } catch (error) {
          patchState(store, { feedback: failure(error) });
          return false;
        }
      },
      patchBin: async (
        binId: string,
        patch: Parameters<WmsEnterpriseApiService['updateBin']>[1],
      ): Promise<boolean> => {
        try {
          await firstValueFrom(api.updateBin(binId, patch));
          patchState(store, { feedback: success('WMSENT.UI.map.binSaved') });
          await fetch(true);
          return true;
        } catch (error) {
          patchState(store, { feedback: failure(error) });
          return false;
        }
      },
    };
  }),
);

// --- Load units ---

export interface WeLoadUnitState {
  units: WeLoadUnit[];
  meta: WePageMeta;
  filters: WeLoadUnitFilters;
  selected: WeLoadUnit | null;
  tree: WeTreeNode | null;
  suggestions: WePutawaySuggestion[];
  loading: boolean;
  busy: boolean;
  feedback: WeFeedback | null;
}

export const WeLoadUnitStore = signalStore(
  { providedIn: 'root' },
  withState<WeLoadUnitState>({
    units: [],
    meta: EMPTY_META,
    filters: {},
    selected: null,
    tree: null,
    suggestions: [],
    loading: false,
    busy: false,
    feedback: null,
  }),
  withMethods((store, api = inject(WmsEnterpriseApiService)) => {
    const list = async (filters: WeLoadUnitFilters): Promise<void> => {
      patchState(store, { loading: true, filters });
      try {
        const page = await firstValueFrom(api.listLoadUnits(filters));
        patchState(store, { units: page.data, meta: page.meta, loading: false });
      } catch (error) {
        patchState(store, { loading: false, feedback: failure(error, 'WMSENT.UI.error.load') });
      }
    };

    const loadTree = async (id: string): Promise<void> => {
      try {
        const response = await firstValueFrom(api.getLoadUnitTree(id));
        patchState(store, { tree: response.data });
      } catch (error) {
        patchState(store, { tree: null, feedback: failure(error, 'WMSENT.UI.error.load') });
      }
    };

    /** Runs an action on a unit, merges the answer into the list and reloads the tree of the selected unit. */
    const run = async (
      action: () => Promise<WeLoadUnit>,
      successKey: string,
      params: Record<string, string | number> = {},
    ): Promise<WeLoadUnit | null> => {
      patchState(store, { busy: true, feedback: null });
      try {
        const unit = await action();
        patchState(store, {
          busy: false,
          units: upsert(store.units(), unit),
          selected: store.selected()?.id === unit.id ? unit : store.selected(),
          feedback: success(successKey, params),
        });
        const selected = store.selected();
        if (selected !== null) {
          await loadTree(selected.id);
        }
        return unit;
      } catch (error) {
        patchState(store, { busy: false, feedback: failure(error) });
        return null;
      }
    };

    return {
      list,
      loadTree,
      reload: (): Promise<void> => list(store.filters()),
      select: async (unit: WeLoadUnit | null): Promise<void> => {
        patchState(store, { selected: unit, tree: null, suggestions: [] });
        if (unit !== null) {
          await loadTree(unit.id);
        }
      },
      clearFeedback: (): void => patchState(store, { feedback: null }),
      create: async (payload: WeLoadUnitPayload): Promise<WeLoadUnit | null> =>
        run(
          async () => (await firstValueFrom(api.createLoadUnit(payload))).data,
          'WMSENT.UI.units.created',
        ),
      pack: (id: string, payload: WeContentPayload) =>
        run(
          async () => (await firstValueFrom(api.packLoadUnit(id, payload))).data,
          'WMSENT.UI.units.packed',
        ),
      unpack: (id: string, payload: WeContentPayload) =>
        run(
          async () => (await firstValueFrom(api.unpackLoadUnit(id, payload))).data,
          'WMSENT.UI.units.unpacked',
        ),
      nest: (id: string, targetId: string) =>
        run(
          async () => (await firstValueFrom(api.nestLoadUnit(id, targetId))).data,
          'WMSENT.UI.units.nested',
        ),
      unnest: (id: string) =>
        run(
          async () => (await firstValueFrom(api.unnestLoadUnit(id))).data,
          'WMSENT.UI.units.unnested',
        ),
      move: (id: string, binId: string, scanned?: string) =>
        run(
          async () => (await firstValueFrom(api.moveLoadUnit(id, binId, scanned))).data,
          'WMSENT.UI.units.moved',
        ),
      split: (id: string, payload: WeSplitPayload) =>
        run(
          async () => (await firstValueFrom(api.splitLoadUnit(id, payload))).data,
          'WMSENT.UI.units.split',
        ),
      merge: (id: string, targetId: string) =>
        run(
          async () => (await firstValueFrom(api.mergeLoadUnit(id, targetId))).data,
          'WMSENT.UI.units.merged',
        ),
      seal: (id: string, sealNumber: string | null) =>
        run(
          async () => (await firstValueFrom(api.sealLoadUnit(id, sealNumber))).data,
          'WMSENT.UI.units.sealed',
        ),
      reopen: (id: string) =>
        run(
          async () => (await firstValueFrom(api.reopenLoadUnit(id))).data,
          'WMSENT.UI.units.reopened',
        ),
      damage: (id: string, notes: string | null) =>
        run(
          async () => (await firstValueFrom(api.damageLoadUnit(id, notes))).data,
          'WMSENT.UI.units.damaged',
        ),
      remove: async (id: string): Promise<boolean> => {
        patchState(store, { busy: true, feedback: null });
        try {
          await firstValueFrom(api.deleteLoadUnit(id));
          patchState(store, {
            busy: false,
            units: store.units().filter((unit) => unit.id !== id),
            selected: store.selected()?.id === id ? null : store.selected(),
            tree: store.selected()?.id === id ? null : store.tree(),
            feedback: success('WMSENT.UI.units.deleted'),
          });
          return true;
        } catch (error) {
          patchState(store, { busy: false, feedback: failure(error) });
          return false;
        }
      },
      loadSuggestions: async (id: string): Promise<void> => {
        patchState(store, { busy: true, feedback: null, suggestions: [] });
        try {
          const result = await firstValueFrom(api.getPutawaySuggestions(id));
          patchState(store, { busy: false, suggestions: result.data });
          if (result.data.length === 0) {
            patchState(store, {
              feedback: { type: 'warning', key: 'WMSENT.UI.putaway.noSuggestion' },
            });
          }
        } catch (error) {
          patchState(store, { busy: false, feedback: failure(error) });
        }
      },
    };
  }),
);

// --- Dispatch: carrier services, shipments, manifests ---

export interface WeDispatchState {
  services: WeCarrierService[];
  shipments: WeShipment[];
  manifests: WeManifest[];
  stagedUnits: WeLoadUnit[];
  loading: boolean;
  busy: boolean;
  feedback: WeFeedback | null;
}

export const WeDispatchStore = signalStore(
  { providedIn: 'root' },
  withState<WeDispatchState>({
    services: [],
    shipments: [],
    manifests: [],
    stagedUnits: [],
    loading: false,
    busy: false,
    feedback: null,
  }),
  withComputed((store) => ({
    activeServices: computed(() => store.services().filter((service) => service.is_active)),
    openShipments: computed(() =>
      store
        .shipments()
        .filter((shipment) => ['draft', 'labelled', 'manifested'].includes(shipment.status)),
    ),
  })),
  withMethods((store, api = inject(WmsEnterpriseApiService)) => {
    const loadAll = async (warehouseId?: string): Promise<void> => {
      patchState(store, { loading: true, feedback: null });
      const [services, shipments, manifests, staged] = await Promise.allSettled([
        firstValueFrom(api.listCarrierServices()),
        firstValueFrom(api.listShipments({ warehouse_id: warehouseId, per_page: 50 })),
        firstValueFrom(api.listManifests({ warehouse_id: warehouseId })),
        firstValueFrom(
          api.listLoadUnits({ warehouse_id: warehouseId, status: 'staged', per_page: 100 }),
        ),
      ]);
      patchState(store, {
        loading: false,
        services: services.status === 'fulfilled' ? services.value.data : [],
        shipments: shipments.status === 'fulfilled' ? shipments.value.data : [],
        manifests: manifests.status === 'fulfilled' ? manifests.value.data : [],
        stagedUnits:
          staged.status === 'fulfilled'
            ? staged.value.data.filter((unit) => unit.parent_load_unit_id === null)
            : [],
        feedback: [services, shipments, manifests, staged].some(
          (result) => result.status === 'rejected',
        )
          ? { type: 'error', key: 'WMSENT.UI.error.load' }
          : null,
      });
    };

    const guarded = async <T>(
      action: () => Promise<T>,
      successKey: string,
      after?: (value: T) => void,
    ): Promise<T | null> => {
      patchState(store, { busy: true, feedback: null });
      try {
        const value = await action();
        after?.(value);
        patchState(store, { busy: false, feedback: success(successKey) });
        return value;
      } catch (error) {
        patchState(store, { busy: false, feedback: failure(error) });
        return null;
      }
    };

    return {
      loadAll,
      saveService: (payload: WeCarrierServicePayload, id?: string) =>
        guarded(
          async () =>
            (id === undefined
              ? await firstValueFrom(api.createCarrierService(payload))
              : await firstValueFrom(api.updateCarrierService(id, payload))
            ).data,
          'WMSENT.UI.dispatch.serviceSaved',
          (service) => patchState(store, { services: upsert(store.services(), service) }),
        ),
      deleteService: (id: string) =>
        guarded(
          () => firstValueFrom(api.deleteCarrierService(id)),
          'WMSENT.UI.dispatch.serviceDeleted',
          () =>
            patchState(store, {
              services: store.services().filter((service) => service.id !== id),
            }),
        ),
      createShipment: (payload: WeShipmentPayload) =>
        guarded(
          async () => (await firstValueFrom(api.createShipment(payload))).data,
          'WMSENT.UI.dispatch.shipmentCreated',
          (shipment) =>
            patchState(store, {
              shipments: upsert(store.shipments(), shipment),
              stagedUnits: store
                .stagedUnits()
                .filter((unit) => !payload.load_unit_ids.includes(unit.id)),
            }),
        ),
      refreshShipment: async (id: string): Promise<void> => {
        const response = await firstValueFrom(api.getShipment(id));
        patchState(store, { shipments: upsert(store.shipments(), response.data) });
      },
      dispatchShipment: (id: string) =>
        guarded(
          async () => (await firstValueFrom(api.dispatchShipment(id))).data,
          'WMSENT.UI.dispatch.shipmentDispatched',
          (shipment) => patchState(store, { shipments: upsert(store.shipments(), shipment) }),
        ),
      cancelShipment: (id: string) =>
        guarded(
          async () => (await firstValueFrom(api.cancelShipment(id))).data,
          'WMSENT.UI.dispatch.shipmentCancelled',
          (shipment) => patchState(store, { shipments: upsert(store.shipments(), shipment) }),
        ),
      closeManifest: (warehouseId: string, carrierId: string) =>
        guarded(
          async () =>
            (
              await firstValueFrom(
                api.closeManifest({ warehouse_id: warehouseId, shipping_carrier_id: carrierId }),
              )
            ).data,
          'WMSENT.UI.dispatch.manifestClosed',
          (manifest) => patchState(store, { manifests: upsert(store.manifests(), manifest) }),
        ),
      dispatchManifest: (id: string) =>
        guarded(
          async () => (await firstValueFrom(api.dispatchManifest(id))).data,
          'WMSENT.UI.dispatch.manifestDispatched',
          (manifest) => patchState(store, { manifests: upsert(store.manifests(), manifest) }),
        ),
    };
  }),
);
