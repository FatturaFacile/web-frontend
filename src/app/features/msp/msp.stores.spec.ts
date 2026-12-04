import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MspApiService } from '@core';
import {
  MspAssetsStore,
  MspCloudStore,
  MspContractDetailStore,
  MspContractsStore,
  MspDashboardStore,
  MspReconciliationStore,
  MspSlaStore,
  upsert,
} from './msp.stores';
import {
  asset,
  contract,
  dashboard,
  deduction,
  finding,
  invoice,
  matrix,
  pageMeta,
  run,
  sla,
  subscription,
  wrap,
} from './msp.testing';

const problem = (code: string, message: string, status = 422) =>
  throwError(() => new HttpErrorResponse({ status, error: { code, message } }));

describe('msp stores', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;

  beforeEach(() => {
    api = {
      getDashboard: vi.fn(() => of(wrap(dashboard()))),
      takeKpiSnapshot: vi.fn(() => of(wrap({}))),
      listContracts: vi.fn(() => of(wrap([contract('c-1'), contract('c-2')], pageMeta))),
      getContract: vi.fn((id: string) => of(wrap(contract(id)))),
      saveContract: vi.fn(() => of(wrap(contract('c-9')))),
      deleteContract: vi.fn(() => of(wrap(null))),
      activateContract: vi.fn((id: string) => of(wrap(contract(id)))),
      cancelContract: vi.fn((id: string) => of(wrap(contract(id, { status: 'cancelled' })))),
      renewContract: vi.fn(() => of(wrap(contract('c-new')))),
      listLedger: vi.fn(() => of(wrap([deduction('d-1')], pageMeta))),
      reverseDeduction: vi.fn(() => of(wrap(deduction('d-2', { kind: 'reversal' })))),
      createAdjustment: vi.fn(() => of(wrap(deduction('d-3')))),
      createTopUp: vi.fn(() => of(wrap(deduction('d-4')))),
      getRenewalPreview: vi.fn(() => of(wrap({ pack_hours: 50 }))),
      listRenewalProposals: vi.fn(() => of(wrap([]))),
      createRenewalProposal: vi.fn(() => of(wrap({ id: 'p-1' }))),
      listSlaMatrices: vi.fn(() => of(wrap([matrix('m-1')]))),
      listSlaCredits: vi.fn(() => of(wrap([]))),
      listSlaTickets: vi.fn(() => of(wrap([sla()], pageMeta))),
      scanSla: vi.fn(() => of(wrap({ warnings: 2, breaches: 1 }))),
      saveSlaMatrix: vi.fn(() => of(wrap(matrix('m-2')))),
      deleteSlaMatrix: vi.fn(() => of(wrap(null))),
      listSubscriptions: vi.fn(() => of(wrap([subscription('s-1')], pageMeta))),
      getSubscription: vi.fn((id: string) => of(wrap(subscription(id, { quantity: 15 })))),
      listSeatEvents: vi.fn(() => of(wrap([]))),
      listSeatEventsOf: vi.fn(() => of(wrap([]))),
      listPendingBilling: vi.fn(() => of(wrap([]))),
      changeSeats: vi.fn(() => of(wrap({}))),
      approveSeatEvent: vi.fn(() => of(wrap({}))),
      rejectSeatEvent: vi.fn(() => of(wrap({}))),
      generateRecurring: vi.fn(() => of(wrap({ staged: 4 }))),
      createDraftInvoice: vi.fn(() => of(wrap({ invoice_id: 'inv-1' }))),
      listDistributorInvoices: vi.fn(() => of(wrap([invoice('i-1')]))),
      listReconciliationRuns: vi.fn(() => of(wrap([]))),
      getDistributorInvoice: vi.fn(() => of(wrap(invoice('i-1')))),
      runReconciliation: vi.fn(() => of(wrap(run()))),
      getReconciliationRun: vi.fn(() => of(wrap(run()))),
      fixFinding: vi.fn(() => of(wrap(finding('f-2')))),
      listAssets: vi.fn(() => of(wrap([asset('a-1')], pageMeta))),
      getAsset: vi.fn((id: string) => of(wrap(asset(id, { tickets: [], contracts: [] })))),
      transitionAsset: vi.fn((id: string) => of(wrap(asset(id, { status: 'retired' })))),
      linkAsset: vi.fn(() => of(wrap(asset('a-1')))),
      unlinkAsset: vi.fn(() => of(wrap(asset('a-1')))),
      deleteAsset: vi.fn(() => of(wrap(null))),
    };
    TestBed.configureTestingModule({
      providers: [
        MspAssetsStore,
        MspCloudStore,
        MspContractDetailStore,
        MspContractsStore,
        MspDashboardStore,
        MspReconciliationStore,
        MspSlaStore,
        { provide: MspApiService, useValue: api },
      ],
    });
  });

  it('upserts an item by id, new ones first', () => {
    expect(upsert([{ id: 'a' }, { id: 'b' }], { id: 'c' }).map((item) => item.id)).toEqual([
      'c',
      'a',
      'b',
    ]);
    expect(upsert([{ id: 'a', n: 1 }], { id: 'a', n: 2 })).toEqual([{ id: 'a', n: 2 }]);
  });

  describe('dashboard', () => {
    it('loads the figures and reads them again after a snapshot', async () => {
      const store = TestBed.inject(MspDashboardStore);

      await store.load();
      expect(store.dashboard()?.kpis.mrr).toBe(12000);

      const outcome = await store.takeSnapshot();

      expect(outcome.ok).toBe(true);
      expect(api['takeKpiSnapshot']).toHaveBeenCalledTimes(1);
      expect(api['getDashboard']).toHaveBeenCalledTimes(2);
      expect(store.snapshotting()).toBe(false);
    });

    it('keeps the refusal of the API', async () => {
      api['getDashboard'].mockReturnValue(problem('forbidden_resource', 'No', 403));
      const store = TestBed.inject(MspDashboardStore);

      await store.load();

      expect(store.error()).toMatchObject({ code: 'forbidden_resource', status: 403 });
      expect(store.dashboard()).toBeNull();
    });
  });

  describe('contracts', () => {
    it('loads the page with the filters and the meta', async () => {
      const store = TestBed.inject(MspContractsStore);

      await store.load({ status: 'active', page: 1 });

      expect(api['listContracts']).toHaveBeenCalledWith({ status: 'active', page: 1 });
      expect(store.items()).toHaveLength(2);
      expect(store.meta()?.total).toBe(2);
    });

    it('adds a saved contract and drops a deleted one', async () => {
      const store = TestBed.inject(MspContractsStore);
      await store.load();

      expect((await store.save({} as never, null)).ok).toBe(true);
      expect(store.items()[0].id).toBe('c-9');
      expect((await store.remove('c-1')).ok).toBe(true);
      expect(store.items().map((item) => item.id)).toEqual(['c-9', 'c-2']);
    });

    it('returns the code of a refusal instead of throwing', async () => {
      api['deleteContract'].mockReturnValue(problem('contract_not_deletable', 'Draft only'));
      const store = TestBed.inject(MspContractsStore);
      await store.load();

      const outcome = await store.remove('c-1');

      expect(outcome).toMatchObject({ ok: false, code: 'contract_not_deletable' });
      expect(store.items()).toHaveLength(2);
    });
  });

  describe('contract detail', () => {
    it('loads the contract, the ledger and the renewal', async () => {
      const store = TestBed.inject(MspContractDetailStore);

      await store.load('c-1');

      expect(store.contract()?.id).toBe('c-1');
      expect(store.ledger()).toHaveLength(1);
      expect(store.renewal()).not.toBeNull();
    });

    it('reads the balance and the ledger again after a reversal, an adjustment and a top-up', async () => {
      const store = TestBed.inject(MspContractDetailStore);
      await store.load('c-1');
      const reads = api['getContract'].mock.calls.length;

      await store.reverse('c-1', 'd-1', 'wrong');
      await store.adjust('c-1', { direction: 'credit', hours: 1, reason: 'x' });
      await store.topUp('c-1', { hours: 10 });

      expect(api['reverseDeduction']).toHaveBeenCalledWith('d-1', 'wrong');
      expect(api['getContract'].mock.calls.length).toBe(reads + 3);
      expect(api['listLedger'].mock.calls.length).toBe(4);
    });

    it('keeps the ledger when the reversal is refused', async () => {
      api['reverseDeduction'].mockReturnValue(problem('already_reversed', 'Done'));
      const store = TestBed.inject(MspContractDetailStore);
      await store.load('c-1');

      const outcome = await store.reverse('c-1', 'd-1', 'again');

      expect(outcome.code).toBe('already_reversed');
      expect(store.ledger()).toHaveLength(1);
    });

    it('renews the contract and returns the id of the new one', async () => {
      const store = TestBed.inject(MspContractDetailStore);

      const result = await store.renew('c-1', { starts_on: '2029-01-01', purchased_hours: 80 });

      expect(api['renewContract']).toHaveBeenCalledWith('c-1', {
        starts_on: '2029-01-01',
        purchased_hours: 80,
      });
      expect(result).toEqual({ outcome: expect.objectContaining({ ok: true }), newId: 'c-new' });
    });

    it('returns no id when the renewal is refused', async () => {
      api['renewContract'].mockReturnValue(problem('contract_not_renewable', 'No'));
      const store = TestBed.inject(MspContractDetailStore);

      const result = await store.renew('c-1', { starts_on: '2029-01-01', purchased_hours: 80 });

      expect(result.newId).toBeNull();
      expect(result.outcome.code).toBe('contract_not_renewable');
    });
  });

  describe('SLA', () => {
    it('scans now and reads the monitor again', async () => {
      const store = TestBed.inject(MspSlaStore);
      await store.load();

      const outcome = await store.scanNow({ phase: 'paused' });

      expect(outcome.ok).toBe(true);
      expect(store.scan()).toEqual({ warnings: 2, breaches: 1 });
      expect(api['listSlaTickets']).toHaveBeenLastCalledWith({ phase: 'paused' });
      expect(store.scanning()).toBe(false);
    });

    it('reports a matrix that is still in use', async () => {
      api['deleteSlaMatrix'].mockReturnValue(problem('matrix_in_use', 'In use'));
      const store = TestBed.inject(MspSlaStore);
      await store.load();

      expect((await store.deleteMatrix('m-1')).code).toBe('matrix_in_use');
      expect(store.matrices()).toHaveLength(1);
    });
  });

  describe('cloud', () => {
    it('changes the seats and refreshes the subscription, its history and the queues', async () => {
      const store = TestBed.inject(MspCloudStore);
      await store.load();

      const outcome = await store.changeSeats('s-1', {
        new_quantity: 15,
        effective_date: '2028-06-11',
      });

      expect(outcome.ok).toBe(true);
      expect(store.items()[0].quantity).toBe(15);
      expect(api['listSeatEventsOf']).toHaveBeenCalledWith('s-1');
    });

    it('keeps the quantity when the change is refused', async () => {
      api['changeSeats'].mockReturnValue(problem('quantity_unchanged', 'Same'));
      const store = TestBed.inject(MspCloudStore);
      await store.load();

      expect(
        (await store.changeSeats('s-1', { new_quantity: 10, effective_date: '2028-06-11' })).code,
      ).toBe('quantity_unchanged');
      expect(store.items()[0].quantity).toBe(10);
    });

    it('decides a pending event and reports how many lines the recurring run staged', async () => {
      const store = TestBed.inject(MspCloudStore);
      await store.load();

      expect((await store.decideSeatEvent('e-1', true)).ok).toBe(true);
      expect(api['approveSeatEvent']).toHaveBeenCalledWith('e-1');
      expect((await store.decideSeatEvent('e-2', false)).ok).toBe(true);
      expect(api['rejectSeatEvent']).toHaveBeenCalledWith('e-2');
      expect((await store.generateRecurring()).staged).toBe(4);
    });
  });

  describe('reconciliation', () => {
    it('runs the reconciliation and exposes the findings', async () => {
      const store = TestBed.inject(MspReconciliationStore);
      await store.load();

      const outcome = await store.reconcile('i-1', 15);

      expect(outcome.ok).toBe(true);
      expect(api['runReconciliation']).toHaveBeenCalledWith({
        distributor_invoice_id: 'i-1',
        min_margin_percent: 15,
      });
      expect(store.findings()).toHaveLength(3);
      expect(store.running()).toBe(false);
    });

    it('reads the run again after a quick fix', async () => {
      const store = TestBed.inject(MspReconciliationStore);
      await store.reconcile('i-1', null);

      const outcome = await store.fix('f-2', { action: 'add_seats', unit_price: 12 });

      expect(outcome.ok).toBe(true);
      expect(api['fixFinding']).toHaveBeenCalledWith('f-2', {
        action: 'add_seats',
        unit_price: 12,
      });
      expect(api['getReconciliationRun']).toHaveBeenCalledWith('r-1');
    });

    it('reports a finding that cannot be fixed', async () => {
      api['fixFinding'].mockReturnValue(problem('finding_not_actionable', 'No'));
      const store = TestBed.inject(MspReconciliationStore);
      await store.reconcile('i-1', null);

      expect((await store.fix('f-2', { action: 'dismiss' })).code).toBe('finding_not_actionable');
    });
  });

  describe('assets', () => {
    it('opens the detail, transitions it and links a ticket', async () => {
      const store = TestBed.inject(MspAssetsStore);
      await store.load();
      await store.open('a-1');

      expect(store.detail()?.id).toBe('a-1');
      expect((await store.transition('a-1', 'retired')).ok).toBe(true);
      expect(store.detail()?.status).toBe('retired');
      expect((await store.link('a-1', 'ticket', 't-1')).ok).toBe(true);
      expect(api['linkAsset']).toHaveBeenCalledWith('a-1', { type: 'ticket', id: 't-1' });
    });

    it('reports an invalid lifecycle transition', async () => {
      api['transitionAsset'].mockReturnValue(problem('asset_transition_invalid', 'No'));
      const store = TestBed.inject(MspAssetsStore);

      expect((await store.transition('a-1', 'active')).code).toBe('asset_transition_invalid');
    });
  });
});
