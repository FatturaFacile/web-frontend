import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  InventoryApiService,
  WmsScanningApiService,
  WsConflictPolicy,
  WsConflictResolution,
  WsDevice,
  WsDeviceFilters,
  WsDevicePayload,
  WsDriver,
  WsEventFilters,
  WsFeedback,
  WsHeartbeat,
  WsOverview,
  WsPageMeta,
  WsProfile,
  WsProfileFilters,
  WsProfilePayload,
  WsProvisioning,
  WsReference,
  WsResolveResult,
  WsScanEvent,
  WsSignal,
  WsSyncLog,
  WsSyncSettings,
  WsWorkflow,
} from '@core';
import { WS_STORAGE } from './ws.storage';
import {
  bannerFromFeedback,
  bannerFromKey,
  failure,
  generateDeviceUid,
  loadTerminalSettings,
  saveBlob,
  saveTerminalSettings,
  success,
  WsBanner,
  WsNotice,
  WsTerminalSettings,
} from './ws.util';

const EMPTY_META: WsPageMeta = { current_page: 1, last_page: 1, per_page: 25, total: 0 };

export interface WsOption {
  id: string;
  label: string;
}

// --- Terminal ---

export interface WsTerminalState extends WsTerminalSettings {
  warehouses: WsOption[];
  warehousesLoaded: boolean;
  banner: WsBanner | null;
  busy: boolean;
  registering: boolean;
}

/** State of the handheld screen: who the terminal is, where it works, which flow it runs and what the banner says. */
export const WsTerminalStore = signalStore(
  { providedIn: 'root' },
  withState<WsTerminalState>(() => ({
    ...loadTerminalSettings(inject(WS_STORAGE)),
    warehouses: [],
    warehousesLoaded: false,
    banner: null,
    busy: false,
    registering: false,
  })),
  withComputed((store) => ({
    warehouseLabel: computed(
      () => store.warehouses().find((option) => option.id === store.warehouseId())?.label ?? null,
    ),
    isRegistered: computed(() => store.registeredDeviceId() !== null),
  })),
  withMethods(
    (
      store,
      api = inject(WmsScanningApiService),
      inventory = inject(InventoryApiService),
      storage = inject(WS_STORAGE),
    ) => {
      const persist = (): void =>
        saveTerminalSettings(storage, {
          deviceUid: store.deviceUid(),
          warehouseId: store.warehouseId(),
          workflow: store.workflow(),
          registeredDeviceId: store.registeredDeviceId(),
        });

      return {
        loadWarehouses: async (force = false): Promise<void> => {
          if (store.warehousesLoaded() && !force) {
            return;
          }
          try {
            const response = await firstValueFrom(inventory.getWarehouses({ is_active: true }));
            patchState(store, {
              warehouses: response.data.map((warehouse) => ({
                id: warehouse.id,
                label: `${warehouse.code} · ${warehouse.name}`,
              })),
              warehousesLoaded: true,
            });
          } catch {
            patchState(store, { warehouses: [], warehousesLoaded: true });
          }
        },
        setWorkflow: (workflow: WsWorkflow): void => {
          patchState(store, { workflow });
          persist();
        },
        setWarehouse: (warehouseId: string | null): void => {
          patchState(store, { warehouseId });
          persist();
        },
        /** A new unique id for the terminal (the old record, if any, stays in the registry as it was). */
        regenerateDeviceUid: (): void => {
          patchState(store, { deviceUid: generateDeviceUid(), registeredDeviceId: null });
          persist();
        },
        setBusy: (busy: boolean): void => {
          patchState(store, { busy });
        },
        showFeedback: (feedback: WsFeedback): void => {
          patchState(store, { banner: bannerFromFeedback(feedback) });
        },
        showMessage: (
          signal: WsSignal,
          key: string,
          params: Record<string, string | number> = {},
          text: string | null = null,
        ): void => {
          patchState(store, { banner: bannerFromKey(signal, key, params, text) });
        },
        clearBanner: (): void => {
          patchState(store, { banner: null });
        },
        /** Enters the terminal in the device registry so a supervisor sees it, with its profile and heartbeat. */
        registerDevice: async (name: string, driver: WsDriver): Promise<boolean> => {
          patchState(store, { registering: true });
          try {
            const response = await firstValueFrom(
              api.registerDevice({
                device_uid: store.deviceUid(),
                name: name.trim() === '' ? null : name.trim(),
                vendor_driver: driver,
                warehouse_id: store.warehouseId(),
              }),
            );
            patchState(store, {
              registeredDeviceId: response.data.id,
              registering: false,
              banner: bannerFromKey('success', 'WMSSCAN.UI.term.registered'),
            });
            persist();
            return true;
          } catch (error) {
            const notice = failure(error, 'WMSSCAN.UI.term.registerFailed');
            patchState(store, {
              registering: false,
              banner: bannerFromKey('error', notice.key, {}, notice.text ?? null),
            });
            return false;
          }
        },
        /** Reports the battery, the link and the queue to the registry; a lost heartbeat is not worth a message. */
        sendHeartbeat: async (telemetry: WsHeartbeat): Promise<void> => {
          const id = store.registeredDeviceId();
          if (id === null) {
            return;
          }
          try {
            await firstValueFrom(api.heartbeat(id, telemetry));
          } catch {
            // The next heartbeat tries again.
          }
        },
      };
    },
  ),
);

