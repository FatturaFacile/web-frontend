import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CollectionRemittancesApiService, TreasuryApiService } from '@core';
import { WorkbenchStore } from './workbench.store';

describe('WorkbenchStore', () => {
  const api = {
    getDictionary: vi.fn(),
    getCreditLinesDashboard: vi.fn(),
    listCreditLines: vi.fn(),
    getEligibleInstallments: vi.fn(),
    simulateRemittance: vi.fn(),
    createRemittance: vi.fn(),
    createAdvanceOrFactoring: vi.fn(),
  };
  const treasury = { getBankAccounts: vi.fn() };

  const installments = [
    { installment_id: 'i1', open_amount: '100.10', valid: true },
    { installment_id: 'i2', open_amount: '50.20', valid: true },
    { installment_id: 'i3', open_amount: '10.00', valid: false },
  ];

  beforeEach(() => {
    vi.resetAllMocks();
    api.getDictionary.mockReturnValue(of({ data: { batch_types: ['riba'] } }));
    api.getCreditLinesDashboard.mockReturnValue(of({ data: [] }));
    api.listCreditLines.mockReturnValue(of({ data: [{ id: 'l1', company_bank_account_id: 'bank2' }] }));
    api.getEligibleInstallments.mockReturnValue(of({ data: installments }));
    treasury.getBankAccounts.mockReturnValue(
      of({
        data: [
          { id: 'bank1', is_active: true, is_default: false },
          { id: 'bank2', is_active: true, is_default: true },
          { id: 'bank3', is_active: false, is_default: false },
        ],
      }),
    );
    TestBed.configureTestingModule({
      providers: [
        WorkbenchStore,
        { provide: CollectionRemittancesApiService, useValue: api },
        { provide: TreasuryApiService, useValue: treasury },
      ],
    });
  });

  it('starts on the first batch type and the default active bank, and reads the receivables', async () => {
    const store = TestBed.inject(WorkbenchStore);

    await store.init();

    expect(store.batchType()).toBe('riba');
    expect(store.bankAccountId()).toBe('bank2');
    expect(store.banks().map((bank) => bank.id)).toEqual(['bank1', 'bank2']);
    expect(store.rows()).toHaveLength(3);
  });

  it('totals the selection in cents and counts the invalid rows in it', async () => {
    const store = TestBed.inject(WorkbenchStore);
    await store.init();

    store.toggle('i1', true);
    store.toggle('i2', true);
    store.toggle('i3', true);
    store.toggle('i1', true);

    expect(store.selectedIds()).toEqual(['i1', 'i2', 'i3']);
    expect(store.selectedTotal()).toBe('160.30');
    expect(store.invalidSelected()).toBe(1);

    store.toggle('i3', false);
    expect(store.invalidSelected()).toBe(0);
  });

  it('selects only the valid rows and clears the selection', async () => {
    const store = TestBed.inject(WorkbenchStore);
    await store.init();

    store.selectAllValid(true);
    expect(store.selectedIds()).toEqual(['i1', 'i2']);

    store.selectAllValid(false);
    expect(store.selectedIds()).toEqual([]);
  });

  it('empties the selection when a filter changes the receivables', async () => {
    const store = TestBed.inject(WorkbenchStore);
    await store.init();
    store.toggle('i1', true);

    await store.setFilters({ dueTo: '2027-01-31' });

    expect(store.selectedIds()).toEqual([]);
    expect(api.getEligibleInstallments).toHaveBeenLastCalledWith(expect.objectContaining({ due_to: '2027-01-31' }));
  });

  it('does not call the API to simulate or create without a selection', async () => {
    const store = TestBed.inject(WorkbenchStore);
    await store.init();

    expect((await store.simulate()).ok).toBe(true);
    expect((await store.create()).batch).toBeNull();

    expect(api.simulateRemittance).not.toHaveBeenCalled();
    expect(api.createRemittance).not.toHaveBeenCalled();
  });

  it('simulates with the credit line of the bank and drops the simulation when a field changes', async () => {
    api.simulateRemittance.mockReturnValue(of({ data: { total: '150.30' } }));
    const store = TestBed.inject(WorkbenchStore);
    await store.init();
    store.toggle('i1', true);

    await store.simulate();

    expect(api.simulateRemittance).toHaveBeenCalledWith(
      expect.objectContaining({ bank_credit_line_id: 'l1', installment_ids: ['i1'], factor_name: null }),
    );
    expect(store.simulation()).toEqual({ total: '150.30' });

    store.setField({ factorName: 'Factor SpA' });
    expect(store.simulation()).toBeNull();
  });

  it('creates a plain remittance, then refreshes the castelletto and the receivables', async () => {
    api.createRemittance.mockReturnValue(of({ data: { id: 'b1' } }));
    const store = TestBed.inject(WorkbenchStore);
    await store.init();
    store.toggle('i1', true);

    const result = await store.create();

    expect(result.outcome.ok).toBe(true);
    expect(result.batch).toEqual({ id: 'b1' });
    expect(api.createAdvanceOrFactoring).not.toHaveBeenCalled();
    expect(api.getCreditLinesDashboard).toHaveBeenCalledTimes(2);
    expect(store.selectedIds()).toEqual([]);
    expect(store.creating()).toBe(false);
  });
});
