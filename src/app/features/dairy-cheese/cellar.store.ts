import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  DairyBatchCarePayload,
  DairyCareLog,
  DairyCareStatus,
  DairyCareType,
  DairyCheeseApiService,
  DairyCheeseType,
  DairyCurvePayload,
  DairyGradePayload,
  DairyPageMeta,
  DairyRackCell,
  DairyRack,
  DairyRackPayload,
  DairySchedulePayload,
  DairySellPayload,
  DairySellResult,
  DairyWeightLossCurve,
  DairyWheel,
  DairyWheelFilters,
  DairyWheelGrade,
  DairyWheelStatus,
  DairyWheelTotals,
} from '@core';
import { attempt } from './dairy-cheese.http';
import { DairyOutcome, failureOf } from './dairy-cheese.util';

export interface CellarState {
  racks: DairyRack[];
  cells: DairyRackCell[];
  wheels: DairyWheel[];
  wheelMeta: DairyPageMeta | null;
  totals: DairyWheelTotals | null;
  wheelPage: number;
  status: DairyWheelStatus | null;
  grade: DairyWheelGrade | null;
  cheeseType: DairyCheeseType | null;
  ageMin: number | null;
  ageMax: number | null;
  search: string;
  careLogs: DairyCareLog[];
  careStatus: DairyCareStatus | null;
  careType: DairyCareType | null;
  onlyOverdue: boolean;
  curves: DairyWeightLossCurve[];
  lastSale: DairySellResult | null;
  loading: boolean;
  saving: boolean;
  error: string | null;
}

const initialState: CellarState = {
  racks: [],
  cells: [],
  wheels: [],
  wheelMeta: null,
  totals: null,
  wheelPage: 1,
  status: null,
  grade: null,
  cheeseType: null,
  ageMin: null,
  ageMax: null,
  search: '',
  careLogs: [],
  careStatus: null,
  careType: null,
  onlyOverdue: false,
  curves: [],
  lastSale: null,
  loading: false,
  saving: false,
  error: null,
};

