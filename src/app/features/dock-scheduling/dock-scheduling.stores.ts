import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  DockAppointment,
  DockAppointmentPayload,
  DockAvailability,
  DockAvailabilityDock,
  DockAvailabilityQuery,
  DockBookingLink,
  DockCallToDockPayload,
  DockCertificate,
  DockDwellFilters,
  DockDwellKpis,
  DockDwellRecord,
  DockLookups,
  DockPageMeta,
  DockReschedulePayload,
  DockSlotEstimate,
  DockSlotEstimateQuery,
  DockYardBoard,
  DockYardCard,
  DockYardDisplay,
  DockSchedulingApiService,
  LoadingDock,
  LoadingDockPayload,
} from '@core';
import {
  activeFilters,
  addDays,
  BlockGeometry,
  blockGeometry,
  daysFrom,
  DockProblem,
  isoDate,
  problemOf,
  timelineRange,
  TimelineRange,
  weekStartOf,
} from './dock-scheduling.util';

/** Outcome of a write: the screens show the localised refusal of the API instead of throwing into the template. */
export interface DockOutcome<T = null> {
  ok: boolean;
  problem: DockProblem | null;
  value: T | null;
}

async function attempt<T>(work: () => Promise<T>): Promise<DockOutcome<T>> {
  try {
    return { ok: true, problem: null, value: await work() };
  } catch (error) {
    return { ok: false, problem: problemOf(error), value: null };
  }
}

function upsert<T extends { id: string }>(items: readonly T[], item: T): T[] {
  return items.some((current) => current.id === item.id)
    ? items.map((current) => (current.id === item.id ? item : current))
    : [item, ...items];
}

// --- Lookups ---

export interface DockLookupsState {
  lookups: DockLookups | null;
  loading: boolean;
  error: DockProblem | null;
}

/** Enumerations, warehouses, the grace period and the severity thresholds of the module. */
export const DockLookupsStore = signalStore(
  withState<DockLookupsState>({ lookups: null, loading: false, error: null }),
  withComputed((store) => ({
    warehouses: computed(() => store.lookups()?.warehouses ?? []),
    gracePeriod: computed(() => store.lookups()?.grace_period_minutes ?? 90),
    thresholds: computed(() => store.lookups()?.thresholds ?? { warning: 60, critical: 85 }),
  })),
  withMethods((store, api = inject(DockSchedulingApiService)) => ({
    load: async (): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        patchState(store, {
          lookups: (await firstValueFrom(api.getLookups())).data,
          loading: false,
        });
      } catch (error) {
        patchState(store, { loading: false, error: problemOf(error) });
      }
    },
  })),
);

// --- Scheduler ---

export type SchedulerView = 'day' | 'week';

/** A booking of the grid: the appointment and where it sits in the row of its dock. */
export interface SchedulerBlock {
  appointment: DockAppointment;
  geometry: BlockGeometry;
}

export interface SchedulerRow {
  dock: LoadingDock;
  availability: DockAvailabilityDock | null;
  blocks: SchedulerBlock[];
}

export interface SchedulerWeekCell {
  date: string;
  appointments: DockAppointment[];
}

export interface SchedulerWeekRow {
  dock: LoadingDock;
  cells: SchedulerWeekCell[];
}

export interface DockSchedulerState {
  date: string;
  view: SchedulerView;
  warehouseId: string | null;
  docks: LoadingDock[];
  appointments: DockAppointment[];
  availability: DockAvailability | null;
  loading: boolean;
  error: DockProblem | null;
}

