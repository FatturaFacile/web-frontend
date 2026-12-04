import { HttpClient, HttpHeaders } from '@angular/common/http';
import { inject, Service, signal } from '@angular/core';
import { environment } from '@env';
import { Observable, tap } from 'rxjs';

/** Envelope of the supplier area answers. */
export interface AreaResponse<T> {
  data: T;
}

export type AreaRecord = Record<string, unknown>;

/** Where a magic link opens the portal (the record it was sent for). */
export interface SupplierMagicLinkExchange {
  token: string;
  expires_at: string;
  purpose: 'login' | 'rfq' | 'purchase_order';
  subject_type: string | null;
  subject_id: string | null;
  supplier: { id: string; company_name: string };
}

export interface SupplierAreaComplianceCounters {
  expiring: number;
  expired: number;
  missing: number;
  pending_verification: number;
}

export interface SupplierAreaDashboard {
  open_rfqs: number;
  orders_to_confirm: number;
  amendments_pending: number;
  asns_in_transit: number;
  compliance: SupplierAreaComplianceCounters;
  invoices: { total: number; by_processing_status: Record<string, number>; by_payment_status: Record<string, number> };
}

export type SupplierComplianceState = 'missing' | 'pending_verification' | 'valid' | 'expiring' | 'expired' | 'rejected';

export interface SupplierComplianceRow {
  requirement_id: string;
  code: string;
  name: string;
  is_mandatory: boolean;
  requires_expiry: boolean;
  state: SupplierComplianceState;
  submission_id: string | null;
  document_number: string | null;
  issued_at: string | null;
  expires_at: string | null;
  days_to_expiry: number | null;
  rejection_reason: string | null;
}

