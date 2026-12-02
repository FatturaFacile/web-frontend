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
  loan,
  schedule,
  simulation,
} from './debt-leasing.fixtures';
import { LoanSimulatorComponent } from './loan-simulator.component';
import { LoansStore } from './loans.store';

interface SimulatorApi {
  settle: (id: string) => Promise<void>;
  renegotiate: (id: string) => Promise<void>;
}

describe('LoanSimulatorComponent', () => {
  const api = {
    listLoans: vi.fn(),
    getLoan: vi.fn(),
    getLoanSchedule: vi.fn(),
    getLoanCompliance: vi.fn(),
    simulateLoan: vi.fn(),
    settleLoanEarly: vi.fn(),
    renegotiateLoan: vi.fn(),
  };
  const message = { success: vi.fn(), error: vi.fn() };

  const overlay = (selector: string) => document.body.querySelector<HTMLElement>(selector);

  const type = (selector: string, value: string) => {
    const input = overlay(selector) as HTMLInputElement;
    input.value = value;
    input.dispatchEvent(new Event('input'));
  };

  async function render(): Promise<ComponentFixture<LoanSimulatorComponent>> {
    const store = TestBed.inject(LoansStore);
    await store.open(loan.id);
    const fixture = TestBed.createComponent(LoanSimulatorComponent);
    fixture.componentRef.setInput('visible', true);
    await fixture.whenStable();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  async function simulate(fixture: ComponentFixture<LoanSimulatorComponent>): Promise<void> {
    type('#dl-sim-shift', '-100');
    type('#dl-sim-cost', '500');
    fixture.detectChanges();
    overlay('[data-test="simulate"]')?.click();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  beforeEach(() => {
    vi.clearAllMocks();
    Object.values(api).forEach((mock) => mock.mockReset());
    api.listLoans.mockReturnValue(of(envelope([loan], { total: 1 })));
    api.getLoan.mockReturnValue(of(envelope(loan)));
    api.getLoanSchedule.mockReturnValue(of(envelope(schedule)));
    api.getLoanCompliance.mockReturnValue(of(envelope(compliance)));
    api.simulateLoan.mockReturnValue(of(envelope(simulation)));
    TestBed.configureTestingModule({
      providers: [
        LoansStore,
        provideNzIcons(icons),
        { provide: DebtLeasingApiService, useValue: api },
        { provide: TranslateService, useValue: i18nStub() },
        { provide: NzMessageService, useValue: message },
        { provide: PermissionsService, useValue: { canWrite: () => true } },
      ],
    });
  });

  it('starts with the penalty of the contract and sends what the user typed to the simulation', async () => {
    const fixture = await render();

    expect((overlay('#dl-sim-penalty') as HTMLInputElement).value).toBe('1.0000');

    await simulate(fixture);

    expect(api.simulateLoan).toHaveBeenCalledTimes(1);
    const [id, payload] = api.simulateLoan.mock.calls[0];
    expect(id).toBe(loan.id);
    expect(payload).toMatchObject({
      penalty_percent: '1.0000',
      rate_shift_bps: '-100',
      renegotiation_cost: '500',
      new_rate_percent: null,
      new_remaining_installments: null,
    });
    expect(payload.target_date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('shows the early payoff breakdown: residual, accrued interest, penalty and total', async () => {
    const fixture = await render();
    await simulate(fixture);

    const payoff = overlay('[data-test="payoff"]')?.textContent ?? '';
    expect(payoff).toContain('100,000.00');
    expect(payoff).toContain('350.00');
    expect(payoff).toContain('1,000.00');
    expect(overlay('[data-test="total-payoff"]')?.textContent).toContain('101,350.00');
  });

  it('compares the current plan with the renegotiated one and shows the break-even', async () => {
    const fixture = await render();
    await simulate(fixture);

    const comparison = overlay('[data-test="comparison"]')?.textContent ?? '';
    expect(comparison).toContain('5,350.00');
    expect(comparison).toContain('5,275.00');
    expect(comparison).toContain('7,000.00');
    expect(comparison).toContain('5,500.00');
    expect(overlay('[data-test="next-installment"]')?.classList.contains('better')).toBe(true);
    expect(overlay('[data-test="break-even"]')?.textContent).toContain(
      'debtLeasing.simulator.breakEven',
    );
  });

  it('shows no comparison when only an early settlement was simulated', async () => {
    api.simulateLoan.mockReturnValue(of(envelope({ ...simulation, renegotiation: null })));
    const fixture = await render();
    await simulate(fixture);

    expect(overlay('[data-test="payoff"]')).not.toBeNull();
    expect(overlay('[data-test="comparison"]')).toBeNull();
    expect(overlay('[data-test="confirm-renegotiation"]')).toBeNull();
    expect(overlay('[data-test="confirm-settlement"]')).not.toBeNull();
  });

  it('confirms the early settlement with the payload that was simulated', async () => {
    api.settleLoanEarly.mockReturnValue(of(envelope({ loan, payoff: null })));
    const fixture = await render();
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);
    await simulate(fixture);

    await (fixture.componentInstance as unknown as SimulatorApi).settle(loan.id);

    expect(api.settleLoanEarly).toHaveBeenCalledWith(
      loan.id,
      expect.objectContaining({ rate_shift_bps: '-100', penalty_percent: '1.0000' }),
    );
    expect(message.success).toHaveBeenCalledWith('debtLeasing.message.loanSettled');
    expect(closed).toHaveBeenCalledTimes(1);
  });

  it('confirms the renegotiation and closes the drawer', async () => {
    api.renegotiateLoan.mockReturnValue(of(envelope({ loan, payoff: null })));
    const fixture = await render();
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);
    await simulate(fixture);

    await (fixture.componentInstance as unknown as SimulatorApi).renegotiate(loan.id);

    expect(api.renegotiateLoan).toHaveBeenCalledWith(
      loan.id,
      expect.objectContaining({ rate_shift_bps: '-100', renegotiation_cost: '500' }),
    );
    expect(message.success).toHaveBeenCalledWith('debtLeasing.message.loanRenegotiated');
    expect(closed).toHaveBeenCalledTimes(1);
  });
});
