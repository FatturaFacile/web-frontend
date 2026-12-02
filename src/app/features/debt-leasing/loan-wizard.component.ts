import {
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzStepsModule } from 'ng-zorro-antd/steps';
import {
  DL_AMORTIZATION_METHODS,
  DL_AMORTIZATION_MODES,
  DL_DAY_COUNT_CONVENTIONS,
  DL_INSTALLMENT_FREQUENCIES,
  DL_INTEREST_TYPES,
  DL_LOAN_TYPES,
  DL_MORTGAGE_RANKS,
  DlLoan,
  TranslateService,
} from '@core';
import { TranslatePipe } from '@shared';
import {
  defaultAmortizationMethod,
  defaultInterestType,
  DlOutcome,
  frequencyMonths,
  isFloating,
  isSaron,
  isSwissMortgage,
} from './debt-leasing.util';
import { DebtLeasingLookupsStore } from './lookups.store';
import { emptyLoanForm, LoanFormValue, loanFormOf, loanPayloadOf } from './loan-form';
import { LoansStore } from './loans.store';
import { OutcomeAlertComponent } from './outcome-alert.component';

const STEP_FIELDS: readonly (readonly (keyof LoanFormValue)[])[] = [
  [
    'code',
    'bank_partner_id',
    'loan_type',
    'currency',
    'principal_amount',
    'disbursement_date',
    'first_installment_date',
  ],
  [
    'duration_months',
    'installment_frequency',
    'interest_type',
    'amortization_method',
    'day_count_convention',
  ],
  [],
  [],
];

/**
 * Create / edit wizard of a loan or mortgage: 1 contract and bank, 2 financial terms (Italian chirographic loan and mortgage,
 * Swiss 1st / 2nd rank mortgage, fixed or SARON compounded, direct or indirect amortization), 3 costs and accounts, 4 review with
 * the legal violations the API reports.
 */
