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
});
