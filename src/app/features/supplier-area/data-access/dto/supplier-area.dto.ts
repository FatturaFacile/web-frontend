/** Wire shapes of `{api}/supplier-self-service/*` (see modules/44_SupplierPortal/docs in the API). Decimals travel as strings. */

export type Decimal = string | number;

export interface DataDto<T> {
  data: T;
}

export interface PageMetaDto {
  current_page: number;
  per_page: number;
  total: number;
  last_page?: number;
}

export interface PagedDto<T> {
  data: T[];
  meta?: PageMetaDto;
}

/* ----------------------------------------------------------------- authentication */

export interface PortalUserDto {
  id: string;
  name: string;
  email: string;
  org_role: string;
  status: string;
  locale?: string | null;
  two_factor_enabled?: boolean;
  two_factor_method?: string | null;
  last_login_at?: string | null;
  invited_at?: string | null;
}

export interface LoginRequestReceiptDto {
  status: string;
  expires_in_seconds?: number;
}

export interface AuthenticatedDto {
  status: 'AUTHENTICATED';
  token: string;
  token_type: string;
  expires_at: string;
  user: PortalUserDto;
}

export interface SecondFactorRequiredDto {
  status: 'SECOND_FACTOR_REQUIRED';
  second_factor_token: string;
  method: string;
  expires_in_seconds?: number;
}

export type VerifyResultDto = AuthenticatedDto | SecondFactorRequiredDto;

export interface VerifyPayloadDto {
  email?: string;
  code?: string;
  token?: string;
}

export interface SessionInfoDto {
  auth_method: string;
  user: PortalUserDto | null;
  supplier: { id: string; company_name: string; tenant_id?: string | null };
  session: { expires_at: string; two_factor_verified: boolean } | null;
}

export interface TwoFactorSetupDto {
  method: string;
  secret?: string | null;
  otpauth_uri?: string | null;
  sent?: boolean;
  expires_in_seconds?: number | null;
}

export interface NewOrgUserDto {
  name: string;
  email: string;
  org_role: string;
  locale?: string;
}

/* ------------------------------------------------------------------- qualification */

export interface RequirementDto {
  id: string;
  code: string;
  name: string;
  name_key?: string | null;
  description_key?: string | null;
  criticality: string;
  is_mandatory: boolean;
  requires_expiry: boolean;
  legal_reference?: string | null;
  issuing_authority?: string | null;
  alert_steps?: number[];
}

export interface DossierDocumentDto {
  id: string;
  verification_status: string;
  reference?: string | null;
  issued_at?: string | null;
  expires_at?: string | null;
  days_to_expiry?: number | null;
  has_file?: boolean;
  original_name?: string | null;
  mime_type?: string | null;
  file_size?: number | null;
  submitted_via?: string | null;
  reviewed_at?: string | null;
  rejection_reason?: string | null;
  created_at?: string | null;
}

export interface DossierRowDto {
  requirement: RequirementDto;
  status: string;
  reason?: string | null;
  is_blocking: boolean;
  days_to_expiry?: number | null;
  document?: DossierDocumentDto | null;
  pending_renewal?: DossierDocumentDto | null;
}

export interface DossierDto {
  supplier: { id: string; company_name: string; country?: string | null };
  summary: {
    completeness_percent: Decimal;
    required_count: number;
    approved_count: number;
    warning_count: number;
  };
  blocked_orders_warning: {
    is_blocked: boolean;
    has_active_override: boolean;
    message_key: string | null;
    documents: { requirement_id: string; code: string; reason: string }[];
  };
  rows: DossierRowDto[];
}

/* ------------------------------------------------------------------------- orders */

export interface OrderSummaryDto {
  id: string;
  order_number: string;
  status: string;
  date?: string | null;
  expected_delivery_date?: string | null;
  currency: string;
  total_net?: Decimal | null;
  total_gross?: Decimal | null;
}

