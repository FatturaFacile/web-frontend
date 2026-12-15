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
  MspLookupStore,
  MspReconciliationStore,
  MspReleaseNotesStore,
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
      saveAsset: vi.fn(() => of(wrap(asset('a-2')))),
      applySlaCredit: vi.fn((id: string) => of(wrap({ id, status: 'applied' }))),
      waiveSlaCredit: vi.fn((id: string) => of(wrap({ id, status: 'waived' }))),
      computeSlaCredit: vi.fn(() => of(wrap({ id: 'cr-1', status: 'pending' }))),
      saveSubscription: vi.fn(() => of(wrap(subscription('s-2')))),
      cancelSubscription: vi.fn((id: string) => of(wrap(subscription(id, { status: 'cancelled' })))),
      createDistributorInvoice: vi.fn(() => of(wrap(invoice('i-2')))),
      deleteDistributorInvoice: vi.fn(() => of(wrap(null))),
      mapDistributorLine: vi.fn(() => of(wrap({}))),
      listReleaseNotes: vi.fn(() => of(wrap([{ id: 'rn-1', title: 'v1' }]))),
      saveReleaseNote: vi.fn(() => of(wrap({ id: 'rn-2', title: 'v2' }))),
      deleteReleaseNote: vi.fn(() => of(wrap(null))),
      publishReleaseNote: vi.fn((id: string) => of(wrap({ id, title: 'v1', published: true }))),
    };
    TestBed.configureTestingModule({
      providers: [
        MspAssetsStore,
        MspCloudStore,
        MspContractDetailStore,
        MspContractsStore,
        MspDashboardStore,
        MspLookupStore,
        MspReconciliationStore,
        MspReleaseNotesStore,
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

    it('covers save, remove, unlink, closeDetail, and error branches', async () => {
      const store = TestBed.inject(MspAssetsStore);
      await store.load();
      await store.open('a-1');
      expect((await store.save({} as never, null)).ok).toBe(true);
      expect((await store.unlink('a-1', 'contract', 'c-1')).ok).toBe(true);
      expect((await store.remove('a-2')).ok).toBe(true);
      expect(store.detail()?.id).toBe('a-1');
      expect((await store.remove('a-1')).ok).toBe(true);
      expect(store.detail()).toBeNull();

      api['listAssets'].mockReturnValueOnce(of(wrap([])));
      await store.load();
      expect(store.meta()).toBeNull();

      await store.open('a-2');
      store.closeDetail();
      expect(store.detail()).toBeNull();

      api['listAssets'].mockReturnValueOnce(problem('err', 'Fail'));
      await store.load();
      expect(store.error()?.code).toBe('err');

      api['getAsset'].mockReturnValueOnce(problem('err', 'Fail'));
      await store.open('missing');
      expect(store.error()?.code).toBe('err');
    });
  });

  describe('lookup and release notes', () => {
    it('loads SLA matrices once, computes activeMatrices, and handles failure', async () => {
      api['listSlaMatrices'].mockReturnValue(
        of(wrap([matrix('m-1', { is_active: true }), matrix('m-2', { is_active: false })])),
      );
      const store = TestBed.inject(MspLookupStore);
      await store.load();
      await store.load();
      expect(api['listSlaMatrices']).toHaveBeenCalledTimes(1);
      expect(store.activeMatrices()).toHaveLength(1);

      api['listSlaMatrices'].mockReturnValueOnce(problem('err', 'Fail'));
      await store.load(true);
      expect(store.loaded()).toBe(false);
    });

    it('loads, saves, publishes, and removes release notes', async () => {
      const store = TestBed.inject(MspReleaseNotesStore);
      await store.load();
      expect(store.items()).toHaveLength(1);

      expect((await store.save({} as never, null)).ok).toBe(true);
      expect((await store.publish('rn-1')).ok).toBe(true);
      expect((await store.remove('rn-2')).ok).toBe(true);

      api['listReleaseNotes'].mockReturnValueOnce(problem('rn_err', 'Fail'));
      await store.load();
      expect(store.error()?.code).toBe('rn_err');
    });
  });

  describe('additional branches across contracts, SLA, cloud, and reconciliation', () => {
    it('covers contract list error/activate and contract detail error/actions', async () => {
      const contracts = TestBed.inject(MspContractsStore);
      await contracts.load();
      expect((await contracts.activate('c-1')).ok).toBe(true);
      api['listContracts'].mockReturnValueOnce(problem('c_err', 'Fail'));
      await contracts.load();
      expect(contracts.error()?.code).toBe('c_err');

      const detail = TestBed.inject(MspContractDetailStore);
      api['getContract'].mockReturnValueOnce(problem('cd_err', 'Fail'));
      await detail.load('c-1');
      expect(detail.error()?.code).toBe('cd_err');

      api['getRenewalPreview'].mockReturnValueOnce(problem('rp_err', 'Fail'));
      api['listRenewalProposals'].mockReturnValueOnce(problem('lp_err', 'Fail'));
      api['listLedger'].mockReturnValueOnce(problem('lg_err', 'Fail'));
      await detail.load('c-1');
      expect(detail.renewal()).toBeNull();
      expect(detail.proposals()).toEqual([]);

      expect((await detail.activate('c-1')).ok).toBe(true);
      expect((await detail.cancel('c-1', 'done')).ok).toBe(true);
      expect((await detail.generateRenewalQuote('c-1')).ok).toBe(true);
      detail.setContract(contract('c-99'));
      expect(detail.contract()?.id).toBe('c-99');

      // refresh() catches getContract failure and still reloads ledger
      api['getContract'].mockReturnValueOnce(problem('hc_err', 'Fail'));
      expect((await detail.reverse('c-1', 'd-1', 'fix')).ok).toBe(true);
    });

    it('covers SLA matrix save and credit lifecycle', async () => {
      const slaStore = TestBed.inject(MspSlaStore);
      await slaStore.load();
      expect((await slaStore.saveMatrix({} as never, null)).ok).toBe(true);
      expect((await slaStore.deleteMatrix('m-1')).ok).toBe(true);
      expect((await slaStore.computeCredit({} as never)).ok).toBe(true);
      expect((await slaStore.applyCredit('cr-1')).ok).toBe(true);
      expect((await slaStore.waiveCredit('cr-1')).ok).toBe(true);

      api['listSlaMatrices'].mockReturnValueOnce(problem('m_err', 'Fail'));
      api['listSlaCredits'].mockReturnValueOnce(problem('cr_err', 'Fail'));
      api['listSlaTickets'].mockReturnValueOnce(problem('t_err', 'Fail'));
      await slaStore.load();
      expect(slaStore.error()?.code).toBe('t_err');
    });

    it('covers Cloud billingTotal, save, cancel, seatHistory, createInvoice, and error branches', async () => {
      api['listPendingBilling'].mockReturnValue(of(wrap([{ customer_id: 'cu1', total_net: 250 }])));
      const cloud = TestBed.inject(MspCloudStore);
      await cloud.load();
      expect(cloud.billingTotal()).toBe(250);

      expect((await cloud.save({} as never, null)).ok).toBe(true);
      expect((await cloud.cancel('s-1')).ok).toBe(true);
      await cloud.loadSeatHistory('s-1');
      expect((await cloud.createInvoice('cu1')).ok).toBe(true);

      api['listSubscriptions'].mockReturnValueOnce(of(wrap([])));
      await cloud.load();
      expect(cloud.meta()).toBeNull();

      api['listSubscriptions'].mockReturnValueOnce(problem('sub_err', 'Fail'));
      api['listSeatEvents'].mockReturnValueOnce(problem('ev_err', 'Fail'));
      api['listPendingBilling'].mockReturnValueOnce(problem('bill_err', 'Fail'));
      await cloud.load();
      expect(cloud.error()?.code).toBe('bill_err');

      api['listSeatEventsOf'].mockReturnValueOnce(problem('hist_err', 'Fail'));
      await cloud.loadSeatHistory('s-1');
      expect(cloud.seatHistory()).toEqual([]);
    });

    it('covers Reconciliation invoice/run CRUD and error branches', async () => {
      const rec = TestBed.inject(MspReconciliationStore);
      expect(rec.findings()).toEqual([]);
      // mapLine and fix when invoice/run are null
      expect((await rec.mapLine('l-1', 'cu-1')).ok).toBe(true);
      expect((await rec.fix('f-2', { action: 'dismiss' })).ok).toBe(true);

      await rec.openInvoice('i-1');
      expect(rec.invoice()?.id).toBe('i-1');
      expect((await rec.createInvoice({} as never)).ok).toBe(true);
      expect((await rec.mapLine('l-1', 'cu-1')).ok).toBe(true);
      expect((await rec.deleteInvoice('i-1')).ok).toBe(true);
      expect(rec.invoice()).toBeNull();
      expect((await rec.deleteInvoice('i-2')).ok).toBe(true);
      await rec.openRun('r-1');
      expect(rec.run()?.id).toBe('r-1');

      api['listDistributorInvoices'].mockReturnValueOnce(problem('di_err', 'Fail'));
      await rec.load();
      expect(rec.error()?.code).toBe('di_err');

      api['listReconciliationRuns'].mockReturnValueOnce(problem('rr_err', 'Fail'));
      await rec.load();
      expect(rec.error()?.code).toBe('rr_err');

      api['getDistributorInvoice'].mockReturnValueOnce(problem('oi_err', 'Fail'));
      await rec.openInvoice('i-1');
      expect(rec.invoice()).toBeNull();

      api['getReconciliationRun'].mockReturnValueOnce(problem('or_err', 'Fail'));
      await rec.openRun('r-1');
      expect(rec.error()?.code).toBe('or_err');
    });
  });
});