/** Aging cellar: the rack map, the dual-unit wheel inventory, the care scheduler and the weight loss curves. */
export const CellarStore = signalStore(
  withState(initialState),
  withComputed(({ racks, cells, careLogs }) => ({
    /** Cells by rack, to draw the grid without searching for every slot. */
    cellsByRack: computed(() => new Map(cells().map((cell) => [cell.rack_id, cell.wheels]))),
    rooms: computed(() => [...new Set(racks().map((rack) => rack.room))]),
    overdueCount: computed(() => careLogs().filter((log) => log.is_overdue).length),
    occupancy: computed(() => {
      const capacity = racks().reduce((sum, rack) => sum + rack.capacity_wheels, 0);
      const occupied = racks().reduce((sum, rack) => sum + rack.occupied_wheels, 0);
      return { capacity, occupied };
    }),
  })),
  withMethods((store, api = inject(DairyCheeseApiService)) => {
    let wheelsTicket = 0;

    const write = async <T>(
      call: () => ReturnType<typeof attempt<T>>,
      after?: (data: T) => Promise<void> | void,
    ): Promise<DairyOutcome> => {
      patchState(store, { saving: true, error: null });
      const result = await call();
      if (result.data !== null && after) {
        await after(result.data);
      }
      patchState(store, { saving: false, error: result.outcome.errorKey });
      return result.outcome;
    };

    const loadRacks = async (): Promise<void> => {
      const result = await attempt(api.getRackMap());
      patchState(store, {
        racks: result.data?.racks ?? store.racks(),
        cells: result.data?.cells ?? store.cells(),
        error: result.outcome.errorKey,
      });
    };

    const loadWheels = async (page = store.wheelPage()): Promise<void> => {
      const ticket = ++wheelsTicket;
      const filters: DairyWheelFilters = {
        status: store.status(),
        grade: store.grade(),
        cheese_type: store.cheeseType(),
        age_min: store.ageMin(),
        age_max: store.ageMax(),
        search: store.search().trim() === '' ? null : store.search().trim(),
        page,
        per_page: 50,
      };
      patchState(store, { loading: true, error: null, wheelPage: page });
      try {
        const response = await firstValueFrom(api.listWheels(filters));
        if (ticket === wheelsTicket) {
          patchState(store, {
            wheels: response.data,
            wheelMeta: response.meta,
            totals: response.meta.totals ?? null,
            loading: false,
          });
        }
      } catch (error) {
        if (ticket === wheelsTicket) {
          patchState(store, { loading: false, error: (await failureOf(error)).errorKey });
        }
      }
    };

    const loadCare = async (): Promise<void> => {
      const result = await attempt(
        api.listCareLogs({
          status: store.careStatus(),
          care_type: store.careType(),
          overdue: store.onlyOverdue(),
        }),
      );
      patchState(store, {
        careLogs: result.data ?? store.careLogs(),
        error: result.outcome.errorKey,
      });
    };

    const loadCurves = async (): Promise<void> => {
      const result = await attempt(api.listCurves());
      patchState(store, { curves: result.data ?? store.curves(), error: result.outcome.errorKey });
    };

    const refreshCellar = async (): Promise<void> => {
      await Promise.all([loadRacks(), loadWheels(), loadCare()]);
    };

    return {
      loadRacks,
      loadWheels,
      loadCare,
      loadCurves,
      clearError(): void {
        patchState(store, { error: null });
      },

      async setWheelFilters(
        change: Partial<
          Pick<CellarState, 'status' | 'grade' | 'cheeseType' | 'ageMin' | 'ageMax' | 'search'>
        >,
      ): Promise<void> {
        patchState(store, change);
        await loadWheels(1);
      },

      async setCareFilters(
        change: Partial<Pick<CellarState, 'careStatus' | 'careType' | 'onlyOverdue'>>,
      ): Promise<void> {
        patchState(store, change);
        await loadCare();
      },

      saveRack(id: string | null, payload: DairyRackPayload): Promise<DairyOutcome> {
        return write(
          () => attempt(id ? api.updateRack(id, payload) : api.createRack(payload)),
          loadRacks,
        );
      },

      moveWheel(id: string, rackId: string, position: string | null): Promise<DairyOutcome> {
        return write(() => attempt(api.moveWheel(id, rackId, position)), refreshCellar);
      },

      weighWheel(id: string, weightKg: number): Promise<DairyOutcome> {
        return write(() => attempt(api.weighWheel(id, weightKg)), refreshCellar);
      },

      gradeWheel(id: string, payload: DairyGradePayload): Promise<DairyOutcome> {
        return write(() => attempt(api.gradeWheel(id, payload)), refreshCellar);
      },

      sellWheels(payload: DairySellPayload): Promise<DairyOutcome> {
        return write(
          () => attempt(api.sellWheels(payload)),
          async (result) => {
            patchState(store, { lastSale: result });
            await refreshCellar();
          },
        );
      },

      clearSale(): void {
        patchState(store, { lastSale: null });
      },

      scheduleCare(payload: DairySchedulePayload): Promise<DairyOutcome> {
        return write(() => attempt(api.scheduleCare(payload)), loadCare);
      },

      executeCare(id: string, notes: string | null): Promise<DairyOutcome> {
        return write(() => attempt(api.executeCare(id, notes)), refreshCellar);
      },

      executeBatchCare(payload: DairyBatchCarePayload): Promise<DairyOutcome> {
        return write(() => attempt(api.executeCareBatch(payload)), refreshCellar);
      },

      saveCurve(id: string | null, payload: DairyCurvePayload): Promise<DairyOutcome> {
        return write(
          () => attempt(id ? api.updateCurve(id, payload) : api.createCurve(payload)),
          async () => {
            await Promise.all([loadCurves(), loadWheels()]);
          },
        );
      },
    };
  }),
);
