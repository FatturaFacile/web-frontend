import { HttpHeaders, HttpResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nService } from '@core/i18n/i18n.service';
import { SupplierOrdersRepository } from '../data-access/repositories/supplier-orders.repository';
import { ChangeProposal, OrderAttachment, OrderWorkspace } from '../domain/orders.model';
import { httpError, i18nStub } from '../testing/supplier-area-fixtures';
import { OrdersStore } from './orders.store';

function workspace(openProposalId: string | null = null, canProposeChange = true): OrderWorkspace {
  return {
    id: 'o1',
    collaboration: {
      confirmationState: openProposalId ? 'change_pending' : 'not_confirmed',
      openProposalId,
      latestProposal: null,
      canConfirm: openProposalId === null,
      canProposeChange,
      canCreateAsn: true,
      attachmentsCount: 0,
    },
  } as OrderWorkspace;
}

describe('OrdersStore', () => {
  let repository: Record<
    'orders' | 'workspace' | 'attachments' | 'confirm' | 'propose' | 'proposals' | 'withdrawProposal' | 'downloadAttachment',
    ReturnType<typeof vi.fn>
  >;

  beforeEach(() => {
    repository = {
      orders: vi.fn(),
      workspace: vi.fn(),
      attachments: vi.fn().mockReturnValue(of([])),
      confirm: vi.fn(),
      propose: vi.fn(),
      proposals: vi.fn(),
      withdrawProposal: vi.fn(),
      downloadAttachment: vi.fn(),
    };
    TestBed.configureTestingModule({
      providers: [
        OrdersStore,
        { provide: SupplierOrdersRepository, useValue: repository },
        { provide: I18nService, useValue: i18nStub() },
      ],
    });
  });

  it('loads the list and reports a failure with a retryable text', async () => {
    repository.orders.mockReturnValue(of([{ id: 'o1' }]));
    const store = TestBed.inject(OrdersStore);
    await store.loadOrders();
    expect(store.orders()).toHaveLength(1);

    repository.orders.mockReturnValue(throwError(() => httpError(500)));
    await store.loadOrders();
    expect(store.ordersError()).toBe('SUPPLIER_AREA.ERROR.GENERIC');
  });

  it('loads the workspace and its files, and keeps the workspace when the files fail', async () => {
    repository.workspace.mockReturnValue(of(workspace()));
    repository.attachments.mockReturnValue(throwError(() => httpError(500)));
    const store = TestBed.inject(OrdersStore);
    await store.loadWorkspace('o1');
    expect(store.workspace()?.id).toBe('o1');
    expect(store.attachments()).toEqual([]);
    expect(store.workspaceError()).toBeNull();
  });

  it('computes why a proposal is not possible (one open proposal per order)', async () => {
    const store = TestBed.inject(OrdersStore);
    expect(store.block()).toBeNull();

    repository.workspace.mockReturnValue(of(workspace()));
    await store.loadWorkspace('o1');
    expect(store.block()).toBeNull();

    repository.workspace.mockReturnValue(of(workspace('p1')));
    await store.loadWorkspace('o1');
    expect(store.block()).toBe('openProposal');

    repository.workspace.mockReturnValue(of(workspace(null, false)));
    await store.loadWorkspace('o1');
    expect(store.block()).toBe('status');
  });

  it('confirms the order as it is and keeps the answer', async () => {
    repository.confirm.mockReturnValue(of({ ...workspace(), status: 'confirmed' }));
    const store = TestBed.inject(OrdersStore);
    const outcome = await store.confirm('o1', { confirmationNumber: 'C-1', notes: null });
    expect(outcome.ok).toBe(true);
    expect(store.workspace()?.status).toBe('confirmed');
    expect(store.busy()).toBe(false);
  });

  it('shows the server code when a second proposal is refused', async () => {
    TestBed.inject(I18nService).translate = (key: string) =>
      key === 'SUPPLIER_ORDERS.ERROR.PROPOSAL_ALREADY_OPEN' ? 'A proposal is already open' : key;
    repository.propose.mockReturnValue(throwError(() => httpError(409, { code: 'PROPOSAL_ALREADY_OPEN' })));
    const store = TestBed.inject(OrdersStore);
    const outcome = await store.propose('o1', { headerNote: null, lines: [] });
    expect(outcome).toMatchObject({ ok: false, message: 'A proposal is already open' });
    expect(store.busy()).toBe(false);
  });

  it('reads the order again after a proposal is sent', async () => {
    repository.propose.mockReturnValue(of({ id: 'p1' } as ChangeProposal));
    repository.workspace.mockReturnValue(of(workspace('p1')));
    const store = TestBed.inject(OrdersStore);
    const outcome = await store.propose('o1', { headerNote: null, lines: [] });
    expect(outcome.ok).toBe(true);
    expect(store.block()).toBe('openProposal');
  });

  it('withdraws a proposal, updates the list and reads the order again', async () => {
    const pending = { id: 'p1', purchaseOrderId: 'o1', status: 'PENDING' } as ChangeProposal;
    repository.proposals.mockReturnValue(of({ items: [pending], total: 1, perPage: 25 }));
    repository.workspace.mockReturnValue(of(workspace('p1')));
    const store = TestBed.inject(OrdersStore);
    await store.loadWorkspace('o1');
    await store.loadProposals();

    repository.withdrawProposal.mockReturnValue(of({ ...pending, status: 'WITHDRAWN' }));
    repository.workspace.mockReturnValue(of(workspace()));
    const outcome = await store.withdraw(pending);
    expect(outcome.ok).toBe(true);
    expect(store.proposals()?.items[0].status).toBe('WITHDRAWN');
    expect(store.block()).toBeNull();
    expect(store.withdrawing()).toBeNull();
  });

  it('downloads a technical file and reports a missing one', async () => {
    const file = { id: 's1', fileName: 'drawing.pdf' } as OrderAttachment;
    repository.downloadAttachment.mockReturnValue(of(new HttpResponse<Blob>({ body: null, headers: new HttpHeaders() })));
    const store = TestBed.inject(OrdersStore);
    expect((await store.downloadAttachment('o1', file)).ok).toBe(true);
    expect(repository.downloadAttachment).toHaveBeenCalledWith('o1', 's1');

    repository.downloadAttachment.mockReturnValue(throwError(() => httpError(404)));
    expect((await store.downloadAttachment('o1', file)).ok).toBe(false);
  });
});