export interface OrderLineDto {
  id: string;
  line_number: number;
  description: string;
  supplier_part_number?: string | null;
  uom?: string | null;
  quantity_ordered: Decimal;
  quantity_cancelled?: Decimal;
  quantity_received?: Decimal;
  open_quantity?: Decimal;
  quantity_on_shipping_notices?: Decimal;
  shippable_quantity?: Decimal;
  max_shippable_quantity?: Decimal;
  unit_price: Decimal;
  tax_rate?: Decimal | null;
  line_net_amount?: Decimal | null;
  expected_delivery_date?: string | null;
  confirmed_quantity?: Decimal | null;
  confirmed_delivery_date?: string | null;
  promised_delivery_date?: string | null;
  is_closed?: boolean;
  lot_required?: boolean;
  expiry_required?: boolean;
}

export interface WorkspaceDto {
  id: string;
  order_number: string;
  status: string;
  date?: string | null;
  expected_delivery_date?: string | null;
  promised_delivery_date?: string | null;
  currency: string;
  total_net?: Decimal | null;
  total_tax?: Decimal | null;
  total_gross?: Decimal | null;
  payment_terms_code?: string | null;
  incoterms?: string | null;
  lines: OrderLineDto[];
  confirmation?: {
    confirmation_number?: string | null;
    confirmed_at?: string | null;
    has_variance?: boolean;
  } | null;
  collaboration: {
    confirmation_state: string;
    open_proposal_id: string | null;
    latest_proposal: {
      id: string;
      status: string;
      decision_reason?: string | null;
      decided_at?: string | null;
    } | null;
    can_confirm: boolean;
    can_propose_change: boolean;
    can_create_asn: boolean;
    attachments_count?: number;
  };
}

export interface ProposalValuesDto {
  quantity?: Decimal | null;
  unit_price?: Decimal | null;
  delivery_date?: string | null;
}

export interface ProposalLineDto {
  id: string;
  purchase_order_line_id: string;
  line_number: number;
  description?: string;
  uom?: string | null;
  original: ProposalValuesDto;
  proposed: ProposalValuesDto;
  variance?: {
    quantity_percent?: Decimal | null;
    price_percent?: Decimal | null;
    delivery_days?: number | null;
  };
  note?: string | null;
}

export interface ProposalDto {
  id: string;
  status: string;
  purchase_order_id: string;
  purchase_order?: { id: string; order_number: string; status: string; currency: string } | null;
  header_note?: string | null;
  submitted_at?: string | null;
  original_total_net?: Decimal | null;
  proposed_total_net?: Decimal | null;
  total_variance_percent?: Decimal | null;
  decided_at?: string | null;
  decision_reason?: string | null;
  withdrawn_at?: string | null;
  can_withdraw?: boolean;
  lines?: ProposalLineDto[];
}

export interface ProposalPayloadDto {
  header_note?: string;
  lines: {
    purchase_order_line_id: string;
    quantity?: string;
    unit_price?: string;
    delivery_date?: string;
    note?: string;
  }[];
}

export interface AttachmentDto {
  id: string;
  purchase_order_id: string;
  purchase_order_line_id?: string | null;
  kind: string;
  title?: string | null;
  file_name: string;
  mime_type?: string | null;
  size?: number | null;
  shared_at?: string | null;
}

export interface AsnLineDto {
  id?: string;
  line_number: number;
  purchase_order_line_id: string;
  item_sku?: string | null;
  description?: string | null;
  uom?: string | null;
  quantity_shipped: Decimal;
  quantity_received?: Decimal | null;
  supplier_lot_number?: string | null;
  production_date?: string | null;
  lot_expiry_date?: string | null;
  notes?: string | null;
}

export interface AsnUnitDto {
  id?: string;
  sscc: string;
  unit_type: string;
  gross_weight_kg?: Decimal | null;
  lines?: { asn_line_id?: string; line_number: number; quantity: Decimal }[];
}

