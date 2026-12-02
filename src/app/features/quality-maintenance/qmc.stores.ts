import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  QmcApiService,
  QmcCloseEightDPayload,
  QmcCompleteActionPayload,
  QmcCompleteWorkOrderPayload,
  QmcConsumePartPayload,
  QmcDisciplinePayload,
  QmcEightD,
  QmcEightDAction,
  QmcEightDActionPayload,
  QmcEightDPayload,
  QmcFilters,
  QmcPageMeta,
  QmcResult,
  QmcVerifyEffectivenessPayload,
  QmcWorkOrder,
  QmcWorkOrderBoard,
  QmcWorkOrderPayload,
} from '@core';
import { attempt, attemptPlain, QmcOutcome, qmcErrorText, upsert } from './qmc.util';

export const QMC_PAGE_SIZE = 25;

// --- Work orders ---

export type QmcWorkOrderView = 'table' | 'board';

export interface QmcWorkOrdersState {
  view: QmcWorkOrderView;
  filters: QmcFilters;
  items: QmcWorkOrder[];
  board: QmcWorkOrderBoard;
  meta: QmcPageMeta | null;
  loading: boolean;
  /** Refusal of the last read (text of the API), null when it worked. */
  error: string | null;
  /** The work order open in the execution drawer. */
  selected: QmcWorkOrder | null;
  saving: boolean;
}

/** The work orders as a table or as a Kanban board, with their filters, and the execution of the one that is open. */
export const QmcWorkOrdersStore = signalStore(
  withState<QmcWorkOrdersState>({
    view: 'table',
    filters: { per_page: QMC_PAGE_SIZE, page: 1 },
    items: [],
    board: {},
    meta: null,
    loading: false,
    error: null,
    selected: null,
    saving: false,
  }),
  withMethods((store, api = inject(QmcApiService)) => {
    const load = async (): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        if (store.view() === 'board') {
          const filters: QmcFilters = { ...store.filters(), per_page: null, page: null };
          patchState(store, {
            board: await firstValueFrom(api.getWorkOrderBoard(filters)),
            loading: false,
          });
        } else {
          const page = await firstValueFrom(api.listWorkOrders(store.filters()));
          patchState(store, { items: page.items, meta: page.meta, loading: false });
        }
      } catch (error) {
        patchState(store, { loading: false, error: qmcErrorText(error) ?? '' });
      }
    };

    /** A write: the answer replaces the open work order and the lists are read again. */
    const act = async (
      work: () => Promise<QmcResult<QmcWorkOrder>>,
    ): Promise<QmcOutcome<QmcWorkOrder>> => {
      patchState(store, { saving: true });
      const outcome = await attempt(work);
      patchState(store, { saving: false });
      if (outcome.ok && outcome.data) {
        const updated = outcome.data;
        patchState(store, (state) => ({
          selected:
            state.selected === null || state.selected.id === updated.id ? updated : state.selected,
          items: upsert(state.items, updated),
        }));
        await load();
      }
      return outcome;
    };

    return {
      load,
      /** Switches between the table and the board; the page goes back to the first one. */
      setView: async (view: QmcWorkOrderView): Promise<void> => {
        patchState(store, (state) => ({ view, filters: { ...state.filters, page: 1 } }));
        await load();
      },
      /** Applies filters (the page goes back to 1 unless the change is the page itself) and reads the list again. */
      applyFilters: async (patch: QmcFilters): Promise<void> => {
        patchState(store, (state) => ({
          filters: { ...state.filters, ...(patch.page === undefined ? { page: 1 } : {}), ...patch },
        }));
        await load();
      },
      open: async (id: string): Promise<QmcOutcome<QmcWorkOrder>> => {
        const outcome = await attemptPlain(() => firstValueFrom(api.getWorkOrder(id)));
        if (outcome.ok && outcome.data) {
          patchState(store, { selected: outcome.data });
        }
        return outcome;
      },
      select: (workOrder: QmcWorkOrder | null): void => {
        patchState(store, { selected: workOrder });
      },
      create: (payload: QmcWorkOrderPayload) =>
        act(() => firstValueFrom(api.createWorkOrder(payload))),
      saveDetails: (id: string, payload: QmcWorkOrderPayload) =>
        act(() => firstValueFrom(api.updateWorkOrderDetails(id, payload))),
      start: (id: string, stopsAsset?: boolean) =>
        act(() => firstValueFrom(api.startWorkOrder(id, stopsAsset))),
      toggleTask: (id: string, taskId: string) =>
        act(() => firstValueFrom(api.toggleWorkOrderTask(id, taskId))),
      consumePart: (id: string, payload: QmcConsumePartPayload) =>
        act(() => firstValueFrom(api.consumeWorkOrderPart(id, payload))),
      logDowntime: (id: string, minutes: number) =>
        act(() => firstValueFrom(api.logWorkOrderDowntime(id, minutes))),
      waitForParts: (id: string) => act(() => firstValueFrom(api.waitForParts(id))),
      complete: (id: string, payload: QmcCompleteWorkOrderPayload) =>
        act(() => firstValueFrom(api.completeWorkOrder(id, payload))),
      verify: (id: string) => act(() => firstValueFrom(api.verifyWorkOrder(id))),
      cancel: (id: string, reason?: string | null) =>
        act(() => firstValueFrom(api.cancelWorkOrder(id, reason))),
    };
  }),
);

