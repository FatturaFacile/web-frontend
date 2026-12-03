/** Types of the Employee 360 tabs (HCM master data contract, issue #170): the parts the existing HR models do not carry. */
import { ResidencePermitType, WorkLocation } from '@core';

/** The places work can be done, in the order the forms and the report list them. */
export const WORK_LOCATIONS: readonly WorkLocation[] = ['office', 'remote', 'smart_working', 'client_site', 'field'];

/** The tabs of the employee file, also the value of the `?tab=` query parameter. */
export const EMPLOYEE_360_TABS = ['profile', 'contracts', 'attendance', 'safety', 'documents', 'frontier'] as const;
export type Employee360Tab = (typeof EMPLOYEE_360_TABS)[number];

export const RESIDENCE_PERMIT_TYPES: readonly ResidencePermitType[] = [
  'employment',
  'self_employment',
  'family_reasons',
  'study',
  'research',
  'eu_long_term',
  'eu_blue_card',
  'other',
];

export interface EmergencyContactPayload {
  name: string;
  phone: string;
  relationship?: string | null;
  alternate_phone?: string | null;
  email?: string | null;
  /** 1-99; the server picks the next free one when omitted. */
  priority?: number | null;
  notes?: string | null;
}

export interface ResidencePermitPayload {
  permit_type: ResidencePermitType;
  permit_number?: string | null;
  issued_on?: string | null;
  expires_on?: string | null;
  renewal_requested?: boolean;
  renewal_requested_on?: string | null;
  notes?: string | null;
}

/** The four lifecycle actions that open a period on the employee. */
export type StatusAction = 'suspend' | 'reinstate' | 'parental_start' | 'parental_end';

export interface StatusPeriodPayload {
  effective_date?: string | null;
  ends_on?: string | null;
  /** Mandatory for a suspension. */
  reason?: string | null;
}

/** Statuses an employee can be suspended or put on parental leave from. */
export const OPENABLE_STATUSES: readonly string[] = ['onboarding', 'probation', 'active', 'promoted', 'transferred', 'rehired'];

export type TimeBankEntryType = 'opening' | 'overtime_credit' | 'time_off_debit' | 'adjustment' | 'expiry';

export interface TimeBankExpiringCredit {
  minutes: number;
  expires_on: string;
}

export interface TimeBankBalance {
  employee_id: string;
  balance_minutes: number;
  ledger_minutes: number;
  expired_minutes: number;
  expiring: TimeBankExpiringCredit[];
  cap_minutes: number | null;
  expiry_months: number | null;
}

export interface TimeBankLedgerLine {
  id: string;
  employee_id: string;
  entry_type: TimeBankEntryType;
  minutes: number;
  hours: number;
  effective_date: string;
  expires_on: string | null;
  source_key: string | null;
  capped_minutes: number;
  reason: string | null;
  actor_id: string | null;
  actor_name: string | null;
  created_at: string;
}

export interface TimeBankAdjustmentPayload {
  employee_id: string;
  minutes: number;
  date?: string | null;
  reason: string;
}

export interface TimeBankConversionResult {
  month: string;
  credited_minutes: number;
  capped_minutes: number;
  entries: TimeBankLedgerLine[];
}

export type SafetyRole =
  | 'rspp'
  | 'rls'
  | 'fire_safety_officer'
  | 'first_aid_officer'
  | 'preposto'
  | 'safety_officer_ch'
  | 'asa_mssl_contact'
  | 'suva_contact';

export interface SafetyAppointment {
  id: string;
  employee_id: string;
  role: SafetyRole | string;
  valid_from: string;
  valid_to: string | null;
  appointing_document_reference: string | null;
  document_id: string | null;
  notes: string | null;
  revoked_at: string | null;
  is_active: boolean;
  required_certificate_types: string[];
  lacks_valid_certificate: boolean;
  missing_certificate_types: string[];
}

export interface SafetyCertificate {
  id: string;
  employee_id: string;
  certificate_type: string;
  certificate_number: string | null;
  training_provider_name: string | null;
  hours_completed: number | string | null;
  issued_at: string;
  expires_at: string | null;
  document_id: string | null;
  status: string;
}

export interface MedicalVisit {
  id: string;
  employee_id: string;
  doctor_name: string | null;
  visit_type: string;
  visit_date: string;
  next_visit_due_date: string | null;
  fitness_outcome: string;
  restrictions_summary: string | null;
  certificate_document_id: string | null;
  has_clinical_notes: boolean;
}
