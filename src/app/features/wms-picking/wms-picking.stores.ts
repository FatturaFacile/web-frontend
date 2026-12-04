import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  AdminApiService,
  InventoryApiService,
  WavePickingApiService,
  WpCart,
  WpCartPayload,
  WpCloseResult,
  WpLabelFormat,
  WpLookupOption,
  WpNamed,
  WpPageMeta,
  WpParcel,
  WpParcelPayload,
  WpPreview,
  WpReconciliation,
  WpRule,
  WpRulePayload,
  WpScaleReading,
  WpScanResult,
  WpScanStep,
  WpSession,
  WpShortPreview,
  WpShortReason,
  WpStation,
  WpStationPayload,
  WpTask,
  WpTaskLine,
  WpVentilation,
  WpWave,
  WpWaveDetail,
  WpWaveFilters,
  WpWaveRequest,
  WpWeightSource,
} from '@core';
import { failure, nextLine, requiredSteps, WpFeedback } from './wms-picking.util';

/** The refusal of an action as a feedback, or the success text. */
const success = (key: string, params: Record<string, string | number> = {}): WpFeedback => ({
  type: 'success',
  key,
  params,
});

/** Replaces the item with the same id, or puts the new one first. */
function upsert<T extends { id: string }>(items: readonly T[], item: T): T[] {
  return items.some((current) => current.id === item.id)
    ? items.map((current) => (current.id === item.id ? item : current))
    : [item, ...items];
}

// --- Lookups ---

export interface WpLookupState {
  warehouses: WpLookupOption[];
  operators: WpLookupOption[];
  carts: WpCart[];
  stations: WpStation[];
  rules: WpRule[];
  carriers: WpNamed[];
  categories: WpNamed[];
  loaded: boolean;
}

/** Warehouses, operators, carts, stations and rules of the selects of the picking screens, loaded once. */
export const WavePickingLookupStore = signalStore(
  { providedIn: 'root' },
  withState<WpLookupState>({
    warehouses: [],
    operators: [],
    carts: [],
    stations: [],
    rules: [],
    carriers: [],
    categories: [],
    loaded: false,
  }),
  withComputed((store) => ({
    activeRules: computed(() => store.rules().filter((rule) => rule.is_active)),
    availableCarts: computed(() => store.carts().filter((cart) => cart.status === 'available')),
    activeStations: computed(() => store.stations().filter((station) => station.is_active)),
  })),
  withMethods(
    (
      store,
      api = inject(WavePickingApiService),
      inventory = inject(InventoryApiService),
      admin = inject(AdminApiService),
    ) => ({
      load: async (force = false): Promise<void> => {
        if (store.loaded() && !force) {
          return;
        }
        const [warehouses, carts, stations, rules, users, lookups] = await Promise.allSettled([
          firstValueFrom(inventory.getWarehouses({ is_active: true })),
          firstValueFrom(api.listCarts()),
          firstValueFrom(api.listStations()),
          firstValueFrom(api.listRules()),
          firstValueFrom(admin.listUsers({ per_page: 100 })),
          firstValueFrom(api.getLookups()),
        ]);
        patchState(store, {
          warehouses:
            warehouses.status === 'fulfilled'
              ? warehouses.value.data.map((warehouse) => ({
                  id: warehouse.id,
                  label: `${warehouse.code} · ${warehouse.name}`,
                }))
              : [],
          carts: carts.status === 'fulfilled' ? carts.value.data : [],
          stations: stations.status === 'fulfilled' ? stations.value.data : [],
          rules: rules.status === 'fulfilled' ? rules.value.data : [],
          carriers: lookups.status === 'fulfilled' ? lookups.value.data.carriers : [],
          categories: lookups.status === 'fulfilled' ? lookups.value.data.categories : [],
          // The operators are an optional helper of the assignment: a refusal leaves the select empty.
          operators:
            users.status === 'fulfilled'
              ? users.value.data
                  .filter((user) => user.is_active)
                  .map((user) => ({ id: user.id, label: user.name }))
              : [],
          loaded: true,
        });
      },
      reloadCarts: async (): Promise<void> => {
        try {
          patchState(store, { carts: (await firstValueFrom(api.listCarts())).data });
        } catch {
          patchState(store, { carts: [] });
        }
      },
    }),
  ),
);