// --- 8D / CAPA ---

export interface QmcEightDState {
  items: QmcEightD[];
  meta: QmcPageMeta | null;
  filters: QmcFilters;
  loading: boolean;
  error: string | null;
  /** The report open in the workspace. */
  report: QmcEightD | null;
  reportLoading: boolean;
  saving: boolean;
}

/** The 8D reports and the workspace of the one that is open: every write answers its outcome, the refusal of the API included. */
export const QmcEightDStore = signalStore(
  withState<QmcEightDState>({
    items: [],
    meta: null,
    filters: { per_page: QMC_PAGE_SIZE, page: 1 },
    loading: false,
    error: null,
    report: null,
    reportLoading: false,
    saving: false,
  }),
  withMethods((store, api = inject(QmcApiService)) => {
    const loadList = async (): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        const page = await firstValueFrom(api.listEightD(store.filters()));
        patchState(store, { items: page.items, meta: page.meta, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: qmcErrorText(error) ?? '' });
      }
    };

    /** Keeps the actions and the NCRs already loaded when the answer carries none. */
    const merge = (next: QmcEightD): void => {
      patchState(store, (state) => ({
        report: {
          ...next,
          actions:
            next.actions ?? (state.report?.id === next.id ? state.report.actions : undefined),
          ncrs: next.ncrs ?? (state.report?.id === next.id ? state.report.ncrs : undefined),
        },
        items: upsert(state.items, next),
      }));
    };

    const reload = async (id: string): Promise<void> => {
      const outcome = await attemptPlain(() => firstValueFrom(api.getEightD(id)));
      if (outcome.ok && outcome.data) {
        patchState(store, (state) => ({
          report: outcome.data,
          items: upsert(state.items, outcome.data as QmcEightD),
        }));
      }
    };

    /** A write that answers the report. */
    const actReport = async (
      work: () => Promise<QmcResult<QmcEightD>>,
    ): Promise<QmcOutcome<QmcEightD>> => {
      patchState(store, { saving: true });
      const outcome = await attempt(work);
      patchState(store, { saving: false });
      if (outcome.ok && outcome.data) {
        merge(outcome.data);
      }
      return outcome;
    };

    /** A write on an action: the report is read again to show the actions and the discipline state. */
    const actAction = async (
      id: string,
      work: () => Promise<QmcResult<QmcEightDAction>>,
    ): Promise<QmcOutcome<QmcEightDAction>> => {
      patchState(store, { saving: true });
      const outcome = await attempt(work);
      if (outcome.ok) {
        await reload(id);
      }
      patchState(store, { saving: false });
      return outcome;
    };

    return {
      loadList,
      applyFilters: async (patch: QmcFilters): Promise<void> => {
        patchState(store, (state) => ({
          filters: { ...state.filters, ...(patch.page === undefined ? { page: 1 } : {}), ...patch },
        }));
        await loadList();
      },
      open: async (id: string): Promise<QmcOutcome<QmcEightD>> => {
        patchState(store, { reportLoading: true });
        const outcome = await attemptPlain(() => firstValueFrom(api.getEightD(id)));
        patchState(store, { reportLoading: false, report: outcome.ok ? outcome.data : null });
        return outcome;
      },
      close: (): void => {
        patchState(store, { report: null });
      },
      create: async (payload: QmcEightDPayload) => {
        const outcome = await actReport(() => firstValueFrom(api.createEightD(payload)));
        if (outcome.ok) {
          await loadList();
        }
        return outcome;
      },
      update: (id: string, payload: QmcEightDPayload) =>
        actReport(() => firstValueFrom(api.updateEightD(id, payload))),
      saveDiscipline: (id: string, discipline: number, payload: QmcDisciplinePayload) =>
        actReport(() => firstValueFrom(api.saveEightDDiscipline(id, discipline, payload))),
      advance: async (id: string) => {
        const outcome = await actReport(() => firstValueFrom(api.advanceEightD(id)));
        if (outcome.ok) {
          await reload(id);
        }
        return outcome;
      },
      addAction: (id: string, payload: QmcEightDActionPayload) =>
        actAction(id, () => firstValueFrom(api.addEightDAction(id, payload))),
      updateAction: (id: string, actionId: string, payload: QmcEightDActionPayload) =>
        actAction(id, () => firstValueFrom(api.updateEightDAction(id, actionId, payload))),
      completeAction: (id: string, actionId: string, payload: QmcCompleteActionPayload) =>
        actAction(id, () => firstValueFrom(api.completeEightDAction(id, actionId, payload))),
      verifyEffectiveness: (id: string, payload: QmcVerifyEffectivenessPayload) =>
        actReport(() => firstValueFrom(api.verifyEightDEffectiveness(id, payload))),
      closeReport: (id: string, payload: QmcCloseEightDPayload) =>
        actReport(() => firstValueFrom(api.closeEightD(id, payload))),
      cancel: (id: string, reason?: string | null) =>
        actReport(() => firstValueFrom(api.cancelEightD(id, reason))),
    };
  }),
);