/** Multi-dock daily and weekly timeline: docks, bookings of the period and the opening windows of the day. */
export const DockSchedulerStore = signalStore(
  withState<DockSchedulerState>({
    date: isoDate(new Date()),
    view: 'day',
    warehouseId: null,
    docks: [],
    appointments: [],
    availability: null,
    loading: false,
    error: null,
  }),
  withComputed((store) => {
    const visibleDocks = computed(() =>
      store
        .docks()
        .filter(
          (dock) =>
            dock.is_active && (!store.warehouseId() || dock.warehouse_id === store.warehouseId()),
        ),
    );
    const range = computed<TimelineRange>(() =>
      timelineRange((store.availability()?.docks ?? []).flatMap((entry) => entry.open_windows)),
    );
    const weekStart = computed(() => weekStartOf(store.date()));
    const weekDays = computed(() => daysFrom(weekStart(), 7));
    const active = computed(() =>
      store.appointments().filter((appointment) => appointment.status !== 'cancelled'),
    );
    return {
      visibleDocks,
      range,
      weekStart,
      weekDays,
      activeAppointments: active,
      rows: computed<SchedulerRow[]>(() =>
        visibleDocks().map((dock) => ({
          dock,
          availability:
            (store.availability()?.docks ?? []).find((entry) => entry.dock.id === dock.id) ?? null,
          blocks: active()
            .filter(
              (appointment) =>
                appointment.loading_dock_id === dock.id &&
                appointment.scheduled_start_at !== null &&
                appointment.scheduled_end_at !== null,
            )
            .map((appointment) => ({
              appointment,
              geometry: blockGeometry(
                appointment.scheduled_start_at as string,
                appointment.scheduled_end_at as string,
                range(),
              ),
            })),
        })),
      ),
      weekRows: computed<SchedulerWeekRow[]>(() =>
        visibleDocks().map((dock) => ({
          dock,
          cells: weekDays().map((date) => ({
            date,
            appointments: active().filter(
              (appointment) =>
                appointment.loading_dock_id === dock.id && appointment.appointment_date === date,
            ),
          })),
        })),
      ),
      /** Appointments of the period that wait for the carrier to pick a slot (no dock or no time yet). */
      unscheduled: computed(() =>
        active().filter(
          (appointment) =>
            appointment.scheduled_start_at === null || appointment.loading_dock_id === null,
        ),
      ),
    };
  }),
  withMethods((store, api = inject(DockSchedulingApiService)) => {
    const periodOf = (date: string, view: SchedulerView): { from: string; to: string } =>
      view === 'week'
        ? { from: weekStartOf(date), to: addDays(weekStartOf(date), 6) }
        : { from: date, to: date };

    const reload = async (): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        const period = periodOf(store.date(), store.view());
        const warehouseId = store.warehouseId() ?? undefined;
        const [docks, appointments, availability] = await Promise.all([
          firstValueFrom(api.listDocks({ warehouse_id: warehouseId, is_active: true })),
          firstValueFrom(
            api.listAppointments({ date_from: period.from, date_to: period.to, per_page: 500 }),
          ),
          firstValueFrom(api.getAvailability({ date: store.date(), warehouse_id: warehouseId })),
        ]);
        patchState(store, {
          docks: docks.data,
          appointments: appointments.data,
          availability: availability.data,
          loading: false,
        });
      } catch (error) {
        patchState(store, { loading: false, error: problemOf(error) });
      }
    };

    return {
      load: reload,
      setDate: (date: string): Promise<void> => {
        patchState(store, { date });
        return reload();
      },
      shift: (direction: -1 | 1): Promise<void> => {
        patchState(store, {
          date: addDays(store.date(), direction * (store.view() === 'week' ? 7 : 1)),
        });
        return reload();
      },
      setView: (view: SchedulerView): Promise<void> => {
        patchState(store, { view });
        return reload();
      },
      setWarehouse: (warehouseId: string | null): Promise<void> => {
        patchState(store, { warehouseId });
        return reload();
      },
      estimate: (query: DockSlotEstimateQuery): Promise<DockOutcome<DockSlotEstimate>> =>
        attempt(
          async () =>
            (
              await firstValueFrom(
                api.getSlotEstimate(activeFilters(query) as DockSlotEstimateQuery),
              )
            ).data,
        ),
      availabilityFor: (query: DockAvailabilityQuery): Promise<DockOutcome<DockAvailability>> =>
        attempt(async () => (await firstValueFrom(api.getAvailability(query))).data),
      create: (payload: DockAppointmentPayload): Promise<DockOutcome<DockAppointment>> =>
        attempt(async () => {
          const created = (await firstValueFrom(api.createAppointment(payload))).data;
          patchState(store, { appointments: upsert(store.appointments(), created) });
          return created;
        }),
      reschedule: (
        id: string,
        payload: DockReschedulePayload,
      ): Promise<DockOutcome<DockAppointment>> =>
        attempt(async () => {
          const moved = (await firstValueFrom(api.rescheduleAppointment(id, payload))).data;
          patchState(store, { appointments: upsert(store.appointments(), moved) });
          return moved;
        }),
      cancel: (id: string, reason?: string): Promise<DockOutcome<DockAppointment>> =>
        attempt(async () => {
          const cancelled = (await firstValueFrom(api.cancelAppointment(id, reason))).data;
          patchState(store, { appointments: upsert(store.appointments(), cancelled) });
          return cancelled;
        }),
      bookingLink: (id: string): Promise<DockOutcome<DockBookingLink>> =>
        attempt(async () => (await firstValueFrom(api.createBookingLink(id))).data),
    };
  }),
);