export interface SupplierAreaProfile {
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

export type SupplierProfileChangeStatus = 'pending' | 'approved' | 'rejected';

export interface SupplierProfileChangeRecord {
  id: string;
  supplier_id: string;
  status: SupplierProfileChangeStatus;
  current_values: Record<string, string | null>;
  requested_values: Record<string, string | null>;
  reason: string | null;
  decided_at: string | null;
  decision_note: string | null;
  created_at: string | null;
}

export interface SupplierProfileChangePayload {
  company_name?: string | null;
  email?: string | null;
  phone?: string | null;
  pec?: string | null;
  sdi_code?: string | null;
  reason?: string | null;
}

export interface SupplierActivityEntry {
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

export type SupplierOrderConfirmationState = 'awaiting_confirmation' | 'amendment_pending' | 'confirmed' | 'amendment_rejected' | 'cancelled';

export type SupplierAmendmentStatus = 'pending' | 'approved' | 'rejected' | 'withdrawn';

export interface SupplierAmendmentLine {
  purchase_order_line_id: string;
  proposed_quantity: string | null;
  proposed_unit_price: string | null;
  proposed_delivery_date: string | null;
  note: string | null;
}

export interface SupplierAmendment {
  id: string;
  purchase_order_id: string;
  order_number?: string;
  supplier_id: string;
  status: SupplierAmendmentStatus;
  reason: string;
  supplier_note: string | null;
  proposed_delivery_date: string | null;
  price_adjustment_note: string | null;
  requested_at: string;
  decided_at: string | null;
  decision_note: string | null;
  lines?: SupplierAmendmentLine[];
}

export type SupplierAmendmentReason = 'delivery_date' | 'quantity' | 'price' | 'availability' | 'other';

export interface SupplierAmendmentPayload {
  reason: SupplierAmendmentReason;
  supplier_note?: string | null;
  proposed_delivery_date?: string | null;
  price_adjustment_note?: string | null;
  lines?: {
    purchase_order_line_id: string;
    proposed_quantity?: number | null;
    proposed_unit_price?: number | null;
    proposed_delivery_date?: string | null;
    note?: string | null;
  }[];
}

export type SupplierAsnStatus = 'draft' | 'submitted' | 'received' | 'cancelled';

export interface SupplierAsnLineRecord {
  purchase_order_id: string;
  purchase_order_line_id: string;
  quantity_shipped: string;
  batch_number: string | null;
  expiry_date: string | null;
  package_reference: string | null;
}

export interface SupplierAsnRecord {
  id: string;
  asn_number: string;
  supplier_id: string;
  status: SupplierAsnStatus;
  carrier_name: string | null;
  tracking_number: string | null;
  waybill_number: string | null;
  shipped_at: string | null;
  estimated_arrival_date: string | null;
  package_count: number | null;
  gross_weight_kg: string | null;
  net_weight_kg: string | null;
  volume_m3: string | null;
  length_cm: string | null;
  width_cm: string | null;
  height_cm: string | null;
  notes: string | null;
  submitted_at: string | null;
  received_at: string | null;
  orders?: { purchase_order_id: string; purchase_receipt_id: string | null }[];
  lines?: SupplierAsnLineRecord[];
}

export interface SupplierAsnPayload {
  submit?: boolean;
  purchase_order_ids: string[];
  carrier_name?: string | null;
  tracking_number?: string | null;
  waybill_number?: string | null;
  shipped_at?: string | null;
  estimated_arrival_date?: string | null;
  package_count?: number | null;
  gross_weight_kg?: number | null;
  net_weight_kg?: number | null;
  volume_m3?: number | null;
  length_cm?: number | null;
  width_cm?: number | null;
  height_cm?: number | null;
  notes?: string | null;
  lines: { purchase_order_line_id: string; quantity_shipped: number; batch_number?: string | null; expiry_date?: string | null; package_reference?: string | null }[];
  delivery_note?: File | null;
}

export interface SupplierInvoicePayload {
  file: File;
  invoice_number: string;
  date: string;
  due_date?: string | null;
  total_net?: number | null;
  total_tax?: number | null;
  total_amount: number;
  currency?: string | null;
  purchase_order_id?: string | null;
  asn_id?: string | null;
  notes?: string | null;
}

export interface SupplierInvoiceTimelineStep {
  step: 'received' | 'under_approval' | 'approved_for_payment' | 'rejected' | 'on_hold' | 'paid';
  reached: boolean;
  at: string | null;
}

export interface SupplierInvoiceDetail {
  id: string;
  invoice_number: string;
  date: string;
  due_date: string | null;
  total_amount: string;
  total_paid: string;
  currency: string;
  processing_status: string;
  payment_status: string;
  purchase_order_id: string | null;
  asn_id: string | null;
  timeline: SupplierInvoiceTimelineStep[];
  payments: { value_date: string; amount: string; currency: string; payment_reference: string | null }[];
}

export interface SupplierRfqAttachment {
  id: string;
  file_name: string;
  mime_type: string;
  size_bytes: number;
}

export interface SupplierBidLinePayload {
  rfq_line_id: string;
  is_no_bid?: boolean;
  quoted_quantity?: number | null;
  unit_price?: number | null;
  discount_percent?: number | null;
  lead_time_days?: number | null;
  minimum_order_quantity?: number | null;
  promised_delivery_date?: string | null;
  supplier_notes?: string | null;
  tax_rate?: number | null;
}

export interface SupplierBidPayload {
  action: 'draft' | 'submit';
  supplier_quote_reference?: string | null;
  currency_code?: string | null;
  payment_terms_days?: number | null;
  incoterms?: string | null;
  shipping_cost?: number | null;
  valid_until?: string | null;
  general_notes?: string | null;
  lines: SupplierBidLinePayload[];
  quote_attachment?: File | null;
}

export interface SupplierAreaDocumentPayload {
  requirement_id: string;
  file: File;
  reference?: string | null;
  issued_at?: string | null;
  expires_at?: string | null;
  notes?: string | null;
}

export interface SupplierAreaBankChangePayload {
  account_holder: string;
  iban: string;
  bic?: string | null;
  bank_name?: string | null;
  reason?: string | null;
}

const SESSION_KEY = 'supplier-portal-area-token';

/**
 * Supplier side of the self-service portal. The session token (from a magic link exchange or the personal link) lives in
 * session storage and travels in the `X-Supplier-Token` header; it never appears in a URL.
 */
@Service()
export class SupplierPortalAreaApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/supplier-self-service`;

  readonly token = signal<string | null>(this.readStored());

  setToken(token: string | null): void {
    this.token.set(token);
    try {
      if (token === null) {
        sessionStorage.removeItem(SESSION_KEY);
      } else {
        sessionStorage.setItem(SESSION_KEY, token);
      }
    } catch {
      // Storage may be blocked: the token then lives in memory only.
    }
  }

  private readStored(): string | null {
    try {
      return sessionStorage.getItem(SESSION_KEY);
    } catch {
      return null;
    }
  }

  private options(): { headers: HttpHeaders } {
    return { headers: new HttpHeaders({ 'X-Supplier-Token': this.token() ?? '' }) };
  }

  // Session
  exchangeMagicLink(token: string): Observable<AreaResponse<SupplierMagicLinkExchange>> {
    return this.http.post<AreaResponse<SupplierMagicLinkExchange>>(`${this.base}/auth/exchange`, { token }).pipe(tap((res) => this.setToken(res.data.token)));
  }

  logout(): Observable<{ logged_out: boolean }> {
    return this.http.post<{ logged_out: boolean }>(`${this.base}/logout`, {}, this.options()).pipe(tap(() => this.setToken(null)));
  }

  getDashboard(): Observable<AreaResponse<SupplierAreaDashboard>> {
    return this.http.get<AreaResponse<SupplierAreaDashboard>>(`${this.base}/dashboard`, this.options());
  }

  getMe(): Observable<AreaResponse<AreaRecord>> {
    return this.http.get<AreaResponse<AreaRecord>>(`${this.base}/me`, this.options());
  }

  getActivity(): Observable<AreaResponse<SupplierActivityEntry[]>> {
    return this.http.get<AreaResponse<SupplierActivityEntry[]>>(`${this.base}/activity`, this.options());
  }

  // Compliance and company data
  getCompliance(): Observable<AreaResponse<SupplierComplianceRow[]>> {
    return this.http.get<AreaResponse<SupplierComplianceRow[]>>(`${this.base}/compliance`, this.options());
  }

  uploadDocument(payload: SupplierAreaDocumentPayload): Observable<AreaResponse<AreaRecord>> {
    const form = new FormData();
    form.append('requirement_id', payload.requirement_id);
    form.append('file', payload.file);
    for (const key of ['reference', 'issued_at', 'expires_at', 'notes'] as const) {
      const value = payload[key];
      if (value !== undefined && value !== null && value !== '') {
        form.append(key, value);
      }
    }
    return this.http.post<AreaResponse<AreaRecord>>(`${this.base}/documents`, form, this.options());
  }

  getProfile(): Observable<AreaResponse<SupplierAreaProfile>> {
    return this.http.get<AreaResponse<SupplierAreaProfile>>(`${this.base}/profile`, this.options());
  }

  getProfileChanges(): Observable<AreaResponse<SupplierProfileChangeRecord[]>> {
    return this.http.get<AreaResponse<SupplierProfileChangeRecord[]>>(`${this.base}/profile-changes`, this.options());
  }

  requestProfileChange(payload: SupplierProfileChangePayload): Observable<AreaResponse<SupplierProfileChangeRecord>> {
    return this.http.post<AreaResponse<SupplierProfileChangeRecord>>(`${this.base}/profile-changes`, payload, this.options());
  }

  getBankChanges(): Observable<AreaResponse<AreaRecord[]>> {
    return this.http.get<AreaResponse<AreaRecord[]>>(`${this.base}/bank-changes`, this.options());
  }

  requestBankChange(payload: SupplierAreaBankChangePayload): Observable<AreaResponse<AreaRecord>> {
    return this.http.post<AreaResponse<AreaRecord>>(`${this.base}/bank-changes`, payload, this.options());
  }

  // Requests for quotation
  getRfqs(): Observable<AreaResponse<AreaRecord[]>> {
    return this.http.get<AreaResponse<AreaRecord[]>>(`${this.base}/rfqs`, this.options());
  }

  getRfq(id: string): Observable<AreaResponse<AreaRecord>> {
    return this.http.get<AreaResponse<AreaRecord>>(`${this.base}/rfqs/${id}`, this.options());
  }

  declineRfq(id: string): Observable<{ declined: boolean }> {
    return this.http.post<{ declined: boolean }>(`${this.base}/rfqs/${id}/decline`, {}, this.options());
  }

  getRfqAttachments(id: string): Observable<AreaResponse<SupplierRfqAttachment[]>> {
    return this.http.get<AreaResponse<SupplierRfqAttachment[]>>(`${this.base}/rfqs/${id}/attachments`, this.options());
  }

  downloadRfqAttachment(rfqId: string, attachmentId: string): Observable<Blob> {
    return this.http.get(`${this.base}/rfqs/${rfqId}/attachments/${attachmentId}/download`, { ...this.options(), responseType: 'blob' });
  }

  /** Saves a draft, submits or revises the quote (multipart: the lines travel as JSON text). */
  submitBid(id: string, payload: SupplierBidPayload): Observable<AreaResponse<AreaRecord>> {
    const form = new FormData();
    form.append('action', payload.action);
    form.append('lines', JSON.stringify(payload.lines));
    for (const key of ['supplier_quote_reference', 'currency_code', 'payment_terms_days', 'incoterms', 'shipping_cost', 'valid_until', 'general_notes'] as const) {
      const value = payload[key];
      if (value !== undefined && value !== null && value !== '') {
        form.append(key, String(value));
      }
    }
    if (payload.quote_attachment) {
      form.append('quote_attachment', payload.quote_attachment);
    }
    return this.http.post<AreaResponse<AreaRecord>>(`${this.base}/rfqs/${id}/bid`, form, this.options());
  }

  // Purchase orders
  getPurchaseOrders(): Observable<AreaResponse<AreaRecord[]>> {
    return this.http.get<AreaResponse<AreaRecord[]>>(`${this.base}/purchase-orders`, this.options());
  }

  getPurchaseOrder(id: string): Observable<AreaResponse<AreaRecord>> {
    return this.http.get<AreaResponse<AreaRecord>>(`${this.base}/purchase-orders/${id}`, this.options());
  }

  acceptPurchaseOrder(id: string, confirmationNumber?: string | null): Observable<AreaResponse<AreaRecord>> {
    const body = confirmationNumber ? { confirmation_number: confirmationNumber } : {};
    return this.http.post<AreaResponse<AreaRecord>>(`${this.base}/purchase-orders/${id}/accept`, body, this.options());
  }

  getAmendments(orderId: string): Observable<AreaResponse<SupplierAmendment[]>> {
    return this.http.get<AreaResponse<SupplierAmendment[]>>(`${this.base}/purchase-orders/${orderId}/amendments`, this.options());
  }

  requestAmendment(orderId: string, payload: SupplierAmendmentPayload): Observable<AreaResponse<SupplierAmendment>> {
    return this.http.post<AreaResponse<SupplierAmendment>>(`${this.base}/purchase-orders/${orderId}/amendments`, payload, this.options());
  }

  withdrawAmendment(id: string): Observable<AreaResponse<SupplierAmendment>> {
    return this.http.post<AreaResponse<SupplierAmendment>>(`${this.base}/amendments/${id}/withdraw`, {}, this.options());
  }

  // Advance shipping notices
  getAsns(): Observable<AreaResponse<SupplierAsnRecord[]>> {
    return this.http.get<AreaResponse<SupplierAsnRecord[]>>(`${this.base}/asns`, this.options());
  }

  getAsn(id: string): Observable<AreaResponse<SupplierAsnRecord>> {
    return this.http.get<AreaResponse<SupplierAsnRecord>>(`${this.base}/asns/${id}`, this.options());
  }

  /** Creates a notice (draft, or submitted at once with `submit`); multipart when a delivery note is attached. */
  createAsn(payload: SupplierAsnPayload): Observable<AreaResponse<SupplierAsnRecord>> {
    const form = new FormData();
    form.append('submit', payload.submit ? '1' : '0');
    form.append('purchase_order_ids', JSON.stringify(payload.purchase_order_ids));
    form.append('lines', JSON.stringify(payload.lines));
    for (const key of ['carrier_name', 'tracking_number', 'waybill_number', 'shipped_at', 'estimated_arrival_date', 'package_count', 'gross_weight_kg', 'net_weight_kg', 'volume_m3', 'length_cm', 'width_cm', 'height_cm', 'notes'] as const) {
      const value = payload[key];
      if (value !== undefined && value !== null && value !== '') {
        form.append(key, String(value));
      }
    }
    if (payload.delivery_note) {
      form.append('delivery_note', payload.delivery_note);
    }
    return this.http.post<AreaResponse<SupplierAsnRecord>>(`${this.base}/asns`, form, this.options());
  }

  submitAsn(id: string): Observable<AreaResponse<SupplierAsnRecord>> {
    return this.http.post<AreaResponse<SupplierAsnRecord>>(`${this.base}/asns/${id}/submit`, {}, this.options());
  }

  cancelAsn(id: string): Observable<AreaResponse<SupplierAsnRecord>> {
    return this.http.post<AreaResponse<SupplierAsnRecord>>(`${this.base}/asns/${id}/cancel`, {}, this.options());
  }

  // Invoices
  getInvoices(): Observable<AreaResponse<AreaRecord[]>> {
    return this.http.get<AreaResponse<AreaRecord[]>>(`${this.base}/invoices`, this.options());
  }

  getInvoice(id: string): Observable<AreaResponse<SupplierInvoiceDetail>> {
    return this.http.get<AreaResponse<SupplierInvoiceDetail>>(`${this.base}/invoices/${id}`, this.options());
  }

  submitInvoice(payload: SupplierInvoicePayload): Observable<AreaResponse<SupplierInvoiceDetail>> {
    const form = new FormData();
    form.append('file', payload.file);
    for (const key of ['invoice_number', 'date', 'due_date', 'total_net', 'total_tax', 'total_amount', 'currency', 'purchase_order_id', 'asn_id', 'notes'] as const) {
      const value = payload[key];
      if (value !== undefined && value !== null && value !== '') {
        form.append(key, String(value));
      }
    }
    return this.http.post<AreaResponse<SupplierInvoiceDetail>>(`${this.base}/invoices`, form, this.options());
  }
}
