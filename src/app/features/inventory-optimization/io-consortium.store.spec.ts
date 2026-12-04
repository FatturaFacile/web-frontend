import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  Consortium,
  ConsortiumMember,
  ConsortiumRun,
  InventoryConsortiumApiService,
  InventoryOptimizationApiService,
  IoParameter,
} from '@core';
import { ConsortiumStore, unassignedShare } from './io-consortium.store';

const meta = { current_page: 1, last_page: 1, per_page: 25, total: 1 };
const member = (overrides: Partial<ConsortiumMember> = {}): ConsortiumMember =>
  ({
    id: 'm-1',
    status: 'ACCEPTED',
    share_pct: 40,
    is_coordinator: false,
    ...overrides,
  }) as ConsortiumMember;
const consortium = (overrides: Partial<Consortium> = {}): Consortium =>
  ({
    id: 'c-1',
    code: 'BUY',
    name: 'Buying group',
    allocation_method: 'quantity',
    members: [member()],
    ...overrides,
  }) as Consortium;
const run = (status: ConsortiumRun['status']): ConsortiumRun =>
  ({ id: 'r-1', consortium_id: 'c-1', status }) as ConsortiumRun;
const candidate = (id: string, qty: number): IoParameter =>
  ({ id, sku: id, suggested_po_qty: qty }) as IoParameter;

describe('unassignedShare', () => {
  it('is 100 minus the shares of the accepted members only', () => {
    expect(
      unassignedShare([
        member({ share_pct: 40 }),
        member({ id: 'm-2', share_pct: 35.5 }),
        member({ id: 'm-3', status: 'INVITED', share_pct: 20 }),
      ]),
    ).toBe(24.5);
  });
});

describe('ConsortiumStore', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let optimization: { listParameters: ReturnType<typeof vi.fn> };

  const store = () => TestBed.inject(ConsortiumStore);

  beforeEach(() => {
    api = {};
    for (const method of [
      'listConsortia',
      'listInvitations',
      'ownStatements',
      'getConsortium',
      'listRuns',
      'createConsortium',
      'inviteMember',
      'respondInvitation',
      'generateRun',
      'runStatements',
      'getRun',
      'approveRun',
      'orderRun',
      'cancelRun',
      'createPurchaseDrafts',
      'listPurchaseDrafts',
    ]) {
      api[method] = vi.fn();
    }
    optimization = { listParameters: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        { provide: InventoryConsortiumApiService, useValue: api },
        { provide: InventoryOptimizationApiService, useValue: optimization },
      ],
    });
  });

  it('loads the consortia, the invitations and the own statements together', async () => {
    api['listConsortia'].mockReturnValue(of({ data: [consortium()], meta }));
    api['listInvitations'].mockReturnValue(of({ data: [member({ status: 'INVITED' })] }));
    api['ownStatements'].mockReturnValue(of({ data: [] }));

    await store().loadConsortia();

    expect(store().consortia()).toHaveLength(1);
    expect(store().invitations()).toHaveLength(1);
    expect(store().loading()).toBe(false);
  });

  it('shows the API refusal when the invitation fails', async () => {
    api['getConsortium'].mockReturnValue(of({ data: consortium() }));
    api['listRuns'].mockReturnValue(of({ data: [], meta }));
    await store().select('c-1');
    api['inviteMember'].mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 409,
            error: { detail: 'The company is already invited.' },
          }),
      ),
    );

    const ok = await store().invite('company-id', null);

    expect(ok).toBe(false);
    expect(store().feedback()?.text).toBe('The company is already invited.');
  });

  it('reloads the consortium after an invitation', async () => {
    api['getConsortium'].mockReturnValue(of({ data: consortium() }));
    api['listRuns'].mockReturnValue(of({ data: [], meta }));
    await store().select('c-1');
    api['inviteMember'].mockReturnValue(of({ data: member({ status: 'INVITED' }) }));

    const ok = await store().invite('company-id', 25);

    expect(ok).toBe(true);
    expect(api['inviteMember']).toHaveBeenCalledWith('c-1', 'company-id', 25);
    expect(api['getConsortium']).toHaveBeenCalledTimes(2);
    expect(store().feedback()?.key).toBe('MEIO.UI.cons.toast.invited');
  });

  it('generates a run and loads its statements', async () => {
    api['getConsortium'].mockReturnValue(of({ data: consortium() }));
    api['listRuns'].mockReturnValue(of({ data: [run('DRAFT')], meta }));
    await store().select('c-1');
    api['generateRun'].mockReturnValue(of({ data: run('DRAFT') }));
    api['runStatements'].mockReturnValue(of({ data: [{ member_tenant_id: 't-1' }] }));

    await store().generateRun();

    expect(store().run()?.status).toBe('DRAFT');
    expect(store().canApprove()).toBe(true);
    expect(store().canOrder()).toBe(false);
    expect(store().statements()).toHaveLength(1);
  });

  it('approves then orders the run', async () => {
    api['getRun'].mockReturnValue(of({ data: run('DRAFT') }));
    api['runStatements'].mockReturnValue(of({ data: [] }));
    api['listRuns'].mockReturnValue(of({ data: [], meta }));
    await store().openRun('r-1');
    api['approveRun'].mockReturnValue(of({ data: run('APPROVED') }));
    api['orderRun'].mockReturnValue(of({ data: run('ORDERED') }));

    await store().decideRun('approve');
    expect(store().canOrder()).toBe(true);
    await store().decideRun('order');

    expect(store().run()?.status).toBe('ORDERED');
    expect(store().canOrder()).toBe(false);
  });

  it('lists only the suggested purchase quantities not drafted yet and totals the selection', async () => {
    optimization.listParameters.mockReturnValue(
      of({ data: [candidate('a', 10), candidate('b', 5), candidate('c', 0)], meta }),
    );
    api['listPurchaseDrafts'].mockReturnValue(
      of({ data: [{ id: 'd-1', safety_stock_calculation_id: 'b' }], meta }),
    );

    await store().loadBuyCandidates(null);
    expect(store().buyCandidates().map((row) => row.id)).toEqual(['a']);

    store().selectAllCalculations(true);
    expect(store().buyQuantity()).toBe(10);
    store().toggleCalculation('a', false);
    expect(store().selectedCalculationIds()).toEqual([]);
  });

  it('creates the requisition draft of the selection and reloads the candidates', async () => {
    optimization.listParameters.mockReturnValue(of({ data: [candidate('a', 10)], meta }));
    api['listPurchaseDrafts'].mockReturnValue(of({ data: [], meta }));
    await store().loadBuyCandidates('w-1');
    store().toggleCalculation('a', true);
    api['createPurchaseDrafts'].mockReturnValue(of({ data: { requisition_number: 'PR-1' } }));

    const ok = await store().createDrafts('w-1');

    expect(ok).toBe(true);
    expect(api['createPurchaseDrafts']).toHaveBeenCalledWith(['a']);
    expect(optimization.listParameters).toHaveBeenCalledTimes(2);
    expect(store().feedback()?.key).toBe('MEIO.UI.cons.toast.draftCreated');
  });
});