// --- Dock configurator ---

export interface DockConfigState {
  docks: LoadingDock[];
  loading: boolean;
  error: DockProblem | null;
}

export const DockConfigStore = signalStore(
  withState<DockConfigState>({ docks: [], loading: false, error: null }),
  withComputed((store) => ({
    activeCount: computed(() => store.docks().filter((dock) => dock.is_active).length),
  })),
  withMethods((store, api = inject(DockSchedulingApiService)) => ({
    load: async (): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        patchState(store, { docks: (await firstValueFrom(api.listDocks())).data, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: problemOf(error) });
      }
    },
    save: (payload: LoadingDockPayload, id: string | null): Promise<DockOutcome<LoadingDock>> =>
      attempt(async () => {
        const saved = (await firstValueFrom(api.saveDock(payload, id))).data;
        patchState(store, { docks: upsert(store.docks(), saved) });
        return saved;
      }),
    remove: (id: string): Promise<DockOutcome> =>
      attempt(async () => {
        await firstValueFrom(api.deleteDock(id));
        patchState(store, { docks: store.docks().filter((dock) => dock.id !== id) });
        return null;
      }),
    estimate: (query: DockSlotEstimateQuery): Promise<DockOutcome<DockSlotEstimate>> =>
      attempt(async () => (await firstValueFrom(api.getSlotEstimate(query))).data),
  })),
);

// --- Yard and gatehouse ---

export interface YardBoardState {
  board: DockYardBoard | null;
  loading: boolean;
  error: DockProblem | null;
  busyId: string | null;
}

const EMPTY_CARDS: readonly DockYardCard[] = [];

/** Live yard board: waiting, at dock, expected and late trucks with the grace period of D.Lgs. 286/2005. */
export const YardBoardStore = signalStore(
  withState<YardBoardState>({ board: null, loading: false, error: null, busyId: null }),
  withComputed((store) => ({
    waiting: computed(() => store.board()?.waiting ?? EMPTY_CARDS),
    atDock: computed(() => store.board()?.at_dock ?? EMPTY_CARDS),
    expected: computed(() => store.board()?.expected ?? EMPTY_CARDS),
    late: computed(() => store.board()?.late ?? EMPTY_CARDS),
    thresholds: computed(() => store.board()?.thresholds ?? { warning: 60, critical: 85 }),
    gracePeriod: computed(() => store.board()?.grace_period_minutes ?? 90),
    criticalCount: computed(
      () =>
        [...(store.board()?.waiting ?? []), ...(store.board()?.at_dock ?? [])].filter(
          (card) => card.severity === 'critical',
        ).length,
    ),
  })),
  withMethods((store, api = inject(DockSchedulingApiService)) => {
    const load = async (silent = false): Promise<void> => {
      patchState(store, silent ? { error: null } : { loading: true, error: null });
      try {
        patchState(store, {
          board: (await firstValueFrom(api.getYardBoard())).data,
          loading: false,
        });
      } catch (error) {
        patchState(store, { loading: false, error: problemOf(error) });
      }
    };

    const act = (
      id: string,
      work: () => Promise<DockYardCard>,
    ): Promise<DockOutcome<DockYardCard>> =>
      attempt(async () => {
        patchState(store, { busyId: id });
        try {
          const card = await work();
          await load(true);
          return card;
        } finally {
          patchState(store, { busyId: null });
        }
      });

    return {
      load,
      callToDock: (
        id: string,
        payload: DockCallToDockPayload,
      ): Promise<DockOutcome<DockYardCard>> =>
        act(id, async () => (await firstValueFrom(api.callToDock(id, payload))).data),
      startOperations: (id: string): Promise<DockOutcome<DockYardCard>> =>
        act(id, async () => (await firstValueFrom(api.startOperations(id))).data),
      completeOperations: (id: string): Promise<DockOutcome<DockYardCard>> =>
        act(id, async () => (await firstValueFrom(api.completeOperations(id))).data),
      gateExit: (id: string): Promise<DockOutcome<DockYardCard>> =>
        act(id, async () => (await firstValueFrom(api.gateExit(id))).data),
      forceMajeure: (id: string, reason: string): Promise<DockOutcome<DockYardCard>> =>
        act(id, async () => (await firstValueFrom(api.markForceMajeure(id, reason))).data),
      docks: (): Promise<DockOutcome<LoadingDock[]>> =>
        attempt(async () => (await firstValueFrom(api.listDocks({ is_active: true }))).data),
    };
  }),
);

