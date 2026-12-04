import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  InventoryApiService,
  InventoryOptimizationApiService,
  IoPolicy,
  IoServiceLevels,
  IoTransfer,
} from '@core';
import { InventoryOptimizationStore, SIMULATION_DELAY_MS } from './io.store';

const meta = { current_page: 1, last_page: 1, per_page: 25, total: 2 };
const levels = (value: number): IoServiceLevels => ({
  AX: value,
  AY: value,
  AZ: value,
  BX: value,
  BY: value,
  BZ: value,
  CX: value,
  CY: value,
  CZ: value,
});
const policy = (overrides: Partial<IoPolicy> = {}): IoPolicy =>
  ({ id: 'p-1', warehouse_id: null, service_levels: levels(95), ...overrides }) as IoPolicy;
const transfer = (id: string, status: IoTransfer['status'], savings = 10): IoTransfer =>
  ({ id, status, sku: id, estimated_po_savings: savings }) as IoTransfer;

describe('InventoryOptimizationStore', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;

  beforeEach(() => {
    api = {};
    for (const method of [
      'getPolicies',
      'savePolicy',
      'recalculate',
      'getMatrix',
      'listMatrixItems',
      'listParameters',
      'getParameter',
      'listTransfers',
      'approveTransfer',
      'rejectTransfer',
      'bulkApproveTransfers',
      'getAnalytics',
      'simulate',
      'applySimulation',
    ]) {
      api[method] = vi.fn();
    }
    api['getPolicies'].mockReturnValue(of({ data: { default: policy(), warehouses: [] } }));
    api['getMatrix'].mockReturnValue(of({ data: { quadrants: [], totals: { items: 0 } } }));
    api['listParameters'].mockReturnValue(of({ data: [], meta }));
    api['listTransfers'].mockReturnValue(
      of({ data: [transfer('a', 'PENDING', 100), transfer('b', 'APPROVED')], meta }),
    );
    api['getAnalytics'].mockReturnValue(of({ data: { currency: 'CHF' } }));
    TestBed.configureTestingModule({
      providers: [
        { provide: InventoryOptimizationApiService, useValue: api },
        {
          provide: InventoryApiService,
          useValue: { getWarehouses: vi.fn(() => of({ data: [{ id: 'w-1', name: 'Milano' }] })) },
        },
      ],
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('loads the warehouses, the policy and every tab when the workspace opens', async () => {
    const store = TestBed.inject(InventoryOptimizationStore);
    await store.init();

    expect(store.warehouses()).toEqual([{ id: 'w-1', label: 'Milano' }]);
    expect(store.activePolicy()?.id).toBe('p-1');
    expect(store.simulationLevels()?.AX).toBe(95);
    expect(api['getMatrix']).toHaveBeenCalledWith(null);
    expect(api['listTransfers']).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'PENDING', warehouse_id: null }),
    );
    expect(store.pendingSavings()).toBe(100);
  });

  it('reloads everything for the selected warehouse and uses its own policy when it has one', async () => {
    api['getPolicies'].mockReturnValue(
      of({
        data: {
          default: policy(),
          warehouses: [policy({ id: 'p-2', warehouse_id: 'w-1', service_levels: levels(90) })],
        },
      }),
    );
    const store = TestBed.inject(InventoryOptimizationStore);
    await store.init();
    await store.selectWarehouse('w-1');

    expect(api['getMatrix']).toHaveBeenLastCalledWith('w-1');
    expect(store.activePolicy()?.id).toBe('p-2');
    expect(store.simulationLevels()?.AX).toBe(90);
  });

  it('keeps the page of a filter at one unless the page itself changes', async () => {
    const store = TestBed.inject(InventoryOptimizationStore);
    await store.loadParameters({ page: 3 });
    expect(store.parameterFilters().page).toBe(3);

    await store.loadParameters({ quadrant: 'AX' });
    expect(store.parameterFilters()).toEqual(expect.objectContaining({ quadrant: 'AX', page: 1 }));
    expect(api['listParameters']).toHaveBeenLastCalledWith(
      expect.objectContaining({ quadrant: 'AX', page: 1 }),
    );
  });

  it('recalculates, reports the counts and refreshes the data', async () => {
    api['recalculate'].mockReturnValue(
      of({ data: { classified: 10, calculated: 8, transfer_suggestions: 2 } }),
    );
    const store = TestBed.inject(InventoryOptimizationStore);
    await store.recalculate();

    expect(store.recalculating()).toBe(false);
    expect(store.feedback()).toEqual({
      type: 'success',
      key: 'MEIO.UI.toast.recalculated',
      params: { classified: 10, calculated: 8, transfers: 2 },
    });
    expect(api['getMatrix']).toHaveBeenCalled();
  });

  it('shows the forbidden message when the user may not recalculate', async () => {
    api['recalculate'].mockReturnValue(throwError(() => new HttpErrorResponse({ status: 403 })));
    const store = TestBed.inject(InventoryOptimizationStore);
    await store.recalculate();

    expect(store.feedback()?.key).toBe('MEIO.UI.error.forbidden');
    expect(store.recalculating()).toBe(false);
  });

  it('approves only the selected pending proposals in bulk and reports the failures', async () => {
    api['bulkApproveTransfers'].mockReturnValue(
      of({ data: { approved: 1, failed: [{ id: 'c', reason: 'No stock.' }] } }),
    );
    const store = TestBed.inject(InventoryOptimizationStore);
    await store.loadTransfers();
    store.toggleTransfer('a', true);
    store.toggleTransfer('b', true);
    expect(store.approvable()).toEqual(['a']);

    await store.bulkApprove();

    expect(api['bulkApproveTransfers']).toHaveBeenCalledWith(['a']);
    expect(store.feedback()).toEqual(
      expect.objectContaining({
        type: 'warning',
        key: 'MEIO.UI.toast.bulkPartial',
        text: 'No stock.',
      }),
    );
    expect(store.selectedTransferIds()).toEqual([]);
  });

  it('approves and rejects one proposal and reloads the proposals and the parameters', async () => {
    api['approveTransfer'].mockReturnValue(of({ data: transfer('a', 'APPROVED') }));
    api['rejectTransfer'].mockReturnValue(of({ data: transfer('a', 'REJECTED') }));
    const store = TestBed.inject(InventoryOptimizationStore);

    await store.approveTransfer('a');
    expect(store.feedback()?.key).toBe('MEIO.UI.toast.approved');

    await store.rejectTransfer('a', '  too far ');
    expect(api['rejectTransfer']).toHaveBeenCalledWith('a', 'too far');
    expect(store.feedback()?.key).toBe('MEIO.UI.toast.rejected');
    expect(api['listParameters']).toHaveBeenCalled();
  });

  it('simulates after the pause of the slider without touching the policy', async () => {
    vi.useFakeTimers();
    api['simulate'].mockReturnValue(
      of({ data: { currency: 'CHF', delta_working_capital: 45000, quadrants: [] } }),
    );
    const store = TestBed.inject(InventoryOptimizationStore);
    await store.loadPolicies();

    store.setServiceLevel('AX', 98);
    store.setServiceLevel('AX', 99.5);
    expect(store.simulationLevels()?.AX).toBe(99.5);
    expect(store.simulationChanged()).toBe(true);
    expect(api['simulate']).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(SIMULATION_DELAY_MS);

    expect(api['simulate']).toHaveBeenCalledTimes(1);
    expect(api['simulate']).toHaveBeenCalledWith({
      warehouse_id: null,
      service_levels: expect.objectContaining({ AX: 99.5 }),
    });
    expect(store.simulation()?.delta_working_capital).toBe(45000);
    expect(api['savePolicy']).not.toHaveBeenCalled();
    expect(api['applySimulation']).not.toHaveBeenCalled();
  });

  it('applies the simulated levels to the policy and starts again from the stored policy', async () => {
    api['applySimulation'].mockReturnValue(of({ data: policy() }));
    const store = TestBed.inject(InventoryOptimizationStore);
    await store.loadPolicies();
    store.setServiceLevel('BY', 97);
    store.resetSimulation();
    expect(store.simulationLevels()?.BY).toBe(95);
    expect(store.simulationChanged()).toBe(false);

    store.setServiceLevel('BY', 97);
    await store.applySimulation();

    expect(api['applySimulation']).toHaveBeenCalledWith({
      warehouse_id: null,
      service_levels: expect.objectContaining({ BY: 97 }),
    });
    expect(store.feedback()?.key).toBe('MEIO.UI.toast.simulationApplied');
  });

  it('saves the policy and reloads it', async () => {
    api['savePolicy'].mockReturnValue(of({ data: policy() }));
    const store = TestBed.inject(InventoryOptimizationStore);

    const saved = await store.savePolicy({ warehouse_id: null } as never);

    expect(saved).toBe(true);
    expect(api['getPolicies']).toHaveBeenCalled();
    expect(store.feedback()?.key).toBe('MEIO.UI.toast.policySaved');
  });

  it('opens the items of a quadrant and the detail of a parameter row', async () => {
    api['listMatrixItems'].mockReturnValue(of({ data: [{ id: 'c-1' }], meta }));
    api['getParameter'].mockReturnValue(of({ data: { id: 'p-1', seasonality: [] } }));
    const store = TestBed.inject(InventoryOptimizationStore);

    await store.openQuadrant('AX', { page: 2 });
    expect(api['listMatrixItems']).toHaveBeenCalledWith(
      expect.objectContaining({ quadrant: 'AX', page: 2 }),
    );
    expect(store.matrixItems()).toHaveLength(1);

    await store.openQuadrant(null);
    expect(store.quadrant()).toBeNull();
    expect(store.matrixItems()).toEqual([]);

    await store.openDetail('p-1');
    expect(store.detail()?.id).toBe('p-1');
    store.closeDetail();
    expect(store.detail()).toBeNull();
  });
});