// --- Wave planning console ---

export interface WpPlanningState {
  waves: WpWave[];
  meta: WpPageMeta | null;
  filters: WpWaveFilters;
  loading: boolean;
  preview: WpPreview | null;
  previewing: boolean;
  generating: boolean;
  feedback: WpFeedback | null;
}

export const WavePlanningStore = signalStore(
  withState<WpPlanningState>({
    waves: [],
    meta: null,
    filters: { page: 1, per_page: 25 },
    loading: false,
    preview: null,
    previewing: false,
    generating: false,
    feedback: null,
  }),
  withMethods(
    (store, api = inject(WavePickingApiService), lookups = inject(WavePickingLookupStore)) => {
      const load = async (filters: WpWaveFilters = store.filters()): Promise<void> => {
        patchState(store, { loading: true, filters });
        try {
          const response = await firstValueFrom(api.listWaves(filters));
          patchState(store, { waves: response.data, meta: response.meta ?? null, loading: false });
        } catch (error) {
          patchState(store, { loading: false, feedback: failure(error) });
        }
      };

      const act = async (
        run: () => Promise<unknown>,
        doneKey: string,
        params: Record<string, string | number> = {},
      ): Promise<boolean> => {
        try {
          await run();
          patchState(store, { feedback: success(doneKey, params) });
          await load();
          return true;
        } catch (error) {
          patchState(store, { feedback: failure(error) });
          return false;
        }
      };

      return {
        load,
        requestPreview: async (request: WpWaveRequest): Promise<void> => {
          patchState(store, { previewing: true, preview: null, feedback: null });
          try {
            const preview =
              request.rule_id && !request.warehouse_id
                ? (await firstValueFrom(api.previewRule(request.rule_id, request))).data
                : (await firstValueFrom(api.previewWave(request))).data;
            patchState(store, { preview, previewing: false });
          } catch (error) {
            patchState(store, { previewing: false, feedback: failure(error) });
          }
        },
        clearPreview: (): void => patchState(store, { preview: null }),
        /** The first task of the wave an operator can still work on, to open the guided execution. */
        firstOpenTaskId: async (wave: WpWave): Promise<string | null> => {
          try {
            const tasks = (await firstValueFrom(api.listTasks({ wave_id: wave.id, per_page: 100 })))
              .data;
            return (
              tasks.find((task) => task.status === 'in_progress')?.id ??
              tasks.find((task) => task.status === 'pending')?.id ??
              null
            );
          } catch (error) {
            patchState(store, { feedback: failure(error) });
            return null;
          }
        },
        generate: async (request: WpWaveRequest): Promise<WpWaveDetail | null> => {
          patchState(store, { generating: true, feedback: null });
          try {
            const wave = (await firstValueFrom(api.generateWave(request))).data;
            patchState(store, {
              generating: false,
              preview: null,
              feedback: success('WMSPICK.UI.waves.generated', { number: wave.wave_number }),
            });
            await lookups.reloadCarts();
            await load();
            return wave;
          } catch (error) {
            patchState(store, { generating: false, feedback: failure(error) });
            return null;
          }
        },
        release: (wave: WpWave): Promise<boolean> =>
          act(() => firstValueFrom(api.releaseWave(wave.id)), 'WMSPICK.UI.waves.released', {
            number: wave.wave_number,
          }),
        cancel: async (wave: WpWave): Promise<boolean> => {
          const done = await act(
            () => firstValueFrom(api.cancelWave(wave.id)),
            'WMSPICK.UI.waves.cancelled',
            { number: wave.wave_number },
          );
          await lookups.reloadCarts();
          return done;
        },
        remove: async (wave: WpWave): Promise<boolean> => {
          const done = await act(
            () => firstValueFrom(api.deleteWave(wave.id)),
            'WMSPICK.UI.waves.deleted',
            { number: wave.wave_number },
          );
          await lookups.reloadCarts();
          return done;
        },
        assign: (wave: WpWave, userId: string): Promise<boolean> =>
          act(
            () => firstValueFrom(api.assignWave(wave.id, { user_id: userId })),
            'WMSPICK.UI.waves.assigned',
            { number: wave.wave_number },
          ),
        downloadPickList: (wave: WpWave): Promise<Blob | null> =>
          firstValueFrom(api.downloadPickList(wave.id)).catch((error: unknown) => {
            patchState(store, { feedback: failure(error) });
            return null;
          }),
        dismiss: (): void => patchState(store, { feedback: null }),
      };
    },
  ),
);

