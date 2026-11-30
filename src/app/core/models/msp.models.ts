/** Software house / system integrator / MSP vertical (Mod 281): contract of the `/api/v1/msp` and `/api/v1/portal/msp` endpoints. */

// --- Enumerations (string values of the API; labels are the dictionary texts `MSP.V.<enum>.<value>`) ---

export const MSP_CONTRACT_STATUSES = [
  'draft',
  'active',
  'depleted',
  'expired',
  'cancelled',
] as const;
export type MspContractStatus = (typeof MSP_CONTRACT_STATUSES)[number];

export const MSP_ROLLOVER_POLICIES = ['none', 'full', 'capped'] as const;
export type MspRolloverPolicy = (typeof MSP_ROLLOVER_POLICIES)[number];

export const MSP_TIME_BANDS = ['business', 'after_hours', 'weekend', 'holiday'] as const;
export type MspTimeBand = (typeof MSP_TIME_BANDS)[number];

export const MSP_MULTIPLIER_MODES = ['highest', 'stack'] as const;
export type MspMultiplierMode = (typeof MSP_MULTIPLIER_MODES)[number];

export const MSP_PRIORITIES = ['P1', 'P2', 'P3', 'P4'] as const;
export type MspPriority = (typeof MSP_PRIORITIES)[number];

export const MSP_LEDGER_KINDS = [
  'ticket_time',
  'manual_debit',
  'manual_credit',
  'top_up',
  'reversal',
  'rollover',
  'expiry',
] as const;
export type MspLedgerKind = (typeof MSP_LEDGER_KINDS)[number];

export const MSP_SLA_PHASES = ['running', 'paused', 'completed'] as const;
export type MspSlaPhase = (typeof MSP_SLA_PHASES)[number];

export const MSP_TARGET_OUTCOMES = ['pending', 'met', 'breached'] as const;
export type MspTargetOutcome = (typeof MSP_TARGET_OUTCOMES)[number];

export const MSP_PENALTY_TYPES = ['none', 'percent_of_fee', 'fixed'] as const;
export type MspPenaltyType = (typeof MSP_PENALTY_TYPES)[number];

export const MSP_CREDIT_STATUSES = ['computed', 'applied', 'waived'] as const;
export type MspCreditStatus = (typeof MSP_CREDIT_STATUSES)[number];

export const MSP_CLOUD_VENDORS = [
  'microsoft_csp',
  'google_workspace',
  'backup',
  'cybersecurity',
  'other',
] as const;
export type MspCloudVendor = (typeof MSP_CLOUD_VENDORS)[number];

export const MSP_LICENSE_UNITS = ['seat', 'gb'] as const;
export type MspLicenseUnit = (typeof MSP_LICENSE_UNITS)[number];

export const MSP_BILLING_CYCLES = ['monthly', 'quarterly', 'annual'] as const;
export type MspBillingCycle = (typeof MSP_BILLING_CYCLES)[number];

export const MSP_CLOUD_STATUSES = ['active', 'suspended', 'cancelled'] as const;
export type MspCloudStatus = (typeof MSP_CLOUD_STATUSES)[number];

export const MSP_SEAT_EVENT_TYPES = ['initial', 'upgrade', 'downgrade'] as const;
export type MspSeatEventType = (typeof MSP_SEAT_EVENT_TYPES)[number];

export const MSP_SEAT_EVENT_STATUSES = ['pending_approval', 'applied', 'rejected'] as const;
export type MspSeatEventStatus = (typeof MSP_SEAT_EVENT_STATUSES)[number];

export const MSP_BILLING_LINE_KINDS = [
  'seat_recurring',
  'prorata_adjustment',
  'sla_credit',
  'hours_pack',
  'hours_overage',
] as const;
export type MspBillingLineKind = (typeof MSP_BILLING_LINE_KINDS)[number];

export const MSP_BILLING_LINE_STATUSES = ['pending', 'invoiced', 'cancelled'] as const;
export type MspBillingLineStatus = (typeof MSP_BILLING_LINE_STATUSES)[number];

export const MSP_FINDING_FLAGS = [
  'matched',
  'unbilled_customer',
  'unbilled_seats',
  'over_billed',
  'margin_leak',
  'unmapped',
] as const;
export type MspFindingFlag = (typeof MSP_FINDING_FLAGS)[number];