@Component({
  selector: 'app-dl-loan-wizard',
  imports: [
    NzButtonModule,
    NzCheckboxModule,
    NzInputModule,
    NzModalModule,
    NzSelectModule,
    NzStepsModule,
    OutcomeAlertComponent,
    ReactiveFormsModule,
    TranslatePipe,
  ],
  styleUrl: './debt-leasing.scss',
  template: `
    <nz-modal
      [nzVisible]="visible()"
      [nzWidth]="780"
      [nzTitle]="
        (loan() ? 'debtLeasing.loan.editTitle' : 'debtLeasing.loan.createTitle') | translate
      "
      [nzFooter]="footer"
      (nzOnCancel)="closed.emit()"
    >
      <ng-container *nzModalContent>
        <nz-steps class="wizard-steps" nzSize="small" [nzCurrent]="step()">
          <nz-step [nzTitle]="'debtLeasing.wizard.stepContract' | translate"></nz-step>
          <nz-step [nzTitle]="'debtLeasing.wizard.stepTerms' | translate"></nz-step>
          <nz-step [nzTitle]="'debtLeasing.wizard.stepCosts' | translate"></nz-step>
          <nz-step [nzTitle]="'debtLeasing.wizard.stepReview' | translate"></nz-step>
        </nz-steps>

        <app-dl-outcome-alert [outcome]="outcome()" (dismissed)="outcome.set(null)" />

        <form [formGroup]="form" autocomplete="off" (ngSubmit)="$event.preventDefault()">
          @switch (step()) {
            @case (0) {
              <div class="form-grid" data-test="step-contract">
                <label class="field" for="dl-w-code">
                  <span>{{ 'debtLeasing.field.code' | translate }}</span>
                  <input nz-input id="dl-w-code" formControlName="code" maxlength="40" />
                </label>
                <label class="field" for="dl-w-contract">
                  <span>{{ 'debtLeasing.field.contractNumber' | translate }}</span>
                  <input
                    nz-input
                    id="dl-w-contract"
                    formControlName="contract_number"
                    maxlength="80"
                  />
                </label>
                <label class="field" for="dl-w-bank">
                  <span>{{ 'debtLeasing.field.bank' | translate }}</span>
                  <nz-select nzId="dl-w-bank" nzShowSearch formControlName="bank_partner_id">
                    @for (option of lookups.contacts(); track option.id) {
                      <nz-option [nzValue]="option.id" [nzLabel]="option.label"></nz-option>
                    }
                  </nz-select>
                </label>
                <label class="field" for="dl-w-type">
                  <span>{{ 'debtLeasing.field.loanType' | translate }}</span>
                  <nz-select nzId="dl-w-type" formControlName="loan_type" data-test="loan-type">
                    @for (type of loanTypes; track type) {
                      <nz-option
                        [nzValue]="type"
                        [nzLabel]="'debtLeasing.enum.loanType.' + type | translate"
                      ></nz-option>
                    }
                  </nz-select>
                </label>
                @if (swiss()) {
                  <label class="field" for="dl-w-rank">
                    <span>{{ 'debtLeasing.field.mortgageRank' | translate }}</span>
                    <nz-select nzId="dl-w-rank" formControlName="mortgage_rank" data-test="rank">
                      @for (rank of ranks; track rank) {
                        <nz-option
                          [nzValue]="rank"
                          [nzLabel]="'debtLeasing.enum.mortgageRank.' + rank | translate"
                        ></nz-option>
                      }
                    </nz-select>
                  </label>
                }
                <label class="field" for="dl-w-currency">
                  <span>{{ 'debtLeasing.field.currency' | translate }}</span>
                  <input nz-input id="dl-w-currency" formControlName="currency" maxlength="3" />
                </label>
                <label class="field" for="dl-w-principal">
                  <span>{{ 'debtLeasing.field.principal' | translate }}</span>
                  <input
                    nz-input
                    id="dl-w-principal"
                    inputmode="decimal"
                    formControlName="principal_amount"
                  />
                </label>
                <label class="field" for="dl-w-disbursement">
                  <span>{{ 'debtLeasing.field.disbursementDate' | translate }}</span>
                  <input
                    nz-input
                    id="dl-w-disbursement"
                    type="date"
                    formControlName="disbursement_date"
                  />
                </label>
                <label class="field" for="dl-w-first">
                  <span>{{ 'debtLeasing.field.firstInstallmentDate' | translate }}</span>
                  <input
                    nz-input
                    id="dl-w-first"
                    type="date"
                    formControlName="first_installment_date"
                  />
                </label>
                <label class="field" for="dl-w-description">
                  <span>{{ 'debtLeasing.field.description' | translate }}</span>
                  <input
                    nz-input
                    id="dl-w-description"
                    formControlName="description"
                    maxlength="255"
                  />
                </label>
              </div>
            }
            @case (1) {
              <div class="form-grid" data-test="step-terms">
                <label class="field" for="dl-w-duration">
                  <span>{{ 'debtLeasing.field.durationMonths' | translate }}</span>
                  <input
                    nz-input
                    id="dl-w-duration"
                    inputmode="numeric"
                    formControlName="duration_months"
                  />
                </label>
                <label class="field" for="dl-w-frequency">
                  <span>{{ 'debtLeasing.field.frequency' | translate }}</span>
                  <nz-select nzId="dl-w-frequency" formControlName="installment_frequency">
                    @for (frequency of frequencies; track frequency) {
                      <nz-option
                        [nzValue]="frequency"
                        [nzLabel]="'debtLeasing.enum.frequency.' + frequency | translate"
                      ></nz-option>
                    }
                  </nz-select>
                </label>
                <label class="field" for="dl-w-interest">
                  <span>{{ 'debtLeasing.field.interestType' | translate }}</span>
                  <nz-select
                    nzId="dl-w-interest"
                    formControlName="interest_type"
                    data-test="interest-type"
                  >
                    @for (type of interestTypes; track type) {
                      <nz-option
                        [nzValue]="type"
                        [nzLabel]="'debtLeasing.enum.interestType.' + type | translate"
                      ></nz-option>
                    }
                  </nz-select>
                </label>
                @if (!floating()) {
                  <label class="field" for="dl-w-rate">
                    <span>{{ 'debtLeasing.field.fixedRate' | translate }}</span>
                    <input
                      nz-input
                      id="dl-w-rate"
                      inputmode="decimal"
                      formControlName="base_rate_percent"
                    />
                  </label>
                } @else {
                  <label class="field" for="dl-w-spread">
                    <span>{{ 'debtLeasing.field.spreadBps' | translate }}</span>
                    <input
                      nz-input
                      id="dl-w-spread"
                      inputmode="decimal"
                      formControlName="spread_bps"
                    />
                  </label>
                  <label class="field" for="dl-w-floor">
                    <span>{{ 'debtLeasing.field.floorRate' | translate }}</span>
                    <input
                      nz-input
                      id="dl-w-floor"
                      inputmode="decimal"
                      formControlName="floor_rate_percent"
                    />
                  </label>
                  <label class="field" for="dl-w-cap">
                    <span>{{ 'debtLeasing.field.capRate' | translate }}</span>
                    <input
                      nz-input
                      id="dl-w-cap"
                      inputmode="decimal"
                      formControlName="cap_rate_percent"
                    />
                  </label>
                }
                @if (saron()) {
                  <label class="field" for="dl-w-lookback">
                    <span>{{ 'debtLeasing.field.saronLookbackDays' | translate }}</span>
                    <input
                      nz-input
                      id="dl-w-lookback"
                      inputmode="numeric"
                      formControlName="saron_lookback_days"
                    />
                  </label>
                  <div class="field field-check">
                    <label
                      nz-checkbox
                      for="dl-w-shift"
                      nzId="dl-w-shift"
                      formControlName="saron_observation_shift"
                      data-test="observation-shift"
                      >{{ 'debtLeasing.field.saronObservationShift' | translate }}</label
                    >
                  </div>
                }
                <label class="field" for="dl-w-method">
                  <span>{{ 'debtLeasing.field.amortizationMethod' | translate }}</span>
                  <nz-select nzId="dl-w-method" formControlName="amortization_method">
                    @for (method of methods; track method) {
                      <nz-option
                        [nzValue]="method"
                        [nzLabel]="'debtLeasing.enum.amortizationMethod.' + method | translate"
                      ></nz-option>
                    }
                  </nz-select>
                </label>
                @if (swiss()) {
                  <label class="field" for="dl-w-mode">
                    <span>{{ 'debtLeasing.field.amortizationMode' | translate }}</span>
                    <nz-select
                      nzId="dl-w-mode"
                      formControlName="amortization_mode"
                      data-test="amortization-mode"
                    >
                      @for (mode of modes; track mode) {
                        <nz-option
                          [nzValue]="mode"
                          [nzLabel]="'debtLeasing.enum.amortizationMode.' + mode | translate"
                        ></nz-option>
                      }
                    </nz-select>
                  </label>
                  <label class="field" for="dl-w-amortizing">
                    <span>{{ 'debtLeasing.field.amortizingAmount' | translate }}</span>
                    <input
                      nz-input
                      id="dl-w-amortizing"
                      inputmode="decimal"
                      formControlName="amortizing_amount"
                    />
                  </label>
                  <label class="field" for="dl-w-amortizing-months">
                    <span>{{ 'debtLeasing.field.amortizationMonths' | translate }}</span>
                    <input
                      nz-input
                      id="dl-w-amortizing-months"
                      inputmode="numeric"
                      formControlName="amortization_months"
                    />
                  </label>
                  <label class="field" for="dl-w-retirement">
                    <span>{{ 'debtLeasing.field.borrowerRetirementDate' | translate }}</span>
                    <input
                      nz-input
                      id="dl-w-retirement"
                      type="date"
                      formControlName="borrower_retirement_date"
                    />
                  </label>
                }
                <label class="field" for="dl-w-daycount">
                  <span>{{ 'debtLeasing.field.dayCount' | translate }}</span>
                  <nz-select nzId="dl-w-daycount" formControlName="day_count_convention">
                    @for (convention of conventions; track convention) {
                      <nz-option
                        [nzValue]="convention"
                        [nzLabel]="'debtLeasing.enum.dayCount.' + convention | translate"
                      ></nz-option>
                    }
                  </nz-select>
                </label>
              </div>
              @if (durationMismatch()) {
                <p class="muted" data-test="duration-warning">
                  {{ 'debtLeasing.violation.duration_not_multiple_of_frequency' | translate }}
                </p>
              }
            }
            @case (2) {
              <div class="form-grid" data-test="step-costs">
                <label class="field" for="dl-w-fees">
                  <span>{{ 'debtLeasing.field.ancillaryFees' | translate }}</span>
                  <input
                    nz-input
                    id="dl-w-fees"
                    inputmode="decimal"
                    formControlName="ancillary_fees_per_installment"
                  />
                </label>
                <label class="field" for="dl-w-upfront">
                  <span>{{ 'debtLeasing.field.upfrontCosts' | translate }}</span>
                  <input
                    nz-input
                    id="dl-w-upfront"
                    inputmode="decimal"
                    formControlName="upfront_costs"
                  />
                </label>
                <label class="field" for="dl-w-penalty">
                  <span>{{ 'debtLeasing.field.penaltyPercent' | translate }}</span>
                  <input
                    nz-input
                    id="dl-w-penalty"
                    inputmode="decimal"
                    formControlName="early_settlement_penalty_percent"
                  />
                </label>
                <label class="field" for="dl-w-ledger">
                  <span>{{ 'debtLeasing.field.ledgerAccount' | translate }}</span>
                  <nz-select
                    nzId="dl-w-ledger"
                    nzShowSearch
                    nzAllowClear
                    formControlName="ledger_account_id"
                  >
                    @for (option of lookups.accounts(); track option.id) {
                      <nz-option [nzValue]="option.id" [nzLabel]="option.label"></nz-option>
                    }
                  </nz-select>
                </label>
                <label class="field" for="dl-w-interest-account">
                  <span>{{ 'debtLeasing.field.interestAccount' | translate }}</span>
                  <nz-select
                    nzId="dl-w-interest-account"
                    nzShowSearch
                    nzAllowClear
                    formControlName="interest_expense_account_id"
                  >
                    @for (option of lookups.accounts(); track option.id) {
                      <nz-option [nzValue]="option.id" [nzLabel]="option.label"></nz-option>
                    }
                  </nz-select>
                </label>
                <label class="field" for="dl-w-fees-account">
                  <span>{{ 'debtLeasing.field.feesAccount' | translate }}</span>
                  <nz-select
                    nzId="dl-w-fees-account"
                    nzShowSearch
                    nzAllowClear
                    formControlName="fees_expense_account_id"
                  >
                    @for (option of lookups.accounts(); track option.id) {
                      <nz-option [nzValue]="option.id" [nzLabel]="option.label"></nz-option>
                    }
                  </nz-select>
                </label>
                <label class="field" for="dl-w-payment">
                  <span>{{ 'debtLeasing.field.paymentBankAccount' | translate }}</span>
                  <nz-select
                    nzId="dl-w-payment"
                    nzShowSearch
                    nzAllowClear
                    formControlName="payment_bank_account_id"
                  >
                    @for (option of lookups.bankAccounts(); track option.id) {
                      <nz-option [nzValue]="option.id" [nzLabel]="option.label"></nz-option>
                    }
                  </nz-select>
                </label>
                <label class="field" for="dl-w-notes">
                  <span>{{ 'debtLeasing.field.notes' | translate }}</span>
                  <textarea
                    nz-input
                    id="dl-w-notes"
                    rows="3"
                    maxlength="5000"
                    formControlName="notes"
                  ></textarea>
                </label>
              </div>
            }
            @case (3) {
              <dl class="review" data-test="step-review">
                @for (line of review(); track line.label) {
                  <div class="review-line">
                    <dt>{{ line.label | translate }}</dt>
                    <dd>{{ line.text }}</dd>
                  </div>
                }
              </dl>
              @if (durationMismatch()) {
                <p class="muted">
                  {{ 'debtLeasing.violation.duration_not_multiple_of_frequency' | translate }}
                </p>
              }
            }
          }
        </form>
      </ng-container>
    </nz-modal>

    <ng-template #footer>
      <button nz-button type="button" data-test="cancel" (click)="closed.emit()">
        {{ 'debtLeasing.action.cancel' | translate }}
      </button>
      @if (step() > 0) {
        <button nz-button type="button" data-test="back" (click)="back()">
          {{ 'debtLeasing.action.back' | translate }}
        </button>
      }
      @if (step() < 3) {
        <button
          nz-button
          nzType="primary"
          type="button"
          data-test="next"
          [disabled]="!canNext()"
          (click)="next()"
        >
          {{ 'debtLeasing.action.next' | translate }}
        </button>
      } @else {
        <button
          nz-button
          nzType="primary"
          type="button"
          data-test="save"
          [nzLoading]="store.saving()"
          (click)="save()"
        >
          {{ 'debtLeasing.action.save' | translate }}
        </button>
      }
    </ng-template>
  `,
})
export class LoanWizardComponent {
  readonly visible = input(false);
  readonly loan = input<DlLoan | null>(null);
  readonly closed = output<void>();
  readonly saved = output<string>();

