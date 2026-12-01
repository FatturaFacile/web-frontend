/**
 * Packaging, returnable containers and environmental contributions (Mod 151): CONAI (IT) and SWICO / SENS / INOBAT / VetroSwiss vRG (CH).
 * Enumeration values (materials, levels, schemes, ...) are plain strings taken from `GET packaging/options`; their labels are the seeded keys
 * `PKG.V.<KIND>.<VALUE>`, so the frontend never lists or translates them.
 */

export interface PkgPageMeta {
  current_page: number;
  per_page: number;
  total: number;
  last_page: number;
  total_deposit_held?: number;
  overdue_partners?: number;
}

export interface PkgEnvelope<T> {
  success: boolean;
  message: string;
  data: T;
  meta?: PkgPageMeta;
}

export type PkgCountry = 'IT' | 'CH' | string;

/** Movement types accepted by `POST packaging/returnables/movements`. */
export const PKG_MOVEMENT_TYPES = ['DELIVERY_OUT', 'RETURN_IN', 'ADJUSTMENT'] as const;
export type PkgMovementType = (typeof PKG_MOVEMENT_TYPES)[number];

/** Document types of a packaging document panel and of a movement. */
export type PkgDocumentType = 'delivery_note' | 'invoice';

export type PkgExportFormat = 'csv' | 'pdf' | 'xml';

// --- Options ---

export interface PkgContainer {
  id: string;
  code: string;
  container_type: string;
  name: string;
  product_id: string | null;
  deposit_unit_value: number;
  currency: string;
  max_return_days: number;
  is_active: boolean;
}

export interface PkgContainerPayload {
  code: string;
  container_type: string;
  name: string;
  product_id: string | null;
  deposit_unit_value: number;
  currency: string;
  max_return_days: number;
  is_active: boolean;
}

/** One option of an enumeration: the API sends the bare value (a `{ value }` object is tolerated). */
export type PkgOptionItem = string | { value: string };

export interface PkgTariffCodes {
  SWICO: PkgOptionItem[];
  SENS: PkgOptionItem[];
  INOBAT: PkgOptionItem[];
  VETROSWISS: PkgOptionItem[];
}

export interface PkgDeclarationForms {
  IT: PkgOptionItem[];
  CH: PkgOptionItem[];
}

/** Answer of `GET packaging/options`. */
export interface PkgOptionsResponse {
  country: PkgCountry;
  currency: string;
  materials: PkgOptionItem[];
  levels: PkgOptionItem[];
  schemes: PkgOptionItem[];
  tariff_bases: PkgOptionItem[];
  conai_statuses: PkgOptionItem[];
  display_modes: PkgOptionItem[];
  container_kinds: PkgOptionItem[];
  partner_roles: PkgOptionItem[];
  movement_types: PkgOptionItem[];
  billing_statuses: PkgOptionItem[];
  deposit_regimes: PkgOptionItem[];
  period_types: PkgOptionItem[];
  declaration_forms: PkgDeclarationForms;
  tariff_codes: PkgTariffCodes;
  containers: PkgContainer[];
}

/** Options with every enumeration reduced to its plain values. */
export interface PkgOptions {
  country: PkgCountry;
  currency: string;
  materials: string[];
  levels: string[];
  schemes: string[];
  tariffBases: string[];
  conaiStatuses: string[];
  displayModes: string[];
  containerKinds: string[];
  partnerRoles: string[];
  movementTypes: string[];
  billingStatuses: string[];
  depositRegimes: string[];
  periodTypes: string[];
  declarationForms: { IT: string[]; CH: string[] };
  tariffCodes: { SWICO: string[]; SENS: string[]; INOBAT: string[]; VETROSWISS: string[] };
  containers: PkgContainer[];
}

// --- Product packaging specification ---

export interface PkgSpec {
  level: string;
  material: string | null;
  units_per_package: number;
  packaging_unit_weight_kg: number;
  returnable_container_type_id: string | null;
  swico_sens_tariff_code_ch: string | null;
  inobat_battery_category_ch: string | null;
  vetroswiss_prs_code_ch: string | null;
  battery_weight_kg: number | null;
  units_subject_to_vrg: number | null;
  conai_paid_upstream: boolean;
}

export interface PkgSpecResponse {
  product_id: string;
  levels: PkgSpec[];
}

export interface PkgEstimatePayload {
  product_id: string;
  quantity: number;
  contact_id?: string;
  date?: string;
  levels?: PkgSpec[];
}

export interface PkgContribution {
  scheme: string;
  tariff_code: string | null;
  material: string | null;
  weight_kg: number;
  units: number;
  rate_per_kg: number;
  rate_per_unit: number;
  gross_amount: number;
  exempt_amount: number;
  net_amount: number;
  exemption_percentage: number;
  display_mode: string;
  currency: string;
}

export interface PkgEstimateLevel {
  level: string;
  material: string | null;
  packages: number;
  weight_kg: number;
}

export interface PkgNotice {
  code: string;
  text: string;
}

export interface PkgWarning {
  code: string;
  message: string;
}

export interface PkgEstimate {
  country: PkgCountry;
  currency: string;
  date: string;
  levels: PkgEstimateLevel[];
  contributions: PkgContribution[];
  total_net: number;
  total_gross: number;
  total_exempt: number;
  display_mode: string;
  notices: PkgNotice[];
  warnings: PkgWarning[];
}

// --- Partner profile ---

export interface PkgPartnerProfile {
  conai_status: string;
  exemption_plafond_percentage: number | null;
  exemption_protocol_reference: string | null;
  exemption_valid_until: string | null;
  display_mode: string | null;
}