export interface AsnDto {
  id: string;
  asn_number: string;
  status: string;
  purchase_order_id: string;
  purchase_order?: { id: string; order_number: string } | null;
  supplier_ddt_number: string;
  supplier_ddt_date?: string | null;
  ship_date?: string | null;
  expected_arrival_date?: string | null;
  carrier_name?: string | null;
  tracking_number?: string | null;
  packages_count?: number | null;
  gross_weight_kg?: Decimal | null;
  notes?: string | null;
  submitted_at?: string | null;
  receiving_started_at?: string | null;
  received_at?: string | null;
  cancelled_at?: string | null;
  cancel_reason?: string | null;
  can_edit?: boolean;
  can_submit?: boolean;
  can_cancel?: boolean;
  lines?: AsnLineDto[];
  logistic_units?: AsnUnitDto[];
  created_at?: string | null;
}

export interface AsnPayloadDto {
  purchase_order_id?: string;
  supplier_ddt_number: string;
  supplier_ddt_date?: string;
  ship_date: string;
  expected_arrival_date?: string;
  carrier_name?: string;
  tracking_number?: string;
  packages_count?: number;
  gross_weight_kg?: string;
  notes?: string;
  lines: {
    purchase_order_line_id: string;
    quantity_shipped: string;
    supplier_lot_number?: string;
    production_date?: string;
    lot_expiry_date?: string;
    notes?: string;
  }[];
  logistic_units: {
    sscc: string;
    unit_type: string;
    gross_weight_kg?: string;
    lines: { line_number: number; quantity: string }[];
  }[];
}

/* ------------------------------------------------------------------------ rating */

export interface RatingKpiDto {
  key: string;
  value?: Decimal | null;
  weight: Decimal;
  effective_weight?: Decimal | null;
  data_available: boolean;
  sample?: Record<string, Decimal | null>;
}

export interface RatingHintDto {
  code: string;
  kpi?: string | null;
  severity: string;
  params?: Record<string, string | number | null>;
  message?: string;
}

export interface VendorRatingDto {
  rated: boolean;
  tier?: string | null;
  total_score?: Decimal | null;
  previous_tier?: string | null;
  score_delta?: Decimal | null;
  period_from?: string | null;
  period_to?: string | null;
  computed_at?: string | null;
  thresholds?: { a: Decimal; b: Decimal; c: Decimal } | null;
  kpis?: RatingKpiDto[];
  blocking_reasons?: { requirement_id: string; code: string; reason: string }[];
  hints?: RatingHintDto[];
}

/* ------------------------------------------------------------------ self-billing */

export interface AgreementDto {
  id: string;
  agreement_number: string;
  status: string;
  fiscal_regime: string;
  document_type?: string | null;
  source_type: string;
  frequency: string;
  effective_from?: string | null;
  effective_to?: string | null;
  currency: string;
  document_language?: string | null;
  payment_terms_days?: number | null;
  numbering_prefix?: string | null;
  is_accepted: boolean;
  accepted_at?: string | null;
  acceptance_signed_on?: string | null;
  acceptance_reference?: string | null;
  can_accept: boolean;
}

export interface BillingDocumentLineDto {
  line_number: number;
  source_reference?: string | null;
  description: string;
  quantity: Decimal;
  uom?: string | null;
  unit_price: Decimal;
  net_amount: Decimal;
  vat_rate: Decimal;
  performance_date?: string | null;
}

export interface BillingDocumentDto {
  id: string;
  agreement_id: string;
  agreement_number: string;
  fiscal_regime: string;
  document_type?: string | null;
  document_number?: string | null;
  document_date?: string | null;
  period_from?: string | null;
  period_to?: string | null;
  currency: string;
  document_language?: string | null;
  total_net: Decimal;
  total_tax: Decimal;
  total_gross: Decimal;
  vat_breakdown?: {
    rate: Decimal;
    nature?: string | null;
    legal_reference?: string | null;
    taxable: Decimal;
    tax: Decimal;
  }[];
  payment_reference?: string | null;
  payment_due_date?: string | null;
  issued_at?: string | null;
  sdi_status?: string | null;
  downloads?: { xml: boolean; pdf: boolean };
  lines?: BillingDocumentLineDto[];
}
