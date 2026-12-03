import {
  DlCommissionFrequency,
  DlFacility,
  DlFacilityPayload,
  DlGuarantee,
  DlGuaranteePayload,
  DlGuaranteePurpose,
  DlTransitionPayload,
} from '@core';
import { blankToNull } from './debt-leasing.util';

/** Value of the guarantee form: text, enums and the renewal flag, the way the controls hold them. */
export interface GuaranteeFormValue {
  guarantee_number: string;
  guarantee_purpose: DlGuaranteePurpose;
  description: string;
  issuer_bank_or_insurance_id: string;
  beneficiary_partner_id: string;
  credit_facility_line_id: string;
  commission_expense_account_id: string;
  currency: string;
  guaranteed_amount: string;
  commission_rate_percent: string;
  commission_billing_frequency: DlCommissionFrequency;
  minimum_commission_amount: string;
  issue_date: string;
  expiry_date: string;
  project_completion_expected_date: string;
  auto_renewal_flag: boolean;
  auto_renewal_notice_days: string;
  notes: string;
}

function integerOrNull(value: string): number | null {
  const text = value.trim();
  return text === '' || !Number.isFinite(Number(text)) ? null : Math.trunc(Number(text));
}

export function guaranteePayloadOf(value: GuaranteeFormValue): DlGuaranteePayload {
  return {
    issuer_bank_or_insurance_id: value.issuer_bank_or_insurance_id,
    beneficiary_partner_id: value.beneficiary_partner_id,
    credit_facility_line_id: blankToNull(value.credit_facility_line_id),
    commission_expense_account_id: blankToNull(value.commission_expense_account_id),
    guarantee_number: value.guarantee_number.trim(),
    guarantee_purpose: value.guarantee_purpose,
    description: blankToNull(value.description),
    currency: value.currency.trim().toUpperCase(),
    guaranteed_amount: value.guaranteed_amount.trim(),
    commission_rate_percent: blankToNull(value.commission_rate_percent),
    commission_billing_frequency: value.commission_billing_frequency,
    minimum_commission_amount: blankToNull(value.minimum_commission_amount),
    issue_date: value.issue_date,
    expiry_date: value.expiry_date,
    project_completion_expected_date: blankToNull(value.project_completion_expected_date),
    auto_renewal_flag: value.auto_renewal_flag,
    auto_renewal_notice_days: value.auto_renewal_flag
      ? integerOrNull(value.auto_renewal_notice_days)
      : 0,
    notes: blankToNull(value.notes),
  };
}

export function guaranteeFormOf(guarantee: DlGuarantee): GuaranteeFormValue {
  return {
    guarantee_number: guarantee.guarantee_number,
    guarantee_purpose: guarantee.guarantee_purpose,
    description: guarantee.description ?? '',
    issuer_bank_or_insurance_id: guarantee.issuer_bank_or_insurance_id,
    beneficiary_partner_id: guarantee.beneficiary_partner_id,
    credit_facility_line_id: guarantee.credit_facility_line_id ?? '',
    commission_expense_account_id: guarantee.commission_expense_account_id ?? '',
    currency: guarantee.currency,
    guaranteed_amount: guarantee.guaranteed_amount,
    commission_rate_percent: guarantee.commission_rate_percent,
    commission_billing_frequency: guarantee.commission_billing_frequency,
    minimum_commission_amount: guarantee.minimum_commission_amount,
    issue_date: guarantee.issue_date,
    expiry_date: guarantee.expiry_date,
    project_completion_expected_date: guarantee.project_completion_expected_date ?? '',
    auto_renewal_flag: guarantee.auto_renewal_flag,
    auto_renewal_notice_days: String(guarantee.auto_renewal_notice_days),
    notes: guarantee.notes ?? '',
  };
}

export function emptyGuaranteeForm(currency = 'EUR'): GuaranteeFormValue {
  return {
    guarantee_number: '',
    guarantee_purpose: 'performance_bond',
    description: '',
    issuer_bank_or_insurance_id: '',
    beneficiary_partner_id: '',
    credit_facility_line_id: '',
    commission_expense_account_id: '',
    currency,
    guaranteed_amount: '',
    commission_rate_percent: '',
    commission_billing_frequency: 'quarterly',
    minimum_commission_amount: '',
    issue_date: '',
    expiry_date: '',
    project_completion_expected_date: '',
    auto_renewal_flag: false,
    auto_renewal_notice_days: '30',
    notes: '',
  };
}

/** Value of the facility (castelletto) form. */
export interface FacilityFormValue {
  code: string;
  description: string;
  issuer_bank_id: string;
  currency: string;
  ceiling_amount: string;
  valid_from: string;
  valid_until: string;
  is_active: boolean;
}

export function facilityPayloadOf(value: FacilityFormValue): DlFacilityPayload {
  return {
    issuer_bank_id: value.issuer_bank_id,
    code: value.code.trim(),
    description: blankToNull(value.description),
    currency: value.currency.trim().toUpperCase(),
    ceiling_amount: value.ceiling_amount.trim(),
    valid_from: blankToNull(value.valid_from),
    valid_until: blankToNull(value.valid_until),
    is_active: value.is_active,
  };
}

export function facilityFormOf(facility: DlFacility): FacilityFormValue {
  return {
    code: facility.code,
    description: facility.description ?? '',
    issuer_bank_id: facility.issuer_bank_id,
    currency: facility.currency,
    ceiling_amount: facility.ceiling_amount,
    valid_from: facility.valid_from ?? '',
    valid_until: facility.valid_until ?? '',
    is_active: facility.is_active,
  };
}

export function emptyFacilityForm(currency = 'EUR'): FacilityFormValue {
  return {
    code: '',
    description: '',
    issuer_bank_id: '',
    currency,
    ceiling_amount: '',
    valid_from: '',
    valid_until: '',
    is_active: true,
  };
}

/** Value of the release / escussion modal. */
export interface TransitionFormValue {
  event_date: string;
  called_amount: string;
  notes: string;
}

export function transitionPayloadOf(
  mode: 'release' | 'call',
  value: TransitionFormValue,
): DlTransitionPayload {
  return {
    event_date: blankToNull(value.event_date),
    called_amount: mode === 'call' ? blankToNull(value.called_amount) : null,
    notes: blankToNull(value.notes),
  };
}
