import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FxContract, FxTreasuryApiService } from '@core';
import { FxTreasuryStore } from './fx-treasury.store';

const envelope = <T>(data: T) => of({ success: true, message: 'ok', data, meta: {} });

const contract = (id: string, code: string): FxContract =>
  ({ id, contract_code: code }) as FxContract;

describe('FxTreasuryStore', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;

  beforeEach(() => {
    api = {
      options: vi.fn(() => envelope({ currencies: ['EUR', 'CHF'] })),
      exposure: vi.fn(() => envelope({ as_of: '2026-01-01', reporting_currency: 'CHF' })),
      sensitivity: vi.fn(() => envelope({ totals: { variance_hedged_vs_unhedged: '10.00' } })),
      contracts: vi.fn(() => envelope([contract('c1', 'FWD-1')])),
      createContract: vi.fn(() => envelope(contract('c2', 'FWD-2'))),
      updateContract: vi.fn(() => envelope(contract('c1', 'FWD-1'))),
      contractAction: vi.fn(() => envelope(contract('c1', 'FWD-1'))),
      allocations: vi.fn(() => envelope([{ id: 'a1' }])),
      valuations: vi.fn(() => envelope([{ id: 'v1' }])),
      entries: vi.fn(() => envelope([{ id: 'e1' }])),
      pools: vi.fn(() => envelope([{ id: 'p1' }])),
      poolTree: vi.fn(() => envelope({ pool: { id: 'p1' } })),
      sweeps: vi.fn(() => envelope([{ id: 's1' }])),
      computeMtm: vi.fn(() => envelope({ id: 'v2' })),
      allocate: vi.fn(() => envelope({ id: 'a2' })),
      cancelAllocation: vi.fn(() => envelope(null)),
      settle: vi.fn(() => envelope({ settled: true })),
      postEntry: vi.fn(() => envelope({ id: 'e1', posted: true })),
      securitiesOverview: vi.fn(() => envelope({ total_value: '1000.00' })),
      holdings: vi.fn(() => envelope([{ id: 'h1' }])),
      createHolding: vi.fn(() => envelope({ id: 'h2' })),
      updateHolding: vi.fn(() => envelope({ id: 'h1' })),
      holdingTransactions: vi.fn(() => envelope([{ id: 'ht1' }])),
      recordTransaction: vi.fn(() => envelope({ id: 'ht2' })),
      revalue: vi.fn(() => envelope({ revalued: 1 })),
      createPool: vi.fn(() => envelope({ id: 'p2' })),
      poolAction: vi.fn(() => envelope({ id: 'p1' })),
      addParticipant: vi.fn(() => envelope({ id: 'pt1' })),
      removeParticipant: vi.fn(() => envelope(null)),
      sweep: vi.fn(() => envelope({ total_swept: '500.00' })),
      scalarStatement: vi.fn(() => envelope([{ id: 'st1' }])),
      liquidate: vi.fn(() => envelope({ net_interest: '12.00' })),
      safeHarbourRates: vi.fn(() => envelope([{ id: 'r1' }])),
      findings: vi.fn(() => envelope([{ id: 'f1' }])),
      report: vi.fn(() => envelope({ year: 2026 })),
      saveSafeHarbourRate: vi.fn(() => envelope({ id: 'r2' })),
      accountMappings: vi.fn(() => envelope([{ role: 'fx_gain', account_id: 'acc1' }])),
      saveAccountMappings: vi.fn(() => envelope([{ role: 'fx_gain', account_id: 'acc2' }])),
    };
    TestBed.configureTestingModule({
      providers: [FxTreasuryStore, { provide: FxTreasuryApiService, useValue: api }],
    });
  });

  it('loads the options and the exposure matrix', async () => {
    const store = TestBed.inject(FxTreasuryStore);

    expect((await store.loadOptions()).ok).toBe(true);
    expect((await store.loadExposure()).ok).toBe(true);
    expect(store.options()).not.toBeNull();
    expect(store.exposure()?.reporting_currency).toBe('CHF');
    expect(store.isBusy()('exposure')).toBe(false);
  });

  it('turns a failed request into an outcome with the API error key', async () => {
    api['exposure'].mockReturnValueOnce(
      throwError(() => new HttpErrorResponse({ status: 422, error: { code: 'rate_unavailable' } })),
    );
    const store = TestBed.inject(FxTreasuryStore);
    const outcome = await store.loadExposure();

    expect(outcome).toEqual({ ok: false, error: 'FXH.ERR.rate_unavailable', data: null });
    expect(store.error()).toBe('FXH.ERR.rate_unavailable');
    expect(store.isBusy()('exposure')).toBe(false);
  });

  it('keeps the shocks and only calls the API when one moves the rate', async () => {
    const store = TestBed.inject(FxTreasuryStore);

    await store.loadSensitivity();
    expect(api['sensitivity']).not.toHaveBeenCalled();
    expect(store.sensitivity()).toBeNull();

    store.setShock('EUR', 5);
    store.setShock('USD', 0);
    await store.loadSensitivity();

    expect(api['sensitivity']).toHaveBeenCalledWith({ EUR: '5' }, expect.any(String));
    expect(store.sensitivity()?.totals.variance_hedged_vs_unhedged).toBe('10.00');

    store.resetShocks();
    expect(store.shocks()).toEqual({});
    expect(store.sensitivity()).toBeNull();
  });

  it('creates or updates a contract and reloads the list', async () => {
    const store = TestBed.inject(FxTreasuryStore);

    await store.saveContract({} as never);
    expect(api['createContract']).toHaveBeenCalledTimes(1);
    await store.saveContract({} as never, 'c1');
    expect(api['updateContract']).toHaveBeenCalledWith('c1', {});
    expect(api['contracts']).toHaveBeenCalledTimes(2);
    expect(store.contracts()).toHaveLength(1);
  });

  it('does not reload the list when the save fails', async () => {
    api['createContract'].mockReturnValueOnce(
      throwError(
        () => new HttpErrorResponse({ status: 422, error: { code: 'contract_code_taken' } }),
      ),
    );
    const store = TestBed.inject(FxTreasuryStore);
    const outcome = await store.saveContract({} as never);

    expect(outcome.error).toBe('FXH.ERR.contract_code_taken');
    expect(api['contracts']).not.toHaveBeenCalled();
  });

  it('selects a contract and loads its allocations, valuations and entries', async () => {
    const store = TestBed.inject(FxTreasuryStore);
    await store.loadContracts();
    await store.selectContract('c1');

    expect(store.selectedContract()?.contract_code).toBe('FWD-1');
    expect(store.allocations()).toHaveLength(1);
    expect(store.valuations()).toHaveLength(1);
    expect(store.entries()).toHaveLength(1);

    await store.selectContract(null);
    expect(store.selectedContract()).toBeNull();
    expect(store.allocations()).toEqual([]);
  });

  it('runs a contract action and reloads the list', async () => {
    const store = TestBed.inject(FxTreasuryStore);
    const outcome = await store.contractAction('c1', 'activate');

    expect(outcome.ok).toBe(true);
    expect(api['contractAction']).toHaveBeenCalledWith('c1', 'activate');
    expect(api['contracts']).toHaveBeenCalledTimes(1);
  });

  it('selects a pool and loads its tree and sweep journal', async () => {
    const store = TestBed.inject(FxTreasuryStore);
    await store.loadPools();
    await store.selectPool('p1');

    expect(store.selectedPool()?.id).toBe('p1');
    expect(store.tree()).not.toBeNull();
    expect(store.sweeps()).toHaveLength(1);

    await store.selectPool(null);
    expect(store.tree()).toBeNull();
    expect(store.sweeps()).toEqual([]);
  });

  it('runs MTM, allocation, settlement, and entry posting on a contract', async () => {
    const store = TestBed.inject(FxTreasuryStore);

    expect((await store.computeMtm('c1', '2026-06-30', true)).ok).toBe(true);
    expect((await store.allocate('c1', { item_type: 'invoice', item_id: 'inv1', allocated_amount: '100' })).ok).toBe(true);
    expect((await store.cancelAllocation('c1', 'a1')).ok).toBe(true);
    expect((await store.settle('c1', { settlement_date: '2026-07-01' })).ok).toBe(true);
    expect((await store.postEntry('c1', 'e1')).ok).toBe(true);
    expect(api['allocations']).toHaveBeenCalledTimes(5);
  });

  it('manages securities, holdings, transactions, and revaluation', async () => {
    const store = TestBed.inject(FxTreasuryStore);

    await store.loadSecurities();
    expect(store.overview()).toEqual({ total_value: '1000.00' });
    expect(store.holdings()).toHaveLength(1);

    expect((await store.saveHolding({} as never)).ok).toBe(true);
    expect(api['createHolding']).toHaveBeenCalledTimes(1);
    expect((await store.saveHolding({} as never, 'h1')).ok).toBe(true);
    expect(api['updateHolding']).toHaveBeenCalledTimes(1);

    await store.loadHoldingTransactions('h1');
    expect(store.holdingTransactions()).toHaveLength(1);

    expect((await store.recordTransaction('h1', {} as never)).ok).toBe(true);
    expect((await store.revalue(false, { h1: '105' })).ok).toBe(true);
  });

  it('manages cash pools, participants, sweeps, statements, and liquidation', async () => {
    const store = TestBed.inject(FxTreasuryStore);

    expect((await store.createPool({} as never)).ok).toBe(true);
    expect((await store.poolAction('p1', 'activate')).ok).toBe(true);
    expect((await store.addParticipant('p1', {} as never)).ok).toBe(true);
    expect((await store.removeParticipant('p1', 'pt1')).ok).toBe(true);

    // Simulated sweep does not reload tree/sweeps
    expect((await store.runSweep('p1', '2026-06-30', true)).ok).toBe(true);
    expect(store.sweepResult()).toEqual({ total_swept: '500.00' });
    const treeCallsBefore = api['poolTree'].mock.calls.length;

    // Live sweep reloads tree and sweeps
    expect((await store.runSweep('p1', '2026-06-30', false)).ok).toBe(true);
    expect(api['poolTree'].mock.calls.length).toBe(treeCallsBefore + 1);

    await store.loadStatements('p1', '2026-01-01', '2026-06-30');
    expect(store.statements()).toHaveLength(1);

    expect((await store.runLiquidation('p1', 2026, 2, false)).ok).toBe(true);
    expect(store.liquidation()).toEqual({ net_interest: '12.00' });
  });

  it('loads compliance, saves safe harbour rates, and manages account mappings', async () => {
    const store = TestBed.inject(FxTreasuryStore);

    await store.loadCompliance(2026);
    expect(store.rates()).toHaveLength(1);
    expect(store.findings()).toHaveLength(1);
    expect(store.report()).toEqual({ year: 2026 });

    expect((await store.saveRate({ fiscal_year: 2026 } as never)).ok).toBe(true);
    expect(api['safeHarbourRates']).toHaveBeenCalledTimes(2);

    await store.loadMappings();
    expect(store.mappings()).toHaveLength(1);

    expect((await store.saveMappings([{ role: 'fx_gain', account_id: 'acc2' }])).ok).toBe(true);
    expect(store.mappings()[0].account_id).toBe('acc2');
  });

  it('returns failed outcomes without reloading on API errors', async () => {
    const err = () => throwError(() => new HttpErrorResponse({ status: 422, error: { code: 'err' } }));
    const store = TestBed.inject(FxTreasuryStore);

    api['contractAction'].mockReturnValueOnce(err());
    expect((await store.contractAction('c1', 'activate')).ok).toBe(false);
    api['computeMtm'].mockReturnValueOnce(err());
    expect((await store.computeMtm('c1', null, false)).ok).toBe(false);
    api['allocate'].mockReturnValueOnce(err());
    expect((await store.allocate('c1', { item_type: 'x', item_id: 'y', allocated_amount: '1' })).ok).toBe(false);
    api['cancelAllocation'].mockReturnValueOnce(err());
    expect((await store.cancelAllocation('c1', 'a1')).ok).toBe(false);
    api['settle'].mockReturnValueOnce(err());
    expect((await store.settle('c1', { settlement_date: '2026-07-01' })).ok).toBe(false);
    api['postEntry'].mockReturnValueOnce(err());
    expect((await store.postEntry('c1', 'e1')).ok).toBe(false);
    api['createHolding'].mockReturnValueOnce(err());
    expect((await store.saveHolding({} as never)).ok).toBe(false);
    api['recordTransaction'].mockReturnValueOnce(err());
    expect((await store.recordTransaction('h1', {} as never)).ok).toBe(false);
    api['revalue'].mockReturnValueOnce(err());
    expect((await store.revalue(true, {})).ok).toBe(false);
    api['createPool'].mockReturnValueOnce(err());
    expect((await store.createPool({} as never)).ok).toBe(false);
    api['poolAction'].mockReturnValueOnce(err());
    expect((await store.poolAction('p1', 'close')).ok).toBe(false);
    api['addParticipant'].mockReturnValueOnce(err());
    expect((await store.addParticipant('p1', {} as never)).ok).toBe(false);
    api['removeParticipant'].mockReturnValueOnce(err());
    expect((await store.removeParticipant('p1', 'pt1')).ok).toBe(false);
    api['sweep'].mockReturnValueOnce(err());
    expect((await store.runSweep('p1', '2026-06-30', false)).ok).toBe(false);
    api['saveSafeHarbourRate'].mockReturnValueOnce(err());
    expect((await store.saveRate({ fiscal_year: 2026 } as never)).ok).toBe(false);
    api['sensitivity'].mockReturnValueOnce(err());
    store.setShock('EUR', 5);
    expect((await store.loadSensitivity()).ok).toBe(false);
  });
});