// --- Wave detail ---

export interface WpDetailState {
  wave: WpWaveDetail | null;
  loading: boolean;
  feedback: WpFeedback | null;
}

export const WaveDetailStore = signalStore(
  withState<WpDetailState>({ wave: null, loading: false, feedback: null }),
  withComputed((store) => ({
    lines: computed(() => (store.wave()?.tasks ?? []).flatMap((task) => task.lines ?? [])),
    progress: computed(() => {
      const lines = (store.wave()?.tasks ?? []).flatMap((task) => task.lines ?? []);
      const total = lines.reduce((sum, line) => sum + Number(line.quantity_requested), 0);
      const picked = lines.reduce((sum, line) => sum + Number(line.quantity_picked), 0);
      return { total, picked };
    }),
  })),
  withMethods((store, api = inject(WavePickingApiService)) => {
    const run = async (
      call: () => Promise<{ data: WpWaveDetail }>,
      doneKey: string,
    ): Promise<boolean> => {
      patchState(store, { loading: true, feedback: null });
      try {
        patchState(store, {
          wave: (await call()).data,
          loading: false,
          feedback: success(doneKey),
        });
        return true;
      } catch (error) {
        patchState(store, { loading: false, feedback: failure(error) });
        return false;
      }
    };

    return {
      load: async (id: string): Promise<void> => {
        patchState(store, { loading: true, feedback: null });
        try {
          patchState(store, { wave: (await firstValueFrom(api.getWave(id))).data, loading: false });
        } catch (error) {
          patchState(store, { wave: null, loading: false, feedback: failure(error) });
        }
      },
      release: (id: string) =>
        run(() => firstValueFrom(api.releaseWave(id)), 'WMSPICK.UI.detail.releasedDone'),
      recalculate: (id: string) =>
        run(() => firstValueFrom(api.recalculateRoute(id)), 'WMSPICK.UI.detail.recalculatedDone'),
      cancel: (id: string) =>
        run(() => firstValueFrom(api.cancelWave(id)), 'WMSPICK.UI.detail.cancelledDone'),
      assignUser: (id: string, userId: string) =>
        run(
          () => firstValueFrom(api.assignWave(id, { user_id: userId })),
          'WMSPICK.UI.detail.assignedDone',
        ),
      assignCart: (id: string, cartId: string) =>
        run(
          () => firstValueFrom(api.assignWave(id, { cart_id: cartId })),
          'WMSPICK.UI.detail.cartAssignedDone',
        ),
      downloadPickList: (id: string): Promise<Blob | null> =>
        firstValueFrom(api.downloadPickList(id)).catch((error: unknown) => {
          patchState(store, { feedback: failure(error) });
          return null;
        }),
    };
  }),
);

// --- Guided pick execution ---

export interface WpExecutionState {
  task: WpTask | null;
  currentId: string | null;
  step: WpScanStep;
  confirmed: WpScanStep[];
  loading: boolean;
  busy: boolean;
  feedback: WpFeedback | null;
  shortPreview: WpShortPreview | null;
  reconciliation: WpReconciliation | null;
}