  protected readonly store = inject(LoansStore);
  protected readonly lookups = inject(DebtLeasingLookupsStore);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(TranslateService);

  protected readonly loanTypes = DL_LOAN_TYPES;
  protected readonly ranks = DL_MORTGAGE_RANKS;
  protected readonly interestTypes = DL_INTEREST_TYPES;
  protected readonly methods = DL_AMORTIZATION_METHODS;
  protected readonly modes = DL_AMORTIZATION_MODES;
  protected readonly conventions = DL_DAY_COUNT_CONVENTIONS;
  protected readonly frequencies = DL_INSTALLMENT_FREQUENCIES;

  protected readonly form = inject(NonNullableFormBuilder).group({
    ...emptyLoanForm(),
    code: ['', Validators.required],
    bank_partner_id: ['', Validators.required],
    currency: ['EUR', [Validators.required, Validators.minLength(3)]],
    principal_amount: ['', Validators.required],
    disbursement_date: ['', Validators.required],
    first_installment_date: ['', Validators.required],
    duration_months: ['60', Validators.required],
  });

  protected readonly step = signal(0);
  protected readonly outcome = signal<DlOutcome | null>(null);
  private readonly value = signal<LoanFormValue>(this.form.getRawValue());

  protected readonly swiss = computed(() => isSwissMortgage(this.value().loan_type));
  protected readonly floating = computed(() => isFloating(this.value().interest_type));
  protected readonly saron = computed(() => isSaron(this.value().interest_type));

