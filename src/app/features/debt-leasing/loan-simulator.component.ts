import { Component, effect, inject, input, output, signal, untracked } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { DlSimulationPayload, PermissionsService, TranslateService } from '@core';
import { AppMoneyPipe, TranslatePipe } from '@shared';
import {
  asNumber,
  blankToNull,
  DEBT_LEASING_MODULE,
  DlOutcome,
  todayIso,
} from './debt-leasing.util';
import { LoansStore } from './loans.store';
import { OutcomeAlertComponent } from './outcome-alert.component';

/**
 * Rate update / early settlement / renegotiation simulator of a loan. Nothing is written until the user confirms: the simulation
 * shows the early payoff (residual, accrued interest, penalty) and the current plan next to the renegotiated one with the
 * break-even in installments.
 */
@Component({
  selector: 'app-dl-loan-simulator',
  imports: [
    AppMoneyPipe,
    NzButtonModule,
    NzDrawerModule,
    NzInputModule,
    NzPopconfirmModule,
    OutcomeAlertComponent,
    ReactiveFormsModule,
    TranslatePipe,
  ],
  styleUrl: './debt-leasing.scss',
  template: `
    <nz-drawer
      [nzVisible]="visible()"
      [nzWidth]="640"
      [nzTitle]="'debtLeasing.simulator.title' | translate"
      (nzOnClose)="closed.emit()"
    >
      <ng-container *nzDrawerContent>
        @if (store.selected(); as loan) {
          <p class="muted">{{ 'debtLeasing.simulator.hint' | translate }}</p>

          <app-dl-outcome-alert [outcome]="outcome()" (dismissed)="outcome.set(null)" />

          <form [formGroup]="form" autocomplete="off" (ngSubmit)="simulate()">
            <div class="form-grid">
              <label class="field" for="dl-sim-date">
                <span>{{ 'debtLeasing.simulator.targetDate' | translate }}</span>
                <input nz-input id="dl-sim-date" type="date" formControlName="target_date" />
              </label>
              <label class="field" for="dl-sim-penalty">
                <span>{{ 'debtLeasing.field.penaltyPercent' | translate }}</span>
                <input
                  nz-input
                  id="dl-sim-penalty"
                  inputmode="decimal"
                  formControlName="penalty_percent"
                />
              </label>
              <label class="field" for="dl-sim-shift">
                <span>{{ 'debtLeasing.simulator.rateShiftBps' | translate }}</span>
                <input
                  nz-input
                  id="dl-sim-shift"
                  inputmode="decimal"
                  formControlName="rate_shift_bps"
                />
              </label>
              <label class="field" for="dl-sim-rate">
                <span>{{ 'debtLeasing.simulator.newRate' | translate }}</span>
                <input
                  nz-input
                  id="dl-sim-rate"
                  inputmode="decimal"
                  formControlName="new_rate_percent"
                />
              </label>
              <label class="field" for="dl-sim-installments">
                <span>{{ 'debtLeasing.simulator.remainingInstallments' | translate }}</span>
                <input
                  nz-input
                  id="dl-sim-installments"
                  inputmode="numeric"
                  formControlName="new_remaining_installments"
                />
              </label>
              <label class="field" for="dl-sim-cost">
                <span>{{ 'debtLeasing.simulator.renegotiationCost' | translate }}</span>
                <input
                  nz-input
                  id="dl-sim-cost"
                  inputmode="decimal"
                  formControlName="renegotiation_cost"
                />
              </label>
            </div>
            <p>
              <button
                nz-button
                nzType="primary"
                type="submit"
                data-test="simulate"
                [disabled]="form.invalid"
                [nzLoading]="store.saving()"
              >
                {{ 'debtLeasing.action.simulate' | translate }}
              </button>
            </p>
          </form>

          @if (store.simulation(); as simulation) {
            <h4 class="section-title">{{ 'debtLeasing.simulator.earlyPayoff' | translate }}</h4>
            <div class="payoff" data-test="payoff">
              <span>{{ 'debtLeasing.simulator.residual' | translate }}</span>
              <span class="num">{{
                simulation.early_settlement.residual_principal | appMoney: simulation.currency
              }}</span>
              <span>{{ 'debtLeasing.simulator.accruedInterest' | translate }}</span>
              <span class="num">{{
                simulation.early_settlement.accrued_interest | appMoney: simulation.currency
              }}</span>
              <span>{{
                'debtLeasing.simulator.penalty'
                  | translate: { percent: simulation.early_settlement.penalty_percent }
              }}</span>
              <span class="num">{{
                simulation.early_settlement.penalty_amount | appMoney: simulation.currency
              }}</span>
              <span class="payoff-total">{{
                'debtLeasing.simulator.totalPayoff' | translate
              }}</span>
              <span class="payoff-total num" data-test="total-payoff">{{
                simulation.early_settlement.total_payoff | appMoney: simulation.currency
              }}</span>
              <span>{{ 'debtLeasing.simulator.interestAvoided' | translate }}</span>
              <span class="num">{{
                simulation.early_settlement.future_interest_avoided | appMoney: simulation.currency
              }}</span>
            </div>
            @if (canWrite) {
              <p>
                <button
                  nz-button
                  nzDanger
                  type="button"
                  data-test="confirm-settlement"
                  nz-popconfirm
                  [nzPopconfirmTitle]="'debtLeasing.confirm.settle' | translate"
                  [nzLoading]="store.saving()"
                  (nzOnConfirm)="settle(loan.id)"
                >
                  {{ 'debtLeasing.action.confirmSettlement' | translate }}
                </button>
              </p>
            }

            @if (simulation.renegotiation; as renegotiation) {
              <h4 class="section-title">
                {{
                  'debtLeasing.simulator.comparison'
                    | translate
                      : {
                          from: simulation.current_rate_percent,
                          to: renegotiation.new_rate_percent,
                        }
                }}
              </h4>
              <div class="compare" data-test="comparison" role="table">
                <span class="compare-head" role="columnheader"></span>
                <span class="compare-head num" role="columnheader">{{
                  'debtLeasing.simulator.current' | translate
                }}</span>
                <span class="compare-head num" role="columnheader">{{
                  'debtLeasing.simulator.renegotiated' | translate
                }}</span>

                <span role="rowheader">{{
                  'debtLeasing.simulator.nextInstallment' | translate
                }}</span>
                <span class="num">{{
                  renegotiation.current.next_installment | appMoney: simulation.currency
                }}</span>
                <span
                  class="num"
                  [class.better]="saves(renegotiation.installment_delta)"
                  data-test="next-installment"
                  >{{
                    renegotiation.renegotiated.next_installment | appMoney: simulation.currency
                  }}</span
                >

                <span role="rowheader">{{
                  'debtLeasing.simulator.totalInterest' | translate
                }}</span>
                <span class="num">{{
                  renegotiation.current.total_interest | appMoney: simulation.currency
                }}</span>
                <span class="num" [class.better]="saves(renegotiation.interest_delta)">{{
                  renegotiation.renegotiated.total_interest | appMoney: simulation.currency
                }}</span>

                <span role="rowheader">{{ 'debtLeasing.simulator.totalPaid' | translate }}</span>
                <span class="num">{{
                  renegotiation.current.total_paid | appMoney: simulation.currency
                }}</span>
                <span class="num">{{
                  renegotiation.renegotiated.total_paid | appMoney: simulation.currency
                }}</span>

                <span role="rowheader">{{ 'debtLeasing.simulator.installments' | translate }}</span>
                <span class="num">{{ renegotiation.current.installments }}</span>
                <span class="num">{{ renegotiation.renegotiated.installments }}</span>
              </div>
              <p data-test="break-even">
                @if (renegotiation.break_even_installments !== null) {
                  {{
                    'debtLeasing.simulator.breakEven'
                      | translate: { count: renegotiation.break_even_installments }
                  }}
                } @else {
                  {{ 'debtLeasing.simulator.noBreakEven' | translate }}
                }
              </p>
              @if (canWrite) {
                <p>
                  <button
                    nz-button
                    nzType="primary"
                    type="button"
                    data-test="confirm-renegotiation"
                    nz-popconfirm
                    [nzPopconfirmTitle]="'debtLeasing.confirm.renegotiate' | translate"
                    [nzLoading]="store.saving()"
                    (nzOnConfirm)="renegotiate(loan.id)"
                  >
                    {{ 'debtLeasing.action.confirmRenegotiation' | translate }}
                  </button>
                </p>
              }
            }
          }
        }
      </ng-container>
    </nz-drawer>
  `,
})
export class LoanSimulatorComponent {
  readonly visible = input(false);
  readonly closed = output<void>();