// --- Supervisor console ---

export interface WsConsoleState {
  reference: WsReference | null;
  overview: WsOverview | null;
  events: WsScanEvent[];
  eventsMeta: WsPageMeta;
  eventFilters: WsEventFilters;
  devices: WsDevice[];
  devicesMeta: WsPageMeta;
  profiles: WsProfile[];
  conflicts: WsSyncLog[];
  conflictsMeta: WsPageMeta;
  syncLogs: WsSyncLog[];
  syncLogsMeta: WsPageMeta;
  syncSettings: WsSyncSettings | null;
  playground: WsResolveResult | null;
  warehouses: WsOption[];
  loading: boolean;
  busy: boolean;
  feedback: WsNotice | null;
}

export const WsConsoleStore = signalStore(
  { providedIn: 'root' },
  withState<WsConsoleState>({
    reference: null,
    overview: null,
    events: [],
    eventsMeta: EMPTY_META,
    eventFilters: { per_page: 25 },
    devices: [],
    devicesMeta: EMPTY_META,
    profiles: [],
    conflicts: [],
    conflictsMeta: EMPTY_META,
    syncLogs: [],
    syncLogsMeta: EMPTY_META,
    syncSettings: null,
    playground: null,
    warehouses: [],
    loading: false,
    busy: false,
    feedback: null,
  }),
  withComputed((store) => ({
    openConflicts: computed(() => store.conflictsMeta().total),
    activeProfiles: computed(() => store.profiles().filter((profile) => profile.is_active)),
  })),
  withMethods(
    (store, api = inject(WmsScanningApiService), inventory = inject(InventoryApiService)) => {
      /** Runs a change: the busy flag, the notice of the outcome and the text of the API when it refuses. */
      const guarded = async <T>(
        work: () => Promise<T>,
        done: WsNotice | null,
        errorKey = 'WMSSCAN.UI.error.save',
      ): Promise<T | null> => {
        patchState(store, { busy: true, feedback: null });
        try {
          const result = await work();
          patchState(store, { busy: false, feedback: done });
          return result;
        } catch (error) {
          patchState(store, { busy: false, feedback: failure(error, errorKey) });
          return null;
        }
      };

      const loadEvents = async (filters?: WsEventFilters): Promise<void> => {
        const next = filters ?? store.eventFilters();
        patchState(store, { loading: true, eventFilters: next });
        try {
          const page = await firstValueFrom(api.listEvents(next));
          patchState(store, {
            loading: false,
            events: page.data,
            eventsMeta: page.meta,
            feedback: null,
          });
        } catch (error) {
          patchState(store, { loading: false, feedback: failure(error, 'WMSSCAN.UI.error.load') });
        }
      };

      const loadDevices = async (filters: WsDeviceFilters = { per_page: 100 }): Promise<void> => {
        patchState(store, { loading: true });
        try {
          const page = await firstValueFrom(api.listDevices(filters));
          patchState(store, { loading: false, devices: page.data, devicesMeta: page.meta });
        } catch (error) {
          patchState(store, { loading: false, feedback: failure(error, 'WMSSCAN.UI.error.load') });
        }
      };

      const loadProfiles = async (filters: WsProfileFilters = { per_page: 100 }): Promise<void> => {
        try {
          const page = await firstValueFrom(api.listProfiles(filters));
          patchState(store, { profiles: page.data });
        } catch (error) {
          patchState(store, { feedback: failure(error, 'WMSSCAN.UI.error.load') });
        }
      };

      const loadConflicts = async (page = 1): Promise<void> => {
        patchState(store, { loading: true });
        try {
          const response = await firstValueFrom(api.listConflicts({ page, per_page: 25 }));
          patchState(store, {
            loading: false,
            conflicts: response.data,
            conflictsMeta: response.meta,
          });
        } catch (error) {
          patchState(store, { loading: false, feedback: failure(error, 'WMSSCAN.UI.error.load') });
        }
      };

      const loadSyncLogs = async (page = 1): Promise<void> => {
        try {
          const response = await firstValueFrom(api.listSyncLogs({ page, per_page: 25 }));
          patchState(store, { syncLogs: response.data, syncLogsMeta: response.meta });
        } catch (error) {
          patchState(store, { feedback: failure(error, 'WMSSCAN.UI.error.load') });
        }
      };

      return {
        loadReference: async (): Promise<void> => {
          if (store.reference() !== null) {
            return;
          }
          try {
            const response = await firstValueFrom(api.getReference());
            patchState(store, { reference: response.data });
          } catch (error) {
            patchState(store, { feedback: failure(error, 'WMSSCAN.UI.error.load') });
          }
        },
        loadWarehouses: async (): Promise<void> => {
          if (store.warehouses().length > 0) {
            return;
          }
          try {
            const response = await firstValueFrom(inventory.getWarehouses({ is_active: true }));
            patchState(store, {
              warehouses: response.data.map((warehouse) => ({
                id: warehouse.id,
                label: `${warehouse.code} · ${warehouse.name}`,
              })),
            });
          } catch {
            patchState(store, { warehouses: [] });
          }
        },
        loadOverview: async (warehouseId?: string): Promise<void> => {
          try {
            const response = await firstValueFrom(api.getOverview({ warehouse_id: warehouseId }));
            patchState(store, { overview: response.data });
          } catch (error) {
            patchState(store, { feedback: failure(error, 'WMSSCAN.UI.error.load') });
          }
        },
        loadEvents,
        loadDevices,
        loadProfiles,
        loadConflicts,
        loadSyncLogs,
        clearFeedback: (): void => {
          patchState(store, { feedback: null });
        },

        // Devices
        saveDevice: async (
          id: string | null,
          payload: WsDevicePayload,
        ): Promise<WsDevice | null> => {
          const saved = await guarded(
            async () =>
              (id === null
                ? await firstValueFrom(api.registerDevice(payload))
                : await firstValueFrom(api.updateDevice(id, payload))
              ).data,
            success('WMSSCAN.UI.dev.saved'),
          );
          if (saved !== null) {
            await loadDevices();
          }
          return saved;
        },
        retireDevice: async (device: WsDevice): Promise<boolean> => {
          const done = await guarded(
            () =>
              firstValueFrom(
                api.updateDevice(device.id, {
                  vendor_driver: device.vendor_driver,
                  name: device.name,
                  status: 'retired',
                }),
              ),
            success('WMSSCAN.UI.dev.retired'),
          );
          if (done !== null) {
            await loadDevices();
          }
          return done !== null;
        },
        deleteDevice: async (id: string): Promise<boolean> => {
          const done = await guarded(async () => {
            await firstValueFrom(api.deleteDevice(id));
            return true;
          }, success('WMSSCAN.UI.dev.deleted'));
          if (done !== null) {
            await loadDevices();
          }
          return done !== null;
        },
        getProvisioning: async (id: string): Promise<WsProvisioning | null> => {
          const response = await guarded(
            () => firstValueFrom(api.getProvisioning(id)),
            null,
            'WMSSCAN.UI.error.load',
          );
          return response?.data ?? null;
        },
        downloadProvisioning: async (id: string, fileName: string): Promise<void> => {
          const blob = await guarded(
            () => firstValueFrom(api.downloadProvisioning(id)),
            null,
            'WMSSCAN.UI.error.load',
          );
          if (blob !== null) {
            saveBlob(blob, fileName);
          }
        },

        // Profiles
        saveProfile: async (
          id: string | null,
          payload: WsProfilePayload,
        ): Promise<WsProfile | null> => {
          const saved = await guarded(
            async () =>
              (id === null
                ? await firstValueFrom(api.createProfile(payload))
                : await firstValueFrom(api.updateProfile(id, payload))
              ).data,
            success('WMSSCAN.UI.prof.saved'),
          );
          if (saved !== null) {
            await loadProfiles();
          }
          return saved;
        },
        deleteProfile: async (id: string): Promise<boolean> => {
          const done = await guarded(async () => {
            await firstValueFrom(api.deleteProfile(id));
            return true;
          }, success('WMSSCAN.UI.prof.deleted'));
          if (done !== null) {
            await loadProfiles();
          }
          return done !== null;
        },

        // Conflicts
        resolveConflict: async (id: string, resolution: WsConflictResolution): Promise<boolean> => {
          const done = await guarded(
            () => firstValueFrom(api.resolveConflict(id, resolution)),
            success(`WMSSCAN.UI.conf.done_${resolution.action}`),
          );
          if (done !== null) {
            await Promise.all([loadConflicts(), loadSyncLogs()]);
          }
          return done !== null;
        },

        // Conflict policy of the offline sync
        loadSyncSettings: async (): Promise<void> => {
          try {
            const response = await firstValueFrom(api.getSyncSettings());
            patchState(store, { syncSettings: response.data });
          } catch (error) {
            patchState(store, { feedback: failure(error, 'WMSSCAN.UI.error.load') });
          }
        },
        saveSyncPolicy: async (policy: WsConflictPolicy): Promise<boolean> => {
          const saved = await guarded(
            async () => (await firstValueFrom(api.updateSyncSettings(policy))).data,
            success('WMSSCAN.UI.conf.policySaved'),
          );
          if (saved !== null) {
            patchState(store, { syncSettings: saved });
          }
          return saved !== null;
        },

        // Playground
        decodeAndResolve: async (scan: string, warehouseId?: string): Promise<void> => {
          patchState(store, { loading: true, feedback: null });
          try {
            const response = await firstValueFrom(api.resolve(scan, { warehouse_id: warehouseId }));
            patchState(store, { loading: false, playground: response.data });
          } catch (error) {
            patchState(store, {
              loading: false,
              playground: null,
              feedback: failure(error, 'WMSSCAN.UI.error.load'),
            });
          }
        },
        clearPlayground: (): void => {
          patchState(store, { playground: null });
        },
      };
    },
  ),
);