  /** The duration must be a whole number of installments: the API refuses it otherwise, so the wizard says it before. */
  protected readonly durationMismatch = computed(() => {
    const months = Number(this.value().duration_months);
    return (
      Number.isFinite(months) &&
      months > 0 &&
      months % frequencyMonths(this.value().installment_frequency) !== 0
    );
  });

  protected readonly canNext = computed(() => {
    const value = this.value();
    const missingRate = value.interest_type === 'fixed' && value.base_rate_percent.trim() === '';
    return (
      STEP_FIELDS[this.step()].every((name) => this.form.controls[name].valid) &&
      !(this.step() === 1 && missingRate)
    );
  });

  protected readonly review = computed(() => {
    const value = this.value();
    const bank = this.lookups.contacts().find((option) => option.id === value.bank_partner_id);
    const lines: { label: string; text: string }[] = [
      { label: 'debtLeasing.field.code', text: value.code },
      { label: 'debtLeasing.field.bank', text: bank?.label ?? value.bank_partner_id },
      {
        label: 'debtLeasing.field.loanType',
        text: this.i18n.instant(`debtLeasing.enum.loanType.${value.loan_type}`),
      },
      { label: 'debtLeasing.field.principal', text: `${value.principal_amount} ${value.currency}` },
      { label: 'debtLeasing.field.disbursementDate', text: value.disbursement_date },
      { label: 'debtLeasing.field.firstInstallmentDate', text: value.first_installment_date },
      { label: 'debtLeasing.field.durationMonths', text: value.duration_months },
      {
        label: 'debtLeasing.field.interestType',
        text: this.i18n.instant(`debtLeasing.enum.interestType.${value.interest_type}`),
      },
      {
        label: 'debtLeasing.field.amortizationMethod',
        text: this.i18n.instant(`debtLeasing.enum.amortizationMethod.${value.amortization_method}`),
      },
    ];
    if (isSwissMortgage(value.loan_type)) {
      lines.splice(3, 0, {
        label: 'debtLeasing.field.mortgageRank',
        text: this.i18n.instant(`debtLeasing.enum.mortgageRank.${value.mortgage_rank}`),
      });
    }
    return lines;
  });