  protected readonly store = inject(LoansStore);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(TranslateService);
  protected readonly canWrite = inject(PermissionsService).canWrite(DEBT_LEASING_MODULE);

  protected readonly outcome = signal<DlOutcome | null>(null);

  protected readonly form = inject(NonNullableFormBuilder).group({
    target_date: [todayIso(), Validators.required],
    penalty_percent: [''],
    rate_shift_bps: [''],
    new_rate_percent: [''],
    new_remaining_installments: [''],
    renegotiation_cost: [''],
  });

  /** What was simulated: the confirmations send exactly this, so what the user confirms is what they saw. */
  private simulated: DlSimulationPayload | null = null;

  constructor() {
    effect(() => {
      if (this.visible()) {
        const penalty = this.store.selected()?.early_settlement_penalty_percent ?? '';
        untracked(() => {
          this.form.reset({
            target_date: todayIso(),
            penalty_percent: penalty,
            rate_shift_bps: '',
            new_rate_percent: '',
            new_remaining_installments: '',
            renegotiation_cost: '',
          });
          this.outcome.set(null);
          this.simulated = null;
          this.store.clearSimulation();
        });
      }
    });
  }

  /** A negative delta is a saving for the borrower. */
  protected saves(delta: string): boolean {
    return asNumber(delta) < 0;
  }

