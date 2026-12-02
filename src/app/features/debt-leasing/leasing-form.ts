import { DlInstallmentFrequency, DlLeasing, DlLeasingMethod, DlLeasingPayload } from '@core';
import { blankToNull } from './debt-leasing.util';

/** Value of the lease form: text and enums, the way the controls hold them. */
export interface LeasingFormValue {
  contract_number: string;
  description: string;
  lessor_company_id: string;
  currency: string;
  asset_value: string;
  initial_down_payment_maxicanone: string;
  monthly_installments_count: string;
  periodic_installment_amount: string;
  final_redemption_buyout_amount: string;
  installment_frequency: DlInstallmentFrequency;
  start_date: string;
  useful_life_months: string;
  accounting_method: DlLeasingMethod;
  lease_liability_account_id: string;
  interest_expense_account_id: string;
  lease_cost_account_id: string;
  prepaid_account_id: string;
  asset_acquisition_account_id: string;
  payment_bank_account_id: string;
  notes: string;
}

function integerOrNull(value: string): number | null {
  const text = value.trim();
  return text === '' || !Number.isFinite(Number(text)) ? null : Math.trunc(Number(text));
}

/** The payload of the API from the form: blanks become `null`. */
export function leasingPayloadOf(value: LeasingFormValue): DlLeasingPayload {
  return {
    lessor_company_id: value.lessor_company_id,
    contract_number: value.contract_number.trim(),
    description: blankToNull(value.description),
    currency: value.currency.trim().toUpperCase(),
    asset_value: value.asset_value.trim(),
    initial_down_payment_maxicanone: blankToNull(value.initial_down_payment_maxicanone),
    monthly_installments_count: integerOrNull(value.monthly_installments_count) ?? 0,
    periodic_installment_amount: value.periodic_installment_amount.trim(),
    final_redemption_buyout_amount: blankToNull(value.final_redemption_buyout_amount),
    installment_frequency: value.installment_frequency,
    start_date: value.start_date,
    useful_life_months: integerOrNull(value.useful_life_months),
    accounting_method: value.accounting_method,
    lease_liability_account_id: blankToNull(value.lease_liability_account_id),
    interest_expense_account_id: blankToNull(value.interest_expense_account_id),
    lease_cost_account_id: blankToNull(value.lease_cost_account_id),
    prepaid_account_id: blankToNull(value.prepaid_account_id),
    asset_acquisition_account_id: blankToNull(value.asset_acquisition_account_id),
    payment_bank_account_id: blankToNull(value.payment_bank_account_id),
    notes: blankToNull(value.notes),
  };
}

export function leasingFormOf(lease: DlLeasing): LeasingFormValue {
  return {
    contract_number: lease.contract_number,
    description: lease.description ?? '',
    lessor_company_id: lease.lessor_company_id,
    currency: lease.currency,
    asset_value: lease.asset_value,
    initial_down_payment_maxicanone: lease.initial_down_payment_maxicanone,
    monthly_installments_count: String(lease.monthly_installments_count),
    periodic_installment_amount: lease.periodic_installment_amount,
    final_redemption_buyout_amount: lease.final_redemption_buyout_amount,
    installment_frequency: lease.installment_frequency,
    start_date: lease.start_date,
    useful_life_months: lease.useful_life_months === null ? '' : String(lease.useful_life_months),
    accounting_method: lease.accounting_method,
    lease_liability_account_id: lease.lease_liability_account_id ?? '',
    interest_expense_account_id: lease.interest_expense_account_id ?? '',
    lease_cost_account_id: lease.lease_cost_account_id ?? '',
    prepaid_account_id: lease.prepaid_account_id ?? '',
    asset_acquisition_account_id: lease.asset_acquisition_account_id ?? '',
    payment_bank_account_id: lease.payment_bank_account_id ?? '',
    notes: lease.notes ?? '',
  };
}

export function emptyLeasingForm(currency = 'EUR'): LeasingFormValue {
  return {
    contract_number: '',
    description: '',
    lessor_company_id: '',
    currency,
    asset_value: '',
    initial_down_payment_maxicanone: '',
    monthly_installments_count: '48',
    periodic_installment_amount: '',
    final_redemption_buyout_amount: '',
    installment_frequency: 'monthly',
    start_date: '',
    useful_life_months: '',
    accounting_method: 'financial_commitment_oic12',
    lease_liability_account_id: '',
    interest_expense_account_id: '',
    lease_cost_account_id: '',
    prepaid_account_id: '',
    asset_acquisition_account_id: '',
    payment_bank_account_id: '',
    notes: '',
  };
}