export const MSP_ASSET_TYPES = [
  'server',
  'firewall',
  'nas',
  'endpoint',
  'network_device',
  'cloud_tenant',
  'software_license',
  'other',
] as const;
export type MspAssetType = (typeof MSP_ASSET_TYPES)[number];

export const MSP_ASSET_STATUSES = ['active', 'in_repair', 'stored', 'retired'] as const;
export type MspAssetStatus = (typeof MSP_ASSET_STATUSES)[number];

export const MSP_CRITICALITIES = ['low', 'medium', 'high', 'critical'] as const;
export type MspCriticality = (typeof MSP_CRITICALITIES)[number];

export const MSP_WARRANTY_STATES = ['none', 'valid', 'expiring', 'expired'] as const;
export type MspWarrantyState = (typeof MSP_WARRANTY_STATES)[number];

export const MSP_RELEASE_NOTE_STATUSES = ['draft', 'published'] as const;
export type MspReleaseNoteStatus = (typeof MSP_RELEASE_NOTE_STATUSES)[number];

export const MSP_PROPOSAL_STATUSES = ['proposed', 'accepted', 'dismissed'] as const;
export type MspProposalStatus = (typeof MSP_PROPOSAL_STATUSES)[number];

export const MSP_SUGGESTED_ACTIONS = [
  'add_seats',
  'create_subscription',
  'map_customer',
  'reprice',
  'review',
  'none',
] as const;
export type MspSuggestedAction = (typeof MSP_SUGGESTED_ACTIONS)[number];

export const MSP_FIX_ACTIONS = ['add_seats', 'create_subscription', 'dismiss'] as const;
export type MspFixAction = (typeof MSP_FIX_ACTIONS)[number];

export const MSP_TICKET_PRIORITIES = ['low', 'medium', 'high', 'critical'] as const;
export type MspTicketPriority = (typeof MSP_TICKET_PRIORITIES)[number];

export const MSP_RENEWAL_TRIGGERS = ['low_balance', 'manual'] as const;
export type MspRenewalTrigger = (typeof MSP_RENEWAL_TRIGGERS)[number];

/** Enumerations by name: the label of a value is the dictionary text `MSP.V.<enum>.<value>`. */
export const MSP_ENUMS = {
  contract_status: MSP_CONTRACT_STATUSES,
  rollover_policy: MSP_ROLLOVER_POLICIES,
  time_band: MSP_TIME_BANDS,
  multiplier_mode: MSP_MULTIPLIER_MODES,
  priority: MSP_PRIORITIES,
  ledger_kind: MSP_LEDGER_KINDS,
  sla_phase: MSP_SLA_PHASES,
  target_outcome: MSP_TARGET_OUTCOMES,
  penalty_type: MSP_PENALTY_TYPES,
  credit_status: MSP_CREDIT_STATUSES,
  cloud_vendor: MSP_CLOUD_VENDORS,
  license_unit: MSP_LICENSE_UNITS,
  billing_cycle: MSP_BILLING_CYCLES,
  cloud_status: MSP_CLOUD_STATUSES,
  seat_event_type: MSP_SEAT_EVENT_TYPES,
  seat_event_status: MSP_SEAT_EVENT_STATUSES,
  billing_line_kind: MSP_BILLING_LINE_KINDS,
  billing_line_status: MSP_BILLING_LINE_STATUSES,
  finding_flag: MSP_FINDING_FLAGS,
  asset_type: MSP_ASSET_TYPES,
  asset_status: MSP_ASSET_STATUSES,
  criticality: MSP_CRITICALITIES,
  warranty_state: MSP_WARRANTY_STATES,
  release_note_status: MSP_RELEASE_NOTE_STATUSES,
  proposal_status: MSP_PROPOSAL_STATUSES,
  suggested_action: MSP_SUGGESTED_ACTIONS,
  ticket_priority: MSP_TICKET_PRIORITIES,
  renewal_trigger: MSP_RENEWAL_TRIGGERS,
} as const;
export type MspEnumName = keyof typeof MSP_ENUMS;