export const PickExecutionStore = signalStore(
  withState<WpExecutionState>({
    task: null,
    currentId: null,
    step: 'location',
    confirmed: [],
    loading: false,
    busy: false,
    feedback: null,
    shortPreview: null,
    reconciliation: null,
  }),
  withComputed((store) => ({
    current: computed((): WpTaskLine | null => {
      const lines = store.task()?.lines ?? [];
      return lines.find((line) => line.id === store.currentId()) ?? nextLine(store.task());
    }),
    finished: computed(() => store.task() !== null && nextLine(store.task()) === null),
  })),
  withMethods((store, api = inject(WavePickingApiService)) => {
    const resetSteps = (): void =>
      patchState(store, { step: 'location', confirmed: [], shortPreview: null });

    const refresh = async (): Promise<void> => {
      const task = store.task();
      if (task === null) {
        return;
      }
      const fresh = (await firstValueFrom(api.getTask(task.id))).data;
      patchState(store, { task: fresh, currentId: nextLine(fresh)?.id ?? null });
      resetSteps();
    };

    return {
      load: async (taskId: string): Promise<void> => {
        patchState(store, { loading: true, feedback: null, reconciliation: null });
        try {
          const started = (await firstValueFrom(api.startTask(taskId))).data;
          patchState(store, {
            task: started,
            currentId: nextLine(started)?.id ?? null,
            loading: false,
          });
          resetSteps();
        } catch (error) {
          patchState(store, { loading: false, feedback: failure(error) });
        }
      },
      /** One scan of the guided sequence: a wrong scan is an answer the screen sounds, a right one moves to the next step. */
      scan: async (barcode: string): Promise<WpScanResult | null> => {
        const line = store.current();
        if (line === null || barcode.trim() === '') {
          return null;
        }
        patchState(store, { busy: true, feedback: null });
        try {
          const result = (await firstValueFrom(api.scanLine(line.id, store.step(), barcode.trim())))
            .data;
          if (result.valid) {
            patchState(store, {
              confirmed: [...store.confirmed(), store.step()],
              step: result.next_step ?? store.step(),
              busy: false,
            });
          } else {
            patchState(store, {
              busy: false,
              feedback: {
                type: 'error',
                key: `WMSPICK.UI.exec.scan.${result.reason ?? 'unknown_step'}`,
              },
            });
          }
          return result;
        } catch (error) {
          patchState(store, { busy: false, feedback: failure(error) });
          return null;
        }
      },
      /** Whether every scan the stop needs was made. */
      scansComplete: (): boolean => {
        const line = store.current();
        return (
          line !== null && requiredSteps(line).every((step) => store.confirmed().includes(step))
        );
      },
      confirm: async (): Promise<boolean> => {
        const line = store.current();
        if (line === null) {
          return false;
        }
        patchState(store, { busy: true, feedback: null, reconciliation: null });
        try {
          await firstValueFrom(api.confirmLine(line.id));
          await refresh();
          patchState(store, { busy: false, feedback: success('WMSPICK.UI.exec.confirmed') });
          return true;
        } catch (error) {
          patchState(store, { busy: false, feedback: failure(error) });
          return false;
        }
      },
      skip: async (): Promise<boolean> => {
        const line = store.current();
        if (line === null) {
          return false;
        }
        patchState(store, { busy: true, feedback: null });
        try {
          await firstValueFrom(api.skipLine(line.id));
          const task = store.task();
          const fresh = task ? (await firstValueFrom(api.getTask(task.id))).data : null;
          const next =
            fresh?.lines?.find(
              (candidate) => candidate.status === 'pending' && candidate.id !== line.id,
            ) ?? null;
          patchState(store, {
            task: fresh,
            currentId: next?.id ?? nextLine(fresh)?.id ?? null,
            busy: false,
            feedback: success('WMSPICK.UI.exec.skipped'),
          });
          resetSteps();
          return true;
        } catch (error) {
          patchState(store, { busy: false, feedback: failure(error) });
          return false;
        }
      },
      previewShort: async (quantity: string): Promise<WpShortPreview | null> => {
        const line = store.current();
        if (line === null) {
          return null;
        }
        try {
          const preview = (await firstValueFrom(api.previewShort(line.id, quantity))).data;
          patchState(store, { shortPreview: preview });
          return preview;
        } catch (error) {
          patchState(store, { shortPreview: null, feedback: failure(error) });
          return null;
        }
      },
      short: async (quantity: string, reason: WpShortReason): Promise<boolean> => {
        const line = store.current();
        if (line === null) {
          return false;
        }
        patchState(store, { busy: true, feedback: null });
        try {
          const result = await firstValueFrom(api.shortLine(line.id, quantity, reason));
          await refresh();
          patchState(store, {
            busy: false,
            reconciliation: result.reconciliation,
            feedback: success('WMSPICK.UI.exec.shortDone'),
          });
          return true;
        } catch (error) {
          patchState(store, { busy: false, feedback: failure(error) });
          return false;
        }
      },
      clearShortPreview: (): void => patchState(store, { shortPreview: null }),
      dismiss: (): void => patchState(store, { feedback: null }),
    };
  }),
);

