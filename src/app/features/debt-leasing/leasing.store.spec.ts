import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DebtLeasingApiService } from '@core';
import { envelope, installment, lease, maxicanone, nota } from './debt-leasing.fixtures';
import { LeasingStore } from './leasing.store';

describe('LeasingStore', () => {
  const api = {
    listLeasing: vi.fn(),
    getLeasing: vi.fn(),
    getLeasingSchedule: vi.fn(),
    getLeasingMaxicanone: vi.fn(),
    getNotaIntegrativa: vi.fn(),
    createLeasing: vi.fn(),
    updateLeasing: vi.fn(),
    deleteLeasing: vi.fn(),
    closeLeasing: vi.fn(),
    generateLeasingSchedule: vi.fn(),
    postLeasingInstallment: vi.fn(),
    payLeasingInstallment: vi.fn(),
  };
  let store: InstanceType<typeof LeasingStore>;

  beforeEach(() => {
    Object.values(api).forEach((mock) => mock.mockReset());
    api.listLeasing.mockReturnValue(of(envelope([lease], { total: 1 })));
    api.getLeasing.mockReturnValue(of(envelope(lease)));
    api.getLeasingSchedule.mockReturnValue(of(envelope([installment(1), installment(2)])));
    api.getLeasingMaxicanone.mockReturnValue(of(envelope(maxicanone)));
    api.getNotaIntegrativa.mockReturnValue(of(envelope(nota)));
    TestBed.configureTestingModule({
      providers: [LeasingStore, { provide: DebtLeasingApiService, useValue: api }],
    });
    store = TestBed.inject(LeasingStore);
  });

  it('lists the contracts and opens one with its schedule and its maxicanone deferral', async () => {
    await store.load({ status: 'active' });
    await store.open(lease.id);

    expect(api.listLeasing).toHaveBeenCalledWith({ status: 'active' });
    expect(store.contracts()).toHaveLength(1);
    expect(store.selected()?.implicit_interest_rate_tir).toBe('3.1000');
    expect(store.schedule()).toHaveLength(2);
    expect(store.maxicanone()?.rows.map((row) => row.fiscal_year)).toEqual([2026, 2027]);
  });

  it('loads the Nota Integrativa for a fiscal year and a tax rate', async () => {
    await store.loadNota({ fiscal_year: 2026, tax_rate_percent: '27.9' });

    expect(api.getNotaIntegrativa).toHaveBeenCalledWith({
      fiscal_year: 2026,
      tax_rate_percent: '27.9',
    });
    expect(store.nota()?.contracts[0].rows).toHaveLength(2);
    expect(store.notaFilters()).toEqual({ fiscal_year: 2026, tax_rate_percent: '27.9' });
  });

  it('starts the Nota Integrativa at the 24 percent default tax rate', async () => {
    await store.loadNota();

    expect(api.getNotaIntegrativa).toHaveBeenCalledWith({ tax_rate_percent: '24' });
  });

  it('posts the maxicanone deferral of a fiscal year without posting an installment', async () => {
    api.postLeasingInstallment.mockReturnValue(
      of(envelope({ installment: null, maxicanone: null })),
    );
    await store.open(lease.id);

    const outcome = await store.postDeferral(lease.id, 2027);

    expect(outcome.ok).toBe(true);
    expect(api.postLeasingInstallment).toHaveBeenCalledWith(lease.id, {
      post_installment: false,
      post_maxicanone_deferral: true,
      fiscal_year: 2027,
    });
    expect(api.getLeasingMaxicanone).toHaveBeenCalledTimes(2);
  });

  it('reports the refusal of a deferral posted out of order', async () => {
    api.postLeasingInstallment.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 422,
            error: { code: 'maxicanone_previous_year_missing', context: { year: 2026 } },
          }),
      ),
    );

    const outcome = await store.postDeferral(lease.id, 2028);

    expect(outcome.errorKey).toBe('debtLeasing.error.maxicanone_previous_year_missing');
    expect(outcome.params).toEqual({ year: 2026 });
  });

  it('saves, closes and deletes a contract', async () => {
    api.createLeasing.mockReturnValue(of(envelope(lease)));
    api.updateLeasing.mockReturnValue(of(envelope(lease)));
    api.closeLeasing.mockReturnValue(of(envelope({ ...lease, status: 'redeemed' })));
    api.deleteLeasing.mockReturnValue(of(envelope(null)));

    expect((await store.save({ contract_number: 'X' } as never)).ok).toBe(true);
    expect((await store.save({ contract_number: 'X' } as never, lease.id)).ok).toBe(true);
    expect(api.updateLeasing).toHaveBeenCalledWith(lease.id, { contract_number: 'X' });

    expect((await store.closeContract(lease.id, 'redeemed')).ok).toBe(true);
    expect(api.closeLeasing).toHaveBeenCalledWith(lease.id, 'redeemed');

    await store.open(lease.id);
    expect((await store.remove(lease.id)).ok).toBe(true);
    expect(store.selected()).toBeNull();
  });

  it('posts and pays installments', async () => {
    api.postLeasingInstallment.mockReturnValue(
      of(envelope({ installment: installment(1), maxicanone: null })),
    );
    api.payLeasingInstallment.mockReturnValue(of(envelope(installment(1))));
    api.generateLeasingSchedule.mockReturnValue(of(envelope([installment(1), installment(2)])));

    expect((await store.post(lease.id, 1)).ok).toBe(true);
    expect(api.postLeasingInstallment).toHaveBeenCalledWith(lease.id, { installment_number: 1 });
    expect((await store.markPaid(lease.id, 1)).ok).toBe(true);
    expect((await store.generate(lease.id)).ok).toBe(true);
  });
});