/** Stable `code` of the RFC 7807 refusals; the text of a code is the dictionary entry `MSP.ERR.<code>`. */
export const MSP_ERROR_CODES = [
  'ledger_immutable',
  'balance_insufficient',
  'contract_not_active',
  'contract_dates_invalid',
  'contract_not_deletable',
  'already_reversed',
  'not_reversible',
  'period_invalid',
  'effective_date_outside_period',
  'quantity_invalid',
  'quantity_unchanged',
  'subscription_not_active',
  'seat_event_not_pending',
  'asset_transition_invalid',
  'matrix_tiers_incomplete',
  'matrix_in_use',
  'line_already_invoiced',
  'no_pending_lines',
  'renewal_not_configured',
  'distributor_invoice_duplicate',
  'finding_not_actionable',
  'customer_required',
  'ticket_not_found',
  'sla_not_started',
  'release_note_not_draft',
  'forbidden_resource',
  'contract_not_found',
  'contract_not_renewable',
  'invoice_total_not_positive',
  'asset_link_invalid',
  'asset_not_found',
  'matrix_not_found',
  'subscription_not_found',
  'distributor_invoice_not_found',
  'reconciliation_run_not_found',
  'release_note_not_found',
] as const;
export type MspErrorCode = (typeof MSP_ERROR_CODES)[number];

// --- Envelope ---

export interface MspPageMeta {
  current_page: number;
  per_page: number;
  total: number;
  last_page: number;
}

export interface MspEnvelope<T> {
  success: boolean;
  message: string;
  data: T;
  meta?: MspPageMeta;
}

/** RFC 7807 refusal: the `code` names the cause (`MSP.ERR.<code>`), `message` is localised by the API. */
export interface MspProblem {
  type?: string;
  title?: string;
  status?: number;
  code?: string;
  message?: string;
  detail?: string;
  errors?: Record<string, string[]>;
  context?: Record<string, string | number | null>;
}

// --- Contracts and Monte Ore ---

export type MspBandMultipliers = Record<MspTimeBand, number>;
export type MspPriorityMultipliers = Record<MspPriority, number>;

export interface MspBusinessHours {
  /** ISO weekdays, 1 (Monday) to 7 (Sunday). */
  days: number[];
  start: string;
  end: string;
}

export interface MspContract {
  id: string;
  contract_number: string;
  name: string;
  status: MspContractStatus;
  customer_id: string;
  customer_name: string | null;
  sla_policy_matrix_id: string | null;
  sla_policy_matrix_name: string | null;
  starts_on: string;
  ends_on: string | null;
  purchased_hours: number;
  rollover_hours: number;
  consumed_hours: number;
  balance_hours: number;
  total_hours: number;
  consumed_percent: number;
  min_hours_threshold: number;
  is_low_balance: boolean;
  increment_minutes: number;
  grace_minutes: number;
  multiplier_mode: MspMultiplierMode;
  band_multipliers: MspBandMultipliers;
  priority_multipliers: MspPriorityMultipliers;
  business_hours: MspBusinessHours;
  timezone: string;
  holiday_country: string | null;
  holiday_region: string | null;
  rollover_policy: MspRolloverPolicy;
  rollover_cap_hours: number | null;
  auto_renewal_proposal: boolean;
  renewal_pack_hours: number;
  renewal_hourly_rate: number;
  renewal_tax_rate: number;
  monthly_fee: number;
  hourly_rate: number;
  currency: string;
  service_contract_id: string | null;
  financial_links: Record<string, unknown> | null;
  notes: string | null;
  burn_rate_hours_30d: number;
  days_to_depletion: number | null;
  created_at: string;
}

export interface MspContractFilters {
  status?: MspContractStatus | null;
  customer_id?: string | null;
  search?: string | null;
  page?: number;
  per_page?: number;
}