// --- Packing workbench ---

export interface WpPackingState {
  stationId: string | null;
  session: WpSession | null;
  selectedParcelId: string | null;
  scale: WpScaleReading | null;
  ventilation: WpVentilation | null;
  lastClose: WpCloseResult | null;
  busy: boolean;
  feedback: WpFeedback | null;
}

export const PackingWorkbenchStore = signalStore(
  withState<WpPackingState>({
    stationId: null,
    session: null,
    selectedParcelId: null,
    scale: null,
    ventilation: null,
    lastClose: null,
    busy: false,
    feedback: null,
  }),
  withComputed((store) => ({
    parcels: computed(() => store.session()?.parcels ?? []),
    selectedParcel: computed(
      (): WpParcel | null =>
        (store.session()?.parcels ?? []).find((parcel) => parcel.id === store.selectedParcelId()) ??
        null,
    ),
  })),
  withMethods((store, api = inject(WavePickingApiService)) => {
    const reload = async (selectParcelId?: string | null): Promise<void> => {
      const session = store.session();
      if (session === null) {
        return;
      }
      const fresh = (await firstValueFrom(api.getSession(session.id))).data;
      const keep = selectParcelId === undefined ? store.selectedParcelId() : selectParcelId;
      patchState(store, {
        session: fresh,
        selectedParcelId: fresh.parcels.some((parcel) => parcel.id === keep)
          ? keep
          : (fresh.parcels.find((parcel) => parcel.status === 'open')?.id ?? null),
      });
    };

    const guard = async <T>(
      run: () => Promise<T>,
      doneKey: string | null = null,
    ): Promise<T | null> => {
      patchState(store, { busy: true, feedback: null });
      try {
        const result = await run();
        patchState(store, { busy: false, feedback: doneKey ? success(doneKey) : null });
        return result;
      } catch (error) {
        patchState(store, { busy: false, feedback: failure(error) });
        return null;
      }
    };

    return {
      selectStation: (stationId: string | null): void =>
        patchState(store, {
          stationId,
          session: null,
          selectedParcelId: null,
          scale: null,
          ventilation: null,
          lastClose: null,
          feedback: null,
        }),
      selectParcel: (parcelId: string | null): void =>
        patchState(store, { selectedParcelId: parcelId }),
      /** Loads the session again, after parcels were created outside the store (automatic cartonization). */
      refreshSession: async (): Promise<void> => {
        await guard(() => reload());
      },
      scan: async (barcode: string): Promise<boolean> => {
        const stationId = store.stationId();
        if (stationId === null || barcode.trim() === '') {
          return false;
        }
        const response = await guard(() =>
          firstValueFrom(api.scanPacking(stationId, barcode.trim())),
        );
        if (response === null) {
          return false;
        }
        patchState(store, {
          session: response.data,
          selectedParcelId:
            response.data.parcels.find((parcel) => parcel.status === 'open')?.id ?? null,
          lastClose: null,
          ventilation: null,
        });
        return true;
      },
      addParcel: async (packagingType: string | null): Promise<void> => {
        const session = store.session();
        if (session === null) {
          return;
        }
        const parcel = await guard(() => firstValueFrom(api.addParcel(session.id, packagingType)));
        if (parcel !== null) {
          await reload(parcel.data.id);
        }
      },
      updateParcel: async (parcelId: string, payload: WpParcelPayload): Promise<boolean> => {
        const parcel = await guard(() => firstValueFrom(api.updateParcel(parcelId, payload)));
        if (parcel === null) {
          return false;
        }
        await reload(parcelId);
        return true;
      },
      deleteParcel: async (parcelId: string): Promise<void> => {
        if ((await guard(() => firstValueFrom(api.deleteParcel(parcelId)))) !== null) {
          await reload(null);
        }
      },
      recordWeight: async (
        parcelId: string,
        source: WpWeightSource,
        weightKg?: number,
      ): Promise<boolean> => {
        const parcel = await guard(() =>
          firstValueFrom(api.recordWeight(parcelId, source, weightKg)),
        );
        if (parcel === null) {
          return false;
        }
        await reload(parcelId);
        return true;
      },
      closeParcel: async (parcelId: string, format: WpLabelFormat): Promise<WpParcel | null> => {
        const parcel = await guard(
          () => firstValueFrom(api.closeParcel(parcelId, format)),
          'WMSPICK.UI.pack.parcelClosed',
        );
        if (parcel === null) {
          return null;
        }
        await reload();
        return parcel.data;
      },
      closeOrder: async (format: WpLabelFormat): Promise<WpCloseResult | null> => {
        const session = store.session();
        if (session === null) {
          return null;
        }
        const result = await guard(
          () => firstValueFrom(api.closeOrder(session.id, format)),
          'WMSPICK.UI.pack.orderClosed',
        );
        if (result === null) {
          return null;
        }
        patchState(store, {
          session: result.data.session,
          lastClose: result.data,
          selectedParcelId: null,
          ventilation: null,
        });
        return result.data;
      },
      cancelSession: async (): Promise<void> => {
        const session = store.session();
        if (
          session !== null &&
          (await guard(
            () => firstValueFrom(api.cancelSession(session.id)),
            'WMSPICK.UI.pack.sessionCancelled',
          )) !== null
        ) {
          patchState(store, { session: null, selectedParcelId: null, ventilation: null });
        }
      },
      /** Which order of the wave a scanned product goes into (batch ventilation). */
      ventilate: async (barcode: string): Promise<boolean> => {
        const session = store.session();
        if (session?.picking_wave_id == null || barcode.trim() === '') {
          return false;
        }
        const wave = session.picking_wave_id;
        const result = await guard(() => firstValueFrom(api.ventilate(wave, barcode.trim())));
        patchState(store, { ventilation: result?.data ?? null });
        return result !== null;
      },
      clearVentilation: (): void => patchState(store, { ventilation: null }),
      pollScale: async (): Promise<void> => {
        const stationId = store.stationId();
        if (stationId === null) {
          return;
        }
        try {
          patchState(store, { scale: (await firstValueFrom(api.readScale(stationId))).data });
        } catch {
          patchState(store, { scale: null });
        }
      },
      downloadLabel: (parcelId: string, format: 'zpl' | 'pdf'): Promise<Blob | null> =>
        firstValueFrom(api.downloadLabel(parcelId, format)).catch((error: unknown) => {
          patchState(store, { feedback: failure(error) });
          return null;
        }),
      downloadPackingList: (sessionId: string): Promise<Blob | null> =>
        firstValueFrom(api.downloadPackingList(sessionId)).catch((error: unknown) => {
          patchState(store, { feedback: failure(error) });
          return null;
        }),
      reset: (): void =>
        patchState(store, {
          session: null,
          selectedParcelId: null,
          ventilation: null,
          lastClose: null,
          feedback: null,
        }),
      dismiss: (): void => patchState(store, { feedback: null }),
    };
  }),
);

