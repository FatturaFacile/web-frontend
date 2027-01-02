/** Wire shapes of the Mod 050 self-service endpoints that complete the supplier area (the API owns the field names). */

export interface PortalDashboard {
  open_rfqs: number;
  orders_to_confirm: number;
  change_proposals_pending: number;
  asns_in_transit: number;
  compliance: { expiring: number; expired: number; missing: number; pending_verification: number };
  invoices: {
    total: number;
    by_processing_status: Record<string, number>;
    by_payment_status: Record<string, number>;
  };
}

export type ComplianceState = 'missing' | 'pending_verification' | 'valid' | 'expiring' | 'expired' | 'rejected';

export interface ComplianceRow {
  requirement_id: string;
  code: string;
  name: string;
  is_mandatory: boolean;
  requires_expiry: boolean;
  state: ComplianceState;
  submission_id: string | null;
  document_number: string | null;
  issued_at: string | null;
  expires_at: string | null;
  days_to_expiry: number | null;
  rejection_reason: string | null;
}

export interface ComplianceUpload {
  requirement_id: string;
  reference: string | null;
  issued_at: string | null;
  expires_at: string | null;
  notes?: string | null;
  file: File;
}

export interface PortalProfile {
  company_name: string;
  vat_number: string | null;
  fiscal_code: string | null;
  email: string | null;
  phone: string | null;
  pec: string | null;
  sdi_code: string | null;
  country: string | null;
  iban_masked: string | null;
}

/** Where the onboarding of the supplier stands (`supplier_portal` vocabulary of the API). */
export type PortalOnboardingStatus =
  'invited' | 'registration_submitted' | 'documents_required' | 'under_review' | 'approved' | 'rejected' | 'blocked';

export interface PortalRequirement {
  id: string;
  code: string;
  name: string;
  country: string | null;
  is_mandatory: boolean;
  requires_expiry: boolean;
  legal_reference: string | null;
  issuing_authority: string | null;
}

export interface PortalSubmission {
  id: string;
  requirement_id: string;
  status: 'submitted' | 'accepted' | 'rejected' | 'superseded';
  reference: string | null;
  issued_at: string | null;
  expires_at: string | null;
  is_expired: boolean;
  original_name: string | null;
  rejection_reason: string | null;
  created_at: string | null;
}

/** `GET /supplier-self-service/me`: the profile with the onboarding, the required documents and what was sent. */
export interface PortalSelfView extends PortalProfile {
  supplier_id: string;
  qualification_status: string;
  onboarding_status: PortalOnboardingStatus | null;
  status_reason: string | null;
  can_edit: boolean;
  requirements: PortalRequirement[];
  /** Newest first. */
  documents: PortalSubmission[];
}

/** Body of `POST /supplier-self-service/registration`. */
export interface PortalRegistration {
  legal_name: string;
  country: 'IT' | 'CH';
  vat_number: string;
  tax_code: string | null;
  address_line: string;
  postal_code: string;
  city: string;
  contact_name: string;
  contact_email: string;
  contact_phone: string | null;
}

export interface RegistrationReceipt {
  status: PortalOnboardingStatus;
  country: 'IT' | 'CH';
}

/** The newest version sent for a requirement, or null when none was sent. */
export function latestSubmission(view: Pick<PortalSelfView, 'documents'>, requirementId: string): PortalSubmission | null {
  return view.documents.find((document) => document.requirement_id === requirementId) ?? null;
}

/** Mandatory requirements without a usable version: the API refuses the review until there is none. */
export function missingMandatory(view: Pick<PortalSelfView, 'documents' | 'requirements'>): PortalRequirement[] {
  return view.requirements.filter((requirement) => {
    if (!requirement.is_mandatory) {
      return false;
    }
    const latest = latestSubmission(view, requirement.id);
    return latest === null || latest.status === 'rejected' || latest.is_expired;
  });
}

export type ProfileChangeField = 'company_name' | 'email' | 'phone' | 'pec' | 'sdi_code';

export const PROFILE_CHANGE_FIELDS: readonly ProfileChangeField[] = ['company_name', 'email', 'phone', 'pec', 'sdi_code'];

export interface ProfileChange {
  id: string;
  supplier_id: string;
  status: 'pending' | 'approved' | 'rejected';
  current_values: Partial<Record<ProfileChangeField, string | null>>;
  requested_values: Partial<Record<ProfileChangeField, string | null>>;
  reason: string | null;
  decided_at: string | null;
  decision_note: string | null;
  created_at: string | null;
}

/** A bank detail change the supplier asked for; the IBAN comes back masked. */
export interface OwnBankChange {
  id: string;
  status: 'pending' | 'applied' | 'rejected' | 'cancelled';
  account_holder: string;
  iban_masked: string | null;
  created_at: string | null;
  rejection_reason: string | null;
}

export interface BankChangeRequest {
  account_holder: string;
  iban: string;
  bic: string | null;
  bank_name: string | null;
  reason: string | null;
}

export interface ActivityEntry {
  id: string;
  supplier_id: string | null;
  actor_type: 'supplier' | 'buyer';
  actor_id: string | null;
  action: string;
  subject_type: string | null;
  subject_id: string | null;
  ip_address: string | null;
  user_agent: string | null;
  diff: Record<string, { from: unknown; to: unknown }> | null;
  created_at: string;
}