export interface MspContractPayload {
  customer_id: string;
  name: string;
  contract_number?: string | null;
  starts_on: string;
  ends_on: string | null;
  purchased_hours: number;
  min_hours_threshold: number;
  increment_minutes: number;
  grace_minutes: number;
  multiplier_mode: MspMultiplierMode;
  band_multipliers: MspBandMultipliers;
  priority_multipliers: MspPriorityMultipliers;
  business_hours: MspBusinessHours;
  timezone: string;
  holiday_country: string | null;
  holiday_region: string | null;
  sla_policy_matrix_id: string | null;
  rollover_policy: MspRolloverPolicy;
  rollover_cap_hours: number | null;
  auto_renewal_proposal: boolean;
  renewal_pack_hours: number;
  renewal_hourly_rate: number;
  renewal_tax_rate: number;
  monthly_fee: number;
  hourly_rate: number;
  currency: string;
  service_contract_id: string | null;
  notes: string | null;
}

export interface MspDeduction {
  id: string;
  msp_contract_id: string;
  ticket_id: string | null;
  ticket_number: string | null;
  kind: MspLedgerKind;
  worked_at: string | null;
  raw_minutes: number | null;
  grace_applied: boolean;
  rounded_minutes: number | null;
  time_band: MspTimeBand | null;
  priority: MspPriority | null;
  multiplier: number | null;
  deducted_hours: number;
  credited_hours: number;
  balance_after: number;
  description: string | null;
  reason: string | null;
  reverses_id: string | null;
  is_reversed: boolean;
  technician_id: string | null;
  operator_user_id: string | null;
  created_at: string;
}

export interface MspDeductionPreview {
  raw_minutes: number;
  grace_applied: boolean;
  rounded_minutes: number;
  time_band: MspTimeBand;
  priority: MspPriority;
  band_multiplier: number;
  priority_multiplier: number;
  multiplier: number;
  deducted_hours: number;
  balance_before: number;
  balance_after: number;
  /** False when no active contract covers the ticket. */
  covered: boolean;
  contract_id: string | null;
}

export interface MspDeductionPreviewQuery {
  minutes: number;
  at?: string | null;
  priority?: MspPriority | null;
}

export interface MspAdjustmentPayload {
  direction: 'credit' | 'debit';
  hours: number;
  reason: string;
}

export interface MspTopUpPayload {
  hours: number;
  reference?: string | null;
}

export interface MspLedgerFilters {
  kind?: MspLedgerKind | null;
  page?: number;
}

export interface MspRenewalLine {
  description: string;
  quantity: number;
  unit_price: number;
  tax_rate: number;
}

export interface MspRenewalPreview {
  pack_hours: number;
  unit_price: number;
  tax_rate: number;
  net_amount: number;
  tax_amount: number;
  gross_amount: number;
  currency: string;
  lines: MspRenewalLine[];
  balance_hours: number;
  rollover_hours_if_renewed: number;
}

export interface MspRenewalProposal {
  id: string;
  msp_contract_id: string;
  quote_id: string | null;
  status: MspProposalStatus;
  trigger: MspRenewalTrigger;
  pack_hours: number;
  unit_price: number;
  net_amount: number;
  currency: string;
  balance_at_trigger: number;
  created_at: string;
}

/** Renewal of a contract into a new one (`POST contracts/{id}/renew`): the new contract inherits the rules of the old one. */
export interface MspRenewContractPayload {
  starts_on: string;
  ends_on?: string | null;
  purchased_hours: number;
  name?: string | null;
  monthly_fee?: number | null;
  hourly_rate?: number | null;
}

export interface MspRenewalProposalPayload {
  pack_hours?: number | null;
  unit_price?: number | null;
}

// --- SLA ---

export interface MspSlaTier {
  priority: MspPriority;
  frt_minutes: number;
  resolution_minutes: number;
  penalty_type: MspPenaltyType;
  penalty_value: number;
}

export interface MspSlaMatrix {
  id: string;
  code: string;
  name: string;
  description: string | null;
  uses_business_hours: boolean;
  warning_percent: number;
  pause_statuses: string[];
  penalty_cap_percent: number | null;
  is_default: boolean;
  is_active: boolean;
  tiers: MspSlaTier[];
}

export interface MspSlaMatrixPayload {
  code: string;
  name: string;
  description: string | null;
  uses_business_hours: boolean;
  warning_percent: number;
  pause_statuses: string[];
  penalty_cap_percent: number | null;
  is_default: boolean;
  is_active: boolean;
  tiers: MspSlaTier[];
}

