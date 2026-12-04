import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  Consortium,
  ConsortiumDecision,
  ConsortiumMember,
  ConsortiumOwnStatement,
  ConsortiumPayload,
  ConsortiumPriceBreak,
  ConsortiumRun,
  ConsortiumStatement,
  InventoryConsortiumApiService,
  InventoryOptimizationApiService,
  IoParameter,
  PurchaseDraftExecution,
} from '@core';
import { failure, IoFeedback, success } from './io.util';

export interface ConsortiumState {
  consortia: Consortium[];
  selected: Consortium | null;
  runs: ConsortiumRun[];
  run: ConsortiumRun | null;
  statements: ConsortiumStatement[];
  invitations: ConsortiumMember[];
  ownStatements: ConsortiumOwnStatement[];
  buyCandidates: IoParameter[];
  selectedCalculationIds: string[];
  drafts: PurchaseDraftExecution[];
  loading: boolean;
  busy: boolean;
  feedback: IoFeedback | null;
}

const INITIAL: ConsortiumState = {
  consortia: [],
  selected: null,
  runs: [],
  run: null,
  statements: [],
  invitations: [],
  ownStatements: [],
  buyCandidates: [],
  selectedCalculationIds: [],
  drafts: [],
  loading: false,
  busy: false,
  feedback: null,
};

/** The share of fixed shares that is still to be assigned: 100 minus the shares of the accepted members. */
export function unassignedShare(members: readonly ConsortiumMember[]): number {
  const assigned = members
    .filter((member) => member.status === 'ACCEPTED')
    .reduce((total, member) => total + Number(member.share_pct ?? 0), 0);
  return Math.round((100 - assigned) * 10000) / 10000;
}