// --- Settings: rules, carts and stations ---

export interface WpSettingsState {
  rules: WpRule[];
  carts: WpCart[];
  stations: WpStation[];
  loading: boolean;
  saving: boolean;
  feedback: WpFeedback | null;
}

export const PickingSettingsStore = signalStore(
  withState<WpSettingsState>({
    rules: [],
    carts: [],
    stations: [],
    loading: false,
    saving: false,
    feedback: null,
  }),
  withMethods(
    (store, api = inject(WavePickingApiService), lookups = inject(WavePickingLookupStore)) => {
      const write = async (call: () => Promise<void>, doneKey: string): Promise<boolean> => {
        patchState(store, { saving: true, feedback: null });
        try {
          await call();
          patchState(store, { saving: false, feedback: success(doneKey) });
          await lookups.load(true);
          return true;
        } catch (error) {
          patchState(store, { saving: false, feedback: failure(error) });
          return false;
        }
      };

      return {
        load: async (): Promise<void> => {
          patchState(store, { loading: true, feedback: null });
          try {
            const [rules, carts, stations] = await Promise.all([
              firstValueFrom(api.listRules()),
              firstValueFrom(api.listCarts()),
              firstValueFrom(api.listStations()),
            ]);
            patchState(store, {
              rules: rules.data,
              carts: carts.data,
              stations: stations.data,
              loading: false,
            });
          } catch (error) {
            patchState(store, { loading: false, feedback: failure(error) });
          }
        },
        saveRule: (payload: WpRulePayload, id?: string): Promise<boolean> =>
          write(
            async () =>
              patchState(store, {
                rules: upsert(
                  store.rules(),
                  (await firstValueFrom(api.saveRule(payload, id))).data,
                ),
              }),
            'WMSPICK.UI.settings.saved',
          ),
        deleteRule: (id: string): Promise<boolean> =>
          write(async () => {
            await firstValueFrom(api.deleteRule(id));
            patchState(store, { rules: store.rules().filter((rule) => rule.id !== id) });
          }, 'WMSPICK.UI.settings.deleted'),
        saveCart: (payload: WpCartPayload, id?: string): Promise<boolean> =>
          write(
            async () =>
              patchState(store, {
                carts: upsert(
                  store.carts(),
                  (await firstValueFrom(api.saveCart(payload, id))).data,
                ),
              }),
            'WMSPICK.UI.settings.saved',
          ),
        deleteCart: (id: string): Promise<boolean> =>
          write(async () => {
            await firstValueFrom(api.deleteCart(id));
            patchState(store, { carts: store.carts().filter((cart) => cart.id !== id) });
          }, 'WMSPICK.UI.settings.deleted'),
        saveStation: (payload: WpStationPayload, id?: string): Promise<boolean> =>
          write(
            async () =>
              patchState(store, {
                stations: upsert(
                  store.stations(),
                  (await firstValueFrom(api.saveStation(payload, id))).data,
                ),
              }),
            'WMSPICK.UI.settings.saved',
          ),
        deleteStation: (id: string): Promise<boolean> =>
          write(async () => {
            await firstValueFrom(api.deleteStation(id));
            patchState(store, {
              stations: store.stations().filter((station) => station.id !== id),
            });
          }, 'WMSPICK.UI.settings.deleted'),
        dismiss: (): void => patchState(store, { feedback: null }),
      };
    },
  ),
);