export interface MspSlaTargetSnapshot {
  target_minutes: number;
  elapsed_minutes: number;
  remaining_minutes: number;
  outcome: MspTargetOutcome;
  warning: boolean;
}

export interface MspSlaSnapshot {
  phase: MspSlaPhase;
  frt: MspSlaTargetSnapshot;
  resolution: MspSlaTargetSnapshot;
}

export interface MspTicketSla {
  id: string;
  ticket_id: string;
  ticket_number: string | null;
  ticket_subject: string | null;
  msp_contract_id: string | null;
  priority: MspPriority;
  phase: MspSlaPhase;
  uses_business_hours: boolean;
  started_at: string;
  first_response_at: string | null;
  resolved_at: string | null;
  /** Start of the open pause (the ticket waits for the customer), null while the clock runs. */
  paused_at: string | null;
  snapshot: MspSlaSnapshot;
}

export interface MspSlaTicketFilters {
  phase?: MspSlaPhase | null;
  outcome?: MspTargetOutcome | null;
  contract_id?: string | null;
  page?: number;
}

export interface MspSlaScanResult {
  warnings: number;
  breaches: number;
}

export interface MspSlaCreditBreach {
  ticket_id: string;
  target: string;
  type: string;
  value: number;
}

export interface MspSlaCredit {
  id: string;
  msp_contract_id: string;
  contract_number: string | null;
  period_start: string;
  period_end: string;
  breach_count: number;
  gross_amount: number;
  cap_amount: number | null;
  credit_amount: number;
  status: MspCreditStatus;
  detail: { breaches: MspSlaCreditBreach[] };
  billing_line_id: string | null;
}

export interface MspSlaCreditPayload {
  contract_id: string;
  period_start: string;
  period_end: string;
}

// --- Cloud / SaaS ---

export interface MspPeriod {
  start: string;
  end: string;
}

export interface MspCloudSubscription {
  id: string;
  customer_id: string;
  customer_name: string | null;
  msp_contract_id: string | null;
  subscription_id: string | null;
  vendor: MspCloudVendor;
  sku: string;
  product_name: string;
  distributor_ref: string | null;
  unit: MspLicenseUnit;
  quantity: number;
  unit_price: number;
  unit_cost: number;
  margin_percent: number;
  billing_cycle: MspBillingCycle;
  billing_anchor: string;
  status: MspCloudStatus;
  started_on: string;
  ended_on: string | null;
  billed_through: string | null;
  currency: string;
  tax_rate: number;
  current_period: MspPeriod | null;
  monthly_equivalent: number;
  pending_events: number;
  notes: string | null;
}

export interface MspCloudFilters {
  customer_id?: string | null;
  vendor?: MspCloudVendor | null;
  status?: MspCloudStatus | null;
  search?: string | null;
  page?: number;
  per_page?: number;
}

export interface MspCloudPayload {
  customer_id: string;
  vendor: MspCloudVendor;
  sku: string;
  product_name: string;
  distributor_ref: string | null;
  unit: MspLicenseUnit;
  quantity: number;
  unit_price: number;
  unit_cost: number;
  billing_cycle: MspBillingCycle;
  billing_anchor: string;
  started_on: string;
  currency: string;
  tax_rate: number;
  msp_contract_id: string | null;
  notes: string | null;
}

export interface MspSeatEvent {
  id: string;
  cloud_subscription_id: string;
  event_type: MspSeatEventType;
  status: MspSeatEventStatus;
  source: 'staff' | 'portal';
  delta_quantity: number;
  quantity_before: number;
  quantity_after: number;
  effective_date: string;
  unit_price: number;
  period_start: string;
  period_end: string;
  period_days: number;
  active_days: number;
  prorata_ratio: number;
  prorata_amount: number;
  reason: string | null;
  decided_at: string | null;
  product_name: string | null;
  customer_name: string | null;
  created_at: string;
}

export interface MspSeatPreview {
  event_type: MspSeatEventType;
  quantity_before: number;
  quantity_after: number;
  delta_quantity: number;
  effective_date: string;
  unit_price: number;
  period_start: string;
  period_end: string;
  period_days: number;
  active_days: number;
  ratio: number;
  /** Net amount, signed (negative for a downgrade credit). */
  amount: number;
  tax_rate: number;
  tax_amount: number;
  gross_amount: number;
  currency: string;
  next_period_amount: number;
}

