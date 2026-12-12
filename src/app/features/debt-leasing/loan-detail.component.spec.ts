import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DebtLeasingApiService, PermissionsService, TranslateService } from '@core';
import { icons } from '../../icons-provider';
import {
  compliance,
  envelope,
  i18nStub,
  installment,
  loan,
  schedule,
  swissLoan,
} from './debt-leasing.fixtures';
import { LoanDetailComponent } from './loan-detail.component';
import { LoansStore } from './loans.store';

describe('LoanDetailComponent', () => {
  const api = {
    listLoans: vi.fn(),
    getLoan: vi.fn(),
    getLoanSchedule: vi.fn(),
    getLoanCompliance: vi.fn(),
    postLoanInstallment: vi.fn(),
    payLoanInstallment: vi.fn(),
    generateLoanSchedule: vi.fn(),
    activateLoan: vi.fn(),
    computeRolDeductibility: vi.fn(),
  };
  const message = { success: vi.fn(), error: vi.fn() };
  let canWrite: boolean;

  /** The drawer renders in an overlay outside the fixture. */
  const overlay = (selector: string) => document.body.querySelector<HTMLElement>(selector);
  const overlayAll = (selector: string) => document.body.querySelectorAll<HTMLElement>(selector);

  async function render(selected = loan): Promise<ComponentFixture<LoanDetailComponent>> {
    api.getLoan.mockReturnValue(of(envelope(selected)));
    const store = TestBed.inject(LoansStore);
    await store.open(selected.id);
    const fixture = TestBed.createComponent(LoanDetailComponent);
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
    return fixture;
  }

  beforeEach(() => {
    vi.clearAllMocks();
    Object.values(api).forEach((mock) => mock.mockReset());
    canWrite = true;
    api.listLoans.mockReturnValue(of(envelope([loan], { total: 1 })));
    api.getLoanSchedule.mockReturnValue(of(envelope(schedule)));
    api.getLoanCompliance.mockReturnValue(of(envelope(compliance)));
    TestBed.configureTestingModule({
      providers: [
        LoansStore,
        provideNzIcons(icons),
        { provide: DebtLeasingApiService, useValue: api },
        { provide: TranslateService, useValue: i18nStub() },
        { provide: NzMessageService, useValue: message },
        { provide: PermissionsService, useValue: { canWrite: () => canWrite } },
      ],
    });
  });

  it('shows the amortization schedule with the status of every installment and the usury badge', async () => {
    await render();

    expect(overlayAll('[data-test="schedule"] tbody tr:not([nz-table-measure-row]):not([nz-table-fixed-row])')).toHaveLength(4);
    expect(overlay('[data-test="installment-1"]')?.textContent).toContain(
      'debtLeasing.enum.installmentStatus.paid',
    );
    expect(overlay('[data-test="installment-3"]')?.textContent).toContain('5,120.00');
    expect(overlay('[data-test="usury-badge"]')?.textContent).toContain(
      'debtLeasing.finding.usury_threshold_respected',
    );
    expect(overlay('[data-test="taeg"]')?.textContent).toContain('4.3000 %');
    expect(overlay('[data-test="rol-widget"]')).not.toBeNull();
  });

  it('offers to post only the next scheduled installment and to mark only a posted one as paid', async () => {
    await render();

    expect(overlay('[data-test="installment-3"] [data-test="post-installment"]')).not.toBeNull();
    expect(overlay('[data-test="installment-4"] [data-test="post-installment"]')).toBeNull();
    expect(overlay('[data-test="installment-2"] [data-test="mark-paid"]')).not.toBeNull();
    expect(overlay('[data-test="installment-1"] [data-test="mark-paid"]')).toBeNull();
  });

  it('posts an installment to the Prima Nota with one click and tells the user', async () => {
    api.postLoanInstallment.mockReturnValue(of(envelope(installment(3))));
    const fixture = await render();

    overlay('[data-test="installment-3"] [data-test="post-installment"]')?.click();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(api.postLoanInstallment).toHaveBeenCalledWith(loan.id, { installment_number: 3 });
    expect(message.success).toHaveBeenCalledWith('debtLeasing.message.installmentPosted');
  });

  it('marks a posted installment as paid', async () => {
    api.payLoanInstallment.mockReturnValue(of(envelope(installment(2))));
    const fixture = await render();

    overlay('[data-test="installment-2"] [data-test="mark-paid"]')?.click();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(api.payLoanInstallment).toHaveBeenCalledWith(loan.id, 2, undefined);
  });

  it('recalculates the plan from the toolbar', async () => {
    api.generateLoanSchedule.mockReturnValue(of(envelope(loan)));
    const fixture = await render();

    overlay('[data-test="recalculate"]')?.click();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(api.generateLoanSchedule).toHaveBeenCalledWith(loan.id);
  });

  it('hides the write actions from a read-only user', async () => {
    canWrite = false;
    await render();

    expect(overlay('[data-test="loan-actions"]')).toBeNull();
    expect(overlay('[data-test="post-installment"]')).toBeNull();
    expect(overlay('[data-test="mark-paid"]')).toBeNull();
  });

  it('shows no Art. 96 TUIR widget for a Swiss mortgage', async () => {
    api.getLoanCompliance.mockReturnValue(of(envelope({ ...compliance, findings: [] })));
    await render(swissLoan);

    expect(overlay('[data-test="rol-widget"]')).toBeNull();
    expect(overlay('[data-test="usury-badge"]')).toBeNull();
  });

  it('lists the legal violations the compliance reports', async () => {
    api.getLoanCompliance.mockReturnValue(
      of(envelope({ ...compliance, findings: [], violations: ['invalid_duration'] })),
    );
    await render();

    expect(overlay('[data-test="violations-alert"]')).not.toBeNull();
  });
});