// --- Yard LED / TV display ---

export interface YardDisplayState {
  display: DockYardDisplay | null;
  failed: boolean;
}

/** Plate to dock number calls of the gatehouse display, most recent call first. */
export const YardDisplayStore = signalStore(
  withState<YardDisplayState>({ display: null, failed: false }),
  withComputed((store) => ({
    calls: computed(() =>
      [...(store.display()?.calls ?? [])].sort((a, b) =>
        (b.called_at ?? '').localeCompare(a.called_at ?? ''),
      ),
    ),
  })),
  withMethods((store, api = inject(DockSchedulingApiService)) => ({
    load: async (): Promise<void> => {
      try {
        patchState(store, {
          display: (await firstValueFrom(api.getYardDisplay())).data,
          failed: false,
        });
      } catch {
        patchState(store, { failed: true });
      }
    },
  })),
);

// --- Dwell compliance ---

export interface DockDwellState {
  items: DockDwellRecord[];
  meta: DockPageMeta | null;
  filters: DockDwellFilters;
  kpis: DockDwellKpis | null;
  certificate: DockCertificate | null;
  loading: boolean;
  error: DockProblem | null;
}

/** Dwell time audit: filterable records, KPIs and the certificate of a visit. */
export const DockDwellStore = signalStore(
  withState<DockDwellState>({
    items: [],
    meta: null,
    filters: {},
    kpis: null,
    certificate: null,
    loading: false,
    error: null,
  }),
  withComputed((store) => ({
    brokenChains: computed(() => store.items().filter((record) => !record.chain_valid).length),
  })),
  withMethods((store, api = inject(DockSchedulingApiService)) => ({
    load: async (filters: DockDwellFilters = store.filters()): Promise<void> => {
      patchState(store, { filters, loading: true, error: null });
      try {
        const query = activeFilters({ per_page: 25, ...filters });
        const [page, kpis] = await Promise.all([
          firstValueFrom(api.listDwellRecords(query)),
          firstValueFrom(
            api.getDwellKpis({ date_from: filters.date_from, date_to: filters.date_to }),
          ),
        ]);
        patchState(store, {
          items: page.data,
          meta: page.meta ?? null,
          kpis: kpis.data,
          loading: false,
        });
      } catch (error) {
        patchState(store, { loading: false, error: problemOf(error) });
      }
    },
    openCertificate: (appointmentId: string): Promise<DockOutcome<DockCertificate>> =>
      attempt(async () => {
        const certificate = (await firstValueFrom(api.getCertificate(appointmentId))).data;
        patchState(store, { certificate });
        return certificate;
      }),
    closeCertificate: (): void => {
      patchState(store, { certificate: null });
    },
  })),
);