export interface MspSeatPreviewQuery {
  new_quantity: number;
  effective_date: string;
}

export interface MspSeatChangePayload {
  new_quantity: number;
  effective_date: string;
  reason?: string | null;
  requires_customer_approval?: boolean;
}

export interface MspSeatEventFilters {
  status?: MspSeatEventStatus | null;
  page?: number;
}

export interface MspBillingLine {
  id: string;
  customer_id: string;
  customer_name: string | null;
  cloud_subscription_id: string | null;
  msp_contract_id: string | null;
  kind: MspBillingLineKind;
  status: MspBillingLineStatus;
  description: string;
  quantity: number;
  unit_price: number;
  tax_rate: number;
  net_amount: number;
  currency: string;
  period_start: string | null;
  period_end: string | null;
  invoice_id: string | null;
  invoiced_at: string | null;
}

export interface MspPendingBillingGroup {
  customer_id: string;
  customer_name: string | null;
  currency: string;
  total_net: number;
  lines: MspBillingLine[];
}

export interface MspGenerateRecurringResult {
  staged: number;
}

export interface MspInvoiceResult {
  invoice_id: string;
  invoice_number: string;
  net_total: number;
  lines: number;
}

export interface MspInvoicePayload {
  customer_id: string;
  line_ids?: string[];
}

// --- Distributor reconciliation ---

export interface MspDistributorLine {
  id: string;
  customer_id: string | null;
  customer_name: string | null;
  customer_ref: string | null;
  cloud_subscription_id: string | null;
  sku: string;
  description: string | null;
  quantity: number;
  unit_cost: number;
  total_cost: number;
}

export interface MspDistributorInvoice {
  id: string;
  vendor: MspCloudVendor;
  distributor_name: string | null;
  invoice_number: string;
  period_start: string;
  period_end: string;
  currency: string;
  total_cost: number;
  status: string;
  lines_count: number;
  lines?: MspDistributorLine[];
}

export interface MspDistributorLinePayload {
  customer_id: string | null;
  customer_ref: string | null;
  sku: string;
  description: string | null;
  quantity: number;
  unit_cost: number;
}

export interface MspDistributorInvoicePayload {
  vendor: MspCloudVendor;
  distributor_name: string | null;
  invoice_number: string;
  period_start: string;
  period_end: string;
  currency: string;
  lines: MspDistributorLinePayload[];
}

export interface MspMapLinePayload {
  customer_id: string;
  cloud_subscription_id?: string | null;
}

export interface MspReconciliationSummary {
  total: number;
  matched: number;
  unbilled_customer: number;
  unbilled_seats: number;
  over_billed: number;
  margin_leak: number;
  unmapped: number;
  leakage_total: number;
  cost_total: number;
  revenue_total: number;
}

export interface MspFinding {
  id: string;
  flag: MspFindingFlag;
  distributor_line_id: string | null;
  customer_id: string | null;
  customer_name: string | null;
  cloud_subscription_id: string | null;
  sku: string;
  distributor_quantity: number;
  billed_quantity: number;
  unit_cost: number;
  unit_price: number;
  cost_total: number;
  revenue_total: number;
  margin_percent: number;
  leakage_amount: number;
  resolution: string | null;
  resolved_at: string | null;
  suggested_action: MspSuggestedAction;
}

export interface MspReconciliationRun {
  id: string;
  distributor_invoice_id: string;
  invoice_number: string;
  vendor: MspCloudVendor;
  min_margin_percent: number;
  ran_at: string;
  summary: MspReconciliationSummary;
  findings?: MspFinding[];
}

export interface MspReconciliationPayload {
  distributor_invoice_id: string;
  min_margin_percent?: number | null;
}

export interface MspFixPayload {
  action: MspFixAction;
  unit_price?: number | null;
}

// --- CMDB ---

export interface MspLinkedTicket {
  id: string;
  ticket_number: string;
  subject: string;
  status: string;
}

export interface MspLinkedContract {
  id: string;
  contract_number: string;
  name: string;
}

