import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DebtLeasingApiService } from '@core';
import {
  compliance,
  envelope,
  installment,
  loan,
  schedule,
  simulation,
} from './debt-leasing.fixtures';
import { LoansStore } from './loans.store';

describe('LoansStore', () => {
  const api = {
    listLoans: vi.fn(),
    getLoan: vi.fn(),
    getLoanSchedule: vi.fn(),
    getLoanCompliance: vi.fn(),
    createLoan: vi.fn(),
    updateLoan: vi.fn(),
    deleteLoan: vi.fn(),
    activateLoan: vi.fn(),
    generateLoanSchedule: vi.fn(),
    postLoanInstallment: vi.fn(),
    payLoanInstallment: vi.fn(),
    simulateLoan: vi.fn(),
    settleLoanEarly: vi.fn(),
    renegotiateLoan: vi.fn(),
    computeRolDeductibility: vi.fn(),
  };
  let store: InstanceType<typeof LoansStore>;

  const refusal = (code: string, context: Record<string, unknown> = {}) =>
    throwError(
      () => new HttpErrorResponse({ status: 422, error: { code, detail: code, context } }),
    );

  beforeEach(() => {
    Object.values(api).forEach((mock) => mock.mockReset());
    api.listLoans.mockReturnValue(of(envelope([loan], { total: 1 })));
    api.getLoan.mockReturnValue(of(envelope(loan)));
    api.getLoanSchedule.mockReturnValue(of(envelope(schedule)));
    api.getLoanCompliance.mockReturnValue(of(envelope(compliance)));
    TestBed.configureTestingModule({
      providers: [LoansStore, { provide: DebtLeasingApiService, useValue: api }],
    });
    store = TestBed.inject(LoansStore);
  });

  it('lists the loans with the filters and the page of the user', async () => {
    await store.load({ status: 'active', loan_type: 'mortgage_it', page: 2 });

    expect(api.listLoans).toHaveBeenCalledWith({
      status: 'active',
      loan_type: 'mortgage_it',
      page: 2,
    });
    expect(store.loans()).toHaveLength(1);
    expect(store.meta()?.total).toBe(1);
  });

  it('opens a loan with its schedule and its compliance findings, and finds the next installment to post', async () => {
    await store.open(loan.id);

    expect(store.selected()?.code).toBe('MUT-2026-01');
    expect(store.schedule()).toHaveLength(4);
    expect(store.compliance()?.findings[0].code).toBe('usury_threshold_respected');
    expect(store.nextToPost()?.installment_number).toBe(3);
    expect(store.canChangeTerms()).toBe(false);
  });

  it('allows changing the terms while no installment is posted', async () => {
    api.getLoanSchedule.mockReturnValue(of(envelope([installment(1), installment(2)])));

    await store.open(loan.id);

    expect(store.canChangeTerms()).toBe(true);
  });

  it('keeps the loan open without the compliance when it cannot be read', async () => {
    api.getLoanCompliance.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 500 })));

    await store.open(loan.id);

    expect(store.selected()).not.toBeNull();
    expect(store.compliance()).toBeNull();
    expect(store.error()).toBeNull();
  });

  it('creates a loan and reloads the list; a refusal comes back with the violations', async () => {
    api.createLoan.mockReturnValue(of(envelope(loan)));
    const created = await store.save({ code: 'X' } as never);

    expect(created.ok).toBe(true);
    expect(created.id).toBe(loan.id);
    expect(api.listLoans).toHaveBeenCalledTimes(1);

    api.createLoan.mockReturnValue(
      refusal('loan_rules_violated', {
        violations: ['invalid_duration'],
        codes: 'invalid_duration',
      }),
    );
    const refused = await store.save({ code: 'Y' } as never);

    expect(refused.ok).toBe(false);
    expect(refused.id).toBeNull();
    expect(refused.errorKey).toBe('debtLeasing.error.loan_rules_violated');
    expect(refused.violations).toEqual(['invalid_duration']);
    expect(store.saving()).toBe(false);
  });

  it('updates an existing loan', async () => {
    api.updateLoan.mockReturnValue(of(envelope(loan)));

    await store.save({ code: 'X' } as never, loan.id);

    expect(api.updateLoan).toHaveBeenCalledWith(loan.id, { code: 'X' });
    expect(api.createLoan).not.toHaveBeenCalled();
  });

  it('posts the next installment and refreshes the open loan', async () => {
    api.postLoanInstallment.mockReturnValue(of(envelope(installment(3))));
    await store.open(loan.id);

    const outcome = await store.post(loan.id);

    expect(outcome.ok).toBe(true);
    expect(api.postLoanInstallment).toHaveBeenCalledWith(loan.id, {});
    expect(api.getLoanSchedule).toHaveBeenCalledTimes(2);

    await store.post(loan.id, 4);
    expect(api.postLoanInstallment).toHaveBeenLastCalledWith(loan.id, { installment_number: 4 });
  });

  it('maps an out-of-order posting to its error key with the parameters', async () => {
    api.postLoanInstallment.mockReturnValue(
      refusal('previous_installments_unposted', { number: 4, expected: 3 }),
    );

    const outcome = await store.post(loan.id, 4);

    expect(outcome.errorKey).toBe('debtLeasing.error.previous_installments_unposted');
    expect(outcome.params).toEqual({ number: 4, expected: 3 });
  });

  it('marks an installment as paid', async () => {
    api.payLoanInstallment.mockReturnValue(of(envelope(installment(2))));

    const outcome = await store.markPaid(loan.id, 2, '2026-03-01');

    expect(outcome.ok).toBe(true);
    expect(api.payLoanInstallment).toHaveBeenCalledWith(loan.id, 2, '2026-03-01');
  });

  it('activates and recalculates', async () => {
    api.activateLoan.mockReturnValue(of(envelope(loan)));
    api.generateLoanSchedule.mockReturnValue(of(envelope(loan)));

    expect((await store.activate(loan.id)).ok).toBe(true);
    expect((await store.generate(loan.id)).ok).toBe(true);
  });

  it('simulates without writing, keeps the result and clears it on request', async () => {
    api.simulateLoan.mockReturnValue(of(envelope(simulation)));

    const outcome = await store.simulate(loan.id, {
      target_date: '2026-06-01',
      rate_shift_bps: '-100',
    });

    expect(outcome.ok).toBe(true);
    expect(store.simulation()?.early_settlement.total_payoff).toBe('101350.00');
    expect(api.getLoanSchedule).not.toHaveBeenCalled();

    store.clearSimulation();
    expect(store.simulation()).toBeNull();
  });

  it('drops the simulation and reports the refusal of a failed simulation', async () => {
    api.simulateLoan.mockReturnValue(refusal('schedule_missing'));

    const outcome = await store.simulate(loan.id, { target_date: '2026-06-01' });

    expect(outcome.errorKey).toBe('debtLeasing.error.schedule_missing');
    expect(store.simulation()).toBeNull();
  });

  it('confirms an early settlement or a renegotiation, clears the simulation and reloads the loan', async () => {
    api.simulateLoan.mockReturnValue(of(envelope(simulation)));
    api.settleLoanEarly.mockReturnValue(of(envelope({ loan, payoff: null })));
    api.renegotiateLoan.mockReturnValue(of(envelope({ loan, payoff: null })));
    await store.open(loan.id);
    await store.simulate(loan.id, { target_date: '2026-06-01' });

    const settled = await store.settle(loan.id, { target_date: '2026-06-01' });
    expect(settled.ok).toBe(true);
    expect(store.simulation()).toBeNull();
    expect(api.settleLoanEarly).toHaveBeenCalledWith(loan.id, { target_date: '2026-06-01' });

    await store.simulate(loan.id, { target_date: '2026-06-01', new_rate_percent: '3.2' });
    const renegotiated = await store.renegotiate(loan.id, {
      target_date: '2026-06-01',
      new_rate_percent: '3.2',
    });
    expect(renegotiated.ok).toBe(true);
    expect(store.simulation()).toBeNull();
  });

  it('keeps the simulation when the confirmation is refused', async () => {
    api.simulateLoan.mockReturnValue(of(envelope(simulation)));
    api.settleLoanEarly.mockReturnValue(
      refusal('unposted_installments_before_date', { number: 3 }),
    );
    await store.simulate(loan.id, { target_date: '2026-06-01' });

    const outcome = await store.settle(loan.id, { target_date: '2026-06-01' });

    expect(outcome.ok).toBe(false);
    expect(store.simulation()).not.toBeNull();
  });

  it('deletes a draft and closes the drawer', async () => {
    api.deleteLoan.mockReturnValue(of(envelope(null)));
    await store.open(loan.id);

    const outcome = await store.remove(loan.id);

    expect(outcome.ok).toBe(true);
    expect(store.selected()).toBeNull();
  });

  it('computes the Art. 96 TUIR deductibility', async () => {
    const result = {
      years: [
        {
          fiscal_year: 2026,
          rol: '100000.00',
          rol_capacity: '30000.00',
          interest_expense: '35000.00',
          interest_income: '0.00',
          opening_excess_interest: '0.00',
          surplus_used: '0.00',
          deductible_interest: '30000.00',
          non_deductible_interest: '5000.00',
          closing_excess_interest: '5000.00',
          surplus_generated: '0.00',
          closing_surplus: '0.00',
        },
      ],
      scheduled_interest: { '2026': '35000.00' },
    };
    api.computeRolDeductibility.mockReturnValue(of(envelope(result)));

    const outcome = await store.computeRol({ years: [{ fiscal_year: 2026, rol: '100000' }] });

    expect(outcome.ok).toBe(true);
    expect(store.rol()?.years[0].deductible_interest).toBe('30000.00');
    expect(store.rol()?.years[0].closing_excess_interest).toBe('5000.00');
  });

  it('maps a failed list to the key of its code', async () => {
    api.listLoans.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 403 })));

    await store.load();

    expect(store.error()).toBe('debtLeasing.error.generic');
    expect(store.loading()).toBe(false);
  });
});
