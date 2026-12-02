import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import { SupplierErrorFormatter } from '../core/supplier-api-error';
import { SupplierOrdersRepository } from '../data-access/repositories/supplier-orders.repository';
import { proposalBlock } from '../domain/proposal-rules';
import {
  ChangeProposal,
  ConfirmOrderInput,
  OrderAttachment,
  OrderSummary,
  OrderWorkspace,
  Page,
  ProposalInput,
} from '../domain/orders.model';
import { failed, Outcome, saveDownload, succeeded } from './store.utils';

export interface OrdersState {
  orders: OrderSummary[];
  ordersLoading: boolean;
  ordersError: string | null;
  workspace: OrderWorkspace | null;
  workspaceLoading: boolean;
  workspaceError: string | null;
  attachments: OrderAttachment[];
  /** An action on the order (confirm, propose) is running. */
  busy: boolean;
  proposals: Page<ChangeProposal> | null;
  proposalsLoading: boolean;
  proposalsError: string | null;
  withdrawing: string | null;
}

/** Purchase orders of the supplier: list, collaboration workspace, confirmation, change proposals and technical files. */
export const OrdersStore = signalStore(
  withState<OrdersState>({
    orders: [],
    ordersLoading: false,
    ordersError: null,
    workspace: null,
    workspaceLoading: false,
    workspaceError: null,
    attachments: [],
    busy: false,
    proposals: null,
    proposalsLoading: false,
    proposalsError: null,
    withdrawing: null,
  }),
  withComputed(({ workspace }) => ({
    /** Why the supplier cannot propose a change (or confirm as it is) right now: `openProposal` or `status`. */
    block: computed(() => {
      const current = workspace();
      return current ? proposalBlock(current.collaboration) : null;
    }),
  })),
  withMethods((store, repository = inject(SupplierOrdersRepository), errors = inject(SupplierErrorFormatter)) => {
    async function reloadWorkspace(orderId: string): Promise<void> {
      patchState(store, { workspace: await firstValueFrom(repository.workspace(orderId)) });
    }

    return {
      async loadOrders(): Promise<void> {
        patchState(store, { ordersLoading: true, ordersError: null });
        try {
          patchState(store, { orders: await firstValueFrom(repository.orders()), ordersLoading: false });
        } catch (error) {
          patchState(store, { ordersLoading: false, ordersError: errors.message(error) });
        }
      },

      async loadWorkspace(orderId: string): Promise<void> {
        patchState(store, { workspaceLoading: true, workspaceError: null, workspace: null, attachments: [] });
        try {
          const workspace = await firstValueFrom(repository.workspace(orderId));
          patchState(store, { workspace, workspaceLoading: false });
          // Files are secondary: the workspace stays usable when the list fails.
          try {
            patchState(store, { attachments: await firstValueFrom(repository.attachments(orderId)) });
          } catch {
            patchState(store, { attachments: [] });
          }
        } catch (error) {
          patchState(store, { workspaceLoading: false, workspaceError: errors.message(error) });
        }
      },

      async confirm(orderId: string, input: ConfirmOrderInput): Promise<Outcome<OrderWorkspace>> {
        patchState(store, { busy: true });
        try {
          const workspace = await firstValueFrom(repository.confirm(orderId, input));
          patchState(store, { workspace, busy: false });
          return succeeded(workspace);
        } catch (error) {
          patchState(store, { busy: false });
          return failed(error, errors);
        }
      },

      /** One open proposal per order: the server refuses a second one (`PROPOSAL_ALREADY_OPEN`). */
      async propose(orderId: string, input: ProposalInput): Promise<Outcome<ChangeProposal>> {
        patchState(store, { busy: true });
        try {
          const proposal = await firstValueFrom(repository.propose(orderId, input));
          patchState(store, { busy: false });
          try {
            await reloadWorkspace(orderId);
          } catch {
            // The proposal is sent; the workspace is read again on the next visit.
          }
          return succeeded(proposal);
        } catch (error) {
          patchState(store, { busy: false });
          return failed(error, errors);
        }
      },

      async loadProposals(page = 1, status: string | null = null): Promise<void> {
        patchState(store, { proposalsLoading: true, proposalsError: null });
        try {
          const proposals = await firstValueFrom(repository.proposals({ page, status }));
          patchState(store, { proposals, proposalsLoading: false });
        } catch (error) {
          patchState(store, { proposalsLoading: false, proposalsError: errors.message(error) });
        }
      },

      async withdraw(proposal: Pick<ChangeProposal, 'id' | 'purchaseOrderId'>): Promise<Outcome<ChangeProposal>> {
        patchState(store, { withdrawing: proposal.id });
        try {
          const withdrawn = await firstValueFrom(repository.withdrawProposal(proposal.id));
          const current = store.proposals();
          patchState(store, {
            withdrawing: null,
            proposals: current
              ? { ...current, items: current.items.map((item) => (item.id === withdrawn.id ? withdrawn : item)) }
              : current,
          });
          if (store.workspace()?.id === proposal.purchaseOrderId) {
            try {
              await reloadWorkspace(proposal.purchaseOrderId);
            } catch {
              // Read again on the next visit.
            }
          }
          return succeeded(withdrawn);
        } catch (error) {
          patchState(store, { withdrawing: null });
          return failed(error, errors);
        }
      },

      async downloadAttachment(orderId: string, attachment: OrderAttachment): Promise<Outcome> {
        try {
          saveDownload(await firstValueFrom(repository.downloadAttachment(orderId, attachment.id)), attachment.fileName);
          return succeeded(undefined);
        } catch (error) {
          // The error body of a blob download is not readable: a missing file is the usual cause.
          return failed(error, errors, 'SUPPLIER_ORDERS.ERROR.ATTACHMENT_FILE_MISSING');
        }
      },
    };
  }),
);