export interface MspAsset {
  id: string;
  customer_id: string;
  customer_name: string | null;
  asset_tag: string;
  name: string;
  asset_type: MspAssetType;
  status: MspAssetStatus;
  criticality: MspCriticality;
  manufacturer: string | null;
  model: string | null;
  serial_number: string | null;
  hostname: string | null;
  ip_address: string | null;
  location: string | null;
  purchased_on: string | null;
  warranty_expires_on: string | null;
  maintenance_expires_on: string | null;
  warranty_state: MspWarrantyState;
  maintenance_state: MspWarrantyState;
  coverage_state: MspWarrantyState;
  days_to_warranty_expiry: number | null;
  custom_attributes: Record<string, string>;
  notes: string | null;
  tickets_count: number;
  tickets?: MspLinkedTicket[];
  contracts?: MspLinkedContract[];
}

export interface MspAssetFilters {
  customer_id?: string | null;
  asset_type?: MspAssetType | null;
  status?: MspAssetStatus | null;
  warranty_state?: MspWarrantyState | null;
  search?: string | null;
  page?: number;
  per_page?: number;
}

export interface MspAssetPayload {
  customer_id: string;
  asset_tag?: string | null;
  name: string;
  asset_type: MspAssetType;
  status: MspAssetStatus;
  criticality: MspCriticality;
  manufacturer: string | null;
  model: string | null;
  serial_number: string | null;
  hostname: string | null;
  ip_address: string | null;
  location: string | null;
  purchased_on: string | null;
  warranty_expires_on: string | null;
  maintenance_expires_on: string | null;
  custom_attributes: Record<string, string>;
  notes: string | null;
}

export interface MspAssetLinkPayload {
  type: 'ticket' | 'contract';
  id: string;
}

// --- Release notes ---

export interface MspReleaseNote {
  id: string;
  product_name: string;
  version: string;
  title: string;
  summary: string | null;
  body?: string | null;
  status: MspReleaseNoteStatus;
  published_at: string | null;
  customer_ids: string[] | null;
}

export interface MspReleaseNotePayload {
  product_name: string;
  version: string;
  title: string;
  summary: string | null;
  body: string;
  customer_ids: string[] | null;
}

// --- Dashboard and KPIs ---

export interface MspKpis {
  mrr: number;
  arr: number;
  active_customers: number;
  logo_churn_percent: number;
  net_revenue_churn_percent: number;
  sla_compliance_percent: number;
  burn_rate_hours_30d: number;
  hours_balance_total: number;
  active_contracts: number;
  low_balance_contracts: number;
  open_sla_breaches: number;
  unbilled_leakage: number;
}

export interface MspTrendPoint {
  date: string;
  mrr: number;
  arr: number;
  sla_compliance_percent: number;
}

export interface MspDashboard {
  currency: string;
  kpis: MspKpis;
  trend: MspTrendPoint[];
  low_balance_contracts: MspContract[];
  expiring_assets: MspAsset[];
  hours_balances: MspContract[];
}

export interface MspKpiSnapshot {
  snapshot_date: string;
  mrr: number;
  arr: number;
  active_customers: number;
  logo_churn_percent: number;
  net_revenue_churn_percent: number;
  sla_compliance_percent: number;
  burn_rate_hours_30d: number;
  hours_balance_total: number;
}

// --- Helpdesk ticket integration ---

export interface MspTicketOverview {
  ticket_id: string;
  contract: MspContract | null;
  sla: MspTicketSla | null;
  assets: MspAsset[];
}

export interface MspTicketAssetsPayload {
  asset_ids: string[];
}

// --- Customer portal (`/portal/msp`) ---

export interface MspPortalOverview {
  contracts: MspContract[];
  subscriptions: MspCloudSubscription[];
  assets_count: number;
  open_tickets: number;
  pending_seat_requests: MspSeatEvent[];
}

export interface MspPortalSeatRequestPayload {
  new_quantity: number;
  effective_date: string;
  reason?: string | null;
}

export interface MspPortalTicketPayload {
  subject: string;
  description: string;
  priority?: MspTicketPriority;
  asset_ids?: string[];
}

export interface MspPortalTicketResult {
  id: string;
  ticket_number: string;
}