export interface PortalInvoiceRow {
  id: string;
  invoice_number: string;
  document_type: string;
  date: string;
  due_date: string | null;
  total_amount: string;
  total_paid: string;
  currency: string;
  processing_status: string;
  payment_status: string;
}

export interface InvoiceTimelineStep {
  step: string;
  reached: boolean;
  at: string | null;
}

export type InvoiceMatchFlag = 'not_received' | 'invoiced_beyond_received' | 'invoiced_beyond_ordered';

export interface InvoiceMatchingLine {
  line_number: number;
  description: string | null;
  uom: string | null;
  unit_price: string;
  quantity_ordered: string;
  quantity_received: string;
  quantity_invoiced: string;
  quantity_to_invoice: string;
  quantity_over_invoiced: string;
  received_value: string;
  flags: InvoiceMatchFlag[];
}

/** Read-only three-way match view of an invoice tied to an order: quantities per line and the result of the match. */
export interface InvoiceMatching {
  status: string | null;
  purchase_order_id: string;
  evaluated_at: string | null;
  totals: {
    ordered_value: string;
    received_value: string;
    invoice_net: string;
    variance_amount: string;
    variance_percentage: string;
  } | null;
  lines: InvoiceMatchingLine[];
}

export interface PortalInvoiceDetail extends Omit<PortalInvoiceRow, 'document_type'> {
  purchase_order_id: string | null;
  asn_id: string | null;
  timeline: InvoiceTimelineStep[];
  payments: { value_date: string; amount: string; currency: string; payment_reference: string | null }[];
  /** Quantities per order line and the match result; null when the invoice is not tied to an order of the supplier. */
  matching: InvoiceMatching | null;
}

export interface InvoiceSubmission {
  file: File;
  invoice_number: string;
  date: string;
  due_date: string | null;
  total_net: string | null;
  total_tax: string | null;
  total_amount: string;
  currency: string | null;
  purchase_order_id: string | null;
  notes: string | null;
}

export interface PortalRfqRow {
  id: string;
  rfq_number: string;
  title: string;
  status: string;
  currency: string;
  response_deadline: string;
  invitation_status: string | null;
  can_quote: boolean;
}

export interface PortalRfqDetail extends PortalRfqRow {
  notes: string | null;
  lines: { id: string; line_number: number; description: string; quantity: string; uom: string; required_by_date: string | null }[];
  /** The bid already saved or sent by the supplier, if any. */
  quote?: PortalRfqQuote | null;
}

export interface PortalRfqQuote {
  quote_reference: string | null;
  valid_until: string | null;
  payment_terms_days: number;
  incoterms: string | null;
  general_notes: string | null;
  attachment_name: string | null;
  status: string;
  lines: {
    rfq_line_id: string;
    is_no_bid: boolean;
    quantity: string;
    unit_price: string;
    lead_time_days: number | null;
    minimum_order_quantity: string | null;
    supplier_notes: string | null;
  }[];
}

export interface RfqAttachment {
  id: string;
  file_name: string;
  mime_type: string;
  size_bytes: number;
}

export interface BidLineInput {
  rfq_line_id: string;
  unit_price: string;
  quoted_quantity: string | null;
  lead_time_days: number | null;
  minimum_order_quantity: string | null;
  is_no_bid: boolean;
  supplier_notes: string | null;
}

export interface BidInput {
  action: 'draft' | 'submit';
  supplier_quote_reference: string | null;
  valid_until: string | null;
  payment_terms_days: number | null;
  incoterms: string | null;
  general_notes: string | null;
  lines: BidLineInput[];
  attachment: File | null;
}

export interface MagicExchange {
  token: string;
  expires_at: string;
  purpose: 'login' | 'rfq' | 'purchase_order';
  subject_type: string | null;
  subject_id: string | null;
  supplier: { id: string; company_name: string };
}

/** Answer of a magic link whose user has a second factor: no session until the second step succeeds. */
export interface MagicSecondFactor {
  status: 'SECOND_FACTOR_REQUIRED';
  second_factor_token: string;
  method: string;
  purpose: MagicExchange['purpose'];
  subject_id: string | null;
}

export function isMagicSecondFactor(answer: MagicExchange | MagicSecondFactor): answer is MagicSecondFactor {
  return 'second_factor_token' in answer;
}

/** Where a magic link lands inside the supplier area. */
export function magicLandingPath(exchange: Pick<MagicExchange, 'purpose' | 'subject_id'>): string {
  if (exchange.purpose === 'rfq' && exchange.subject_id) {
    return `rfqs/${exchange.subject_id}`;
  }
  if (exchange.purpose === 'purchase_order' && exchange.subject_id) {
    return `orders/${exchange.subject_id}`;
  }
  return 'onboarding';
}

/** Whether a state of the compliance matrix asks the supplier to act (send, renew or correct a document). */
export function complianceNeedsAction(state: ComplianceState): boolean {
  return state === 'missing' || state === 'expired' || state === 'rejected' || state === 'expiring';
}