  constructor() {
    this.form.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.value.set(this.form.getRawValue()));
    // A new loan type brings its usual index and amortization method; the user can still change them.
    this.form.controls.loan_type.valueChanges.pipe(takeUntilDestroyed()).subscribe((type) => {
      this.form.patchValue({
        interest_type: defaultInterestType(type),
        amortization_method: defaultAmortizationMethod(type),
        mortgage_rank: isSwissMortgage(type) ? 'first_rank' : 'none',
      });
    });
    effect(() => {
      if (this.visible()) {
        const loan = this.loan();
        untracked(() => this.reset(loan));
      }
    });
  }

  private reset(loan: DlLoan | null): void {
    this.form.reset(loan ? loanFormOf(loan) : emptyLoanForm(), { emitEvent: false });
    this.value.set(this.form.getRawValue());
    this.step.set(0);
    this.outcome.set(null);
    void this.lookups.loadAll();
  }

  protected next(): void {
    if (this.canNext()) {
      this.step.update((step) => Math.min(3, step + 1));
    }
  }

  protected back(): void {
    this.step.update((step) => Math.max(0, step - 1));
  }

  protected async save(): Promise<void> {
    const result = await this.store.save(loanPayloadOf(this.form.getRawValue()), this.loan()?.id);
    if (result.ok && result.id !== null) {
      this.message.success(this.i18n.instant('debtLeasing.message.loanSaved'));
      this.saved.emit(result.id);
    } else {
      this.outcome.set(result);
    }
  }
}
