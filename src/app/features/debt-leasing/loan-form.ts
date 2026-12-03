import {
  DlAmortizationMethod,
  DlAmortizationMode,
  DlDayCountConvention,
  DlInstallmentFrequency,
  DlInterestType,
  DlLoan,
  DlLoanPayload,
  DlLoanType,
  DlMortgageRank,
} from '@core';
import { blankToNull, isSaron, isSwissMortgage } from './debt-leasing.util';

/** Value of the loan wizard: everything as text (or boolean), the way the controls hold it. */
export interface LoanFormValue {
  code: string;
  description: string;
  contract_number: string;
  bank_partner_id: string;
  loan_type: DlLoanType;
  mortgage_rank: DlMortgageRank;
  currency: string;
  principal_amount: string;
  disbursement_date: string;
  first_installment_date: string;
  duration_months: string;
  installment_frequency: DlInstallmentFrequency;
  interest_type: DlInterestType;
  base_rate_percent: string;
  spread_bps: string;
  floor_rate_percent: string;
  cap_rate_percent: string;
  saron_lookback_days: string;
  saron_observation_shift: boolean;
  amortization_method: DlAmortizationMethod;
  amortization_mode: DlAmortizationMode;
  amortizing_amount: string;
  amortization_months: string;
  borrower_retirement_date: string;
  day_count_convention: DlDayCountConvention;
  ancillary_fees_per_installment: string;
  upfront_costs: string;
  early_settlement_penalty_percent: string;
  ledger_account_id: string;
  interest_expense_account_id: string;
  fees_expense_account_id: string;
  payment_bank_account_id: string;
  notes: string;
}

function integerOrNull(value: string): number | null {
  const text = value.trim();
  return text === '' || !Number.isFinite(Number(text)) ? null : Math.trunc(Number(text));
}

/**
 * The payload of the API from the wizard: blanks become `null`, and the fields that belong to another jurisdiction or index are
 * not sent (Swiss rank and amortization only on Swiss mortgages, SARON parameters only on a SARON index).
 */
export function loanPayloadOf(value: LoanFormValue): DlLoanPayload {
  const swiss = isSwissMortgage(value.loan_type);
  const saron = isSaron(value.interest_type);
  return {
    bank_partner_id: value.bank_partner_id,
    code: value.code.trim(),
    description: blankToNull(value.description),
    contract_number: blankToNull(value.contract_number),
    ledger_account_id: blankToNull(value.ledger_account_id),
    interest_expense_account_id: blankToNull(value.interest_expense_account_id),
    fees_expense_account_id: blankToNull(value.fees_expense_account_id),
    payment_bank_account_id: blankToNull(value.payment_bank_account_id),
    loan_type: value.loan_type,
    mortgage_rank: swiss ? value.mortgage_rank : 'none',
    currency: value.currency.trim().toUpperCase(),
    principal_amount: value.principal_amount.trim(),
    disbursement_date: value.disbursement_date,
    first_installment_date: value.first_installment_date,
    duration_months: integerOrNull(value.duration_months) ?? 0,
    installment_frequency: value.installment_frequency,
    interest_type: value.interest_type,
    base_rate_percent:
      value.interest_type === 'fixed' ? blankToNull(value.base_rate_percent) : null,
    spread_bps: blankToNull(value.spread_bps),
    floor_rate_percent: blankToNull(value.floor_rate_percent),
    cap_rate_percent: blankToNull(value.cap_rate_percent),
    saron_lookback_days: saron ? integerOrNull(value.saron_lookback_days) : null,
    saron_observation_shift: saron ? value.saron_observation_shift : null,
    amortization_method: value.amortization_method,
    amortization_mode: swiss ? value.amortization_mode : null,
    amortizing_amount: swiss ? blankToNull(value.amortizing_amount) : null,
    amortization_months: swiss ? integerOrNull(value.amortization_months) : null,
    borrower_retirement_date: swiss ? blankToNull(value.borrower_retirement_date) : null,
    day_count_convention: value.day_count_convention,
    ancillary_fees_per_installment: blankToNull(value.ancillary_fees_per_installment),
    upfront_costs: blankToNull(value.upfront_costs),
    early_settlement_penalty_percent: blankToNull(value.early_settlement_penalty_percent),
    notes: blankToNull(value.notes),
  };
}

/** The wizard value of an existing loan (edit mode). */
export function loanFormOf(loan: DlLoan): LoanFormValue {
  return {
    code: loan.code,
    description: loan.description ?? '',
    contract_number: loan.contract_number ?? '',
    bank_partner_id: loan.bank_partner_id,
    loan_type: loan.loan_type,
    mortgage_rank: loan.mortgage_rank,
    currency: loan.currency,
    principal_amount: loan.principal_amount,
    disbursement_date: loan.disbursement_date,
    first_installment_date: loan.first_installment_date,
    duration_months: String(loan.duration_months),
    installment_frequency: loan.installment_frequency,
    interest_type: loan.interest_type,
    base_rate_percent: loan.interest_type === 'fixed' ? loan.base_rate_percent : '',
    spread_bps: loan.spread_bps,
    floor_rate_percent: loan.floor_rate_percent ?? '',
    cap_rate_percent: loan.cap_rate_percent ?? '',
    saron_lookback_days: String(loan.saron_lookback_days),
    saron_observation_shift: loan.saron_observation_shift,
    amortization_method: loan.amortization_method,
    amortization_mode: loan.amortization_mode,
    amortizing_amount: loan.amortizing_amount ?? '',
    amortization_months: loan.amortization_months === null ? '' : String(loan.amortization_months),
    borrower_retirement_date: loan.borrower_retirement_date ?? '',
    day_count_convention: loan.day_count_convention,
    ancillary_fees_per_installment: loan.ancillary_fees_per_installment,
    upfront_costs: loan.upfront_costs,
    early_settlement_penalty_percent: loan.early_settlement_penalty_percent,
    ledger_account_id: loan.ledger_account_id ?? '',
    interest_expense_account_id: loan.interest_expense_account_id ?? '',
    fees_expense_account_id: loan.fees_expense_account_id ?? '',
    payment_bank_account_id: loan.payment_bank_account_id ?? '',
    notes: loan.notes ?? '',
  };
}

/** The wizard value of a new loan. */
export function emptyLoanForm(currency = 'EUR'): LoanFormValue {
  return {
    code: '',
    description: '',
    contract_number: '',
    bank_partner_id: '',
    loan_type: 'chirographic_loan',
    mortgage_rank: 'none',
    currency,
    principal_amount: '',
    disbursement_date: '',
    first_installment_date: '',
    duration_months: '60',
    installment_frequency: 'monthly',
    interest_type: 'fixed',
    base_rate_percent: '',
    spread_bps: '',
    floor_rate_percent: '',
    cap_rate_percent: '',
    saron_lookback_days: '5',
    saron_observation_shift: false,
    amortization_method: 'french_constant_installment',
    amortization_mode: 'direct',
    amortizing_amount: '',
    amortization_months: '',
    borrower_retirement_date: '',
    day_count_convention: 'act_365',
    ancillary_fees_per_installment: '',
    upfront_costs: '',
    early_settlement_penalty_percent: '',
    ledger_account_id: '',
    interest_expense_account_id: '',
    fees_expense_account_id: '',
    payment_bank_account_id: '',
    notes: '',
  };
}