export interface PkgPartnerProfilePayload {
  conai_status: string;
  exemption_plafond_percentage: number;
  exemption_protocol_reference?: string | null;
  exemption_valid_until?: string | null;
  display_mode?: string | null;
}

// --- Tariffs ---

export interface PkgTariff {
  id: string;
  country_iso: string;
  scheme: string;
  tariff_code: string;
  material: string | null;
  basis: string;
  rate_per_ton: number | null;
  rate_per_kg: number | null;
  rate_per_unit: number | null;
  currency: string;
  valid_from: string;
  valid_to: string | null;
  label_key: string | null;
  custom_label: string | null;
  is_global: boolean;
}

export interface PkgTariffPayload {
  country_iso: string;
  scheme: string;
  tariff_code: string;
  material: string | null;
  basis: string;
  rate_per_ton: number | null;
  rate_per_kg: number | null;
  rate_per_unit: number | null;
  currency: string;
  valid_from: string;
  valid_to: string | null;
  custom_label?: string | null;
}

export interface PkgTariffFilters {
  country_iso?: string;
  scheme?: string;
  active_on?: string;
  q?: string;
  per_page?: number;
  page?: number;
}

// --- Returnable ledger ---

export interface PkgLedgerEntry {
  id: string;
  partner_id: string;
  partner_name: string;
  partner_role: string;
  document_type: string | null;
  document_id: string | null;
  document_date: string | null;
  due_return_date: string | null;
  container_type_id: string;
  container_code: string;
  container_name: string;
  container_type: string;
  movement_type: string;
  delivered_qty: number;
  returned_qty: number;
  billed_qty: number;
  open_unreturned_qty: number;
  balance_at_partner: number;
  deposit_unit_value: number;
  deposit_total_amount: number;
  currency: string;
  vat_exempt_regime: string | null;
  billing_status: string;
  is_overdue: boolean;
  billed_invoice_id: string | null;
  deposit_invoice_id: string | null;
  notes: string | null;
}

export interface PkgBalance {
  partner_id: string;
  partner_name: string;
  partner_role: string;
  container_type_id: string;
  container_code: string;
  container_name: string;
  container_type: string;
  delivered_qty: number;
  returned_qty: number;
  billed_qty: number;
  open_qty: number;
  deposit_held: number;
  overdue_qty: number;
  oldest_due_date: string | null;
  currency: string;
}

export interface PkgLedgerFilters {
  partner_id?: string;
  partner_role?: string;
  container_type_id?: string;
  container_kind?: string;
  billing_status?: string;
  overdue?: number;
  from?: string;
  to?: string;
  per_page?: number;
  page?: number;
}

export interface PkgPartnerStatement {
  partner: { id: string; name: string; country: string | null };
  balances: PkgBalance[];
  entries: PkgLedgerEntry[];
  totals: { deposit_held: number; overdue_qty: number };
}

export interface PkgMovementPayload {
  partner_id: string;
  partner_role: string;
  container_type_id: string;
  movement_type: string;
  quantity: number;
  document_type?: PkgDocumentType | null;
  document_id?: string | null;
  document_date?: string | null;
  notes?: string | null;
}

export interface PkgReconcilePayload {
  partner_id?: string;
  reference_date?: string;
  emit?: boolean;
}

export interface PkgReconciledInvoice {
  invoice_id: string;
  invoice_number: string | null;
  partner_id: string;
  partner_name: string;
  status: string;
  total_gross: number;
  currency: string;
  containers: { container_type_id: string; code: string; quantity: number }[];
}

export interface PkgReconcileResult {
  reference_date: string;
  partners_billed: number;
  containers_billed: number;
  invoices: PkgReconciledInvoice[];
}

// --- Documents ---

export interface PkgDdtPackaging {
  document_id: string;
  document_type: string;
  country: PkgCountry;
  contributions: PkgContribution[];
  display_mode: string;
  notices: PkgNotice[];
  returnables: PkgLedgerEntry[];
}

export interface PkgContainerSuggestion {
  container_type_id: string;
  code: string;
  name: string;
  suggested_quantity: number;
}

export interface PkgDepositLine {
  item_id: string;
  description: string;
  quantity: number;
  unit_price: number;
  line_total: number;
  natura: string | null;
  regime: string | null;
  container_type_id: string | null;
}

export interface PkgInvoicePackaging {
  document_id: string;
  document_type: string;
  status: string;
  can_recalculate: boolean;
  country: PkgCountry;
  contributions: PkgContribution[];
  deposit_lines: PkgDepositLine[];
  notices: PkgNotice[];
  totals: {
    contribution_net: number;
    contribution_gross: number;
    contribution_exempt: number;
    deposit_total: number;
  };
}

// --- Declarations ---

export interface PkgDeclarationLine {
  tariff_code: string;
  material: string | null;
  total_weight_kg: number;
  total_weight_tons: number;
  total_units: number;
  exempt_weight_kg: number;
  exempt_amount: number;
  net_weight_kg: number;
  net_units: number;
  contribution_amount: number;
}

export interface PkgDeclaration {
  id: string | null;
  country_iso: string;
  period_type: string;
  period_start: string;
  period_end: string;
  consortium_or_form_code: string;
  total_weight_kg: number;
  total_units: number;
  exempt_amount: number;
  total_amount: number;
  currency: string;
  status: string;
  finalized_at: string | null;
  exported_at: string | null;
  lines: PkgDeclarationLine[];
}

export interface PkgDeclarationPayload {
  country_iso: string;
  consortium_or_form_code: string;
  period_type: string;
  period_start: string;
  period_end?: string;
}

export interface PkgDeclarationFilters {
  country_iso?: string;
  form?: string;
  status?: string;
  per_page?: number;
  page?: number;
}