  protected payload(): DlSimulationPayload {
    const raw = this.form.getRawValue();
    const installments = Number(raw.new_remaining_installments);
    return {
      target_date: raw.target_date,
      penalty_percent: blankToNull(raw.penalty_percent),
      new_rate_percent: blankToNull(raw.new_rate_percent),
      rate_shift_bps: blankToNull(raw.rate_shift_bps),
      new_remaining_installments:
        raw.new_remaining_installments.trim() !== '' && Number.isFinite(installments)
          ? Math.trunc(installments)
          : null,
      renegotiation_cost: blankToNull(raw.renegotiation_cost),
    };
  }

  protected async simulate(): Promise<void> {
    const loan = this.store.selected();
    if (loan === null || this.form.invalid) {
      return;
    }
    const payload = this.payload();
    const outcome = await this.store.simulate(loan.id, payload);
    this.simulated = outcome.ok ? payload : null;
    this.outcome.set(outcome.ok ? null : outcome);
  }

  protected async settle(id: string): Promise<void> {
    await this.confirm(
      this.store.settle(id, this.simulated ?? this.payload()),
      'debtLeasing.message.loanSettled',
    );
  }

  protected async renegotiate(id: string): Promise<void> {
    await this.confirm(
      this.store.renegotiate(id, this.simulated ?? this.payload()),
      'debtLeasing.message.loanRenegotiated',
    );
  }

  private async confirm(call: Promise<DlOutcome>, successKey: string): Promise<void> {
    const outcome = await call;
    if (outcome.ok) {
      this.message.success(this.i18n.instant(successKey));
      this.closed.emit();
    } else {
      this.outcome.set(outcome);
    }
  }
}