/** State of the purchasing consortium (demand aggregation, price break, cost allocation) and of the "buy" execution of the suggested quantities. */
export const ConsortiumStore = signalStore(
  { providedIn: 'root' },
  withState(INITIAL),
  withComputed((store) => ({
    members: computed(() => store.selected()?.members ?? []),
    unassigned: computed(() => unassignedShare(store.selected()?.members ?? [])),
    canOrder: computed(() => store.run()?.status === 'APPROVED'),
    canApprove: computed(() => store.run()?.status === 'DRAFT'),
    buyQuantity: computed(() =>
      store
        .buyCandidates()
        .filter((row) => store.selectedCalculationIds().includes(row.id))
        .reduce((total, row) => total + Number(row.suggested_po_qty ?? 0), 0),
    ),
  })),
  withMethods((store) => {
    const api = inject(InventoryConsortiumApiService);
    const optimization = inject(InventoryOptimizationApiService);

    const run = async (
      action: () => Promise<void>,
      okKey: string,
      errorKey?: string,
    ): Promise<boolean> => {
      patchState(store, { busy: true, feedback: null });
      try {
        await action();
        patchState(store, { busy: false, feedback: success(okKey) });
        return true;
      } catch (error) {
        patchState(store, { busy: false, feedback: failure(error, errorKey) });
        return false;
      }
    };

    const reloadSelected = async (id: string): Promise<void> => {
      const response = await firstValueFrom(api.getConsortium(id));
      patchState(store, { selected: response.data });
    };

    return {
      dismissFeedback: (): void => patchState(store, { feedback: null }),

      async loadConsortia(): Promise<void> {
        patchState(store, { loading: true });
        try {
          const [page, invitations, own] = await Promise.all([
            firstValueFrom(api.listConsortia()),
            firstValueFrom(api.listInvitations()),
            firstValueFrom(api.ownStatements()),
          ]);
          patchState(store, {
            loading: false,
            consortia: page.data,
            invitations: invitations.data,
            ownStatements: own.data,
          });
        } catch (error) {
          patchState(store, { loading: false, feedback: failure(error, 'MEIO.UI.error.load') });
        }
      },

      async select(id: string | null): Promise<void> {
        if (id === null) {
          patchState(store, { selected: null, runs: [], run: null, statements: [] });
          return;
        }
        patchState(store, { loading: true, run: null, statements: [] });
        try {
          const [detail, runs] = await Promise.all([
            firstValueFrom(api.getConsortium(id)),
            firstValueFrom(api.listRuns(id)),
          ]);
          patchState(store, { loading: false, selected: detail.data, runs: runs.data });
        } catch (error) {
          patchState(store, { loading: false, feedback: failure(error, 'MEIO.UI.error.load') });
        }
      },

      createConsortium: (payload: ConsortiumPayload): Promise<boolean> =>
        run(async () => {
          const response = await firstValueFrom(api.createConsortium(payload));
          const page = await firstValueFrom(api.listConsortia());
          patchState(store, { consortia: page.data, selected: response.data, runs: [] });
        }, 'MEIO.UI.cons.toast.saved'),

      updateConsortium: (payload: ConsortiumPayload): Promise<boolean> =>
        run(async () => {
          const id = store.selected()?.id;
          if (!id) {
            return;
          }
          const response = await firstValueFrom(api.updateConsortium(id, payload));
          patchState(store, { selected: response.data });
        }, 'MEIO.UI.cons.toast.saved'),

      savePriceBreaks: (breaks: ConsortiumPriceBreak[]): Promise<boolean> =>
        run(async () => {
          const id = store.selected()?.id;
          if (!id) {
            return;
          }
          const response = await firstValueFrom(api.savePriceBreaks(id, breaks));
          patchState(store, { selected: response.data });
        }, 'MEIO.UI.cons.toast.saved'),

      invite: (memberTenantId: string, sharePct: number | null): Promise<boolean> =>
        run(async () => {
          const id = store.selected()?.id;
          if (!id) {
            return;
          }
          await firstValueFrom(api.inviteMember(id, memberTenantId, sharePct));
          await reloadSelected(id);
        }, 'MEIO.UI.cons.toast.invited'),

      setShare: (memberId: string, sharePct: number | null): Promise<boolean> =>
        run(async () => {
          const id = store.selected()?.id;
          if (!id) {
            return;
          }
          await firstValueFrom(api.updateMemberShare(id, memberId, sharePct));
          await reloadSelected(id);
        }, 'MEIO.UI.cons.toast.saved'),

      removeMember: (memberId: string): Promise<boolean> =>
        run(async () => {
          const id = store.selected()?.id;
          if (!id) {
            return;
          }
          await firstValueFrom(api.removeMember(id, memberId));
          await reloadSelected(id);
        }, 'MEIO.UI.cons.toast.removed'),

      respond: (memberId: string, decision: ConsortiumDecision): Promise<boolean> =>
        run(async () => {
          await firstValueFrom(api.respondInvitation(memberId, decision));
          const [invitations, own] = await Promise.all([
            firstValueFrom(api.listInvitations()),
            firstValueFrom(api.ownStatements()),
          ]);
          patchState(store, { invitations: invitations.data, ownStatements: own.data });
        }, 'MEIO.UI.cons.toast.answered'),

      generateRun: (): Promise<boolean> =>
        run(async () => {
          const id = store.selected()?.id;
          if (!id) {
            return;
          }
          const response = await firstValueFrom(api.generateRun(id));
          const runs = await firstValueFrom(api.listRuns(id));
          const statements = await firstValueFrom(api.runStatements(response.data.id));
          patchState(store, {
            run: response.data,
            runs: runs.data,
            statements: statements.data,
          });
        }, 'MEIO.UI.cons.toast.generated'),

      async openRun(id: string): Promise<void> {
        patchState(store, { loading: true });
        try {
          const [detail, statements] = await Promise.all([
            firstValueFrom(api.getRun(id)),
            firstValueFrom(api.runStatements(id)),
          ]);
          patchState(store, { loading: false, run: detail.data, statements: statements.data });
        } catch (error) {
          patchState(store, { loading: false, feedback: failure(error, 'MEIO.UI.error.load') });
        }
      },

      decideRun: (decision: 'approve' | 'order' | 'cancel'): Promise<boolean> =>
        run(async () => {
          const current = store.run();
          if (!current) {
            return;
          }
          const call =
            decision === 'approve'
              ? api.approveRun(current.id)
              : decision === 'order'
                ? api.orderRun(current.id)
                : api.cancelRun(current.id);
          const response = await firstValueFrom(call);
          const runs = await firstValueFrom(api.listRuns(current.consortium_id));
          patchState(store, { run: response.data, runs: runs.data });
        }, 'MEIO.UI.cons.toast.run_' + decision),

      async loadBuyCandidates(warehouseId: string | null): Promise<void> {
        patchState(store, { loading: true, selectedCalculationIds: [] });
        try {
          const [page, drafts] = await Promise.all([
            firstValueFrom(
              optimization.listParameters({
                suggested_action: 'EXTERNAL_PO',
                warehouse_id: warehouseId,
                per_page: 100,
              }),
            ),
            firstValueFrom(api.listPurchaseDrafts()),
          ]);
          const done = new Set(drafts.data.map((row) => row.safety_stock_calculation_id));
          patchState(store, {
            loading: false,
            buyCandidates: page.data.filter(
              (row) => Number(row.suggested_po_qty ?? 0) > 0 && !done.has(row.id),
            ),
            drafts: drafts.data,
          });
        } catch (error) {
          patchState(store, { loading: false, feedback: failure(error, 'MEIO.UI.error.load') });
        }
      },

      toggleCalculation(id: string, checked: boolean): void {
        const current = new Set(store.selectedCalculationIds());
        if (checked) {
          current.add(id);
        } else {
          current.delete(id);
        }
        patchState(store, { selectedCalculationIds: [...current] });
      },

      selectAllCalculations(checked: boolean): void {
        patchState(store, {
          selectedCalculationIds: checked ? store.buyCandidates().map((row) => row.id) : [],
        });
      },

      async createDrafts(warehouseId: string | null): Promise<boolean> {
        const ids = store.selectedCalculationIds();
        if (ids.length === 0) {
          return false;
        }
        const ok = await run(async () => {
          await firstValueFrom(api.createPurchaseDrafts(ids));
        }, 'MEIO.UI.cons.toast.draftCreated');
        if (ok) {
          await this.loadBuyCandidates(warehouseId);
        }
        return ok;
      },
    };
  }),
);
